import "server-only";
import { logAuditEvent } from "@/lib/audit";
import { serverEnv } from "@/lib/env.server";
import { createAdminClient } from "@/lib/supabase/admin";

// Service-role operations on Supabase Auth users. Callers must have passed checkAccess("admin").

/** ~100 years: Supabase's way of saying "banned until reactivated". */
const BAN_FOREVER = "876000h";

/** Blocks sign-in and token refresh, and ends every current session. */
export async function banAndSignOut(actorId: string, userId: string, reason: string): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: BAN_FOREVER });
  if (error) throw new Error(`could not block sign-in: ${error.message}`);
  const { error: sessionError } = await admin.rpc("revoke_user_sessions", { p_user_id: userId });
  if (sessionError) throw new Error(`could not end sessions: ${sessionError.message}`);
  await logAuditEvent({ actorId, action: "auth.user_banned", entityType: "profile", entityId: userId, details: { reason } });
}

export async function unban(actorId: string, userId: string): Promise<void> {
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: "none" });
  if (error) throw new Error(`could not unblock sign-in: ${error.message}`);
  await logAuditEvent({ actorId, action: "auth.user_unbanned", entityType: "profile", entityId: userId });
}

/**
 * Sends (or re-sends) the invitation email. A brand-new or never-confirmed account gets the
 * invite email; someone who already opened an earlier invite link gets a password-setup
 * (recovery) email instead, since Supabase only sends invites to unconfirmed addresses.
 */
export async function sendInviteEmail(email: string, authUserId: string | null): Promise<void> {
  const admin = createAdminClient();
  const siteUrl = serverEnv().SITE_URL;

  if (authUserId) {
    const { data } = await admin.auth.admin.getUserById(authUserId);
    if (data.user?.email_confirmed_at) {
      const { error } = await admin.auth.resetPasswordForEmail(email, {
        redirectTo: new URL("/reset-password", siteUrl).toString(),
      });
      if (error) throw new Error(`could not send email: ${error.message}`);
      return;
    }
  }

  const { error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: new URL("/accept-invite", siteUrl).toString(),
  });
  if (error) throw new Error(`could not send invitation: ${error.message}`);
}

/** Removes every MFA factor so the employee must enroll a new authenticator, and signs them out. */
export async function resetMfa(actorId: string, userId: string): Promise<number> {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId });
  if (error) throw new Error(`could not list factors: ${error.message}`);
  for (const factor of data.factors) {
    const { error: delError } = await admin.auth.admin.mfa.deleteFactor({ id: factor.id, userId });
    if (delError) throw new Error(`could not remove factor: ${delError.message}`);
  }
  const { error: sessionError } = await admin.rpc("revoke_user_sessions", { p_user_id: userId });
  if (sessionError) throw new Error(`could not end sessions: ${sessionError.message}`);
  await logAuditEvent({
    actorId,
    action: "user.mfa_reset",
    entityType: "profile",
    entityId: userId,
    details: { factors_removed: data.factors.length },
  });
  return data.factors.length;
}
