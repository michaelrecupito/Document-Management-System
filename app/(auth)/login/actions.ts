"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, type ActionState } from "@/lib/action-state";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  email: z.email().max(320),
  password: z.string().min(1).max(200),
});

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return fail("Enter your email and password.");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    // One message for wrong password, unknown email and banned (deactivated) accounts.
    return fail("Email or password is incorrect, or this account is not active.");
  }
  redirect("/mfa");
}
