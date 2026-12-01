-- Phase 1 RLS tests: profiles, groups, memberships, scope groups, invitations, audit_events.
-- Sessions covered: anon, aal1, deactivated, invited (not yet onboarded), User, Global and
-- Group-scoped Manager, Global and Group-scoped Support, Admin.
-- All data is fake.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres)
-- ---------------------------------------------------------------------------
-- Helpers live in a throwaway schema (the whole file runs in one rolled-back transaction).
create schema tests;
grant usage on schema tests to anon, authenticated, service_role;

-- Runs an UPDATE/DELETE as the current role and returns how many rows it touched.
create function tests.rows_affected(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function tests.rows_affected(text) to anon, authenticated, service_role;

create function pg_temp.make_user(
  p_id uuid, p_email text, p_name text, p_level public.access_level,
  p_scope public.oversight_scope, p_groups uuid[], p_scope_groups uuid[],
  p_status public.employee_status default 'active'
) returns void language plpgsql as $$
begin
  insert into public.invitations (email, full_name, access_level, oversight_scope, group_ids, scope_group_ids)
  values (p_email, p_name, p_level, p_scope, p_groups, p_scope_groups);
  insert into auth.users (id, email, aud, role) values (p_id, p_email, 'authenticated', 'authenticated');
  if p_status = 'active' then
    update public.profiles set status = 'active', activated_at = now() where id = p_id;
  elsif p_status = 'deactivated' then
    update public.profiles set status = 'deactivated', deactivated_at = now(),
      deactivation_reason = 'test' where id = p_id;
  end if;
end $$;

-- Switch to an authenticated session for a fixture user. p_aal = 'aal1' simulates
-- a password-only session that has not completed MFA.
create function pg_temp.login(p_id uuid, p_aal text default 'aal2') returns void language plpgsql as $$
declare v_session uuid := gen_random_uuid();
begin
  -- A real auth session row, like GoTrue creates at sign-in; the JWT points at it.
  insert into auth.sessions (id, user_id, aal, created_at)
  values (v_session, p_id, p_aal::auth.aal_level, now());
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_id, 'role', 'authenticated', 'aal', p_aal, 'session_id', v_session)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
end $$;

insert into public.groups (id, name) values
  ('00000000-0000-0000-0000-0000000000a1', 'North Site'),
  ('00000000-0000-0000-0000-0000000000a2', 'South Site');

select pg_temp.make_user('00000000-0000-0000-0000-000000000001', 'admin@example.test', 'Ada Admin',
  'admin', null, '{}', '{}');
select pg_temp.make_user('00000000-0000-0000-0000-000000000002', 'mgr.global@example.test', 'Gale Global',
  'manager', 'global', '{}', '{}');
select pg_temp.make_user('00000000-0000-0000-0000-000000000003', 'mgr.north@example.test', 'Nora North',
  'manager', 'groups', '{}', '{00000000-0000-0000-0000-0000000000a1}');
select pg_temp.make_user('00000000-0000-0000-0000-000000000004', 'sup.global@example.test', 'Sam Support',
  'support', 'global', '{}', '{}');
select pg_temp.make_user('00000000-0000-0000-0000-000000000005', 'sup.north@example.test', 'Nia Support',
  'support', 'groups', '{}', '{00000000-0000-0000-0000-0000000000a1}');
select pg_temp.make_user('00000000-0000-0000-0000-000000000006', 'user.north@example.test', 'Uma North',
  'user', null, '{00000000-0000-0000-0000-0000000000a1}', '{}');
select pg_temp.make_user('00000000-0000-0000-0000-000000000007', 'user.south@example.test', 'Ulf South',
  'user', null, '{00000000-0000-0000-0000-0000000000a2}', '{}');
select pg_temp.make_user('00000000-0000-0000-0000-000000000008', 'gone@example.test', 'Dee Deactivated',
  'user', null, '{00000000-0000-0000-0000-0000000000a1}', '{}', 'deactivated');
select pg_temp.make_user('00000000-0000-0000-0000-000000000009', 'new@example.test', 'Ian Invited',
  'user', null, '{00000000-0000-0000-0000-0000000000a1}', '{}', 'invited');
select pg_temp.make_user('00000000-0000-0000-0000-000000000010', 'mgr.gone@example.test', 'Max Deactivated',
  'manager', 'global', '{}', '{}', 'deactivated');

select is((select count(*) from public.profiles), 10::bigint, 'fixture: 10 profiles created by the auth trigger');

-- ---------------------------------------------------------------------------
-- anon: no privileges at all
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok('select * from public.profiles', '42501', null, 'anon cannot read profiles');
select throws_ok('select * from public.groups', '42501', null, 'anon cannot read groups');
select throws_ok('select * from public.audit_events', '42501', null, 'anon cannot read audit_events');
reset role;

-- ---------------------------------------------------------------------------
-- aal1 (password only, MFA not completed): nothing, even for an Admin
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-000000000006', 'aal1');
select is((select count(*) from public.profiles), 0::bigint, 'aal1 user: no profiles');
select is((select count(*) from public.groups), 0::bigint, 'aal1 user: no groups');
select is((select count(*) from public.group_memberships), 0::bigint, 'aal1 user: no memberships');
reset role;

select pg_temp.login('00000000-0000-0000-0000-000000000001', 'aal1');
select is((select count(*) from public.profiles), 0::bigint, 'aal1 admin: no profiles');
select is((select count(*) from public.invitations), 0::bigint, 'aal1 admin: no invitations');
select is((select count(*) from public.audit_events), 0::bigint, 'aal1 admin: no audit events');
select throws_ok($$insert into public.groups (name) values ('aal1 group')$$, '42501', null,
  'aal1 admin cannot create a group');
reset role;

-- ---------------------------------------------------------------------------
-- Deactivated users with a still-valid aal2 JWT: nothing
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-000000000008');
select is((select count(*) from public.profiles), 0::bigint, 'deactivated user: no profiles');
select is((select count(*) from public.groups), 0::bigint, 'deactivated user: no groups');
select is((select count(*) from public.group_memberships), 0::bigint, 'deactivated user: no memberships');
select is((select count(*) from public.profile_scope_groups), 0::bigint, 'deactivated user: no scope groups');
reset role;

select pg_temp.login('00000000-0000-0000-0000-000000000010');
select is((select count(*) from public.profiles), 0::bigint, 'deactivated manager: no profiles');
select is(public.can_view_reports(), false, 'deactivated manager: cannot view reports');
select is(tests.rows_affected($q$update public.profiles set job_title = 'x'$q$),
  0::bigint, 'deactivated manager: cannot update profiles');
reset role;

-- Invited but not onboarded: nothing
select pg_temp.login('00000000-0000-0000-0000-000000000009');
select is((select count(*) from public.profiles), 0::bigint, 'invited (not onboarded): no profiles');
select is((select count(*) from public.groups), 0::bigint, 'invited (not onboarded): no groups');
reset role;

-- ---------------------------------------------------------------------------
-- User
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-000000000006');
select results_eq('select id from public.profiles',
  $$values ('00000000-0000-0000-0000-000000000006'::uuid)$$, 'user sees only their own profile');
select is((select count(*) from public.profiles where id = '00000000-0000-0000-0000-000000000007'),
  0::bigint, 'user cannot read another employee''s profile');
select results_eq('select user_id from public.group_memberships',
  $$values ('00000000-0000-0000-0000-000000000006'::uuid)$$, 'user sees only their own memberships');
select is((select count(*) from public.groups), 2::bigint, 'user can read group names');
select is((select count(*) from public.invitations), 0::bigint, 'user: no invitations');
select is((select count(*) from public.audit_events), 0::bigint, 'user: no audit events');
select is((select count(*) from public.profile_scope_groups), 0::bigint, 'user: no scope groups');
select is(tests.rows_affected($q$update public.profiles set full_name = 'Hacked'
                      where id = '00000000-0000-0000-0000-000000000007'$q$),
  0::bigint, 'user cannot update another profile');
select is(tests.rows_affected($q$update public.profiles set access_level = 'admin'
                      where id = '00000000-0000-0000-0000-000000000006'$q$),
  0::bigint, 'user cannot promote themselves');
select throws_ok($$insert into public.groups (name) values ('User group')$$, '42501', null,
  'user cannot create a group');
select throws_ok($$insert into public.group_memberships (group_id, user_id)
  values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000006')$$, '42501', null,
  'user cannot join a group');
select is(tests.rows_affected($q$delete from public.group_memberships$q$),
  0::bigint, 'user cannot leave a group');
select throws_ok($$insert into public.invitations (email, full_name, invited_by)
  values ('x@example.test', 'X', '00000000-0000-0000-0000-000000000006')$$, '42501', null,
  'user cannot invite');
select throws_ok($$insert into public.audit_events (action, entity_type) values ('forged', 'x')$$,
  '42501', null, 'user cannot write audit events');
select is(public.can_view_reports(), false, 'user cannot view reports');
select is(public.can_oversee('00000000-0000-0000-0000-000000000007'), false, 'user cannot oversee others');
reset role;

-- ---------------------------------------------------------------------------
-- Ended sessions (deactivation, MFA reset): a still-valid aal2 JWT gets nothing
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-000000000006');
reset role;
delete from auth.sessions where user_id = '00000000-0000-0000-0000-000000000006';
set local role authenticated;
select is((select count(*) from public.profiles), 0::bigint, 'revoked session: no profiles despite a valid JWT');
select is((select count(*) from public.groups), 0::bigint, 'revoked session: no groups');
reset role;

-- A forged-looking JWT without a session id gets nothing either.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*) from public.profiles), 0::bigint, 'JWT without session_id: no profiles');
reset role;

-- ---------------------------------------------------------------------------
-- Global Manager: sees everyone, changes no one
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-000000000002');
select is((select count(*) from public.profiles), 10::bigint, 'global manager sees every profile');
select is((select count(*) from public.group_memberships), 4::bigint, 'global manager sees every membership');
select is(public.can_manage_content(), true, 'manager can manage content');
select is(public.is_admin(), false, 'manager is not admin');
select is(tests.rows_affected($q$update public.profiles set job_title = 'x'$q$),
  0::bigint, 'manager cannot update any profile');
select is(tests.rows_affected($q$update public.profiles set status = 'deactivated', deactivated_at = now()
                      where id = '00000000-0000-0000-0000-000000000006'$q$),
  0::bigint, 'manager cannot deactivate a user');
select throws_ok($$insert into public.invitations (email, full_name, invited_by)
  values ('x@example.test', 'X', '00000000-0000-0000-0000-000000000002')$$, '42501', null,
  'manager cannot invite');
select throws_ok($$insert into public.groups (name) values ('Mgr group')$$, '42501', null,
  'manager cannot create a group');
select throws_ok($$insert into public.group_memberships (group_id, user_id)
  values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000006')$$, '42501', null,
  'manager cannot add group members');
select is(tests.rows_affected($q$delete from public.group_memberships$q$),
  0::bigint, 'manager cannot remove group members');
select throws_ok($$insert into public.profile_scope_groups (profile_id, group_id)
  values ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a2')$$, '42501', null,
  'manager cannot change oversight scope');
select is((select count(*) from public.invitations), 0::bigint, 'manager: no invitations');
select is((select count(*) from public.audit_events), 0::bigint, 'manager: no audit events');
select is(tests.rows_affected($q$update public.groups set name = 'Renamed'$q$),
  0::bigint, 'manager cannot rename groups');
reset role;

-- ---------------------------------------------------------------------------
-- Group-scoped Manager (North Site)
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-000000000003');
select set_eq('select id from public.profiles',
  $$values ('00000000-0000-0000-0000-000000000003'::uuid), ('00000000-0000-0000-0000-000000000006'::uuid),
           ('00000000-0000-0000-0000-000000000008'::uuid), ('00000000-0000-0000-0000-000000000009'::uuid)$$,
  'scoped manager sees self plus North Site members only');
select is((select count(*) from public.profiles where id = '00000000-0000-0000-0000-000000000007'),
  0::bigint, 'scoped manager cannot see a South Site employee');
select is(public.can_oversee('00000000-0000-0000-0000-000000000007'), false,
  'scoped manager cannot oversee a South Site employee');
select is(public.can_oversee('00000000-0000-0000-0000-000000000006'), true,
  'scoped manager can oversee a North Site employee');
select is((select count(*) from public.group_memberships
           where group_id = '00000000-0000-0000-0000-0000000000a2'), 0::bigint,
  'scoped manager cannot see South Site memberships');
select is(public.can_manage_content(), true, 'scoped manager can still manage any content');
select is(tests.rows_affected($q$update public.profiles set job_title = 'x'
                      where id = '00000000-0000-0000-0000-000000000006'$q$),
  0::bigint, 'scoped manager cannot update an in-scope profile');
select results_eq('select group_id from public.profile_scope_groups',
  $$values ('00000000-0000-0000-0000-0000000000a1'::uuid)$$, 'scoped manager sees own scope groups');
reset role;

-- ---------------------------------------------------------------------------
-- Global Support: sees everyone, writes nothing
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-000000000004');
select is((select count(*) from public.profiles), 10::bigint, 'global support sees every profile');
select is(public.can_view_reports(), true, 'support can view reports');
select is(public.can_manage_content(), false, 'support cannot manage content');
select is(tests.rows_affected($q$update public.profiles set job_title = 'x'$q$),
  0::bigint, 'support cannot update profiles');
select throws_ok($$insert into public.groups (name) values ('Support group')$$, '42501', null,
  'support cannot create a group');
select throws_ok($$insert into public.invitations (email, full_name, invited_by)
  values ('x@example.test', 'X', '00000000-0000-0000-0000-000000000004')$$, '42501', null,
  'support cannot invite');
select throws_ok($$insert into public.group_memberships (group_id, user_id)
  values ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000006')$$, '42501', null,
  'support cannot add group members');
select is(tests.rows_affected($q$delete from public.group_memberships$q$),
  0::bigint, 'support cannot remove group members');
select is(tests.rows_affected($q$update public.groups set name = 'Renamed'$q$),
  0::bigint, 'support cannot rename groups');
select is((select count(*) from public.audit_events), 0::bigint, 'support: no audit events');
reset role;

-- ---------------------------------------------------------------------------
-- Group-scoped Support (North Site)
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-000000000005');
select is((select count(*) from public.profiles where id = '00000000-0000-0000-0000-000000000006'),
  1::bigint, 'scoped support sees a North Site employee');
select is((select count(*) from public.profiles where id = '00000000-0000-0000-0000-000000000007'),
  0::bigint, 'scoped support cannot see a South Site employee');
select is((select count(*) from public.profiles), 4::bigint, 'scoped support sees self plus North Site only');
reset role;

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-000000000001');
select is((select count(*) from public.profiles), 10::bigint, 'admin sees every profile');
select is((select count(*) from public.invitations), 10::bigint, 'admin sees every invitation');
select lives_ok($$insert into public.groups (id, name)
  values ('00000000-0000-0000-0000-0000000000a3', 'Night Shift')$$, 'admin can create a group');
select is((select created_by from public.groups where id = '00000000-0000-0000-0000-0000000000a3'),
  '00000000-0000-0000-0000-000000000001'::uuid, 'group created_by defaults to the admin');
select lives_ok($$insert into public.group_memberships (group_id, user_id, added_by)
  values ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000007',
          '00000000-0000-0000-0000-000000000001')$$, 'admin can add a group member');
select lives_ok($$delete from public.group_memberships
  where group_id = '00000000-0000-0000-0000-0000000000a3' and user_id = '00000000-0000-0000-0000-000000000007'$$,
  'admin can remove a group member');
select lives_ok($$update public.profiles set access_level = 'manager', oversight_scope = 'groups'
  where id = '00000000-0000-0000-0000-000000000007'$$, 'admin can promote a user to scoped manager');
select lives_ok($$insert into public.profile_scope_groups (profile_id, group_id)
  values ('00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-0000000000a2')$$,
  'admin can set oversight groups');
select throws_ok($$insert into public.profile_scope_groups (profile_id, group_id)
  values ('00000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-0000000000a2')$$, '23514', null,
  'oversight groups are rejected for a non-scoped user');
select lives_ok($$update public.profiles set oversight_scope = 'global'
  where id = '00000000-0000-0000-0000-000000000007'$$, 'admin can switch a manager to global scope');
select is((select count(*) from public.profile_scope_groups where profile_id = '00000000-0000-0000-0000-000000000007'),
  0::bigint, 'leaving group scope clears oversight groups');
select throws_ok($$update public.profiles set access_level = 'manager'
  where id = '00000000-0000-0000-0000-000000000006'$$, '23514', null,
  'a manager must have a scope (check constraint)');
select lives_ok($$update public.profiles set status = 'deactivated', deactivated_at = now(),
  deactivated_by = '00000000-0000-0000-0000-000000000001', deactivation_reason = 'left company'
  where id = '00000000-0000-0000-0000-000000000006'$$, 'admin can deactivate a user');
select lives_ok($$update public.profiles set status = 'active', deactivated_at = null, deactivated_by = null,
  deactivation_reason = null where id = '00000000-0000-0000-0000-000000000006'$$, 'admin can reactivate a user');
select throws_ok($$update public.profiles set access_level = 'user'
  where id = '00000000-0000-0000-0000-000000000001'$$, '42501', null, 'admin cannot change their own access level');
select throws_ok($$update public.profiles set status = 'deactivated', deactivated_at = now()
  where id = '00000000-0000-0000-0000-000000000001'$$, '42501', null, 'admin cannot deactivate themselves');
select throws_ok($$delete from public.profiles where id = '00000000-0000-0000-0000-000000000007'$$, '42501', null,
  'profiles can never be deleted, even by an admin');
select throws_ok($$delete from public.groups where id = '00000000-0000-0000-0000-0000000000a3'$$, '42501', null,
  'groups can never be deleted (deactivate instead)');
select lives_ok($$update public.groups set is_active = false where id = '00000000-0000-0000-0000-0000000000a3'$$,
  'admin can deactivate a group');

-- Audit trail: every change above was recorded with the admin as actor.
select ok(exists(select 1 from public.audit_events where action = 'group.created'
  and entity_id = '00000000-0000-0000-0000-0000000000a3' and actor_id = '00000000-0000-0000-0000-000000000001'),
  'audit: group.created');
select ok(exists(select 1 from public.audit_events where action = 'group.member_added'
  and details->>'user_id' = '00000000-0000-0000-0000-000000000007'), 'audit: group.member_added');
select ok(exists(select 1 from public.audit_events where action = 'group.member_removed'
  and details->>'user_id' = '00000000-0000-0000-0000-000000000007'), 'audit: group.member_removed');
select ok(exists(select 1 from public.audit_events where action = 'user.access_level_changed'
  and entity_id = '00000000-0000-0000-0000-000000000007' and details->>'to' = 'manager'
  and actor_id = '00000000-0000-0000-0000-000000000001'), 'audit: user.access_level_changed');
select ok(exists(select 1 from public.audit_events where action = 'user.scope_changed'
  and entity_id = '00000000-0000-0000-0000-000000000007' and details->>'to' = 'global'), 'audit: user.scope_changed');
select ok(exists(select 1 from public.audit_events where action = 'user.scope_group_added'
  and entity_id = '00000000-0000-0000-0000-000000000007'), 'audit: user.scope_group_added');
select ok(exists(select 1 from public.audit_events where action = 'user.scope_group_removed'
  and entity_id = '00000000-0000-0000-0000-000000000007'), 'audit: user.scope_group_removed');
select ok(exists(select 1 from public.audit_events where action = 'user.deactivated'
  and entity_id = '00000000-0000-0000-0000-000000000006' and details->>'reason' = 'left company'),
  'audit: user.deactivated with reason');
select ok(exists(select 1 from public.audit_events where action = 'user.reactivated'
  and entity_id = '00000000-0000-0000-0000-000000000006'), 'audit: user.reactivated');
select ok(exists(select 1 from public.audit_events where action = 'group.updated'
  and entity_id = '00000000-0000-0000-0000-0000000000a3'), 'audit: group.updated');

-- Audit events are append-only, even for an Admin.
select throws_ok($$update public.audit_events set action = 'tampered'$$, '42501', null,
  'admin cannot update audit events');
select throws_ok($$delete from public.audit_events$$, '42501', null, 'admin cannot delete audit events');
reset role;

-- ---------------------------------------------------------------------------
-- Append-only and last-admin guards hold even for privileged roles
-- ---------------------------------------------------------------------------
select pg_temp.logout();
select throws_ok($$update public.audit_events set action = 'tampered'$$, '42501', 'audit_events is append-only',
  'table owner cannot update audit events (trigger)');
select throws_ok($$delete from public.audit_events$$, '42501', 'audit_events is append-only',
  'table owner cannot delete audit events (trigger)');
select throws_ok($$truncate public.audit_events$$, '42501', null, 'table owner cannot truncate audit events');

set local role service_role;
select throws_ok($$update public.audit_events set action = 'tampered'$$, '42501', null,
  'service role cannot update audit events');
select throws_ok($$delete from public.audit_events$$, '42501', null, 'service role cannot delete audit events');
reset role;

select throws_ok($$update public.profiles set access_level = 'user'
  where id = '00000000-0000-0000-0000-000000000001'$$, '23514', 'at least one active Admin is required',
  'the last active admin cannot be demoted');

select * from finish();
rollback;
