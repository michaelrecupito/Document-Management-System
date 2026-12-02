/** SDC wordmark and site chrome shared by the signed-in shell and the sign-in pages. */
export const SDC_TAGLINE = "Professionals Protecting Professionals";

export function Wordmark({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <span className="flex flex-col leading-none">
      <span className={`font-display font-bold uppercase tracking-wide text-white ${size === "lg" ? "text-3xl" : "text-xl"}`}>
        Security Dynamics Corp
      </span>
      <span className={`mt-1 font-bold uppercase tracking-[0.12em] text-accent ${size === "lg" ? "text-xs" : "text-[0.625rem]"}`}>
        {SDC_TAGLINE}
      </span>
    </span>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-panel bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs">
        <span className="text-body">Security Dynamics Corp. Confidential and Proprietary. Authorized employees only; activity is logged.</span>
        <span className="font-bold uppercase tracking-[0.06em] text-brand">Policy &amp; Training Portal</span>
      </div>
    </footer>
  );
}
