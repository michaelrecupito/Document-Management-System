export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-[#0f2a4a]">Security Dynamics Corp.</p>
          <p className="text-lg font-semibold text-slate-900">Policy &amp; Training Portal</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">{children}</div>
        <p className="mt-4 text-center text-xs text-slate-500">Authorized SDC employees only. Activity is logged.</p>
      </div>
    </main>
  );
}
