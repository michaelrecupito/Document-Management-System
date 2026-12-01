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
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Members</th>
                <th className="py-2 pr-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(groups ?? []).map((g) => (
                <tr key={g.id}>
                  <td className="py-2 pr-4">
                    <Link href={`/manage/groups/${g.id}`} className="font-medium text-blue-700 hover:underline">
                      {g.name}
                    </Link>
                    {g.description && <div className="text-xs text-slate-500">{g.description}</div>}
                  </td>
                  <td className="py-2 pr-4">{g.group_memberships[0]?.count ?? 0}</td>
                  <td className="py-2 pr-4">{g.is_active ? <Badge tone="green">active</Badge> : <Badge>inactive</Badge>}</td>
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
