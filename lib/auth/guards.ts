import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasAccess, type AccessLevel, type OversightScope } from "./access";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  accessLevel: AccessLevel;
  oversightScope: OversightScope | null;
};

type SessionState =
  | { kind: "signed_out" }
  | { kind: "needs_mfa"; userId: string }
  | { kind: "inactive"; userId: string }
  | { kind: "ok"; user: CurrentUser };

/**
 * Reads and validates the session once per request. The JWT must be valid and MFA-verified
 * (aal2), and the profile must be readable through RLS, which only happens while the
 * employee is active. A deactivated employee with a live JWT therefore lands in "inactive".
 */
export const getSessionState = cache(async (): Promise<SessionState> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return { kind: "signed_out" };
  if (claims.aal !== "aal2") return { kind: "needs_mfa", userId: claims.sub };

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, access_level, oversight_scope, status")
    .eq("id", claims.sub)
    .maybeSingle();

  if (!profile || profile.status !== "active") return { kind: "inactive", userId: claims.sub };

  return {
    kind: "ok",
    user: {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      accessLevel: profile.access_level,
      oversightScope: profile.oversight_scope,
    },
  };
});

/** Any active employee with a completed MFA sign-in. Redirects otherwise. */
export async function requireUser(): Promise<CurrentUser> {
  const state = await getSessionState();
  switch (state.kind) {
    case "signed_out":
      redirect("/login");
    case "needs_mfa":
      redirect("/mfa");
    case "inactive":
      // Signs out server-side, then shows a neutral message.
      redirect("/auth/signout?reason=inactive");
    case "ok":
      return state.user;
  }
}

/**
 * Active employee at one of `allowed` levels. Pages answer 404 to everyone else so the
 * management area is not advertised.
 */
export async function requireAccess(...allowed: AccessLevel[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!hasAccess(user.accessLevel, allowed)) notFound();
  return user;
}

/** For server actions: same checks, but returns null instead of redirecting on a wrong level. */
export async function checkAccess(...allowed: AccessLevel[]): Promise<CurrentUser | null> {
  const user = await requireUser();
  return hasAccess(user.accessLevel, allowed) ? user : null;
}
