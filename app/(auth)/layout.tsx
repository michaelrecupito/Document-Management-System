import { Logo, SDC_TAGLINE } from "@/components/brand";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="bg-white px-4 py-5">
        <div className="mx-auto max-w-md">
          <Logo height={72} priority />
        </div>
      </div>
      <section className="bg-brand px-4 py-12 text-white">
        <div className="mx-auto max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-accent">{SDC_TAGLINE}</p>
          <p className="mt-3 font-display text-4xl font-bold uppercase leading-tight">Policy and Training</p>
          <span aria-hidden className="mt-3 block h-1 w-16 bg-accent" />
          <p className="mt-3 text-lg italic text-white/90">Instinct. Judgment. Presence.</p>
        </div>
      </section>
      <div aria-hidden className="h-1.5 bg-accent" />
      <main className="flex-1 px-4 py-10">
        <div className="mx-auto w-full max-w-md">
          <div className="border border-panel border-t-[3px] border-t-brand bg-white p-6 shadow-sm">{children}</div>
          <p className="mt-4 text-center text-xs text-body">Authorized Security Dynamics Corp employees only. Activity is logged.</p>
        </div>
      </main>
    </div>
  );
}
