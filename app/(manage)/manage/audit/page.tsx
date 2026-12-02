import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/guards";
import { LocalTime } from "@/components/local-time";
import { createClient } from "@/lib/supabase/server";

const PAGE_SIZE = 100;

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAccess("admin");
  const params = await searchParams;
  const page = Math.max(0, Number.parseInt(typeof params.page === "string" ? params.page : "0", 10) || 0);

  const supabase = await createClient();
  const [{ data: events }, { data: people }] = await Promise.all([
    supabase
      .from("audit_events")
      .select("id, occurred_at, actor_id, action, entity_type, entity_id, ip_address, details")
      .order("occurred_at", { ascending: false })
      .order("id", { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1),
    supabase.from("profiles").select("id, full_name"),
  ]);
  const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));

  return (
    <>
      <PageHeader title="Audit log" description="Every change to people, access, scope, groups and invitations. Append-only." />
      <Card>
        <div className="overflow-x-auto">
          <table className="sdc-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Action</th>
                <th>Subject</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody className="align-top">
              {(events ?? []).map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap "><LocalTime value={e.occurred_at} /></td>
                  <td>
                    {e.actor_id ? (names.get(e.actor_id) ?? e.actor_id) : "System"}
                    {e.ip_address ? <div className="text-xs text-slate-500">{String(e.ip_address)}</div> : null}
                  </td>
                  <td className="font-mono text-xs">{e.action}</td>
                  <td>
                    {e.entity_type === "profile" && e.entity_id ? (
                      <Link href={`/manage/users/${e.entity_id}`} className="text-brand hover:underline">
                        {names.get(e.entity_id) ?? e.entity_id}
                      </Link>
                    ) : (
                      <span className="text-xs text-slate-600">
                        {e.entity_type} {e.entity_id}
                      </span>
                    )}
                  </td>
                  <td className="max-w-md break-words font-mono text-xs text-slate-600">{JSON.stringify(e.details)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex justify-between text-sm">
          {page > 0 ? <Link href={`/manage/audit?page=${page - 1}`} className="text-brand hover:underline">Newer</Link> : <span />}
          {(events ?? []).length === PAGE_SIZE && (
            <Link href={`/manage/audit?page=${page + 1}`} className="text-brand hover:underline">
              Older
            </Link>
          )}
        </div>
      </Card>
    </>
  );
}
