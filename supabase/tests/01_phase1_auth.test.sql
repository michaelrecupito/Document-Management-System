-- Phase 1 auth integration tests: invite-only account creation, onboarding (aal2 required),
-- revoked/expired invitations, the bootstrap function, and invitation immutability.
-- All data is fake.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select no_plan();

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

-- ---------------------------------------------------------------------------
-- Sign-up without an invitation is impossible
-- ---------------------------------------------------------------------------
select throws_ok($$insert into auth.users (id, email, aud, role)
  values ('00000000-0000-0000-0000-0000000000f1', 'stranger@example.test', 'authenticated', 'authenticated')$$,
  '42501', 'sign-up is invite only', 'an uninvited email cannot become a user');

-- ---------------------------------------------------------------------------
-- Bootstrap: only the service role, and only while no Admin exists
-- ---------------------------------------------------------------------------
set local role authenticated;
select throws_ok($$select public.bootstrap_admin_invitation('boss@example.test', 'Bea Boss')$$, '42501', null,
  'authenticated cannot call bootstrap_admin_invitation');
reset role;
set local role anon;
select throws_ok($$select public.bootstrap_admin_invitation('boss@example.test', 'Bea Boss')$$, '42501', null,
  'anon cannot call bootstrap_admin_invitation');
reset role;

set local role service_role;
select lives_ok($$select public.bootstrap_admin_invitation('boss@example.test', 'Bea Boss')$$,
  'service role can create the first admin invitation');
reset role;

insert into auth.users (id, email, aud, role)
values ('00000000-0000-0000-0000-0000000000b1', 'boss@example.test', 'authenticated', 'authenticated');

select results_eq($$select access_level::text, status::text from public.profiles
  where id = '00000000-0000-0000-0000-0000000000b1'$$,
  $$values ('admin', 'invited')$$, 'bootstrap invitation creates an invited admin profile');

set local role service_role;
select throws_ok($$select public.bootstrap_admin_invitation('boss2@example.test', 'Second Boss')$$, '42501', null,
  'bootstrap refuses once an admin exists');
reset role;

-- ---------------------------------------------------------------------------
-- Onboarding: aal2 required; flips invited -> active and accepts the invitation
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000b1', 'aal1');
select throws_ok($$select public.complete_onboarding()$$, '42501', 'MFA verification required',
  'onboarding requires an aal2 session');
reset role;

select pg_temp.login('00000000-0000-0000-0000-0000000000b1', 'aal2');
select is(public.complete_onboarding(), 'active'::public.employee_status, 'onboarding at aal2 activates the profile');
select is(public.is_admin(), true, 'the bootstrapped admin is now an active admin');
select is(public.complete_onboarding(), 'active'::public.employee_status, 'onboarding is idempotent');
reset role;
select pg_temp.logout();

select isnt((select accepted_at from public.invitations where email = 'boss@example.test'), null,
  'invitation marked accepted');
select isnt((select activated_at from public.profiles where id = '00000000-0000-0000-0000-0000000000b1'), null,
  'profile activated_at set');
select ok(exists(select 1 from public.audit_events where action = 'user.activated'
  and entity_id = '00000000-0000-0000-0000-0000000000b1'), 'audit: user.activated');

-- ---------------------------------------------------------------------------
-- Admin invites an employee into groups, with group-scoped oversight
-- ---------------------------------------------------------------------------
insert into public.groups (id, name) values
  ('00000000-0000-0000-0000-0000000000a1', 'North Site'),
  ('00000000-0000-0000-0000-0000000000a2', 'South Site');

select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select lives_ok($$insert into public.invitations
  (email, full_name, access_level, oversight_scope, group_ids, scope_group_ids, invited_by)
  values ('lead@example.test', 'Lee Lead', 'support', 'groups',
          '{00000000-0000-0000-0000-0000000000a2}', '{00000000-0000-0000-0000-0000000000a1}',
          '00000000-0000-0000-0000-0000000000b1')$$, 'admin can create an invitation');
select throws_ok($$insert into public.invitations (email, full_name, invited_by)
  values ('lead@example.test', 'Lee Again', '00000000-0000-0000-0000-0000000000b1')$$, '23505', null,
  'only one open invitation per email');
select throws_ok($$insert into public.invitations (email, full_name, invited_by)
  values ('other@example.test', 'Spoofed', '00000000-0000-0000-0000-0000000000f1')$$, '42501', null,
  'invited_by must be the signed-in admin');
select throws_ok($$update public.invitations set access_level = 'admin' where email = 'lead@example.test'$$,
  '23514', null, 'invitation details are immutable');
reset role;
select pg_temp.logout();

select ok(exists(select 1 from public.audit_events where action = 'user.invited'
  and details->>'email' = 'lead@example.test' and actor_id = '00000000-0000-0000-0000-0000000000b1'),
  'audit: user.invited');

-- The email address is matched case-insensitively.
insert into auth.users (id, email, aud, role)
values ('00000000-0000-0000-0000-0000000000c1', 'Lead@Example.test', 'authenticated', 'authenticated');

select results_eq($$select access_level::text, oversight_scope::text, status::text from public.profiles
  where id = '00000000-0000-0000-0000-0000000000c1'$$,
  $$values ('support', 'groups', 'invited')$$, 'invited profile gets the invited level and scope');
select results_eq($$select group_id from public.group_memberships where user_id = '00000000-0000-0000-0000-0000000000c1'$$,
  $$values ('00000000-0000-0000-0000-0000000000a2'::uuid)$$, 'group memberships created from the invitation');
select results_eq($$select group_id from public.profile_scope_groups where profile_id = '00000000-0000-0000-0000-0000000000c1'$$,
  $$values ('00000000-0000-0000-0000-0000000000a1'::uuid)$$, 'oversight groups created from the invitation');
select is((select auth_user_id from public.invitations where email = 'lead@example.test'),
  '00000000-0000-0000-0000-0000000000c1'::uuid, 'invitation linked to the new auth user');
select ok(exists(select 1 from public.audit_events where action = 'group.member_added'
  and details->>'user_id' = '00000000-0000-0000-0000-0000000000c1'
  and actor_id = '00000000-0000-0000-0000-0000000000b1'), 'audit: membership attributed to the inviting admin');

-- Revoked after the account was created: onboarding is refused.
update public.invitations set revoked_at = now(), revoked_by = '00000000-0000-0000-0000-0000000000b1'
where email = 'lead@example.test';
select ok(exists(select 1 from public.audit_events where action = 'user.invite_revoked'), 'audit: user.invite_revoked');
select throws_ok($$update public.invitations set revoked_at = null where email = 'lead@example.test'$$, '23514', null,
  'a revoked invitation cannot be reopened');

select pg_temp.login('00000000-0000-0000-0000-0000000000c1', 'aal2');
select throws_ok($$select public.complete_onboarding()$$, '42501', 'this invitation was revoked or has expired',
  'onboarding refused after the invitation is revoked');
select is((select count(*) from public.profiles), 0::bigint, 'revoked invitee still sees nothing');
reset role;
select pg_temp.logout();

-- ---------------------------------------------------------------------------
-- Revoked or expired invitations cannot create accounts
-- ---------------------------------------------------------------------------
insert into public.invitations (email, full_name, invited_by, revoked_at)
values ('revoked@example.test', 'Rev Oked', '00000000-0000-0000-0000-0000000000b1', now());
select throws_ok($$insert into auth.users (id, email, aud, role)
  values ('00000000-0000-0000-0000-0000000000d1', 'revoked@example.test', 'authenticated', 'authenticated')$$,
  '42501', 'sign-up is invite only', 'a revoked invitation cannot create an account');

insert into public.invitations (email, full_name, invited_by, invited_at, expires_at)
values ('late@example.test', 'Lat E', '00000000-0000-0000-0000-0000000000b1',
        now() - interval '8 days', now() - interval '1 day');
select throws_ok($$insert into auth.users (id, email, aud, role)
  values ('00000000-0000-0000-0000-0000000000d2', 'late@example.test', 'authenticated', 'authenticated')$$,
  '42501', 'sign-up is invite only', 'an expired invitation cannot create an account');

-- auth.users rows are never deleted while a profile references them.
select throws_ok($$delete from auth.users where id = '00000000-0000-0000-0000-0000000000c1'$$, '23503', null,
  'auth user with a profile cannot be deleted');

select * from finish();
rollback;
