import { z } from "zod";
import { ACCESS_LEVELS, OVERSIGHT_SCOPES, needsScope } from "./auth/access";
import { parseCsv } from "./csv";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

/** One invitation, validated the same way for the single form and each CSV row. */
export const inviteSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(320)),
    fullName: z.string().trim().min(1, "Full name is required.").max(200),
    accessLevel: z.enum(ACCESS_LEVELS),
    oversightScope: z.enum(OVERSIGHT_SCOPES).nullable(),
    groupIds: z.array(z.uuid()).max(100),
    scopeGroupIds: z.array(z.uuid()).max(100),
    employeeNumber: optionalText(50),
    jobTitle: optionalText(120),
  })
  .transform((v) => {
    // Scope only applies to Manager and Support.
    if (!needsScope(v.accessLevel)) return { ...v, oversightScope: null, scopeGroupIds: [] };
    if (v.oversightScope !== "groups") return { ...v, scopeGroupIds: [] };
    return v;
  })
  .superRefine((v, ctx) => {
    if (needsScope(v.accessLevel) && !v.oversightScope) {
      ctx.addIssue({ code: "custom", message: "Managers and Support need a scope: global or groups." });
    }
    if (v.oversightScope === "groups" && v.scopeGroupIds.length === 0) {
      ctx.addIssue({ code: "custom", message: "Choose at least one group for a group-scoped person to oversee." });
    }
  });

export type InviteInput = z.infer<typeof inviteSchema>;

export const BULK_INVITE_COLUMNS = [
  "email",
  "full_name",
  "access_level",
  "scope",
  "groups",
  "oversight_groups",
  "employee_number",
  "job_title",
] as const;

export const BULK_INVITE_MAX_ROWS = 200;

export type BulkParseResult = {
  rows: { line: number; input: InviteInput }[];
  errors: { line: number; message: string }[];
};

/**
 * Parses a bulk-invite CSV. Required header columns: email, full_name. Optional: access_level
 * (default user), scope (global|groups), groups and oversight_groups (group names separated by
 * semicolons), employee_number, job_title. Group names must match existing active groups.
 */
export function parseBulkInviteCsv(text: string, groupIdsByName: Map<string, string>): BulkParseResult {
  const table = parseCsv(text);
  const result: BulkParseResult = { rows: [], errors: [] };
  if (table.length === 0) {
    result.errors.push({ line: 1, message: "The file is empty." });
    return result;
  }

  const header = table[0].map((h) => h.trim().toLowerCase());
  for (const required of ["email", "full_name"]) {
    if (!header.includes(required)) result.errors.push({ line: 1, message: `Missing column "${required}".` });
  }
  const unknown = header.filter((h) => h && !(BULK_INVITE_COLUMNS as readonly string[]).includes(h));
  if (unknown.length) result.errors.push({ line: 1, message: `Unknown column(s): ${unknown.join(", ")}.` });
  if (result.errors.length) return result;

  const body = table.slice(1);
  if (body.length > BULK_INVITE_MAX_ROWS) {
    result.errors.push({ line: 1, message: `At most ${BULK_INVITE_MAX_ROWS} rows per upload.` });
    return result;
  }

  const col = (row: string[], name: string) => {
    const i = header.indexOf(name);
    return i >= 0 ? (row[i] ?? "").trim() : "";
  };
  const lookupGroups = (cell: string, line: number): string[] | null => {
    const names = cell.split(";").map((n) => n.trim()).filter(Boolean);
    const ids: string[] = [];
    for (const name of names) {
      const id = groupIdsByName.get(name.toLowerCase());
      if (!id) {
        result.errors.push({ line, message: `Unknown group "${name}".` });
        return null;
      }
      ids.push(id);
    }
    return ids;
  };

  const seen = new Set<string>();
  body.forEach((row, index) => {
    const line = index + 2; // 1-based, after the header
    const groupIds = lookupGroups(col(row, "groups"), line);
    const scopeGroupIds = lookupGroups(col(row, "oversight_groups"), line);
    if (!groupIds || !scopeGroupIds) return;

    const scope = col(row, "scope").toLowerCase();
    const parsed = inviteSchema.safeParse({
      email: col(row, "email"),
      fullName: col(row, "full_name"),
      accessLevel: col(row, "access_level").toLowerCase() || "user",
      oversightScope: scope === "" ? null : scope,
      groupIds,
      scopeGroupIds,
      employeeNumber: col(row, "employee_number"),
      jobTitle: col(row, "job_title"),
    });
    if (!parsed.success) {
      result.errors.push({ line, message: parsed.error.issues.map((i) => i.message).join(" ") });
      return;
    }
    if (seen.has(parsed.data.email)) {
      result.errors.push({ line, message: `Duplicate email ${parsed.data.email}.` });
      return;
    }
    seen.add(parsed.data.email);
    result.rows.push({ line, input: parsed.data });
  });
  return result;
}
