import { notFound } from "next/navigation";
import { z } from "zod";
import { Card, PageHeader } from "@/components/ui";
import { requireAccess } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { EditGroupForm, MembersForm } from "../group-forms";

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAccess("admin");
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();

  const supabase = await createClient();
  const { data: group } = await supabase.from("groups").select("id, name, description, is_active").eq("id", id.data).maybeSingle();
  if (!group) notFound();

  const [{ data: members }, { data: people }] = await Promise.all([
    supabase.from("group_memberships").select("user_id").eq("group_id", group.id),
    supabase.from("profiles").select("id, full_name, status").order("full_name"),
  ]);
  const memberIds = (members ?? []).map((m) => m.user_id);
  // Deactivated employees are offered only if they are still members, so saving keeps them.
  const listed = (people ?? []).filter((p) => p.status !== "deactivated" || memberIds.includes(p.id));

  return (
    <>
      <PageHeader title={group.name} description={group.description ?? undefined} />
      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <Card title="Group">
          <EditGroupForm groupId={group.id} name={group.name} description={group.description} isActive={group.is_active} />
        </Card>
        <Card title={`Members (${memberIds.length})`}>
          <p className="mb-3 text-xs text-slate-500">Deactivated employees appear only if they are still members.</p>
          <MembersForm
            groupId={group.id}
            people={listed.map((p) => ({ id: p.id, name: p.full_name, status: p.status }))}
            memberIds={memberIds}
          />
        </Card>
      </div>
    </>
  );
}
