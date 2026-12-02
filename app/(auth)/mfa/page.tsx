import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { EnrollForm, VerifyForm } from "./mfa-forms";

export default async function MfaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : undefined);

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login");
  if (data.claims.aal === "aal2") redirect(next);

  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = factors?.totp[0];

  return (
    <>
      <h1 className="mb-4 font-display text-2xl font-bold uppercase leading-tight text-ink">
        {verified ? "Two-step verification" : "Set up two-step verification"}
      </h1>
      {verified ? <VerifyForm factorId={verified.id} next={next} /> : <EnrollForm next={next} />}
      <form action="/auth/signout" method="post" className="mt-6">
        <button type="submit" className="text-sm text-slate-600 hover:underline">
          Cancel and sign out
        </button>
      </form>
    </>
  );
}
