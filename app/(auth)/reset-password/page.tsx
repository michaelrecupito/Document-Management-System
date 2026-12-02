import Link from "next/link";
import { redirect } from "next/navigation";
import { PasswordForm } from "@/components/password-form";
import { createClient } from "@/lib/supabase/server";
import { setNewPassword } from "./actions";
import { RequestResetForm } from "./request-form";

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims?.sub) {
    return (
      <>
        <h1 className="mb-4 font-display text-2xl font-bold uppercase leading-tight text-ink">Reset your password</h1>
        <RequestResetForm />
        <p className="mt-4 text-sm">
          <Link href="/login" className="text-brand hover:underline">
            Back to sign in
          </Link>
        </p>
      </>
    );
  }

  // Signed in from the reset link (aal1). With an authenticator set up, prove it first.
  if (claims.aal !== "aal2") {
    const { data: factors } = await supabase.auth.mfa.listFactors();
    if (factors && factors.totp.length > 0) redirect("/mfa?next=/reset-password");
  }

  return (
    <>
      <h1 className="mb-4 font-display text-2xl font-bold uppercase leading-tight text-ink">Choose a new password</h1>
      <PasswordForm action={setNewPassword} submitLabel="Update password" />
    </>
  );
}
