import { redirect } from "next/navigation";
import { PasswordForm } from "@/components/password-form";
import { createClient } from "@/lib/supabase/server";
import { setInitialPassword } from "./actions";

export default async function AcceptInvitePage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login?notice=link");

  // Already set up (has an authenticator): nothing to do here.
  const { data: factors } = await supabase.auth.mfa.listFactors();
  if (factors && factors.totp.length > 0) redirect("/mfa");

  return (
    <>
      <h1 className="mb-2 font-display text-2xl font-bold uppercase leading-tight text-ink">Welcome to the SDC portal</h1>
      <p className="mb-4 text-sm text-slate-600">
        Signed in as <span className="font-medium">{String(data.claims.email ?? "")}</span>. Choose a password, then
        set up your authenticator app.
      </p>
      <PasswordForm action={setInitialPassword} submitLabel="Save password and continue" />
    </>
  );
}
