// Pure access-level helpers, shared by guards, UI and tests. No server-only imports here.

export const ACCESS_LEVELS = ["admin", "manager", "support", "user"] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

export const OVERSIGHT_SCOPES = ["global", "groups"] as const;
export type OversightScope = (typeof OVERSIGHT_SCOPES)[number];

export const ACCESS_LEVEL_LABELS: Record<AccessLevel, string> = {
  admin: "Admin",
  manager: "Manager",
  support: "Support",
  user: "User",
};

export const ACCESS_LEVEL_DESCRIPTIONS: Record<AccessLevel, string> = {
  admin: "Everything, including users, access levels and groups.",
  manager: "Manage documents, media, quizzes and assignments. Cannot change users.",
  support: "Read-only: view compliance data and run reports.",
  user: "Their own documents, training, search and assistant.",
};

/** Levels that see the management area at all. */
export const MANAGEMENT_LEVELS: readonly AccessLevel[] = ["admin", "manager", "support"];

/** Does `level` satisfy any of `allowed`? Admin is never implied; list it explicitly. */
export function hasAccess(level: AccessLevel | null | undefined, allowed: readonly AccessLevel[]): boolean {
  return level != null && allowed.includes(level);
}

/** Manager and Support must have a scope; Admin and User must not. */
export function needsScope(level: AccessLevel): boolean {
  return level === "manager" || level === "support";
}

/** Only allow same-origin relative paths as post-login redirects (no open redirects). */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
