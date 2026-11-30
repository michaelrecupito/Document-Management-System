-- Phase 1: organization, people, invitations, audit trail.
-- See plan.md "Phase 1" and "Full Database Schema".
--
-- Rules followed here (CLAUDE.md):
--   * every table: ENABLE + FORCE row level security, deny by default
--   * every policy for signed-in users requires public.is_active() (active profile + aal2 session)
--   * helpers are security definer, stable, search_path = ''
--   * nothing here is ever hard-deleted except membership/scope link rows (logged to audit_events)

create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.access_level as enum ('admin', 'manager', 'support', 'user');
create type public.oversight_scope as enum ('global', 'groups');
create type public.employee_status as enum ('invited', 'active', 'deactivated');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Admin-configurable groups (site, shift, team, department, ...)
create table public.groups (
  id           uuid primary key default gen_random_uuid(),
  name         text not null unique check (length(btrim(name)) between 1 and 120),
  description  text check (description is null or length(description) <= 1000),
  is_active    boolean not null default true,
  created_by   uuid default auth.uid(),                -- FK to profiles added below
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.groups enable row level security;
alter table public.groups force row level security;

create table public.profiles (
  id                   uuid primary key references auth.users(id) on delete restrict,
  employee_number      text unique,
  full_name            text not null check (length(btrim(full_name)) between 1 and 200),
  email                extensions.citext not null unique,
  access_level         public.access_level not null default 'user',
  oversight_scope      public.oversight_scope,        -- required for manager/support, null otherwise
  status               public.employee_status not null default 'invited',
  job_title            text,
  hired_on             date,
  activated_at         timestamptz,
  deactivated_at       timestamptz,
  deactivated_by       uuid references public.profiles(id),
  deactivation_reason  text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint scope_matches_level check (
    (access_level in ('manager', 'support')) = (oversight_scope is not null)
  ),
  constraint deactivation_fields check (
    (status = 'deactivated') = (deactivated_at is not null)
  )
);
alter table public.profiles enable row level security;
alter table public.profiles force row level security;

alter table public.groups
  add constraint groups_created_by_fk foreign key (created_by) references public.profiles(id);

-- Which groups an employee belongs to (many-to-many)
create table public.group_memberships (
  group_id    uuid not null references public.groups(id),
  user_id     uuid not null references public.profiles(id),
  added_by    uuid references public.profiles(id),
  added_at    timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_memberships_user_id_idx on public.group_memberships (user_id);
alter table public.group_memberships enable row level security;
alter table public.group_memberships force row level security;

-- Which groups a Group-scoped Manager/Support person oversees
create table public.profile_scope_groups (
  profile_id  uuid not null references public.profiles(id),
  group_id    uuid not null references public.groups(id),
  added_by    uuid references public.profiles(id),
  added_at    timestamptz not null default now(),
  primary key (profile_id, group_id)
);
create index profile_scope_groups_group_id_idx on public.profile_scope_groups (group_id);
alter table public.profile_scope_groups enable row level security;
alter table public.profile_scope_groups force row level security;

create table public.invitations (
  id               uuid primary key default gen_random_uuid(),
  email            extensions.citext not null,
  full_name        text not null check (length(btrim(full_name)) between 1 and 200),
  access_level     public.access_level not null default 'user',
  oversight_scope  public.oversight_scope,
  group_ids        uuid[] not null default '{}',       -- memberships to create on accept
  scope_group_ids  uuid[] not null default '{}',       -- oversight groups if scope = 'groups'
  employee_number  text,
  job_title        text,
  -- Null only for the bootstrap invitation of the very first Admin (see bootstrap_admin_invitation()).
  invited_by       uuid references public.profiles(id),
  invited_at       timestamptz not null default now(),
  expires_at       timestamptz not null default now() + interval '7 days',
  send_count       int not null default 1,                -- bumped on every resend
  last_sent_at     timestamptz not null default now(),
  accepted_at      timestamptz,
  revoked_at       timestamptz,
  revoked_by       uuid references public.profiles(id),
  auth_user_id     uuid references auth.users(id),
  constraint invitation_scope_matches_level check (
    (access_level in ('manager', 'support')) = (oversight_scope is not null)
  ),
  constraint invitation_scope_groups check (
    oversight_scope = 'groups' or cardinality(scope_group_ids) = 0
  )
);
create unique index invitations_one_open_per_email
  on public.invitations (email) where accepted_at is null and revoked_at is null;
create index invitations_auth_user_id_idx on public.invitations (auth_user_id);
alter table public.invitations enable row level security;
alter table public.invitations force row level security;

-- Append-only, general-purpose audit trail
create table public.audit_events (
  id           bigint generated always as identity primary key,
  occurred_at  timestamptz not null default now(),
  actor_id     uuid references public.profiles(id),
  action       text not null,
  entity_type  text not null,
  entity_id    text,
  ip_address   inet,
  user_agent   text,
  details      jsonb not null default '{}'::jsonb,
  prev_hash    bytea,                                  -- optional hash chain [TBD]
  row_hash     bytea
);
create index audit_events_entity_idx on public.audit_events (entity_type, entity_id);
create index audit_events_actor_idx on public.audit_events (actor_id, occurred_at desc);
create index audit_events_occurred_at_idx on public.audit_events (occurred_at desc);
alter table public.audit_events enable row level security;
alter table public.audit_events force row level security;

-- ---------------------------------------------------------------------------
-- RLS helper functions
-- ---------------------------------------------------------------------------

-- The request carries an MFA-verified (aal2) JWT whose session still exists. Checking
-- auth.sessions (not just the JWT) means ending a session (deactivation, MFA reset) cuts
-- off access on the next request instead of when the access token expires.
create function public.has_live_mfa_session() returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
     and exists (select 1 from auth.sessions s
                 where s.id = nullif((select auth.jwt()) ->> 'session_id', '')::uuid
                   and s.user_id = (select auth.uid())
                   and (s.not_after is null or s.not_after > now()))
$$;

-- Active employee with a live MFA-verified session. Every policy calls this.
create function public.is_active() returns boolean
  language sql stable security definer set search_path = '' as $$
  select public.has_live_mfa_session()
     and exists (select 1 from public.profiles
                 where id = (select auth.uid()) and status = 'active')
$$;

create function public.my_access_level() returns public.access_level
  language sql stable security definer set search_path = '' as $$
  select access_level from public.profiles
  where id = (select auth.uid()) and status = 'active'
$$;

create function public.is_admin() returns boolean
  language sql stable security definer set search_path = '' as $$
  select public.is_active() and public.my_access_level() = 'admin'
$$;

-- Admin or Manager: may create/publish/archive content and quizzes (used from Phase 2)
create function public.can_manage_content() returns boolean
  language sql stable security definer set search_path = '' as $$
  select public.is_active() and public.my_access_level() in ('admin', 'manager')
$$;

-- Admin, Manager or Support: may open the compliance dashboard and reports
create function public.can_view_reports() returns boolean
  language sql stable security definer set search_path = '' as $$
  select public.is_active() and public.my_access_level() in ('admin', 'manager', 'support')
$$;

create function public.my_group_ids() returns uuid[]
  language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(group_id), '{}') from public.group_memberships
  where user_id = (select auth.uid())
$$;

-- Is `target` an employee I am allowed to oversee in reports?
create function public.can_oversee(target uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select public.can_view_reports() and (
    public.my_access_level() = 'admin'
    or exists (select 1 from public.profiles me
               where me.id = (select auth.uid()) and me.oversight_scope = 'global')
    or exists (select 1
               from public.profile_scope_groups s
               join public.group_memberships m on m.group_id = s.group_id
               join public.profiles me on me.id = s.profile_id
               where s.profile_id = (select auth.uid())
                 and me.oversight_scope = 'groups'
                 and m.user_id = target)
  )
$$;

-- ---------------------------------------------------------------------------
-- Generic trigger functions
-- ---------------------------------------------------------------------------

-- Append-only guard reused by every log table
create function public.forbid_mutation() returns trigger
  language plpgsql set search_path = '' as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = 'insufficient_privilege';
end $$;

create function public.set_updated_at() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Writes one audit row. Internal: only callable from trigger functions (owner) and service role.
-- The actor is the signed-in user; when there is none (auth trigger, service role) the
-- transaction-local setting app.actor_id is used, which only server-side code can set.
create function public.write_audit(
  p_action text, p_entity_type text, p_entity_id text, p_details jsonb default '{}'::jsonb
) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := coalesce(
    (select auth.uid()),
    nullif(current_setting('app.actor_id', true), '')::uuid
  );
begin
  -- Only record actors that have a profile (FK); otherwise keep the id in details.
  if v_actor is not null and not exists (select 1 from public.profiles where id = v_actor) then
    p_details := p_details || jsonb_build_object('actor_auth_id', v_actor);
    v_actor := null;
  end if;
  insert into public.audit_events (actor_id, action, entity_type, entity_id, details)
  values (v_actor, p_action, p_entity_type, p_entity_id, coalesce(p_details, '{}'::jsonb));
end $$;
revoke execute on function public.write_audit(text, text, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Integrity triggers on profiles
-- ---------------------------------------------------------------------------

-- Guard rails on profile changes:
--   * an Admin cannot change their own access level or status (no self lock-out),
--   * there must always be at least one active Admin,
--   * identity columns (id, email, created_at) never change through this table,
--   * leaving the 'groups' scope clears the oversight group list.
create function public.guard_profile_update() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.id <> old.id or new.created_at <> old.created_at then
    raise exception 'profile identity columns are immutable' using errcode = 'check_violation';
  end if;

  -- The one self-change allowed is finishing onboarding (invited -> active, via complete_onboarding()).
  if (select auth.uid()) = old.id
     and (new.access_level <> old.access_level
          or new.oversight_scope is distinct from old.oversight_scope
          or (new.status <> old.status and not (old.status = 'invited' and new.status = 'active'))) then
    raise exception 'you cannot change your own access level, scope, or status'
      using errcode = 'insufficient_privilege';
  end if;

  if old.access_level = 'admin' and old.status = 'active'
     and (new.access_level <> 'admin' or new.status <> 'active')
     and not exists (select 1 from public.profiles p
                     where p.access_level = 'admin' and p.status = 'active' and p.id <> old.id) then
    raise exception 'at least one active Admin is required' using errcode = 'check_violation';
  end if;

  return new;
end $$;

create trigger profiles_guard_update before update on public.profiles
  for each row execute function public.guard_profile_update();
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger groups_set_updated_at before update on public.groups
  for each row execute function public.set_updated_at();

create function public.clear_scope_groups_when_not_scoped() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.oversight_scope is distinct from 'groups' then
    delete from public.profile_scope_groups where profile_id = new.id;
  end if;
  return new;
end $$;

create trigger profiles_clear_scope_groups after update of oversight_scope, access_level on public.profiles
  for each row when (new.oversight_scope is distinct from 'groups')
  execute function public.clear_scope_groups_when_not_scoped();

-- Scope groups only make sense for Group-scoped Managers/Support.
create function public.check_scope_group_owner() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles
                 where id = new.profile_id and oversight_scope = 'groups') then
    raise exception 'oversight groups can only be set for a Group-scoped Manager or Support person'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger profile_scope_groups_check_owner before insert or update on public.profile_scope_groups
  for each row execute function public.check_scope_group_owner();

-- ---------------------------------------------------------------------------
-- Audit triggers: every change to access, scope, groups, membership and status is logged
-- in the database, so it cannot be skipped by application code.
-- ---------------------------------------------------------------------------

create function public.audit_profile_changes() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.access_level is distinct from old.access_level then
    perform public.write_audit('user.access_level_changed', 'profile', new.id::text,
      jsonb_build_object('from', old.access_level, 'to', new.access_level));
  end if;
  if new.oversight_scope is distinct from old.oversight_scope then
    perform public.write_audit('user.scope_changed', 'profile', new.id::text,
      jsonb_build_object('from', old.oversight_scope, 'to', new.oversight_scope));
  end if;
  if new.status is distinct from old.status then
    perform public.write_audit(
      case
        when new.status = 'deactivated' then 'user.deactivated'
        when old.status = 'deactivated' then 'user.reactivated'
        when old.status = 'invited' and new.status = 'active' then 'user.activated'
        else 'user.status_changed'
      end,
      'profile', new.id::text,
      jsonb_build_object('from', old.status, 'to', new.status,
                         'reason', coalesce(new.deactivation_reason, old.deactivation_reason)));
  end if;
  if (new.full_name, new.employee_number, new.job_title, new.hired_on)
     is distinct from (old.full_name, old.employee_number, old.job_title, old.hired_on) then
    perform public.write_audit('user.details_changed', 'profile', new.id::text,
      jsonb_build_object(
        'from', jsonb_build_object('full_name', old.full_name, 'employee_number', old.employee_number,
                                   'job_title', old.job_title, 'hired_on', old.hired_on),
        'to',   jsonb_build_object('full_name', new.full_name, 'employee_number', new.employee_number,
                                   'job_title', new.job_title, 'hired_on', new.hired_on)));
  end if;
  return new;
end $$;

create trigger profiles_audit after update on public.profiles
  for each row execute function public.audit_profile_changes();

create function public.audit_group_changes() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('group.created', 'group', new.id::text,
      jsonb_build_object('name', new.name));
  elsif (new.name, new.description, new.is_active) is distinct from (old.name, old.description, old.is_active) then
    perform public.write_audit('group.updated', 'group', new.id::text,
      jsonb_build_object(
        'from', jsonb_build_object('name', old.name, 'description', old.description, 'is_active', old.is_active),
        'to',   jsonb_build_object('name', new.name, 'description', new.description, 'is_active', new.is_active)));
  end if;
  return new;
end $$;

create trigger groups_audit after insert or update on public.groups
  for each row execute function public.audit_group_changes();

create function public.audit_membership_changes() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('group.member_added', 'group', new.group_id::text,
      jsonb_build_object('user_id', new.user_id));
    return new;
  else
    perform public.write_audit('group.member_removed', 'group', old.group_id::text,
      jsonb_build_object('user_id', old.user_id));
    return old;
  end if;
end $$;

create trigger group_memberships_audit after insert or delete on public.group_memberships
  for each row execute function public.audit_membership_changes();

create function public.audit_scope_group_changes() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('user.scope_group_added', 'profile', new.profile_id::text,
      jsonb_build_object('group_id', new.group_id));
    return new;
  else
    perform public.write_audit('user.scope_group_removed', 'profile', old.profile_id::text,
      jsonb_build_object('group_id', old.group_id));
    return old;
  end if;
end $$;

create trigger profile_scope_groups_audit after insert or delete on public.profile_scope_groups
  for each row execute function public.audit_scope_group_changes();

create function public.audit_invitation_changes() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('user.invited', 'invitation', new.id::text,
      jsonb_build_object('email', new.email, 'access_level', new.access_level,
                         'oversight_scope', new.oversight_scope,
                         'group_ids', new.group_ids, 'scope_group_ids', new.scope_group_ids));
  elsif new.revoked_at is not null and old.revoked_at is null then
    perform public.write_audit('user.invite_revoked', 'invitation', new.id::text,
      jsonb_build_object('email', new.email));
  elsif new.send_count > old.send_count then
    perform public.write_audit('user.invite_resent', 'invitation', new.id::text,
      jsonb_build_object('email', new.email, 'expires_at', new.expires_at, 'send_count', new.send_count));
  end if;
  return new;
end $$;

create trigger invitations_audit after insert or update on public.invitations
  for each row execute function public.audit_invitation_changes();

-- Invitations: only the open/closed bookkeeping columns may change after creation.
create function public.guard_invitation_update() returns trigger
  language plpgsql set search_path = '' as $$
begin
  if (new.id, new.email, new.full_name, new.access_level, new.oversight_scope, new.group_ids,
      new.scope_group_ids, new.invited_by, new.invited_at)
     is distinct from
     (old.id, old.email, old.full_name, old.access_level, old.oversight_scope, old.group_ids,
      old.scope_group_ids, old.invited_by, old.invited_at) then
    raise exception 'invitation details are immutable; revoke and invite again'
      using errcode = 'check_violation';
  end if;
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'a revoked invitation cannot be reopened' using errcode = 'check_violation';
  end if;
  if old.accepted_at is not null and new.accepted_at is distinct from old.accepted_at then
    raise exception 'an accepted invitation cannot change' using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger invitations_guard_update before update on public.invitations
  for each row execute function public.guard_invitation_update();

-- audit_events is append-only for everyone, including the table owner.
create trigger audit_events_append_only before update or delete on public.audit_events
  for each row execute function public.forbid_mutation();
create trigger audit_events_no_truncate before truncate on public.audit_events
  for each statement execute function public.forbid_mutation();

-- ---------------------------------------------------------------------------
-- Auth integration
-- ---------------------------------------------------------------------------

-- Runs when GoTrue creates an auth.users row. Only invited emails may become users:
-- anything else (e.g. a signUp() call if sign-ups were ever re-enabled) is rejected.
create function public.handle_new_auth_user() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  inv public.invitations;
begin
  select * into inv
  from public.invitations i
  where lower(i.email::text) = lower(new.email)
    and i.accepted_at is null
    and i.revoked_at is null
    and i.expires_at > now()
  order by i.invited_at desc
  limit 1
  for update;

  if not found then
    raise exception 'sign-up is invite only' using errcode = 'insufficient_privilege';
  end if;

  perform set_config('app.actor_id', coalesce(inv.invited_by::text, ''), true);

  insert into public.profiles (id, full_name, email, access_level, oversight_scope, status,
                               employee_number, job_title)
  values (new.id, inv.full_name, inv.email, inv.access_level, inv.oversight_scope, 'invited',
          inv.employee_number, inv.job_title);

  insert into public.group_memberships (group_id, user_id, added_by)
  select g, new.id, inv.invited_by from unnest(inv.group_ids) as g
  on conflict do nothing;

  if inv.oversight_scope = 'groups' then
    insert into public.profile_scope_groups (profile_id, group_id, added_by)
    select new.id, g, inv.invited_by from unnest(inv.scope_group_ids) as g
    on conflict do nothing;
  end if;

  update public.invitations set auth_user_id = new.id where id = inv.id;

  perform set_config('app.actor_id', '', true);
  return new;
end $$;
revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Called by an invited employee after they have set a password and verified their
-- authenticator app (aal2). Flips the profile from 'invited' to 'active'.
create function public.complete_onboarding() returns public.employee_status
  language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_status public.employee_status;
begin
  if v_uid is null or not public.has_live_mfa_session() then
    raise exception 'MFA verification required' using errcode = 'insufficient_privilege';
  end if;

  select status into v_status from public.profiles where id = v_uid for update;
  if v_status is null then
    raise exception 'no employee profile' using errcode = 'insufficient_privilege';
  end if;
  if v_status <> 'invited' then
    return v_status;                         -- already active, or deactivated: nothing to do
  end if;

  if not exists (select 1 from public.invitations
                 where auth_user_id = v_uid and revoked_at is null and expires_at > now()) then
    raise exception 'this invitation was revoked or has expired' using errcode = 'insufficient_privilege';
  end if;

  update public.invitations set accepted_at = now()
  where auth_user_id = v_uid and accepted_at is null and revoked_at is null;

  update public.profiles set status = 'active', activated_at = now() where id = v_uid;
  return 'active';
end $$;
revoke execute on function public.complete_onboarding() from public, anon;
grant execute on function public.complete_onboarding() to authenticated;

-- One-time bootstrap: creates the invitation for the first Admin. Service role only, and
-- refuses once any Admin profile exists. Used by scripts/bootstrap-admin.mjs.
create function public.bootstrap_admin_invitation(p_email text, p_full_name text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if exists (select 1 from public.profiles where access_level = 'admin') then
    raise exception 'an Admin already exists; invite further Admins from the app'
      using errcode = 'insufficient_privilege';
  end if;
  insert into public.invitations (email, full_name, access_level, invited_by)
  values (p_email, p_full_name, 'admin', null)
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.bootstrap_admin_invitation(text, text) from public, anon, authenticated;
grant execute on function public.bootstrap_admin_invitation(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Privileges: anon gets nothing; authenticated cannot delete or truncate what we keep.
-- ---------------------------------------------------------------------------
revoke all on public.groups, public.profiles, public.group_memberships, public.profile_scope_groups,
              public.invitations, public.audit_events from anon;
revoke delete, truncate on public.groups, public.profiles, public.invitations from authenticated;
revoke insert on public.profiles from authenticated;          -- profiles come from the auth trigger
revoke truncate on public.group_memberships, public.profile_scope_groups from authenticated;
revoke insert, update, delete, truncate on public.audit_events from authenticated;
revoke update, delete, truncate on public.audit_events from service_role;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

-- groups: every active employee may read group names; only Admins create/edit.
create policy groups_select_active on public.groups for select to authenticated
  using ((select public.is_active()));
create policy groups_insert_admin on public.groups for insert to authenticated
  with check ((select public.is_admin()));
create policy groups_update_admin on public.groups for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- profiles: self, plus whoever may oversee them; only Admins change them.
create policy profiles_select_self on public.profiles for select to authenticated
  using (id = (select auth.uid()) and (select public.is_active()));
create policy profiles_select_oversight on public.profiles for select to authenticated
  using (public.can_oversee(id));
create policy profiles_update_admin on public.profiles for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- group_memberships: own rows, plus in-scope overseers; only Admins add/remove.
create policy memberships_select_self on public.group_memberships for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_active()));
create policy memberships_select_oversight on public.group_memberships for select to authenticated
  using (public.can_oversee(user_id));
create policy memberships_insert_admin on public.group_memberships for insert to authenticated
  with check ((select public.is_admin()));
create policy memberships_delete_admin on public.group_memberships for delete to authenticated
  using ((select public.is_admin()));

-- profile_scope_groups: own rows and Admins; only Admins add/remove.
create policy scope_groups_select_self on public.profile_scope_groups for select to authenticated
  using (profile_id = (select auth.uid()) and (select public.is_active()));
create policy scope_groups_select_admin on public.profile_scope_groups for select to authenticated
  using ((select public.is_admin()));
create policy scope_groups_insert_admin on public.profile_scope_groups for insert to authenticated
  with check ((select public.is_admin()));
create policy scope_groups_delete_admin on public.profile_scope_groups for delete to authenticated
  using ((select public.is_admin()));

-- invitations: Admins only.
create policy invitations_select_admin on public.invitations for select to authenticated
  using ((select public.is_admin()));
create policy invitations_insert_admin on public.invitations for insert to authenticated
  with check ((select public.is_admin()) and invited_by = (select auth.uid()));
create policy invitations_update_admin on public.invitations for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- audit_events: Admins read; nobody signed in writes directly (triggers and service role only).
create policy audit_select_admin on public.audit_events for select to authenticated
  using ((select public.is_admin()));
