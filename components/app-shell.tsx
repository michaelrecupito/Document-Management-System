import Link from "next/link";
import type { ReactNode } from "react";
import { ACCESS_LEVEL_LABELS, hasAccess, MANAGEMENT_LEVELS } from "@/lib/auth/access";
import type { CurrentUser } from "@/lib/auth/guards";

export function AppShell({ user, children }: { user: CurrentUser; children: ReactNode }) {
  const canManage = hasAccess(user.accessLevel, MANAGEMENT_LEVELS);
  const isAdmin = user.accessLevel === "admin";
  return (
    <div className="flex flex-1 flex-col">
      <header className="bg-[#0f2a4a] text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3">
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/dashboard" className="font-semibold">
              SDC Policy &amp; Training
            </Link>
            <nav className="flex flex-wrap gap-4 text-sm text-slate-200">
              <Link href="/dashboard" className="hover:text-white">
                My dashboard
              </Link>
              {canManage && (
                <Link href="/manage/users" className="hover:text-white">
                  People
                </Link>
              )}
              {isAdmin && (
                <>
                  <Link href="/manage/groups" className="hover:text-white">
                    Groups
                  </Link>
                  <Link href="/manage/audit" className="hover:text-white">
                    Audit log
                  </Link>
                </>
              )}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-slate-200">
              {user.fullName} · {ACCESS_LEVEL_LABELS[user.accessLevel]}
            </span>
            <form action="/auth/signout" method="post">
              <button type="submit" className="rounded border border-slate-400 px-2 py-1 hover:bg-white/10">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
    </div>
  );
}
