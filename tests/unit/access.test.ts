import { describe, expect, it } from "vitest";
import { hasAccess, MANAGEMENT_LEVELS, needsScope, safeNextPath } from "@/lib/auth/access";

describe("hasAccess", () => {
  it("allows only listed levels", () => {
    expect(hasAccess("admin", ["admin"])).toBe(true);
    expect(hasAccess("manager", ["admin"])).toBe(false);
    expect(hasAccess("support", ["admin"])).toBe(false);
    expect(hasAccess("user", ["admin"])).toBe(false);
  });

  it("gates the management area to admin, manager and support", () => {
    expect(hasAccess("admin", MANAGEMENT_LEVELS)).toBe(true);
    expect(hasAccess("manager", MANAGEMENT_LEVELS)).toBe(true);
    expect(hasAccess("support", MANAGEMENT_LEVELS)).toBe(true);
    expect(hasAccess("user", MANAGEMENT_LEVELS)).toBe(false);
  });

  it("denies missing levels (inactive or signed out)", () => {
    expect(hasAccess(null, ["admin", "manager", "support", "user"])).toBe(false);
    expect(hasAccess(undefined, ["user"])).toBe(false);
  });
});

describe("needsScope", () => {
  it("is true only for manager and support", () => {
    expect(needsScope("manager")).toBe(true);
    expect(needsScope("support")).toBe(true);
    expect(needsScope("admin")).toBe(false);
    expect(needsScope("user")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/reset-password")).toBe("/reset-password");
    expect(safeNextPath("/manage/users?x=1")).toBe("/manage/users?x=1");
  });
  it("rejects external and protocol-relative URLs", () => {
    expect(safeNextPath("https://evil.example")).toBe("/dashboard");
    expect(safeNextPath("//evil.example")).toBe("/dashboard");
    expect(safeNextPath("/\\evil.example")).toBe("/dashboard");
    expect(safeNextPath(null)).toBe("/dashboard");
  });
});
