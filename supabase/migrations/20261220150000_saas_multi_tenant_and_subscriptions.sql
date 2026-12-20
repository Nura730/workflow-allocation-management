-- ============================================================================
-- WorkFlow SaaS Transformation: Multi-Tenant Orgs, 6-Tier RBAC, Subscriptions
-- & Platform Governance
-- ============================================================================

-- 1. Expand company_members.role to full SaaS role hierarchy
do $$
declare
  v_con text;
begin
  select conname into v_con
  from pg_constraint
  where conrelid = 'public.company_members'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%role%';
  if v_con is not null then
    execute format('alter table public.company_members drop constraint %I', v_con);
  end if;
end $$;

alter table public.company_members
  add constraint company_members_role_check
  check (role in ('super_admin', 'owner', 'admin', 'manager', 'team_lead', 'worker'));

-- 2. Platform-level governance table (strictly independent from org roles)
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  notes text,
  granted_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;

drop policy if exists "platform_admins_select_self" on public.platform_admins;
create policy "platform_admins_select_self"
  on public.platform_admins for select
  to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.platform_admins pa
    where pa.user_id = auth.uid()
  );
$$;

-- 3. Update SQL role helper functions cleanly
create or replace function public.is_company_admin(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_company_role(
    p_company_id,
    array['super_admin', 'owner', 'admin', 'manager', 'team_lead']
  );
$$;

create or replace function public.is_company_governance_admin(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_company_role(
    p_company_id,
    array['super_admin', 'owner', 'admin']
  );
$$;

create or replace function public.is_company_owner(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_company_role(
    p_company_id,
    array['super_admin', 'owner']
  );
$$;

-- 4. Tighten company_members & companies policies for the 6-role hierarchy
drop policy if exists "company_members_insert_admin" on public.company_members;
create policy "company_members_insert_admin"
  on public.company_members for insert
  to authenticated
  with check (
    public.has_company_role(company_id, array['super_admin'])
    or (
      public.has_company_role(company_id, array['owner'])
      and role in ('owner', 'admin', 'manager', 'team_lead', 'worker')
    )
    or (
      public.has_company_role(company_id, array['admin'])
      and role in ('manager', 'team_lead', 'worker')
    )
    or (
      public.has_company_role(company_id, array['manager'])
      and role in ('team_lead', 'worker')
    )
  );

drop policy if exists "company_members_update_admin" on public.company_members;
create policy "company_members_update_admin"
  on public.company_members for update
  to authenticated
  using (
    public.has_company_role(company_id, array['super_admin'])
    or (
      public.has_company_role(company_id, array['owner'])
      and role in ('owner', 'admin', 'manager', 'team_lead', 'worker')
    )
    or (
      public.has_company_role(company_id, array['admin'])
      and role in ('manager', 'team_lead', 'worker')
    )
    or (
      public.has_company_role(company_id, array['manager'])
      and role in ('team_lead', 'worker')
    )
  )
  with check (
    public.has_company_role(company_id, array['super_admin'])
    or (
      public.has_company_role(company_id, array['owner'])
      and role in ('owner', 'admin', 'manager', 'team_lead', 'worker')
    )
    or (
      public.has_company_role(company_id, array['admin'])
      and role in ('manager', 'team_lead', 'worker')
    )
    or (
      public.has_company_role(company_id, array['manager'])
      and role in ('team_lead', 'worker')
    )
  );

drop policy if exists "companies_update_super_admin" on public.companies;
create policy "companies_update_super_admin"
  on public.companies for update
  to authenticated
  using (public.is_company_owner(id))
  with check (public.is_company_owner(id));

-- 5. Commercial subscription schema
create table if not exists public.subscription_plans (
  id text primary key check (id in ('free_trial', 'starter', 'professional', 'business', 'enterprise')),
  name text not null,
  tagline text not null,
  monthly_price_cents integer not null default 0 check (monthly_price_cents >= 0),
  annual_price_cents integer not null default 0 check (annual_price_cents >= 0),
  max_members integer not null check (max_members > 0),
  max_projects integer not null check (max_projects > 0),
  max_tasks integer not null check (max_tasks > 0),
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.company_subscriptions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null unique references public.companies(id) on delete cascade,
  plan_id text not null references public.subscription_plans(id),
  status text not null default 'trialing' check (status in ('trialing', 'active', 'past_due', 'canceled', 'expired')),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'annual')),
  trial_starts_at timestamptz,
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  external_provider text,
  external_customer_id text,
  external_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subscription_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  from_plan_id text references public.subscription_plans(id),
  to_plan_id text references public.subscription_plans(id),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists company_subscriptions_plan_idx
  on public.company_subscriptions (plan_id, status);
create index if not exists subscription_events_company_idx
  on public.subscription_events (company_id, created_at desc);

drop trigger if exists trg_company_subscriptions_updated_at on public.company_subscriptions;
create trigger trg_company_subscriptions_updated_at
  before update on public.company_subscriptions
  for each row execute function public.set_updated_at();

alter table public.subscription_plans enable row level security;
alter table public.company_subscriptions enable row level security;
alter table public.subscription_events enable row level security;

drop policy if exists "subscription_plans_select_authenticated" on public.subscription_plans;
create policy "subscription_plans_select_authenticated"
  on public.subscription_plans for select
  to authenticated
  using (true);

drop policy if exists "company_subscriptions_select_member" on public.company_subscriptions;
create policy "company_subscriptions_select_member"
  on public.company_subscriptions for select
  to authenticated
  using (
    public.is_active_company_member(company_id)
    or public.is_platform_admin()
  );

drop policy if exists "company_subscriptions_update_owner" on public.company_subscriptions;
create policy "company_subscriptions_update_owner"
  on public.company_subscriptions for update
  to authenticated
  using (public.is_company_owner(company_id))
  with check (public.is_company_owner(company_id));

drop policy if exists "company_subscriptions_insert_owner" on public.company_subscriptions;
create policy "company_subscriptions_insert_owner"
  on public.company_subscriptions for insert
  to authenticated
  with check (public.is_company_owner(company_id));

drop policy if exists "subscription_events_select_governance" on public.subscription_events;
create policy "subscription_events_select_governance"
  on public.subscription_events for select
  to authenticated
  using (
    public.is_company_governance_admin(company_id)
    or public.is_platform_admin()
  );

drop policy if exists "subscription_events_insert_owner" on public.subscription_events;
create policy "subscription_events_insert_owner"
  on public.subscription_events for insert
  to authenticated
  with check (
    actor_id = (select auth.uid())
    and public.is_company_owner(company_id)
  );

-- Seed commercial SaaS plans
insert into public.subscription_plans (
  id, name, tagline, monthly_price_cents, annual_price_cents,
  max_members, max_projects, max_tasks, features, sort_order
) values
  (
    'free_trial',
    'Free Trial',
    '14-day full workflow evaluation for small teams',
    0,
    0,
    15,
    10,
    250,
    '{"bulkImport": true, "recurringTasks": true, "reportsExport": true, "customDomain": false, "prioritySupport": false}'::jsonb,
    1
  ),
  (
    'starter',
    'Starter',
    'Structured task allocation and submission reviews for growing teams',
    2900,
    29000,
    25,
    25,
    1500,
    '{"bulkImport": true, "recurringTasks": false, "reportsExport": true, "customDomain": false, "prioritySupport": false}'::jsonb,
    2
  ),
  (
    'professional',
    'Professional',
    'Recurring schedules, bulk spreadsheets, and client reporting',
    7900,
    79000,
    100,
    100,
    10000,
    '{"bulkImport": true, "recurringTasks": true, "reportsExport": true, "customDomain": false, "prioritySupport": true}'::jsonb,
    3
  ),
  (
    'business',
    'Business',
    'Multi-department governance, audit trails, and large-scale allocation',
    19900,
    199000,
    500,
    500,
    50000,
    '{"bulkImport": true, "recurringTasks": true, "reportsExport": true, "customDomain": true, "prioritySupport": true}'::jsonb,
    4
  ),
  (
    'enterprise',
    'Enterprise',
    'Dedicated capacity, SLA onboarding, and unlimited operational volume',
    49900,
    499000,
    10000,
    5000,
    500000,
    '{"bulkImport": true, "recurringTasks": true, "reportsExport": true, "customDomain": true, "prioritySupport": true}'::jsonb,
    5
  )
on conflict (id) do update set
  name = excluded.name,
  tagline = excluded.tagline,
  monthly_price_cents = excluded.monthly_price_cents,
  annual_price_cents = excluded.annual_price_cents,
  max_members = excluded.max_members,
  max_projects = excluded.max_projects,
  max_tasks = excluded.max_tasks,
  features = excluded.features,
  sort_order = excluded.sort_order;

-- Backfill subscriptions for existing organizations
insert into public.company_subscriptions (
  company_id, plan_id, status, billing_cycle,
  trial_starts_at, trial_ends_at, current_period_start, current_period_end
)
select
  c.id,
  'free_trial',
  'trialing',
  'monthly',
  c.created_at,
  c.created_at + interval '14 days',
  c.created_at,
  c.created_at + interval '14 days'
from public.companies c
where not exists (
  select 1 from public.company_subscriptions cs where cs.company_id = c.id
);

-- 6. Multi-organization workspace creation RPC (supports creating 2nd+ SaaS organizations)
create or replace function public.create_additional_organization(
  p_company_name text,
  p_full_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_company_id uuid;
  v_slug_base text;
  v_slug text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if char_length(trim(coalesce(p_company_name, ''))) < 2 then
    raise exception 'Organization name must be at least 2 characters';
  end if;

  if char_length(trim(coalesce(p_full_name, ''))) < 2 then
    raise exception 'Full name must be at least 2 characters';
  end if;

  select lower(email) into v_email from auth.users where id = v_uid;

  insert into public.profiles (id, email, full_name)
  values (v_uid, v_email, trim(p_full_name))
  on conflict (id) do update set full_name = excluded.full_name;

  v_slug_base := regexp_replace(lower(trim(p_company_name)), '[^a-z0-9]+', '-', 'g');
  v_slug_base := trim(both '-' from v_slug_base);
  if v_slug_base = '' then
    v_slug_base := 'organization';
  end if;
  v_slug := v_slug_base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  insert into public.companies (name, slug, next_employee_seq)
  values (trim(p_company_name), v_slug, 2)
  returning id into v_company_id;

  insert into public.company_members (
    company_id, user_id, email, full_name, role, employee_code, designation, joining_date, status, created_by
  ) values (
    v_company_id, v_uid, v_email, trim(p_full_name), 'owner', 'EMP-0001', 'Organization Owner', current_date, 'active', v_uid
  );

  insert into public.company_subscriptions (
    company_id, plan_id, status, billing_cycle,
    trial_starts_at, trial_ends_at, current_period_start, current_period_end
  ) values (
    v_company_id,
    'free_trial',
    'trialing',
    'monthly',
    now(),
    now() + interval '14 days',
    now(),
    now() + interval '14 days'
  );

  insert into public.subscription_events (company_id, actor_id, event_type, to_plan_id, metadata)
  values (
    v_company_id,
    v_uid,
    'subscription.trial_started',
    'free_trial',
    jsonb_build_object('organization_name', trim(p_company_name))
  );

  insert into public.audit_events (company_id, actor_id, action, target_type, target_id, after_data)
  values (
    v_company_id,
    v_uid,
    'company.bootstrapped',
    'company',
    v_company_id::text,
    jsonb_build_object('company_name', trim(p_company_name), 'owner_email', v_email)
  );

  return v_company_id;
end;
$$;

-- Also auto-seed free_trial when initial bootstrap creates a company
create or replace function public.ensure_company_subscription_on_create()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.company_subscriptions (
    company_id, plan_id, status, billing_cycle,
    trial_starts_at, trial_ends_at, current_period_start, current_period_end
  ) values (
    new.id,
    'free_trial',
    'trialing',
    'monthly',
    now(),
    now() + interval '14 days',
    now(),
    now() + interval '14 days'
  )
  on conflict (company_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_companies_default_subscription on public.companies;
create trigger trg_companies_default_subscription
  after insert on public.companies
  for each row execute function public.ensure_company_subscription_on_create();

-- 7. Platform governance RPC (strictly returns cross-org summary ONLY for platform_admins)
create or replace function public.get_platform_organizations_overview()
returns table (
  company_id uuid,
  company_name text,
  company_slug text,
  created_at timestamptz,
  plan_id text,
  subscription_status text,
  member_count bigint,
  project_count bigint,
  task_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id as company_id,
    c.name as company_name,
    c.slug as company_slug,
    c.created_at,
    coalesce(cs.plan_id, 'free_trial') as plan_id,
    coalesce(cs.status, 'trialing') as subscription_status,
    (select count(*) from public.company_members cm where cm.company_id = c.id and cm.status <> 'suspended') as member_count,
    (select count(*) from public.projects p where p.company_id = c.id and p.status <> 'archived') as project_count,
    (select count(*) from public.tasks t where t.company_id = c.id) as task_count
  from public.companies c
  left join public.company_subscriptions cs on cs.company_id = c.id
  where public.is_platform_admin()
  order by c.created_at desc;
$$;

-- Security grants
revoke all on function public.is_platform_admin() from anon, public;
revoke all on function public.is_company_governance_admin(uuid) from anon, public;
revoke all on function public.is_company_owner(uuid) from anon, public;
revoke all on function public.create_additional_organization(text, text) from anon, public;
revoke all on function public.ensure_company_subscription_on_create() from anon, authenticated, public;
revoke all on function public.get_platform_organizations_overview() from anon, public;

grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.is_company_governance_admin(uuid) to authenticated;
grant execute on function public.is_company_owner(uuid) to authenticated;
grant execute on function public.create_additional_organization(text, text) to authenticated;
grant execute on function public.get_platform_organizations_overview() to authenticated;
