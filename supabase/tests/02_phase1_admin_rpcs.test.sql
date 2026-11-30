-- Phase 1 admin RPC tests: admin_set_access, admin_set_memberships, admin_set_group_members,
-- revoke_user_sessions. Only an active aal2 Admin may change anything.
-- All data is fake.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

create function pg_temp.make_user(
  p_id uuid, p_email text, p_level public.access_level, p_scope public.oversight_scope,
  p_scope_groups uuid[] default '{}', p_status public.employee_status default 'active'
) returns void language plpgsql as $$
begin
  insert into public.invitations (email, full_name, access_level, oversight_scope, scope_group_ids)
  values (p_email, 'Test ' || p_email, p_level, p_scope, p_scope_groups);
  insert into auth.users (id, email, aud, role) values (p_id, p_email, 'authenticated', 'authenticated');
  if p_status = 'active' then
    update public.profiles set status = 'active', activated_at = now() where id = p_id;
  elsif p_status = 'deactivated' then
    update public.profiles set status = 'deactivated', deactivated_at = now() where id = p_id;
  end if;
end $$;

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

insert into public.groups (id, name) values
  ('00000000-0000-0000-0000-0000000000a1', 'North Site'),
  ('00000000-0000-0000-0000-0000000000a2', 'South Site');

select pg_temp.make_user('00000000-0000-0000-0000-000000000001', 'admin@example.test', 'admin', null);
select pg_temp.make_user('00000000-0000-0000-0000-000000000002', 'mgr@example.test', 'manager', 'global');
select pg_temp.make_user('00000000-0000-0000-0000-000000000003', 'mgr.north@example.test', 'manager', 'groups',
  '{00000000-0000-0000-0000-0000000000a1}');
select pg_temp.make_user('00000000-0000-0000-0000-000000000004', 'sup@example.test', 'support', 'global');
select pg_temp.make_user('00000000-0000-0000-0000-000000000005', 'user@example.test', 'user', null);
select pg_temp.make_user('00000000-0000-0000-0000-000000000006', 'gone.admin@example.test', 'admin', null,
  '{}', 'deactivated');

-- ---------------------------------------------------------------------------
-- Non-admins (and admins without MFA, and deactivated admins) are refused
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-000000000002');
select throws_ok($$select public.admin_set_access('00000000-0000-0000-0000-000000000005', 'admin', null)$$,
  '42501', null, 'global manager cannot change access levels');
select throws_ok($$select public.admin_set_memberships('00000000-0000-0000-0000-000000000005',
  '{00000000-0000-0000-0000-0000000000a1}')$$, '42501', null, 'global manager cannot change memberships');
select throws_ok($$select public.admin_set_group_members('00000000-0000-0000-0000-0000000000a1',
  '{00000000-0000-0000-0000-000000000005}')$$, '42501', null, 'global manager cannot change group members');
select throws_ok($$select public.revoke_user_sessions('00000000-0000-0000-0000-000000000005')$$,
  '42501', null, 'manager cannot call revoke_user_sessions');
reset role;

select throws_ok($$select public.admin_deactivate_user('00000000-0000-0000-0000-000000000005', 'x')$$,
  '42501', null, 'global manager cannot deactivate');
select throws_ok($$select public.admin_reactivate_user('00000000-0000-0000-0000-000000000006')$$,
  '42501', null, 'global manager cannot reactivate');
select throws_ok($$select public.admin_revoke_invitation((select id from public.invitations limit 1))$$,
  '42501', null, 'global manager cannot revoke invitations');
select throws_ok($$select public.admin_extend_invitation(gen_random_uuid())$$,
  '42501', null, 'global manager cannot resend invitations');
reset role;

select pg_temp.login('00000000-0000-0000-0000-000000000003');
select throws_ok($$select public.admin_set_access('00000000-0000-0000-0000-000000000005', 'manager', 'global')$$,
  '42501', null, 'scoped manager cannot change access levels');
select throws_ok($$select public.admin_deactivate_user('00000000-0000-0000-0000-000000000005', 'x')$$,
  '42501', null, 'scoped manager cannot deactivate');
reset role;

select pg_temp.login('00000000-0000-0000-0000-000000000004');
select throws_ok($$select public.admin_set_access('00000000-0000-0000-0000-000000000004', 'admin', null)$$,
  '42501', null, 'support cannot change access levels (not even their own)');
select throws_ok($$select public.admin_set_memberships('00000000-0000-0000-0000-000000000004',
  '{00000000-0000-0000-0000-0000000000a1}')$$, '42501', null, 'support cannot change memberships');
select throws_ok($$select public.admin_deactivate_user('00000000-0000-0000-0000-000000000005', 'x')$$,
  '42501', null, 'support cannot deactivate');
reset role;

select pg_temp.login('00000000-0000-0000-0000-000000000005');
select throws_ok($$select public.admin_set_access('00000000-0000-0000-0000-000000000005', 'admin', null)$$,
  '42501', null, 'user cannot promote themselves');
select throws_ok($$select public.admin_set_group_members('00000000-0000-0000-0000-0000000000a1',
  '{00000000-0000-0000-0000-000000000005}')$$, '42501', null, 'user cannot add themselves to a group');
reset role;

select pg_temp.login('00000000-0000-0000-0000-000000000001', 'aal1');
select throws_ok($$select public.admin_set_access('00000000-0000-0000-0000-000000000005', 'manager', 'global')$$,
  '42501', null, 'admin with an aal1 session cannot change access levels');
reset role;

select pg_temp.login('00000000-0000-0000-0000-000000000006');
select throws_ok($$select public.admin_set_access('00000000-0000-0000-0000-000000000005', 'manager', 'global')$$,
  '42501', null, 'deactivated admin cannot change access levels');
reset role;

select is((select access_level::text from public.profiles where id = '00000000-0000-0000-0000-000000000005'),
  'user', 'nothing changed after refused calls');

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-000000000001');
select lives_ok($$select public.admin_set_access('00000000-0000-0000-0000-000000000005', 'support', 'groups',
  '{00000000-0000-0000-0000-0000000000a1,00000000-0000-0000-0000-0000000000a2}')$$,
  'admin can make a user group-scoped Support');
select set_eq($$select group_id from public.profile_scope_groups where profile_id = '00000000-0000-0000-0000-000000000005'$$,
  $$values ('00000000-0000-0000-0000-0000000000a1'::uuid), ('00000000-0000-0000-0000-0000000000a2'::uuid)$$,
  'oversight groups set');
select lives_ok($$select public.admin_set_access('00000000-0000-0000-0000-000000000005', 'support', 'groups',
  '{00000000-0000-0000-0000-0000000000a2}')$$, 'admin can narrow oversight groups');
select set_eq($$select group_id from public.profile_scope_groups where profile_id = '00000000-0000-0000-0000-000000000005'$$,
  $$values ('00000000-0000-0000-0000-0000000000a2'::uuid)$$, 'oversight groups narrowed');
select throws_ok($$select public.admin_set_access('00000000-0000-0000-0000-000000000005', 'manager', 'groups', '{}')$$,
  '23514', null, 'group scope needs at least one group');
select throws_ok($$select public.admin_set_access('00000000-0000-0000-0000-000000000005', 'manager', null)$$,
  '23514', null, 'manager needs a scope');
select lives_ok($$select public.admin_set_access('00000000-0000-0000-0000-000000000005', 'user', 'global')$$,
  'admin can return someone to User (scope ignored)');
select results_eq($$select access_level::text, oversight_scope::text from public.profiles
  where id = '00000000-0000-0000-0000-000000000005'$$, $$values ('user', null::text)$$, 'back to plain User');
select is((select count(*) from public.profile_scope_groups where profile_id = '00000000-0000-0000-0000-000000000005'),
  0::bigint, 'oversight groups cleared');
select throws_ok($$select public.admin_set_access('00000000-0000-0000-0000-000000000001', 'user', null)$$,
  '42501', null, 'admin cannot change their own access level');

select lives_ok($$select public.admin_set_memberships('00000000-0000-0000-0000-000000000005',
  '{00000000-0000-0000-0000-0000000000a1,00000000-0000-0000-0000-0000000000a2}')$$, 'admin can set memberships');
select lives_ok($$select public.admin_set_memberships('00000000-0000-0000-0000-000000000005',
  '{00000000-0000-0000-0000-0000000000a2}')$$, 'admin can replace memberships');
select set_eq($$select group_id from public.group_memberships where user_id = '00000000-0000-0000-0000-000000000005'$$,
  $$values ('00000000-0000-0000-0000-0000000000a2'::uuid)$$, 'memberships replaced');

select lives_ok($$select public.admin_set_group_members('00000000-0000-0000-0000-0000000000a1',
  '{00000000-0000-0000-0000-000000000002,00000000-0000-0000-0000-000000000004}')$$, 'admin can set group members');
select set_eq($$select user_id from public.group_memberships where group_id = '00000000-0000-0000-0000-0000000000a1'$$,
  $$values ('00000000-0000-0000-0000-000000000002'::uuid), ('00000000-0000-0000-0000-000000000004'::uuid)$$,
  'group members set');
select lives_ok($$select public.admin_set_group_members('00000000-0000-0000-0000-0000000000a1', '{}')$$,
  'admin can empty a group');
select is((select count(*) from public.group_memberships where group_id = '00000000-0000-0000-0000-0000000000a1'),
  0::bigint, 'group emptied');
-- Deactivate / reactivate
select throws_ok($$select public.admin_deactivate_user('00000000-0000-0000-0000-000000000005', '  ')$$,
  '23514', null, 'deactivation needs a reason');
select lives_ok($$select public.admin_deactivate_user('00000000-0000-0000-0000-000000000005', 'Left SDC')$$,
  'admin can deactivate');
select results_eq($$select status::text, deactivated_by, deactivation_reason from public.profiles
  where id = '00000000-0000-0000-0000-000000000005'$$,
  $$values ('deactivated', '00000000-0000-0000-0000-000000000001'::uuid, 'Left SDC')$$,
  'deactivation recorded with actor and reason');
select ok((select deactivated_at from public.profiles where id = '00000000-0000-0000-0000-000000000005') is not null,
  'deactivated_at stamped by the database');
select is((select count(*) from public.group_memberships where user_id = '00000000-0000-0000-0000-000000000005'),
  1::bigint, 'deactivation keeps group memberships (history intact)');
select throws_ok($$select public.admin_deactivate_user('00000000-0000-0000-0000-000000000005', 'again')$$,
  'P0002', null, 'cannot deactivate twice');
select throws_ok($$select public.admin_deactivate_user('00000000-0000-0000-0000-000000000001', 'me')$$,
  '42501', null, 'admin cannot deactivate themselves');
select is(public.admin_reactivate_user('00000000-0000-0000-0000-000000000005'), 'active'::public.employee_status,
  'admin can reactivate an onboarded employee');
select is((select deactivated_at from public.profiles where id = '00000000-0000-0000-0000-000000000005'), null,
  'reactivation clears deactivation fields');
select ok(exists(select 1 from public.audit_events where action = 'user.deactivated'
  and entity_id = '00000000-0000-0000-0000-000000000005' and details->>'reason' = 'Left SDC'), 'audit: deactivated');
select ok(exists(select 1 from public.audit_events where action = 'user.reactivated'
  and entity_id = '00000000-0000-0000-0000-000000000005'), 'audit: reactivated');

-- Invitations
insert into public.invitations (id, email, full_name, invited_by)
values ('00000000-0000-0000-0000-0000000000e1', 'pending@example.test', 'Pen Ding', '00000000-0000-0000-0000-000000000001');
select lives_ok($$select public.admin_extend_invitation('00000000-0000-0000-0000-0000000000e1')$$,
  'admin can extend an invitation');
select ok(exists(select 1 from public.audit_events where action = 'user.invite_resent'
  and entity_id = '00000000-0000-0000-0000-0000000000e1'), 'audit: invite_resent');
select lives_ok($$select public.admin_revoke_invitation('00000000-0000-0000-0000-0000000000e1')$$,
  'admin can revoke an invitation');
select throws_ok($$select public.admin_revoke_invitation('00000000-0000-0000-0000-0000000000e1')$$,
  'P0002', null, 'cannot revoke twice');
select throws_ok($$select public.admin_extend_invitation('00000000-0000-0000-0000-0000000000e1')$$,
  'P0002', null, 'cannot resend a revoked invitation');

select throws_ok($$select public.revoke_user_sessions('00000000-0000-0000-0000-000000000005')$$,
  '42501', null, 'even an admin session cannot call revoke_user_sessions directly (service role only)');

select ok((select count(*) from public.audit_events where action = 'user.access_level_changed'
  and entity_id = '00000000-0000-0000-0000-000000000005') >= 2, 'access changes audited');
select ok(exists(select 1 from public.audit_events where action = 'group.member_removed'
  and entity_id = '00000000-0000-0000-0000-0000000000a1'
  and actor_id = '00000000-0000-0000-0000-000000000001'), 'membership removals audited with the admin as actor');
reset role;

-- Service role may end sessions
set local role service_role;
select lives_ok($$select public.revoke_user_sessions('00000000-0000-0000-0000-000000000005')$$,
  'service role can revoke a user''s sessions');
reset role;

select * from finish();
rollback;
