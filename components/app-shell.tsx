import Link from "next/link";
import type { ReactNode } from "react";
import { Logo, SDC_TAGLINE, SiteFooter } from "@/components/brand";
import { ACCESS_LEVEL_LABELS, hasAccess, MANAGEMENT_LEVELS } from "@/lib/auth/access";
import type { CurrentUser } from "@/lib/auth/guards";

const navLink = "border-b-2 border-transparent pb-1 hover:border-accent hover:text-white";

export function AppShell({ user, children }: { user: CurrentUser; children: ReactNode }) {
  const canManage = hasAccess(user.accessLevel, MANAGEMENT_LEVELS);
  const isAdmin = user.accessLevel === "admin";
  return (
    <div className="flex flex-1 flex-col">
      <header>
        <div className="bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3">
            <Link href="/dashboard" aria-label="SDC Policy and Training home">
              <Logo height={52} priority />
            </Link>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-body">
                {user.fullName} <span className="text-brand">|</span> {ACCESS_LEVEL_LABELS[user.accessLevel]}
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
        </div>
        <div className="bg-brand text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
            <nav className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-bold uppercase tracking-[0.08em] text-white/80">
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
            <span className="hidden text-[0.625rem] font-bold uppercase tracking-[0.12em] text-accent md:inline">{SDC_TAGLINE}</span>
          </div>
        </div>
      </header>
      <div aria-hidden className="h-1.5 bg-accent" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">{children}</main>
      <SiteFooter />
    </div>
  );
}
