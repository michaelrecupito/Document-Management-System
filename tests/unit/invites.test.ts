import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/csv";
import { inviteSchema, parseBulkInviteCsv } from "@/lib/invites";

const NORTH = "11111111-1111-4111-8111-111111111111";
const SOUTH = "22222222-2222-4222-8222-222222222222";
const groups = new Map([
  ["north site", NORTH],
  ["south site", SOUTH],
]);

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, CRLF and blank lines", () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\n\n3,4')).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
      ["3", "4"],
    ]);
  });
  it("strips a UTF-8 BOM", () => {
    expect(parseCsv("﻿email\nx@example.test")).toEqual([["email"], ["x@example.test"]]);
  });
});

describe("inviteSchema", () => {
  const base = { email: " Pat@Example.TEST ", fullName: "Pat Example", groupIds: [], scopeGroupIds: [] };

  it("normalises email and drops scope for users", () => {
    const r = inviteSchema.parse({ ...base, accessLevel: "user", oversightScope: "global" });
    expect(r.email).toBe("pat@example.test");
    expect(r.oversightScope).toBeNull();
  });
  it("requires a scope for managers and support", () => {
    expect(inviteSchema.safeParse({ ...base, accessLevel: "manager", oversightScope: null }).success).toBe(false);
    expect(inviteSchema.safeParse({ ...base, accessLevel: "support", oversightScope: "global" }).success).toBe(true);
  });
  it("requires oversight groups for group scope", () => {
    expect(inviteSchema.safeParse({ ...base, accessLevel: "manager", oversightScope: "groups" }).success).toBe(false);
    expect(
      inviteSchema.safeParse({ ...base, accessLevel: "manager", oversightScope: "groups", scopeGroupIds: [NORTH] }).success,
    ).toBe(true);
  });
});

describe("parseBulkInviteCsv", () => {
  it("parses valid rows and maps group names case-insensitively", () => {
    const csv = [
      "email,full_name,access_level,scope,groups,oversight_groups,employee_number,job_title",
      "a@example.test,Alex A,,,North Site,,E1,Officer",
      "b@example.test,Bo B,manager,groups,south site,North Site;South Site,,Site Manager",
    ].join("\n");
    const r = parseBulkInviteCsv(csv, groups);
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0].input).toMatchObject({ accessLevel: "user", groupIds: [NORTH], employeeNumber: "E1" });
    expect(r.rows[1].input).toMatchObject({ accessLevel: "manager", oversightScope: "groups", scopeGroupIds: [NORTH, SOUTH] });
  });

  it("reports bad rows with line numbers and keeps the good ones", () => {
    const csv = [
      "email,full_name,access_level,groups",
      "not-an-email,Nope,,",
      "c@example.test,Cy C,overlord,",
      "d@example.test,Di D,,Moon Base",
      "e@example.test,Ed E,,",
      "E@example.test,Ed Again,,",
    ].join("\n");
    const r = parseBulkInviteCsv(csv, groups);
    expect(r.rows.map((x) => x.input.email)).toEqual(["e@example.test"]);
    expect(r.errors.map((e) => e.line)).toEqual([2, 3, 4, 6]);
  });

  it("rejects missing and unknown columns", () => {
    expect(parseBulkInviteCsv("email,role\nx@example.test,admin", groups).errors.map((e) => e.message)).toEqual([
      'Missing column "full_name".',
      "Unknown column(s): role.",
    ]);
  });
});
