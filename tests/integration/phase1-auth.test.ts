/**
 * Phase 1 acceptance checks against a real local Supabase stack (GoTrue + PostgREST + Postgres):
 * invite-only sign-up, MFA (aal2) gating, scoped oversight, Manager/Support write denial,
 * and immediate deactivation. Run with `npm run test:integration` after `npx supabase start`.
 * All people are fake and use random @example.test addresses.
 */
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";
import { totp } from "./totp";

type Client = SupabaseClient<Database>;
type Level = Database["public"]["Enums"]["access_level"];
type Scope = Database["public"]["Enums"]["oversight_scope"];

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const run = randomUUID().slice(0, 8);
const PASSWORD = `Test-${randomUUID()}-Aa1`;

const service: Client = createClient<Database>(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const newClient = (): Client => createClient<Database>(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

type Employee = { id: string; email: string; client: Client; secret: string };

/** Invitation -> invite (creates the auth user via the trigger) -> password -> TOTP -> aal2 -> onboarding. */
async function onboard(name: string, level: Level, scope: Scope | null = null, groups: string[] = [], scopeGroups: string[] = []) {
  const email = `${name}.${run}@example.test`;
  const { error: invErr } = await service.from("invitations").insert({
    email,
    full_name: `${name} ${run}`,
    access_level: level,
    oversight_scope: scope,
    group_ids: groups,
    scope_group_ids: scopeGroups,
  });
  if (invErr) throw invErr;

  const { data: invited, error } = await service.auth.admin.inviteUserByEmail(email);
  if (error || !invited.user) throw error ?? new Error("no user");
  const id = invited.user.id;
  // Test shortcut for clicking the emailed link and choosing a password.
  await service.auth.admin.updateUserById(id, { password: PASSWORD, email_confirm: true });

  const client = newClient();
  const { error: signInErr } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (signInErr) throw signInErr;
  const { data: factor, error: enrollErr } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: "test" });
  if (enrollErr || !factor) throw enrollErr;
  const { error: verifyErr } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) });
  if (verifyErr) throw verifyErr;
  const { error: onboardErr } = await client.rpc("complete_onboarding");
  if (onboardErr) throw onboardErr;

  return { id, email, client, secret: factor.totp.secret } satisfies Employee;
}

let north = "";
let south = "";
let admin: Employee;
let manager: Employee;
let scopedManager: Employee;
let support: Employee;
let userNorth: Employee;
let userSouth: Employee;

beforeAll(async () => {
  if (!url || !anonKey || !serviceKey) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SERVICE_ROLE_KEY (see .env.example).");
  const { data: groups, error } = await service
    .from("groups")
    .insert([{ name: `North ${run}` }, { name: `South ${run}` }])
    .select("id, name");
  if (error || !groups) throw error;
  north = groups.find((g) => g.name.startsWith("North"))!.id;
  south = groups.find((g) => g.name.startsWith("South"))!.id;

  admin = await onboard("admin", "admin");
  manager = await onboard("manager", "manager", "global");
  scopedManager = await onboard("scoped", "manager", "groups", [], [north]);
  support = await onboard("support", "support", "global");
  userNorth = await onboard("north", "user", null, [north]);
  userSouth = await onboard("south", "user", null, [south]);
}, 120_000);

describe("invite only", () => {
  it("rejects public sign-up", async () => {
    const { data, error } = await newClient().auth.signUp({ email: `stranger.${run}@example.test`, password: PASSWORD });
    expect(error).not.toBeNull();
    expect(data.user).toBeNull();
  });

  it("rejects creating a user without an invitation, even with the service role", async () => {
    const { error } = await service.auth.admin.createUser({ email: `uninvited.${run}@example.test`, password: PASSWORD });
    expect(error).not.toBeNull();
  });
});

describe("MFA gate", () => {
  it("a password-only (aal1) session reads nothing", async () => {
    const c = newClient();
    await c.auth.signInWithPassword({ email: userNorth.email, password: PASSWORD });
    const { data: aal } = await c.auth.mfa.getAuthenticatorAssuranceLevel();
    expect(aal?.currentLevel).toBe("aal1");
    expect((await c.from("profiles").select("id")).data).toEqual([]);
    expect((await c.from("groups").select("id")).data).toEqual([]);
  });

  it("an aal1 Admin cannot invite", async () => {
    const c = newClient();
    await c.auth.signInWithPassword({ email: admin.email, password: PASSWORD });
    const { error } = await c.from("invitations").insert({ email: `x.${run}@example.test`, full_name: "X", invited_by: admin.id });
    expect(error).not.toBeNull();
  });

  it("after MFA a User sees only their own profile", async () => {
    const { data } = await userNorth.client.from("profiles").select("id");
    expect(data).toEqual([{ id: userNorth.id }]);
  });
});

describe("scoped oversight", () => {
  it("a group-scoped Manager sees North members but not South", async () => {
    const { data } = await scopedManager.client.from("profiles").select("id").in("id", [userNorth.id, userSouth.id]);
    expect(data?.map((r) => r.id)).toEqual([userNorth.id]);
  });

  it("a global Manager and global Support see both", async () => {
    for (const viewer of [manager, support]) {
      const { data } = await viewer.client.from("profiles").select("id").in("id", [userNorth.id, userSouth.id]);
      expect(data).toHaveLength(2);
    }
  });
});

describe("Managers and Support cannot change people", () => {
  it("Manager cannot invite, change access, or deactivate", async () => {
    const inv = await manager.client.from("invitations").insert({ email: `m.${run}@example.test`, full_name: "M", invited_by: manager.id });
    expect(inv.error?.code).toBe("42501");
    const access = await manager.client.rpc("admin_set_access", { p_user_id: userNorth.id, p_access_level: "admin", p_scope: "global" });
    expect(access.error?.code).toBe("42501");
    const deact = await manager.client.rpc("admin_deactivate_user", { p_user_id: userNorth.id, p_reason: "nope" });
    expect(deact.error?.code).toBe("42501");
    const upd = await manager.client.from("profiles").update({ job_title: "x" }).eq("id", userNorth.id).select("id");
    expect(upd.data).toEqual([]);
  });

  it("Support cannot write anything", async () => {
    expect((await support.client.from("groups").insert({ name: `S ${run}` })).error?.code).toBe("42501");
    expect((await support.client.from("group_memberships").insert({ group_id: north, user_id: support.id })).error?.code).toBe("42501");
    expect((await support.client.from("profiles").update({ job_title: "x" }).eq("id", userNorth.id).select("id")).data).toEqual([]);
    expect((await support.client.rpc("admin_set_memberships", { p_user_id: support.id, p_group_ids: [north] })).error?.code).toBe("42501");
  });
});

describe("deactivation", () => {
  it("cuts off a live session immediately, blocks sign-in, and keeps history", async () => {
    const target = await onboard("leaver", "user", null, [north]);
    expect((await target.client.from("profiles").select("id")).data).toHaveLength(1);

    // Admin deactivates (RLS-checked RPC), then the server bans and ends sessions (service role).
    const { error } = await admin.client.rpc("admin_deactivate_user", { p_user_id: target.id, p_reason: "integration test" });
    expect(error).toBeNull();

    // The still-valid JWT gets nothing on the very next request.
    expect((await target.client.from("profiles").select("id")).data).toEqual([]);
    expect((await target.client.from("groups").select("id")).data).toEqual([]);

    await service.auth.admin.updateUserById(target.id, { ban_duration: "876000h" });
    await service.rpc("revoke_user_sessions", { p_user_id: target.id });

    const refreshed = await target.client.auth.refreshSession();
    expect(refreshed.error).not.toBeNull();
    const again = await newClient().auth.signInWithPassword({ email: target.email, password: PASSWORD });
    expect(again.error).not.toBeNull();

    // Admin still sees the profile and its history.
    const { data: row } = await admin.client.from("profiles").select("status, deactivation_reason").eq("id", target.id).single();
    expect(row).toEqual({ status: "deactivated", deactivation_reason: "integration test" });
    const { data: events } = await admin.client
      .from("audit_events")
      .select("action, actor_id")
      .eq("entity_id", target.id)
      .eq("action", "user.deactivated");
    expect(events).toEqual([{ action: "user.deactivated", actor_id: admin.id }]);
    const { data: membership } = await admin.client.from("group_memberships").select("group_id").eq("user_id", target.id);
    expect(membership).toEqual([{ group_id: north }]);
  });
});

describe("MFA reset", () => {
  it("ends live sessions immediately and requires a new authenticator", async () => {
    const target = await onboard("lostphone", "user");
    expect((await target.client.from("profiles").select("id")).data).toHaveLength(1);

    // What resetUserMfa() does on the server.
    const { data: factors } = await service.auth.admin.mfa.listFactors({ userId: target.id });
    for (const f of factors?.factors ?? []) await service.auth.admin.mfa.deleteFactor({ id: f.id, userId: target.id });
    await service.rpc("revoke_user_sessions", { p_user_id: target.id });

    // Same JWT, next request: nothing.
    expect((await target.client.from("profiles").select("id")).data).toEqual([]);

    // Signing in again gives a password-only session with no authenticator to verify.
    const c = newClient();
    await c.auth.signInWithPassword({ email: target.email, password: PASSWORD });
    const { data: list } = await c.auth.mfa.listFactors();
    expect(list?.totp).toEqual([]);
    expect((await c.from("profiles").select("id")).data).toEqual([]);
  });
});

describe("audit trail", () => {
  it("records access-level, scope, and group changes made by an Admin", async () => {
    const { error } = await admin.client.rpc("admin_set_access", {
      p_user_id: userSouth.id,
      p_access_level: "support",
      p_scope: "groups",
      p_scope_group_ids: [south],
    });
    expect(error).toBeNull();
    const { error: memErr } = await admin.client.rpc("admin_set_memberships", { p_user_id: userSouth.id, p_group_ids: [south, north] });
    expect(memErr).toBeNull();

    const { data } = await admin.client.from("audit_events").select("action").eq("actor_id", admin.id);
    const actions = new Set(data?.map((e) => e.action));
    for (const a of ["user.access_level_changed", "user.scope_changed", "user.scope_group_added", "group.member_added"]) {
      expect(actions.has(a)).toBe(true);
    }
  });
});
