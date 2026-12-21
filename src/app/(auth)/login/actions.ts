"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { safeNextPath } from "@/lib/auth/next-path";
import { readPasted } from "@/lib/auth/sign-in-code";
import { createClient } from "@/lib/supabase/server";
import { TURNSTILE_FIELD, turnstileSiteKey } from "@/lib/turnstile";
import { EMAIL_WAIT_COOKIE, secondsToWait, startWait, waitMessage } from "./cooldown";

export type EmailSignInState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "error"; message: string; email: string };

const emailSchema = z.email();

const CHECK_NOT_DONE = "The check that you are a person has not finished. Wait a moment, then send the link again.";

function sendFailure(error: { status?: number; code?: string }): string {
  if (error.code === "captcha_failed") return "The check that you are a person did not pass or has expired. Try again.";
  if (error.status === 429) return "Too many sign-in emails in a short time. Wait a minute and try again.";
  return "We could not send the link just now. Try again in a moment.";
}

/** The desktop shell sets this cookie on our pages. Anyone can set it; all it changes is where a sign-in comes back to. */
const DESKTOP_COOKIE = "axiis_desktop";
/** Where a desktop sign-in returns: the OS hands this link to the app, which finishes the exchange in its own window. */
const DESKTOP_CALLBACK = "axiis://auth/callback";

/** Next rejects Server Function calls whose Origin does not match the host, so this header is trustworthy here. */
async function callbackUrl(formData: FormData): Promise<string> {
  // The browser or mail app that opens the link hands it to the app, so no origin or next path is carried. The
  // PKCE verifier stays in the app's own cookies, so a code taken off the link alone signs nobody in.
  if ((await cookies()).get(DESKTOP_COOKIE)?.value === "1") return DESKTOP_CALLBACK;
  const origin = (await headers()).get("origin");
  if (!origin) throw new Error("Server Function request arrived without an Origin header");
  const next = safeNextPath(formData.get("next")?.toString());
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

export async function signInWithEmail(_prev: EmailSignInState, formData: FormData): Promise<EmailSignInState> {
  const submitted = formData.get("email")?.toString().trim() ?? "";
  const parsed = emailSchema.safeParse(submitted);
  if (!parsed.success) return { status: "error", message: "Enter an email address like name@example.com.", email: submitted };

  const jar = await cookies();
  const wait = secondsToWait(jar.get(EMAIL_WAIT_COOKIE)?.value, new Date());
  if (wait > 0) return { status: "error", message: waitMessage(wait), email: parsed.data };

  // With a site key set, Supabase Auth refuses a sign-in without a Turnstile token, so a missing one stops here.
  const captchaToken = turnstileSiteKey() === null ? undefined : (formData.get(TURNSTILE_FIELD)?.toString() ?? "");
  if (captchaToken === "") return { status: "error", message: CHECK_NOT_DONE, email: parsed.data };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: { emailRedirectTo: await callbackUrl(formData), ...(captchaToken ? { captchaToken } : {}) },
  });
  if (error) return { status: "error", message: sendFailure(error), email: parsed.data };
  jar.set(startWait(new Date()));
  return { status: "sent", email: parsed.data };
}

export type CodeSignInState = { status: "idle" } | { status: "error"; message: string };

/**
 * Finishes a sign-in in an app on a phone's Home Screen, where the emailed link would sign in the browser instead
 * (src/lib/auth/sign-in-code.ts). Takes the code that browser shows, or the link itself.
 */
export async function signInWithCode(_prev: CodeSignInState, formData: FormData): Promise<CodeSignInState> {
  const pasted = readPasted(formData.get("code")?.toString() ?? "");
  if (!pasted) return { status: "error", message: "That is not a sign-in code. Open the link in the email, tap Copy code, and paste it here." };

  const { auth } = await createClient();
  const { error } =
    "tokenHash" in pasted
      ? await auth.verifyOtp({ type: "email", token_hash: pasted.tokenHash })
      : await auth.exchangeCodeForSession(pasted.code, pasted.flow ? { flowId: pasted.flow } : undefined);
  if (error?.status === 429) return { status: "error", message: "Too many tries in a short time. Wait a minute and try again." };
  if (error) return { status: "error", message: "That code has expired, was already used, or was asked for on another device. Send a new link from here." };
  redirect(safeNextPath(formData.get("next")?.toString()));
}

export async function signInWithGoogle(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: await callbackUrl(formData) },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}
