-- ============================================================================
-- Security & Quota Hardening Migration
-- 1. Lock down company_subscriptions & subscription_events against client tampering
-- 2. Enforce subscription quotas & trial expiry in PostgreSQL BEFORE INSERT
-- 3. Restrict project/client/department/announcement writes to MANAGEMENT_ROLES
-- ============================================================================

-- 1. Remove permissive client write policies on subscription tables
drop policy if exists "company_subscriptions_update_owner" on public.company_subscriptions;
drop policy if exists "company_subscriptions_insert_owner" on public.company_subscriptions;
drop policy if exists "subscription_events_insert_owner" on public.subscription_events;

-- 2. Enforce subscription quotas & trial/cancellation status directly in PostgreSQL
create or replace function public.enforce_company_plan_quota()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub record;
  v_limit integer;
  v_count integer;
begin
  -- Allow trusted internal / service_role / trigger migrations
  if auth.uid() is null then
    return new;
  end if;

  select
    cs.status,
    cs.trial_ends_at,
    sp.name as plan_name,
    sp.max_members,
    sp.max_projects,
    sp.max_tasks
  into v_sub
  from public.company_subscriptions cs
  join public.subscription_plans sp on sp.id = cs.plan_id
  where cs.company_id = new.company_id;

  -- Fallback if subscription row was not yet initialized
  if not found then
    v_sub.status := 'trialing';
    v_sub.trial_ends_at := null;
    v_sub.plan_name := 'Free Trial';
    v_sub.max_members := 15;
    v_sub.max_projects := 10;
    v_sub.max_tasks := 250;
  end if;

  if v_sub.status in ('expired', 'canceled') then
    raise exception 'Organization subscription (%) is %. Upgrade in Plan & Billing to add records.',
      v_sub.plan_name, v_sub.status;
  end if;

  if v_sub.status = 'trialing'
     and v_sub.trial_ends_at is not null
     and v_sub.trial_ends_at < now() then
    raise exception 'Organization Free Trial has expired. Upgrade in Plan & Billing to continue.';
  end if;

  if tg_table_name = 'company_members' then
    if tg_op = 'UPDATE' and not (old.status = 'suspended' and new.status <> 'suspended') then
      return new;
    end if;
    if coalesce(new.status, 'active') = 'suspended' then
      return new;
    end if;
    select count(*) into v_count
    from public.company_members
    where company_id = new.company_id
      and status <> 'suspended';
    v_limit := v_sub.max_members;
  elsif tg_table_name = 'projects' then
    if tg_op = 'UPDATE' and not (old.status = 'archived' and new.status <> 'archived') then
      return new;
    end if;
    if coalesce(new.status, 'active') = 'archived' then
      return new;
    end if;
    select count(*) into v_count
    from public.projects
    where company_id = new.company_id
      and status <> 'archived';
    v_limit := v_sub.max_projects;
  elsif tg_table_name = 'tasks' then
    if tg_op = 'UPDATE' then
      return new;
    end if;
    select count(*) into v_count
    from public.tasks
    where company_id = new.company_id;
    v_limit := v_sub.max_tasks;
  else
    return new;
  end if;

  if v_count >= v_limit then
    raise exception 'Plan quota exceeded on %: % plan permits up to % records.',
      tg_table_name, v_sub.plan_name, v_limit;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_quota_company_members on public.company_members;
create trigger trg_quota_company_members
  before insert or update of status on public.company_members
  for each row execute function public.enforce_company_plan_quota();

drop trigger if exists trg_quota_projects on public.projects;
create trigger trg_quota_projects
  before insert or update of status on public.projects
  for each row execute function public.enforce_company_plan_quota();

drop trigger if exists trg_quota_tasks on public.tasks;
create trigger trg_quota_tasks
  before insert on public.tasks
  for each row execute function public.enforce_company_plan_quota();

revoke all on function public.enforce_company_plan_quota() from anon, authenticated, public;

-- 3. Align administrative write policies so team_lead cannot mutate company structure or announcements
create or replace function public.is_company_manager_or_above(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_company_role(
    p_company_id,
    array['super_admin', 'owner', 'admin', 'manager']
  );
$$;

revoke all on function public.is_company_manager_or_above(uuid) from anon, public;
grant execute on function public.is_company_manager_or_above(uuid) to authenticated;

drop policy if exists "departments_insert_admin" on public.departments;
drop policy if exists "departments_update_admin" on public.departments;
drop policy if exists "departments_delete_admin" on public.departments;
create policy "departments_insert_admin" on public.departments for insert to authenticated with check (public.is_company_manager_or_above(company_id));
create policy "departments_update_admin" on public.departments for update to authenticated using (public.is_company_manager_or_above(company_id)) with check (public.is_company_manager_or_above(company_id));
create policy "departments_delete_admin" on public.departments for delete to authenticated using (public.is_company_manager_or_above(company_id));

drop policy if exists "clients_insert_admin" on public.clients;
drop policy if exists "clients_update_admin" on public.clients;
drop policy if exists "clients_delete_admin" on public.clients;
create policy "clients_insert_admin" on public.clients for insert to authenticated with check (public.is_company_manager_or_above(company_id));
create policy "clients_update_admin" on public.clients for update to authenticated using (public.is_company_manager_or_above(company_id)) with check (public.is_company_manager_or_above(company_id));
create policy "clients_delete_admin" on public.clients for delete to authenticated using (public.is_company_manager_or_above(company_id));

drop policy if exists "projects_insert_admin" on public.projects;
drop policy if exists "projects_update_admin" on public.projects;
drop policy if exists "projects_delete_admin" on public.projects;
create policy "projects_insert_admin" on public.projects for insert to authenticated with check (public.is_company_manager_or_above(company_id));
create policy "projects_update_admin" on public.projects for update to authenticated using (public.is_company_manager_or_above(company_id)) with check (public.is_company_manager_or_above(company_id));
create policy "projects_delete_admin" on public.projects for delete to authenticated using (public.is_company_manager_or_above(company_id));

drop policy if exists "announcements_insert_admin" on public.announcements;
drop policy if exists "announcements_update_admin" on public.announcements;
drop policy if exists "announcements_delete_admin" on public.announcements;
create policy "announcements_insert_admin" on public.announcements for insert to authenticated with check (public.is_company_manager_or_above(company_id));
create policy "announcements_update_admin" on public.announcements for update to authenticated using (public.is_company_manager_or_above(company_id)) with check (public.is_company_manager_or_above(company_id));
create policy "announcements_delete_admin" on public.announcements for delete to authenticated using (public.is_company_manager_or_above(company_id));
