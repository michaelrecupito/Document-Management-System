"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, ok, type ActionState } from "@/lib/action-state";
import { newPasswordSchema } from "@/lib/auth/password";
import { serverEnv } from "@/lib/env.server";
import { createClient } from "@/lib/supabase/server";

const SENT = "If that email belongs to an active SDC account, a reset link is on its way.";

/** Sends a reset link. Always answers the same way so it cannot be used to probe for accounts. */
export async function requestReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.email().max(320).safeParse(formData.get("email"));
  if (!parsed.success) return fail("Enter a valid email address.");

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: new URL("/reset-password", serverEnv().SITE_URL).toString(),
  });
  return ok(SENT);
}

/** Sets a new password. Requires an aal2 session when the user has an authenticator (checked by the page and by Supabase). */
export async function setNewPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = newPasswordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check your password.");

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return fail("Your reset link has expired. Request a new one.");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return fail(
      error.code === "weak_password"
        ? "That password is too weak or has appeared in a data breach. Choose another."
        : "Could not update your password. Try again.",
    );
  }
  await supabase.auth.signOut();
  redirect("/login?notice=password_updated");
}
