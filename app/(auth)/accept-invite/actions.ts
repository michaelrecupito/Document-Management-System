"use server";

import { redirect } from "next/navigation";
import { fail, type ActionState } from "@/lib/action-state";
import { newPasswordSchema } from "@/lib/auth/password";
import { createClient } from "@/lib/supabase/server";

/** First step after the invite link: choose a password. MFA enrollment follows on /mfa. */
export async function setInitialPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = newPasswordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check your password.");

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return fail("Your invitation session has expired. Ask an administrator to resend the invitation.");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return fail(
      error.code === "weak_password"
        ? "That password is too weak or has appeared in a data breach. Choose another."
        : "Could not save your password. Try again.",
    );
  }
  redirect("/mfa");
}
