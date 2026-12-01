"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, type ActionState } from "@/lib/action-state";
import { safeNextPath } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";

export type EnrollmentResult =
  | { ok: true; factorId: string; qrCode: string; secret: string }
  | { ok: false; message: string };

/** Starts authenticator-app enrollment for the signed-in user (allowed at aal1 when no factor exists). */
export async function startEnrollment(): Promise<EnrollmentResult> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) return { ok: false, message: "Your session has expired. Sign in again." };

  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return { ok: false, message: "Could not load your sign-in settings. Try again." };
  if (factors.totp.length > 0) {
    return { ok: false, message: "An authenticator app is already set up. Enter its code instead." };
  }

  // Clear abandoned, unverified enrollments so a fresh QR code can be issued.
  for (const factor of factors.all) {
    if (factor.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "SDC Portal",
    friendlyName: "Authenticator app",
  });
  if (error || !data) return { ok: false, message: "Could not start setup. Try again." };

  return { ok: true, factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

const verifySchema = z.object({
  factorId: z.uuid(),
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app."),
  next: z.string().optional(),
});

/** Verifies a TOTP code, upgrading the session to aal2, then finishes onboarding if needed. */
export async function verifyCode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = verifySchema.safeParse({
    factorId: formData.get("factorId"),
    code: String(formData.get("code") ?? "").replace(/\s/g, ""),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid code.");

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: parsed.data.factorId,
    code: parsed.data.code,
  });
  if (error) return fail("That code did not work. Check the time on your phone and try the newest code.");

  // First sign-in after an invitation: invited -> active. No-op for active employees.
  const { error: onboardError } = await supabase.rpc("complete_onboarding");
  if (onboardError) {
    await supabase.auth.signOut();
    redirect("/login?notice=inactive");
  }

  redirect(safeNextPath(parsed.data.next));
}
