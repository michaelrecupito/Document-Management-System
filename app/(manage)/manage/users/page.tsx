import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, PageHeader, secondaryButtonClass } from "@/components/ui";
import { ACCESS_LEVEL_LABELS } from "@/lib/auth/access";
import { requireAccess } from "@/lib/auth/guards";
import { LocalTime } from "@/components/local-time";
import { isPast, STATUS_TONE } from "@/lib/time";
import { createClient } from "@/lib/supabase/server";
import { resendInvitation, revokeInvitation } from "./actions";
import { BulkInviteForm, InviteForm } from "./invite-forms";

const FILTERS = { current: "Active and pending", active: "Active", invited: "Pending", deactivated: "Deactivated", all: "Everyone" } as const;
type Filter = keyof typeof FILTERS;

export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireAccess("admin", "manager", "support");
  const isAdmin = me.accessLevel === "admin";
  const params = await searchParams;
  const filter: Filter = typeof params.status === "string" && params.status in FILTERS ? (params.status as Filter) : "current";

  const supabase = await createClient();

  // RLS limits this to the people this user may oversee (everyone for Admins and Global scope).
  let query = supabase
    .from("profiles")
    .select("id, full_name, email, access_level, oversight_scope, status, job_title, group_memberships!group_memberships_user_id_fkey(groups(name))")
    .order("full_name");
  if (filter === "current") query = query.in("status", ["active", "invited"]);
  else if (filter !== "all") query = query.eq("status", filter);
  const { data: people } = await query;

  const [{ data: groups }, { data: invitations }] = isAdmin
    ? await Promise.all([
        supabase.from("groups").select("id, name").eq("is_active", true).order("name"),
        supabase
          .from("invitations")
          .select("id, email, full_name, access_level, invited_at, expires_at, send_count")
          .is("accepted_at", null)
          .is("revoked_at", null)
          .order("invited_at", { ascending: false }),
      ])
    : [{ data: null }, { data: null }];

  return (
    <>
      <PageHeader
        title="People"
        description={
          isAdmin
            ? "Invite employees, set access levels and scope, and deactivate accounts."
            : me.oversightScope === "groups"
              ? "Employees in the groups you oversee. Read-only."
              : "All employees. Read-only."
        }
      />

      <nav className="mb-4 flex flex-wrap gap-2 text-sm">
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <Link
            key={f}
            href={`/manage/users?status=${f}`}
            className={`rounded-full px-3 py-1 ${f === filter ? "bg-[#0f2a4a] text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}
          >
            {FILTERS[f]}
          </Link>
        ))}
      </nav>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Access</th>
                <th className="py-2 pr-4">Groups</th>
                <th className="py-2 pr-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(people ?? []).map((p) => (
                <tr key={p.id}>
                  <td className="py-2 pr-4">
                    <Link href={`/manage/users/${p.id}`} className="font-medium text-blue-700 hover:underline">
                      {p.full_name}
                    </Link>
                    {p.job_title && <div className="text-xs text-slate-500">{p.job_title}</div>}
                  </td>
                  <td className="py-2 pr-4">{p.email}</td>
                  <td className="py-2 pr-4">
                    {ACCESS_LEVEL_LABELS[p.access_level]}
                    {p.oversight_scope && <span className="text-xs text-slate-500"> ({p.oversight_scope})</span>}
                  </td>
                  <td className="py-2 pr-4 text-slate-600">
                    {p.group_memberships.map((m) => m.groups?.name).filter(Boolean).join(", ") || "—"}
                  </td>
                  <td className="py-2 pr-4">
                    <Badge tone={STATUS_TONE[p.status]}>{p.status === "invited" ? "pending" : p.status}</Badge>
                  </td>
                </tr>
              ))}
              {(people ?? []).length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No one to show.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {isAdmin && (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card title="Invite an employee">
            <InviteForm groups={groups ?? []} />
          </Card>
          <div className="space-y-6">
            <Card title="Bulk invite from CSV">
              <BulkInviteForm />
            </Card>
            <Card title="Open invitations">
              {(invitations ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">None.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {(invitations ?? []).map((inv) => {
                    const expired = isPast(inv.expires_at);
                    return (
                      <li key={inv.id} className="space-y-2 py-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-medium">{inv.full_name}</span> · {inv.email} ·{" "}
                            {ACCESS_LEVEL_LABELS[inv.access_level]}
                          </div>
                          {expired ? <Badge tone="red">expired</Badge> : <Badge tone="amber">open</Badge>}
                        </div>
                        <p className="text-xs text-slate-500">
                          Invited <LocalTime value={inv.invited_at} /> · expires <LocalTime value={inv.expires_at} /> · sent{" "}
                          {inv.send_count}×
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <ActionForm action={resendInvitation} submitLabel="Resend" submitClassName={secondaryButtonClass} className="flex items-center gap-2">
                            <input type="hidden" name="invitationId" value={inv.id} />
                          </ActionForm>
                          <ActionForm
                            action={revokeInvitation}
                            submitLabel="Revoke"
                            submitClassName={secondaryButtonClass}
                            confirmText={`Revoke the invitation for ${inv.email}?`}
                            className="flex items-center gap-2"
                          >
                            <input type="hidden" name="invitationId" value={inv.id} />
                          </ActionForm>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
