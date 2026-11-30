import { AppShell } from "@/components/app-shell";
import { requireAccess } from "@/lib/auth/guards";

/** Management area: Admin, Manager and Support. Individual pages narrow this further. */
export default async function ManageLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAccess("admin", "manager", "support");
  return <AppShell user={user}>{children}</AppShell>;
}
