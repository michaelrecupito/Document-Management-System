import { notFound } from "next/navigation";
import { z } from "zod";
import { Badge, Card, PageHeader } from "@/components/ui";
import { ACCESS_LEVEL_LABELS } from "@/lib/auth/access";
import { requireAccess } from "@/lib/auth/guards";
import { LocalTime } from "@/components/local-time";
import { STATUS_TONE } from "@/lib/time";
import { createClient } from "@/lib/supabase/server";
import {
  AccessForm,
  DeactivateForm,
  DetailsForm,
  InvitationButtons,
  MembershipsForm,
  ReactivateForm,
  ReblockForm,
  ReissueForm,
  ResetMfaForm,
} from "./user-forms";

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAccess("admin", "manager", "support");
  const isAdmin = me.accessLevel === "admin";
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();

  const supabase = await createClient();
  // RLS returns nothing for someone outside this viewer's scope, so they get a 404.
  const { data: person } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, access_level, oversight_scope, status, employee_number, job_title, hired_on, activated_at, deactivated_at, deactivation_reason, created_at",
    )
    .eq("id", id.data)
    .maybeSingle();
  if (!person) notFound();

  const [{ data: memberships }, { data: groups }, { data: scopeGroups }, { data: invitations }, { data: events }] =
    await Promise.all([
      supabase.from("group_memberships").select("group_id, groups(name)").eq("user_id", person.id),
      supabase.from("groups").select("id, name, is_active").order("name"),
      isAdmin ? supabase.from("profile_scope_groups").select("group_id").eq("profile_id", person.id) : Promise.resolve({ data: null }),
      isAdmin
        ? supabase
            .from("invitations")
            .select("id, invited_at, expires_at, accepted_at, revoked_at, send_count")
            .eq("email", person.email)
            .order("invited_at", { ascending: false })
        : Promise.resolve({ data: null }),
      isAdmin
        ? supabase
            .from("audit_events")
            .select("id, occurred_at, action, actor_id, details")
            .eq("entity_type", "profile")
            .eq("entity_id", person.id)
            .order("occurred_at", { ascending: false })
            .limit(25)
        : Promise.resolve({ data: null }),
    ]);

  const groupOptions = (groups ?? []).filter((g) => g.is_active).map(({ id, name }) => ({ id, name }));
  const memberGroupIds = (memberships ?? []).map((m) => m.group_id);
  const openInvitation = (invitations ?? []).find((i) => !i.accepted_at && !i.revoked_at);
  const isSelf = person.id === me.id;

  return (
    <>
      <PageHeader title={person.full_name} description={person.email}>
        <Badge tone={STATUS_TONE[person.status]}>{person.status === "invited" ? "pending" : person.status}</Badge>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Summary">
          <dl className="grid grid-cols-[9rem_1fr] gap-y-2 text-sm">
            <dt className="text-slate-500">Access level</dt>
            <dd>
              {ACCESS_LEVEL_LABELS[person.access_level]}
              {person.oversight_scope && ` (${person.oversight_scope === "global" ? "global" : "group-scoped"})`}
            </dd>
            <dt className="text-slate-500">Groups</dt>
            <dd>{(memberships ?? []).map((m) => m.groups?.name).filter(Boolean).join(", ") || "None"}</dd>
            <dt className="text-slate-500">Employee no.</dt>
            <dd>{person.employee_number ?? "—"}</dd>
            <dt className="text-slate-500">Job title</dt>
            <dd>{person.job_title ?? "—"}</dd>
            <dt className="text-slate-500">Account created</dt>
            <dd><LocalTime value={person.created_at} /></dd>
            <dt className="text-slate-500">Activated</dt>
            <dd><LocalTime value={person.activated_at} /></dd>
            {person.status === "deactivated" && (
              <>
                <dt className="text-slate-500">Deactivated</dt>
                <dd>
                  <LocalTime value={person.deactivated_at} />
                  {person.deactivation_reason && <div className="text-xs text-slate-500">{person.deactivation_reason}</div>}
                </dd>
              </>
            )}
          </dl>
        </Card>

        {isAdmin && (
          <Card title="Account">
            <div className="space-y-5">
              {person.status === "invited" && (
                <div className="space-y-2">
                  <p className="text-sm text-slate-600">
                    {openInvitation ? (
                      <>
                        Invitation open until <LocalTime value={openInvitation.expires_at} /> (sent {openInvitation.send_count}×).
                      </>
                    ) : (
                      "No open invitation. Reissue one so they can finish setting up."
                    )}
                  </p>
                  {openInvitation ? <InvitationButtons invitationId={openInvitation.id} /> : <ReissueForm userId={person.id} />}
                </div>
              )}
              {person.status === "active" && !isSelf && (
                <div className="space-y-2">
                  <p className="text-sm text-slate-600">Lost phone? Remove their authenticator so they can set up a new one.</p>
                  <ResetMfaForm userId={person.id} name={person.full_name} />
                </div>
              )}
              {person.status !== "deactivated" && !isSelf && <DeactivateForm userId={person.id} name={person.full_name} />}
              {person.status === "deactivated" && (
                <div className="flex flex-wrap gap-3">
                  <ReactivateForm userId={person.id} />
                  <ReblockForm userId={person.id} />
                </div>
              )}
              {isSelf && <p className="text-sm text-slate-500">You cannot deactivate yourself or change your own access.</p>}
            </div>
          </Card>
        )}

        {isAdmin && (
          <Card title="Details">
            <DetailsForm
              userId={person.id}
              fullName={person.full_name}
              employeeNumber={person.employee_number}
              jobTitle={person.job_title}
              hiredOn={person.hired_on}
            />
          </Card>
        )}

        {isAdmin && !isSelf && (
          <Card title="Access level and scope">
            <AccessForm
              userId={person.id}
              groups={groupOptions}
              level={person.access_level}
              scope={person.oversight_scope}
              scopeGroupIds={(scopeGroups ?? []).map((s) => s.group_id)}
            />
          </Card>
        )}

        {isAdmin && (
          <Card title="Groups">
            <MembershipsForm userId={person.id} groups={groupOptions} groupIds={memberGroupIds} />
          </Card>
        )}

        {isAdmin && (
          <Card title="Recent changes">
            {(events ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No changes recorded yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {(events ?? []).map((e) => (
                  <li key={e.id}>
                    <span className="font-mono text-xs">{e.action}</span>{" "}
                    <span className="text-xs text-slate-500"><LocalTime value={e.occurred_at} /></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
