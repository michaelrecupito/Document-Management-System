"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionState } from "@/lib/action-state";
import { ACCESS_LEVELS, OVERSIGHT_SCOPES } from "@/lib/auth/access";
import { banAndSignOut, resetMfa, sendInviteEmail, unban } from "@/lib/auth/admin-users";
import { checkAccess, type CurrentUser } from "@/lib/auth/guards";
import { inviteSchema, parseBulkInviteCsv, type InviteInput } from "@/lib/invites";
import { createClient } from "@/lib/supabase/server";

// Every action here is Admin-only. RLS enforces the same rule in the database; this check
// gives a clear message and keeps service-role calls from ever running for anyone else.
const NOT_ADMIN = "Only an Admin can manage people.";

const uuid = z.uuid();
const uuidList = (formData: FormData, name: string) => formData.getAll(name).map(String).filter(Boolean);

function revalidateUsers(userId?: string) {
  revalidatePath("/manage/users");
  if (userId) revalidatePath(`/manage/users/${userId}`);
}

function friendly(error: { message: string; code?: string } | null, fallback: string): string {
  if (!error) return fallback;
  // Our database functions raise readable messages; pass those through, hide everything else.
  if (error.code && ["42501", "23514", "P0002", "P0001"].includes(error.code)) return capitalize(error.message);
  return fallback;
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1) + (s.endsWith(".") ? "" : ".");
}

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

async function inviteOne(actor: CurrentUser, input: InviteInput): Promise<{ ok: boolean; message: string }> {
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("profiles")
    .select("id, status")
    .eq("email", input.email)
    .maybeSingle();
  if (existing) {
    return {
      ok: false,
      message:
        existing.status === "invited"
          ? `${input.email} already has a pending account. Open it to resend or reissue the invitation.`
          : `${input.email} already has an account (${existing.status}).`,
    };
  }

  const { data: invitation, error } = await supabase
    .from("invitations")
    .insert({
      email: input.email,
      full_name: input.fullName,
      access_level: input.accessLevel,
      oversight_scope: input.oversightScope,
      group_ids: input.groupIds,
      scope_group_ids: input.scopeGroupIds,
      employee_number: input.employeeNumber,
      job_title: input.jobTitle,
      invited_by: actor.id,
    })
    .select("id")
    .single();
  if (error || !invitation) {
    return {
      ok: false,
      message: error?.code === "23505" ? `${input.email} already has an open invitation.` : `Could not invite ${input.email}.`,
    };
  }

  try {
    await sendInviteEmail(input.email, null);
  } catch {
    // Close the invitation so it can be retried cleanly.
    await supabase.rpc("admin_revoke_invitation", { p_invitation_id: invitation.id });
    return { ok: false, message: `Could not send the invitation email to ${input.email}. Nothing was created; try again.` };
  }
  return { ok: true, message: `Invitation sent to ${input.email}.` };
}

export async function inviteEmployee(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const actor = await checkAccess("admin");
  if (!actor) return fail(NOT_ADMIN);

  const parsed = inviteSchema.safeParse({
    email: formData.get("email"),
    fullName: formData.get("fullName"),
    accessLevel: formData.get("accessLevel"),
    oversightScope: formData.get("oversightScope") || null,
    groupIds: uuidList(formData, "groupIds"),
    scopeGroupIds: uuidList(formData, "scopeGroupIds"),
    employeeNumber: formData.get("employeeNumber") ?? "",
    jobTitle: formData.get("jobTitle") ?? "",
  });
  if (!parsed.success) return fail(parsed.error.issues.map((i) => i.message).join(" "));

  const result = await inviteOne(actor, parsed.data);
  revalidateUsers();
  return result;
}

const MAX_CSV_BYTES = 256 * 1024;

export async function bulkInvite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const actor = await checkAccess("admin");
  if (!actor) return fail(NOT_ADMIN);

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Choose a CSV file.");
  if (file.size > MAX_CSV_BYTES) return fail("The file is too large (256 KB maximum).");
  const isCsv = file.name.toLowerCase().endsWith(".csv") && ["text/csv", "application/vnd.ms-excel", "text/plain", ""].includes(file.type);
  if (!isCsv) return fail("Upload a .csv file.");

  const supabase = await createClient();
  const { data: groups } = await supabase.from("groups").select("id, name").eq("is_active", true);
  const byName = new Map((groups ?? []).map((g) => [g.name.toLowerCase(), g.id]));

  const parsed = parseBulkInviteCsv(await file.text(), byName);
  const messages = parsed.errors.map((e) => `Line ${e.line}: ${e.message}`);
  if (parsed.errors.some((e) => e.line === 1)) return fail(messages.join(" "));

  let sent = 0;
  for (const row of parsed.rows) {
    const result = await inviteOne(actor, row.input);
    if (result.ok) sent++;
    else messages.push(`Line ${row.line}: ${result.message}`);
  }
  revalidateUsers();

  const summary = `${sent} invitation${sent === 1 ? "" : "s"} sent.`;
  return messages.length ? fail(`${summary} Problems: ${messages.join(" ")}`) : ok(summary);
}

export async function resendInvitation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const actor = await checkAccess("admin");
  if (!actor) return fail(NOT_ADMIN);
  const id = uuid.safeParse(formData.get("invitationId"));
  if (!id.success) return fail("Invalid invitation.");

  const supabase = await createClient();
  const { data: invitation } = await supabase
    .from("invitations")
    .select("id, email, auth_user_id")
    .eq("id", id.data)
    .maybeSingle();
  if (!invitation) return fail("Invitation not found.");

  const { error } = await supabase.rpc("admin_extend_invitation", { p_invitation_id: invitation.id });
  if (error) return fail(friendly(error, "Could not resend the invitation."));

  try {
    await sendInviteEmail(invitation.email, invitation.auth_user_id);
  } catch {
    return fail("The invitation was extended, but the email could not be sent. Try again.");
  }
  revalidateUsers(invitation.auth_user_id ?? undefined);
  return ok(`Invitation resent to ${invitation.email}; it is valid for 7 more days.`);
}

export async function revokeInvitation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const actor = await checkAccess("admin");
  if (!actor) return fail(NOT_ADMIN);
  const id = uuid.safeParse(formData.get("invitationId"));
  if (!id.success) return fail("Invalid invitation.");

  const supabase = await createClient();
  const { data: authUserId, error } = await supabase.rpc("admin_revoke_invitation", { p_invitation_id: id.data });
  if (error) return fail(friendly(error, "Could not revoke the invitation."));

  if (authUserId) {
    try {
      await banAndSignOut(actor.id, authUserId, "invitation revoked");
    } catch {
      return fail("The invitation was revoked, but blocking the pending account failed. Try again from their page.");
    }
  }
  revalidateUsers(authUserId ?? undefined);
  return ok("Invitation revoked.");
}

/**
 * For a pending account whose invitation was revoked or expired: issue a new invitation with
 * the account's current settings, unblock it, and send the email again.
 */
export async function reissueInvitation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const actor = await checkAccess("admin");
  if (!actor) return fail(NOT_ADMIN);
  const id = uuid.safeParse(formData.get("userId"));
  if (!id.success) return fail("Invalid employee.");

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, access_level, oversight_scope, status, employee_number, job_title")
    .eq("id", id.data)
    .maybeSingle();
  if (!profile) return fail("Employee not found.");
  if (profile.status !== "invited") return fail("Only a pending (invited) account can get a new invitation.");

  const [{ data: memberships }, { data: scopeGroups }] = await Promise.all([
    supabase.from("group_memberships").select("group_id").eq("user_id", profile.id),
    supabase.from("profile_scope_groups").select("group_id").eq("profile_id", profile.id),
  ]);

  const { error } = await supabase.from("invitations").insert({
    email: profile.email,
    full_name: profile.full_name,
    access_level: profile.access_level,
    oversight_scope: profile.oversight_scope,
    group_ids: (memberships ?? []).map((m) => m.group_id),
    scope_group_ids: (scopeGroups ?? []).map((s) => s.group_id),
    employee_number: profile.employee_number,
    job_title: profile.job_title,
    invited_by: actor.id,
    auth_user_id: profile.id,
  });
  if (error) {
    return fail(error.code === "23505" ? "This person already has an open invitation. Use Resend." : "Could not create the invitation.");
  }

  try {
    await unban(actor.id, profile.id);
    await sendInviteEmail(profile.email, profile.id);
  } catch {
    return fail("The invitation was created, but the email could not be sent. Use Resend to try again.");
  }
  revalidateUsers(profile.id);
  return ok(`New invitation sent to ${profile.email}.`);
}

// ---------------------------------------------------------------------------
// Employee settings
// ---------------------------------------------------------------------------

const detailsSchema = z.object({
  userId: z.uuid(),
  fullName: z.string().trim().min(1, "Full name is required.").max(200),
  employeeNumber: z.string().trim().max(50),
  jobTitle: z.string().trim().max(120),
  hiredOn: z.union([z.literal(""), z.iso.date()]),
});

export async function updateDetails(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const actor = await checkAccess("admin");
  if (!actor) return fail(NOT_ADMIN);
  const parsed = detailsSchema.safeParse({
    userId: formData.get("userId"),
    fullName: formData.get("fullName"),
    employeeNumber: formData.get("employeeNumber") ?? "",
    jobTitle: formData.get("jobTitle") ?? "",
    hiredOn: formData.get("hiredOn") ?? "",
  });
  if (!parsed.success) return fail(parsed.error.issues.map((i) => i.message).join(" "));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      employee_number: parsed.data.employeeNumber || null,
      job_title: parsed.data.jobTitle || null,
      hired_on: parsed.data.hiredOn || null,
    })
    .eq("id", parsed.data.userId)
    .select("id");
  if (error) return fail(error.code === "23505" ? "That employee number is already in use." : "Could not save details.");
  if (!data?.length) return fail("Employee not found.");
  revalidateUsers(parsed.data.userId);
  return ok("Details saved.");
}

const accessSchema = z.object({
  userId: z.uuid(),
  accessLevel: z.enum(ACCESS_LEVELS),
  oversightScope: z.enum(OVERSIGHT_SCOPES).nullable(),
  scopeGroupIds: z.array(z.uuid()).max(100),
});

export async function updateAccess(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const actor = await checkAccess("admin");
  if (!actor) return fail(NOT_ADMIN);
  const parsed = accessSchema.safeParse({
    userId: formData.get("userId"),
    accessLevel: formData.get("accessLevel"),
    oversightScope: formData.get("oversightScope") || null,
    scopeGroupIds: uuidList(formData, "scopeGroupIds"),
  });
  if (!parsed.success) return fail("Check the access level and scope.");
  if (parsed.data.userId === actor.id) return fail("You cannot change your own access level. Ask another Admin.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_access", {
    p_user_id: parsed.data.userId,
    p_access_level: parsed.data.accessLevel,
    // The generated type marks this non-null; the function accepts null for Admin/User.
    p_scope: parsed.data.oversightScope as "global" | "groups",
    p_scope_group_ids: parsed.data.oversightScope === "groups" ? parsed.data.scopeGroupIds : [],
  });
  if (error) return fail(friendly(error, "Could not change access."));
  revalidateUsers(parsed.data.userId);
  return ok("Access updated.");
}

export async function updateMemberships(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const actor = await checkAccess("admin");
  if (!actor) return fail(NOT_ADMIN);
  const userId = uuid.safeParse(formData.get("userId"));
  const groupIds = z.array(z.uuid()).max(100).safeParse(uuidList(formData, "groupIds"));
  if (!userId.success || !groupIds.success) return fail("Invalid groups.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_memberships", { p_user_id: userId.data, p_group_ids: groupIds.data });
  if (error) return fail(friendly(error, "Could not update groups."));
  revalidateUsers(userId.data);
  return ok("Groups updated.");
}

// ---------------------------------------------------------------------------
// Deactivation, reactivation, MFA reset
// ---------------------------------------------------------------------------

const deactivateSchema = z.object({
  userId: z.uuid(),
  reason: z.string().trim().min(3, "Give a short reason (at least 3 characters).").max(500),
});

export async function deactivateUser(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const actor = await checkAccess("admin");
  if (!actor) return fail(NOT_ADMIN);
  const parsed = deactivateSchema.safeParse({ userId: formData.get("userId"), reason: formData.get("reason") });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid request.");
  if (parsed.data.userId === actor.id) return fail("You cannot deactivate yourself.");

  // 1. Database first: RLS access ends on the employee's very next request.
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_deactivate_user", { p_user_id: parsed.data.userId, p_reason: parsed.data.reason });
  if (error) return fail(friendly(error, "Could not deactivate."));

  // 2. Then block sign-in and token refresh, and end current sessions.
  try {
    await banAndSignOut(actor.id, parsed.data.userId, parsed.data.reason);
  } catch {
    revalidateUsers(parsed.data.userId);
    return fail(
      "Deactivated: they can no longer see any data, but blocking future sign-ins failed. Use \"Block sign-in again\" on their page.",
    );
  }
  revalidateUsers(parsed.data.userId);
  return ok("Deactivated. Their history is kept and they can no longer sign in.");
}

/** Re-runs the sign-in block for an already deactivated employee (if step 2 above failed). */
export async function reblockUser(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const actor = await checkAccess("admin");
  if (!actor) return fail(NOT_ADMIN);
  const id = uuid.safeParse(formData.get("userId"));
  if (!id.success) return fail("Invalid employee.");
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("status").eq("id", id.data).maybeSingle();
  if (profile?.status !== "deactivated") return fail("Only a deactivated employee can be blocked.");
  try {
    await banAndSignOut(actor.id, id.data, "retry after deactivation");
  } catch {
    return fail("Blocking sign-in failed again. Try later.");
  }
  return ok("Sign-in blocked and sessions ended.");
}

export async function reactivateUser(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const actor = await checkAccess("admin");
  if (!actor) return fail(NOT_ADMIN);
  const id = uuid.safeParse(formData.get("userId"));
  if (!id.success) return fail("Invalid employee.");

  const supabase = await createClient();
  const { data: status, error } = await supabase.rpc("admin_reactivate_user", { p_user_id: id.data });
  if (error) return fail(friendly(error, "Could not reactivate."));
  try {
    await unban(actor.id, id.data);
  } catch {
    return fail("Reactivated, but unblocking sign-in failed. Try Reactivate again in a minute.");
  }
  revalidateUsers(id.data);
  return ok(
    status === "invited"
      ? "Reactivated as a pending account. Use Reissue invitation so they can finish setting up."
      : "Reactivated. They can sign in again with their password and authenticator.",
  );
}

export async function resetUserMfa(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const actor = await checkAccess("admin");
  if (!actor) return fail(NOT_ADMIN);
  const id = uuid.safeParse(formData.get("userId"));
  if (!id.success) return fail("Invalid employee.");
  if (id.data === actor.id) return fail("You cannot reset your own authenticator. Ask another Admin.");

  // Confirms the target exists and is visible to this Admin under RLS.
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("id").eq("id", id.data).maybeSingle();
  if (!profile) return fail("Employee not found.");

  try {
    const removed = await resetMfa(actor.id, id.data);
    revalidateUsers(id.data);
    return ok(
      removed
        ? "Authenticator removed and sessions ended. They will set up a new one at their next sign-in."
        : "They had no authenticator set up. Sessions ended.",
    );
  } catch {
    return fail("Could not reset the authenticator. Try again.");
  }
}
