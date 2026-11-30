import type { EmailOtpType } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/access";
import { redirectTo } from "@/lib/redirect";
import { createClient } from "@/lib/supabase/server";

// Only the two email flows this app uses. Sign-up confirmation links are never valid.
const ALLOWED: readonly EmailOtpType[] = ["invite", "recovery"];

/** Verifies an invite or password-reset email link on the server and starts a session. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const fallback = type === "recovery" ? "/reset-password" : "/accept-invite";
  const next = safeNextPath(params.get("next"), fallback);

  if (tokenHash && type && ALLOWED.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return redirectTo(next);
  }

  return redirectTo("/login?notice=link");
}
