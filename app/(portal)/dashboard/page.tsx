import { Badge, Card, PageHeader } from "@/components/ui";
import { ACCESS_LEVEL_DESCRIPTIONS, ACCESS_LEVEL_LABELS } from "@/lib/auth/access";
import { requireUser } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: memberships } = await supabase
    .from("group_memberships")
    .select("groups(name)")
    .eq("user_id", user.id);
  const groupNames = (memberships ?? []).map((m) => m.groups?.name).filter((n): n is string => Boolean(n));

  return (
    <>
      <PageHeader eyebrow="My dashboard" title={`Welcome, ${user.fullName}`} description="Your policies and training in one place." />
      <div className="grid gap-6 md:grid-cols-2">
        <Card title="My documents">
          <p className="text-sm text-slate-600">Policies assigned to you for reading and signing will appear here.</p>
        </Card>
        <Card title="My training">
          <p className="text-sm text-slate-600">Training videos and quizzes assigned to you will appear here.</p>
        </Card>
        <Card title="My account">
          <dl className="space-y-2 text-sm">
            <div className="flex gap-2">
              <dt className="w-28 text-slate-500">Email</dt>
              <dd>{user.email}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-28 text-slate-500">Access level</dt>
              <dd>
                <Badge tone="blue">{ACCESS_LEVEL_LABELS[user.accessLevel]}</Badge>
                <p className="mt-1 text-xs text-slate-500">{ACCESS_LEVEL_DESCRIPTIONS[user.accessLevel]}</p>
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-28 text-slate-500">Groups</dt>
              <dd>{groupNames.length ? groupNames.join(", ") : "None"}</dd>
            </div>
          </dl>
        </Card>
      </div>
    </>
  );
}
