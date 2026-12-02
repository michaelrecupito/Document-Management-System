import type { ReactNode } from "react";

export function Card({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="border border-panel border-t-[3px] border-t-brand bg-white p-5 min-w-0 overflow-x-auto">
      {(title || actions) && (
        <div className="mb-4 flex items-center justify-between gap-4">
          {title && <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-brand">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** Short yellow accent bar used under headings, as on the SDC website and proposals. */
export function AccentRule({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block h-[3px] w-12 bg-accent ${className}`} />;
}

export function PageHeader({
  title,
  eyebrow,
  description,
  children,
}: {
  title: string;
  eyebrow?: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="mb-1 text-xs font-bold uppercase tracking-[0.08em] text-brand">{eyebrow}</p>}
        <h1 className="font-display text-3xl font-bold uppercase leading-tight text-ink">{title}</h1>
        <AccentRule className="mt-2" />
        {description && <p className="mt-3 text-sm text-body">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "green" | "amber" | "red" | "blue" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-green-100 text-green-800",
    amber: "bg-amber-100 text-amber-800",
    red: "bg-red-100 text-red-800",
    blue: "bg-brand text-white",
  } as const;
  return <span className={`inline-flex px-2 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wide ${tones[tone]}`}>{children}</span>;
}

export const inputClass =
  "block w-full border border-slate-300 bg-white px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand";
export const labelClass = "block text-xs font-bold uppercase tracking-[0.06em] text-ink";
export const buttonClass =
  "inline-flex items-center justify-center bg-brand px-5 py-2.5 text-xs font-bold uppercase tracking-[0.08em] text-white hover:bg-brand-dark focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50";
/** Yellow call to action, for the one most important action on a page. */
export const accentButtonClass =
  "inline-flex items-center justify-center bg-accent px-5 py-2.5 text-xs font-bold uppercase tracking-[0.08em] text-ink hover:brightness-95 focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-50";
export const secondaryButtonClass =
  "inline-flex items-center justify-center border border-brand bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-[0.06em] text-brand hover:bg-wash disabled:opacity-50";
export const dangerButtonClass =
  "inline-flex items-center justify-center bg-red-700 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.06em] text-white hover:bg-red-800 disabled:opacity-50";

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className={labelClass}>
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
