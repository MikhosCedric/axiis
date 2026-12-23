import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/next-path";
import { FLOW_PARAM, readCode } from "@/lib/auth/sign-in-code";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const found = readCode(searchParams.get("code"), searchParams.get(FLOW_PARAM));
  const next = safeNextPath(searchParams.get("next"));

  if (found) {
    const supabase = await createClient();
    // The flow names this link's own verifier, so one left by another try here is never spent on it.
    const { error } = await supabase.auth.exchangeCodeForSession(found.code, found.flow ? { flowId: found.flow } : undefined);
    if (!error) return NextResponse.redirect(new URL(next, request.url));
    // Asked for somewhere else, such as the app on this phone's Home Screen. The code is still unspent: hand it over.
    if (error.code === "pkce_code_verifier_not_found") {
      const handover = new URL("/auth/code", request.url);
      handover.searchParams.set("code", found.code);
      if (found.flow) handover.searchParams.set("flow", found.flow);
      return NextResponse.redirect(handover);
    }
  }
  return NextResponse.redirect(new URL("/login?error=link", request.url));
}
