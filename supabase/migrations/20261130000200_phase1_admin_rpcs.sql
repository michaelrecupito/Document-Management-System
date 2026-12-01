-- Phase 1: Admin operations that touch several rows and must be atomic.
--
-- These are SECURITY INVOKER: they run as the signed-in user, so the RLS policies from
-- 20261130000100_phase1_core.sql decide what is allowed (only an active aal2 Admin can write).
-- Each also checks is_admin() up front so a non-Admin gets a clear error instead of a
-- silent no-op. Audit rows come from the table triggers.

-- Set access level, oversight scope and (for group scope) the oversight groups in one step.
create function public.admin_set_access(
  p_user_id uuid,
  p_access_level public.access_level,
  p_scope public.oversight_scope,
  p_scope_group_ids uuid[] default '{}'
) returns void
  language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'only an Admin can change access levels' using errcode = 'insufficient_privilege';
  end if;
  if p_access_level in ('manager', 'support') and p_scope is null then
    raise exception 'Managers and Support need a scope (global or groups)' using errcode = 'check_violation';
  end if;
  if p_access_level in ('admin', 'user') then
    p_scope := null;
  end if;
  if p_scope = 'groups' and coalesce(cardinality(p_scope_group_ids), 0) = 0 then
    raise exception 'choose at least one group to oversee' using errcode = 'check_violation';
  end if;

  update public.profiles
     set access_level = p_access_level, oversight_scope = p_scope
   where id = p_user_id;
  if not found then
    raise exception 'employee not found' using errcode = 'no_data_found';
  end if;

  if p_scope = 'groups' then
    delete from public.profile_scope_groups
     where profile_id = p_user_id and group_id <> all (p_scope_group_ids);
    insert into public.profile_scope_groups (profile_id, group_id, added_by)
    select p_user_id, g, (select auth.uid()) from unnest(p_scope_group_ids) as g
    on conflict do nothing;
  end if;
end $$;

-- Replace an employee's group memberships with exactly p_group_ids.
create function public.admin_set_memberships(p_user_id uuid, p_group_ids uuid[]) returns void
  language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'only an Admin can change group memberships' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'employee not found' using errcode = 'no_data_found';
  end if;

  delete from public.group_memberships
   where user_id = p_user_id and group_id <> all (coalesce(p_group_ids, '{}'));
  insert into public.group_memberships (group_id, user_id, added_by)
  select g, p_user_id, (select auth.uid()) from unnest(coalesce(p_group_ids, '{}')) as g
  on conflict do nothing;
end $$;

-- Replace a group's members with exactly p_user_ids.
create function public.admin_set_group_members(p_group_id uuid, p_user_ids uuid[]) returns void
  language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'only an Admin can change group memberships' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.groups where id = p_group_id) then
    raise exception 'group not found' using errcode = 'no_data_found';
  end if;

  delete from public.group_memberships
   where group_id = p_group_id and user_id <> all (coalesce(p_user_ids, '{}'));
  insert into public.group_memberships (group_id, user_id, added_by)
  select p_group_id, u, (select auth.uid()) from unnest(coalesce(p_user_ids, '{}')) as u
  on conflict do nothing;
end $$;

-- Deactivate: the profile keeps every field and all history; the database clock stamps it.
-- The server action then bans the auth user and ends their sessions (service role).
create function public.admin_deactivate_user(p_user_id uuid, p_reason text) returns void
  language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'only an Admin can deactivate employees' using errcode = 'insufficient_privilege';
  end if;
  if coalesce(length(btrim(p_reason)), 0) = 0 then
    raise exception 'a reason is required' using errcode = 'check_violation';
  end if;

  update public.profiles
     set status = 'deactivated', deactivated_at = now(), deactivated_by = (select auth.uid()),
         deactivation_reason = btrim(p_reason)
   where id = p_user_id and status <> 'deactivated';
  if not found then
    raise exception 'employee not found or already deactivated' using errcode = 'no_data_found';
  end if;
end $$;

-- Reactivate: back to 'active' if they had finished onboarding, otherwise back to 'invited'.
create function public.admin_reactivate_user(p_user_id uuid) returns public.employee_status
  language plpgsql security invoker set search_path = '' as $$
declare
  v_status public.employee_status;
begin
  if not public.is_admin() then
    raise exception 'only an Admin can reactivate employees' using errcode = 'insufficient_privilege';
  end if;

  update public.profiles
     set status = case when activated_at is null then 'invited'::public.employee_status
                       else 'active'::public.employee_status end,
         deactivated_at = null, deactivated_by = null, deactivation_reason = null
   where id = p_user_id and status = 'deactivated'
  returning status into v_status;
  if v_status is null then
    raise exception 'employee not found or not deactivated' using errcode = 'no_data_found';
  end if;
  return v_status;
end $$;

create function public.admin_revoke_invitation(p_invitation_id uuid) returns uuid
  language plpgsql security invoker set search_path = '' as $$
declare
  v_auth_user uuid;
begin
  if not public.is_admin() then
    raise exception 'only an Admin can revoke invitations' using errcode = 'insufficient_privilege';
  end if;
  update public.invitations set revoked_at = now(), revoked_by = (select auth.uid())
   where id = p_invitation_id and accepted_at is null and revoked_at is null
  returning auth_user_id into v_auth_user;
  if not found then
    raise exception 'invitation not found, already accepted, or already revoked' using errcode = 'no_data_found';
  end if;
  return v_auth_user;                       -- the caller bans this auth user, if any
end $$;

-- Resend: give an open invitation another 7 days.
create function public.admin_extend_invitation(p_invitation_id uuid) returns void
  language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'only an Admin can resend invitations' using errcode = 'insufficient_privilege';
  end if;
  update public.invitations
     set expires_at = now() + interval '7 days', send_count = send_count + 1, last_sent_at = now()
   where id = p_invitation_id and accepted_at is null and revoked_at is null;
  if not found then
    raise exception 'invitation not found, already accepted, or revoked' using errcode = 'no_data_found';
  end if;
end $$;

revoke execute on function public.admin_set_access(uuid, public.access_level, public.oversight_scope, uuid[]) from public, anon;
revoke execute on function public.admin_set_memberships(uuid, uuid[]) from public, anon;
revoke execute on function public.admin_set_group_members(uuid, uuid[]) from public, anon;
grant execute on function public.admin_set_access(uuid, public.access_level, public.oversight_scope, uuid[]) to authenticated;
grant execute on function public.admin_set_memberships(uuid, uuid[]) to authenticated;
grant execute on function public.admin_set_group_members(uuid, uuid[]) to authenticated;
revoke execute on function public.admin_deactivate_user(uuid, text) from public, anon;
revoke execute on function public.admin_reactivate_user(uuid) from public, anon;
revoke execute on function public.admin_revoke_invitation(uuid) from public, anon;
revoke execute on function public.admin_extend_invitation(uuid) from public, anon;
grant execute on function public.admin_deactivate_user(uuid, text) to authenticated;
grant execute on function public.admin_reactivate_user(uuid) to authenticated;
grant execute on function public.admin_revoke_invitation(uuid) to authenticated;
grant execute on function public.admin_extend_invitation(uuid) to authenticated;

-- Ends every session of a user (deactivation, MFA reset). Sessions are not compliance
-- history, so deleting them is allowed. Service role only.
create function public.revoke_user_sessions(p_user_id uuid) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.sessions where user_id = p_user_id;
  update auth.refresh_tokens set revoked = true where user_id = p_user_id::text and not revoked;
end $$;
revoke execute on function public.revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_user_sessions(uuid) to service_role;
