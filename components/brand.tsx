import Image from "next/image";

/** SDC logo, tagline and footer shared by the signed-in shell and the sign-in pages. */
export const SDC_TAGLINE = "Professionals Protecting Professionals";

/** The approved SDC logo (605 x 278, transparent). Always shown on white, as on the proposals and website. */
export function Logo({ height = 56, priority = false }: { height?: number; priority?: boolean }) {
  return (
    <Image
      src="/sdc-logo.png"
      alt="Security Dynamics Corp"
      width={Math.round((height * 605) / 278)}
      height={height}
      priority={priority}
    />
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
