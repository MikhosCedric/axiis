import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const signInWithOtp = vi.fn();
const verifyOtp = vi.fn();
const exchangeCodeForSession = vi.fn();

const shell = vi.hoisted(() => ({ desktop: false }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "axiis_desktop" && shell.desktop ? { value: "1" } : undefined),
    set: () => undefined,
  }),
  headers: async () => new Headers({ origin: "https://axiis.test" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { signInWithOtp, verifyOtp, exchangeCodeForSession } }) }));

const { signInWithCode, signInWithEmail } = await import("./actions");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const send = (fields: Record<string, string>) => signInWithEmail({ status: "idle" }, form({ next: "/today", ...fields }));

beforeEach(() => {
  shell.desktop = false;
  signInWithOtp.mockReset();
  signInWithOtp.mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("signInWithEmail with no Turnstile site key", () => {
  it("sends the link without a captcha token, even when the form carries one", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    expect(await send({ email: "ana@example.com", "cf-turnstile-response": "stray" })).toEqual({
      status: "sent",
      email: "ana@example.com",
    });
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: "ana@example.com",
      options: { emailRedirectTo: "https://axiis.test/auth/callback?next=%2Ftoday" },
    });
  });
});

describe("signInWithEmail in the desktop shell", () => {
  it("returns the sign-in link to the app through the deep link, not to a web origin", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    shell.desktop = true;
    expect((await send({ email: "ana@example.com" })).status).toBe("sent");
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: "ana@example.com",
      options: { emailRedirectTo: "axiis://auth/callback" },
    });
  });
});

describe("signInWithEmail with a Turnstile site key", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "0x4AAAAAAAtestkey"));

  it("passes the widget's token to Supabase as captchaToken", async () => {
    expect((await send({ email: "ana@example.com", "cf-turnstile-response": "tok-1" })).status).toBe("sent");
    expect(signInWithOtp.mock.calls[0][0].options.captchaToken).toBe("tok-1");
  });

  it("asks the person to wait, and calls nobody, when the check has not finished", async () => {
    const state = await send({ email: "ana@example.com" });
    expect(state).toMatchObject({ status: "error", email: "ana@example.com" });
    expect(state.status === "error" && state.message).toMatch(/has not finished/);
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("says plainly that the check failed or expired when Supabase refuses the token", async () => {
    signInWithOtp.mockResolvedValue({ error: { status: 400, code: "captcha_failed", message: "captcha protection: request disallowed" } });
    const state = await send({ email: "ana@example.com", "cf-turnstile-response": "old" });
    expect(state.status === "error" && state.message).toBe("The check that you are a person did not pass or has expired. Try again.");
  });
});

describe("signInWithCode", () => {
  const code = "0f8fad5b-d9cb-469f-a165-70867728950e";
  const flow = "a".repeat(32);
  const enter = (fields: Record<string, string>) => signInWithCode({ status: "idle" }, form({ next: "/due", ...fields }));
  beforeEach(() => {
    exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
    verifyOtp.mockReset().mockResolvedValue({ error: null });
  });

  it("signs in with the pasted code and goes on to the page asked for", async () => {
    await expect(enter({ code: ` ${code}.${flow} ` })).rejects.toMatchObject({ digest: expect.stringContaining(";/due;") });
    expect(exchangeCodeForSession).toHaveBeenCalledWith(code, { flowId: flow });
  });

  it("takes the link from the email too", async () => {
    const link = `https://ref.supabase.co/auth/v1/verify?token=pkce_${"b".repeat(56)}&type=signup&redirect_to=x`;
    await expect(enter({ code: link })).rejects.toMatchObject({ digest: expect.stringContaining(";/due;") });
    expect(verifyOtp).toHaveBeenCalledWith({ type: "email", token_hash: `pkce_${"b".repeat(56)}` });
  });

  it("never goes on to another site", async () => {
    await expect(enter({ code, next: "https://evil.example/" })).rejects.toMatchObject({ digest: expect.not.stringContaining("evil") });
  });

  it("says what is wrong, and asks Supabase nothing for what cannot be a code", async () => {
    expect(await enter({ code: "123456" })).toMatchObject({ message: expect.stringContaining("not a sign-in code") });
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
    exchangeCodeForSession.mockResolvedValue({ error: { status: 400 } });
    expect(await enter({ code })).toMatchObject({ message: expect.stringContaining("has expired") });
    exchangeCodeForSession.mockResolvedValue({ error: { status: 429 } });
    expect(await enter({ code })).toMatchObject({ message: expect.stringContaining("Wait a minute") });
  });
});
