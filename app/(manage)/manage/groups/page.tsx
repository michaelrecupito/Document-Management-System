import Link from "next/link";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { CreateGroupForm } from "./group-forms";

export default async function GroupsPage() {
  await requireAccess("admin");
  const supabase = await createClient();
  const { data: groups } = await supabase
    .from("groups")
    .select("id, name, description, is_active, group_memberships(count)")
    .order("name");

  return (
    <>
      <PageHeader title="Groups" description="Sites, shifts, teams or departments. Used for targeting content and scoping oversight." />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <table className="sdc-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Members</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(groups ?? []).map((g) => (
                <tr key={g.id}>
                  <td>
                    <Link href={`/manage/groups/${g.id}`} className="font-medium text-brand hover:underline">
                      {g.name}
                    </Link>
                    {g.description && <div className="text-xs text-slate-500">{g.description}</div>}
                  </td>
                  <td>{g.group_memberships[0]?.count ?? 0}</td>
                  <td>{g.is_active ? <Badge tone="green">active</Badge> : <Badge>inactive</Badge>}</td>
                </tr>
              ))}
              {(groups ?? []).length === 0 && (
                <tr>
                  <td colSpan={3} className="py-6 text-center text-slate-500">
                    No groups yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
        <Card title="New group">
          <CreateGroupForm />
        </Card>
      </div>
    </>
  );
}
