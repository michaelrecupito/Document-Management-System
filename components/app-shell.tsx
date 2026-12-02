import Link from "next/link";
import type { ReactNode } from "react";
import { SiteFooter, Wordmark } from "@/components/brand";
import { ACCESS_LEVEL_LABELS, hasAccess, MANAGEMENT_LEVELS } from "@/lib/auth/access";
import type { CurrentUser } from "@/lib/auth/guards";

const navLink = "border-b-2 border-transparent pb-1 hover:border-accent hover:text-white";

export function AppShell({ user, children }: { user: CurrentUser; children: ReactNode }) {
  const canManage = hasAccess(user.accessLevel, MANAGEMENT_LEVELS);
  const isAdmin = user.accessLevel === "admin";
  return (
    <div className="flex flex-1 flex-col">
      <header className="bg-brand text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <Link href="/dashboard" aria-label="SDC Policy and Training home">
            <Wordmark />
          </Link>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-white/85">
              {user.fullName} <span className="text-accent">|</span> {ACCESS_LEVEL_LABELS[user.accessLevel]}
            </span>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="bg-accent px-3 py-1.5 font-bold uppercase tracking-[0.08em] text-ink hover:brightness-95"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl flex-wrap gap-6 px-4 pb-3 text-xs font-bold uppercase tracking-[0.08em] text-white/80">
          <Link href="/dashboard" className={navLink}>
            My dashboard
          </Link>
          {canManage && (
            <Link href="/manage/users" className={navLink}>
              People
            </Link>
          )}
          {isAdmin && (
            <>
              <Link href="/manage/groups" className={navLink}>
                Groups
              </Link>
              <Link href="/manage/audit" className={navLink}>
                Audit log
              </Link>
            </>
          )}
        </nav>
      </header>
      <div aria-hidden className="h-1.5 bg-accent" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">{children}</main>
      <SiteFooter />
    </div>
  );
}
