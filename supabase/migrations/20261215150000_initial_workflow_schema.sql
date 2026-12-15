-- WorkFlow initial database schema, triggers, RPCs, and Row Level Security
-- Target: PostgreSQL 17 (Supabase)

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Core tables
-- ---------------------------------------------------------------------------

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  slug text not null unique,
  employee_code_prefix text not null default 'EMP' check (char_length(trim(employee_code_prefix)) between 2 and 10),
  next_employee_seq integer not null default 1 check (next_employee_seq >= 1),
  require_admin_mfa boolean not null default false,
  default_language text not null default 'en' check (default_language in ('en', 'ta')),
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null check (char_length(trim(full_name)) between 1 and 120),
  phone text,
  avatar_url text,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'ta')),
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text,
  created_at timestamptz not null default now(),
  unique (company_id, name)
);

create table public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null check (char_length(trim(full_name)) between 1 and 120),
  role text not null check (role in ('super_admin', 'admin', 'worker')),
  employee_code text not null check (char_length(trim(employee_code)) between 2 and 32),
  department_id uuid references public.departments(id) on delete set null,
  designation text,
  phone text,
  joining_date date,
  status text not null default 'active' check (status in ('active', 'suspended', 'invited')),
  internal_remarks text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, employee_code),
  unique (company_id, email)
);

create unique index company_members_company_user_uidx
  on public.company_members (company_id, user_id)
  where user_id is not null;

create index company_members_user_id_idx on public.company_members (user_id);
create index company_members_company_role_status_idx on public.company_members (company_id, role, status);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  contact_name text,
  contact_email text,
  notes text,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, name)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 140),
  description text,
  manager_id uuid references auth.users(id) on delete set null,
  deadline timestamptz,
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_company_status_idx on public.projects (company_id, status);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  assigned_to uuid not null references auth.users(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  title text not null check (char_length(trim(title)) between 2 and 200),
  description text,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status text not null default 'assigned' check (
    status in ('draft', 'assigned', 'in_progress', 'submitted', 'changes_requested', 'approved', 'cancelled')
  ),
  deadline timestamptz not null,
  custom_fields jsonb not null default '{}'::jsonb,
  is_recurring boolean not null default false,
  recurrence_rule text,
  submitted_at timestamptz,
  approved_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tasks_company_status_deadline_idx on public.tasks (company_id, status, deadline);
create index tasks_company_assigned_to_idx on public.tasks (company_id, assigned_to);
create index tasks_project_id_idx on public.tasks (project_id);

create table public.task_submissions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  submitted_by uuid not null references auth.users(id) on delete restrict,
  version integer not null check (version >= 1),
  drive_url text not null,
  comments text,
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_feedback text,
  submitted_at timestamptz not null default now(),
  unique (task_id, version)
);

create index task_submissions_company_review_idx on public.task_submissions (company_id, review_status, submitted_at desc);
create index task_submissions_task_id_idx on public.task_submissions (task_id, version desc);

create table public.task_activity (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index task_activity_task_created_idx on public.task_activity (task_id, created_at desc);

create table public.extension_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete cascade,
  current_deadline timestamptz not null,
  requested_deadline timestamptz not null,
  reason text not null check (char_length(trim(reason)) >= 5),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz not null default now()
);

create index extension_requests_company_status_idx on public.extension_requests (company_id, status, created_at desc);

create table public.cancellation_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) >= 5),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz not null default now()
);

create index cancellation_requests_company_status_idx on public.cancellation_requests (company_id, status, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index notifications_user_read_idx on public.notifications (user_id, is_read, created_at desc);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 160),
  body text not null,
  target_scope text not null default 'all' check (target_scope in ('all', 'project', 'selected')),
  target_project_id uuid references public.projects(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) >= 1),
  created_at timestamptz not null default now()
);

create index task_comments_task_created_idx on public.task_comments (task_id, created_at asc);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  category text not null default 'general',
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  subject text not null check (char_length(trim(subject)) between 2 and 160),
  description text not null,
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  assigned_to uuid references auth.users(id) on delete set null,
  resolution_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.login_activity (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null default 'login',
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index login_activity_company_created_idx on public.login_activity (company_id, created_at desc);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create index audit_events_company_created_idx on public.audit_events (company_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Timestamp & integrity triggers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_companies_updated_at before update on public.companies for each row execute function public.set_updated_at();
create trigger trg_profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger trg_company_members_updated_at before update on public.company_members for each row execute function public.set_updated_at();
create trigger trg_clients_updated_at before update on public.clients for each row execute function public.set_updated_at();
create trigger trg_projects_updated_at before update on public.projects for each row execute function public.set_updated_at();
create trigger trg_tasks_updated_at before update on public.tasks for each row execute function public.set_updated_at();
create trigger trg_support_tickets_updated_at before update on public.support_tickets for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Authorization & security helper functions
-- ---------------------------------------------------------------------------

create or replace function public.is_active_company_member(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.company_members cm
    where cm.company_id = p_company_id
      and cm.user_id = auth.uid()
      and cm.status = 'active'
  );
$$;

create or replace function public.has_company_role(p_company_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.company_members cm
    where cm.company_id = p_company_id
      and cm.user_id = auth.uid()
      and cm.status = 'active'
      and cm.role = any(p_roles)
  );
$$;

create or replace function public.is_company_admin(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_company_role(p_company_id, array['super_admin', 'admin']);
$$;

-- Prevent workers from tampering with protected task columns even on direct API calls
create or replace function public.enforce_task_update_permissions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_admin boolean;
begin
  -- Allow trusted internal/service operations without an authenticated user JWT
  if auth.uid() is null then
    return new;
  end if;

  v_is_admin := public.is_company_admin(old.company_id);

  if v_is_admin then
    return new;
  end if;

  if old.assigned_to <> auth.uid() then
    raise exception 'Not authorized to modify this task';
  end if;

  if new.company_id is distinct from old.company_id
     or new.project_id is distinct from old.project_id
     or new.assigned_to is distinct from old.assigned_to
     or new.created_by is distinct from old.created_by
     or new.title is distinct from old.title
     or new.description is distinct from old.description
     or new.priority is distinct from old.priority
     or new.deadline is distinct from old.deadline
     or new.custom_fields is distinct from old.custom_fields
     or new.is_recurring is distinct from old.is_recurring
     or new.recurrence_rule is distinct from old.recurrence_rule
     or new.approved_at is distinct from old.approved_at
     or new.cancelled_at is distinct from old.cancelled_at then
    raise exception 'Workers cannot modify protected task assignment or deadline fields';
  end if;

  -- Workers may only move assigned/changes_requested -> in_progress, or in_progress/assigned/changes_requested -> submitted
  if new.status is distinct from old.status then
    if not (
      (old.status in ('assigned', 'changes_requested') and new.status in ('in_progress', 'submitted'))
      or (old.status = 'in_progress' and new.status = 'submitted')
    ) then
      raise exception 'Invalid worker task status transition from % to %', old.status, new.status;
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_enforce_task_update_permissions
  before update on public.tasks
  for each row
  execute function public.enforce_task_update_permissions();

-- ---------------------------------------------------------------------------
-- 4. Auth sync, workspace bootstrap, employee code generator, & task RPCs
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_email text;
begin
  v_email := lower(coalesce(new.email, ''));
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(v_email, '@', 1),
    'WorkFlow User'
  );

  insert into public.profiles (id, email, full_name)
  values (new.id, v_email, v_full_name)
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(nullif(public.profiles.full_name, ''), excluded.full_name);

  -- Automatically bind any pre-provisioned invited company membership matching this email
  update public.company_members
  set user_id = new.id,
      status = case when status = 'invited' then 'active' else status end
  where lower(email) = v_email
    and user_id is null;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create or replace function public.claim_pending_membership()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_full_name text;
  v_company_id uuid;
begin
  if v_uid is null then
    return null;
  end if;

  select lower(email), coalesce(nullif(trim(raw_user_meta_data ->> 'full_name'), ''), split_part(email, '@', 1))
    into v_email, v_full_name
  from auth.users
  where id = v_uid;

  if v_email is null then
    return null;
  end if;

  insert into public.profiles (id, email, full_name)
  values (v_uid, v_email, coalesce(v_full_name, 'WorkFlow User'))
  on conflict (id) do nothing;

  update public.company_members
  set user_id = v_uid,
      status = case when status = 'invited' then 'active' else status end
  where lower(email) = v_email
    and user_id is null;

  select cm.company_id into v_company_id
  from public.company_members cm
  where cm.user_id = v_uid
  order by cm.created_at asc
  limit 1;

  return v_company_id;
end;
$$;

create or replace function public.generate_next_employee_code(p_company_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
  v_seq integer;
  v_code text;
begin
  if auth.uid() is not null and not public.is_company_admin(p_company_id) then
    raise exception 'Only administrators can generate employee codes';
  end if;

  update public.companies
  set next_employee_seq = next_employee_seq + 1
  where id = p_company_id
  returning employee_code_prefix, next_employee_seq - 1
    into v_prefix, v_seq;

  if v_prefix is null then
    raise exception 'Company not found';
  end if;

  v_code := upper(trim(v_prefix)) || '-' || lpad(v_seq::text, 4, '0');
  return v_code;
end;
$$;

create or replace function public.bootstrap_company_workspace(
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
  v_existing_company uuid;
  v_company_id uuid;
  v_slug_base text;
  v_slug text;
  v_code text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if char_length(trim(coalesce(p_company_name, ''))) < 2 then
    raise exception 'Company name must be at least 2 characters';
  end if;

  if char_length(trim(coalesce(p_full_name, ''))) < 2 then
    raise exception 'Full name must be at least 2 characters';
  end if;

  select company_id into v_existing_company
  from public.company_members
  where user_id = v_uid
  limit 1;

  if v_existing_company is not null then
    return v_existing_company;
  end if;

  select lower(email) into v_email from auth.users where id = v_uid;

  insert into public.profiles (id, email, full_name)
  values (v_uid, v_email, trim(p_full_name))
  on conflict (id) do update set full_name = excluded.full_name;

  v_slug_base := regexp_replace(lower(trim(p_company_name)), '[^a-z0-9]+', '-', 'g');
  v_slug_base := trim(both '-' from v_slug_base);
  if v_slug_base = '' then
    v_slug_base := 'company';
  end if;
  v_slug := v_slug_base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  insert into public.companies (name, slug, next_employee_seq)
  values (trim(p_company_name), v_slug, 2)
  returning id into v_company_id;

  v_code := 'EMP-0001';

  insert into public.company_members (
    company_id, user_id, email, full_name, role, employee_code, designation, joining_date, status, created_by
  ) values (
    v_company_id, v_uid, v_email, trim(p_full_name), 'super_admin', v_code, 'Super Administrator', current_date, 'active', v_uid
  );

  insert into public.audit_events (company_id, actor_id, action, target_type, target_id, after_data)
  values (
    v_company_id,
    v_uid,
    'company.bootstrapped',
    'company',
    v_company_id::text,
    jsonb_build_object('company_name', trim(p_company_name), 'super_admin_email', v_email)
  );

  return v_company_id;
end;
$$;

-- Transactional worker submission RPC (creates submission, updates task status, logs activity, notifies admins)
create or replace function public.submit_task_work(
  p_task_id uuid,
  p_drive_url text,
  p_comments text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_task public.tasks%rowtype;
  v_next_version integer;
  v_submission_id uuid;
  v_admin record;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_task
  from public.tasks
  where id = p_task_id
  for update;

  if not found then
    raise exception 'Task not found';
  end if;

  if not public.is_active_company_member(v_task.company_id) then
    raise exception 'Account is not active in this company';
  end if;

  if v_task.assigned_to <> v_uid then
    raise exception 'Only the assigned worker can submit work for this task';
  end if;

  if v_task.status not in ('assigned', 'in_progress', 'changes_requested') then
    raise exception 'Task cannot accept submissions in status: %', v_task.status;
  end if;

  select coalesce(max(version), 0) + 1 into v_next_version
  from public.task_submissions
  where task_id = p_task_id;

  insert into public.task_submissions (
    company_id, task_id, submitted_by, version, drive_url, comments, review_status
  ) values (
    v_task.company_id, p_task_id, v_uid, v_next_version, trim(p_drive_url), nullif(trim(coalesce(p_comments, '')), ''), 'pending'
  ) returning id into v_submission_id;

  update public.tasks
  set status = 'submitted',
      submitted_at = now()
  where id = p_task_id;

  insert into public.task_activity (company_id, task_id, actor_id, event_type, summary, metadata)
  values (
    v_task.company_id,
    p_task_id,
    v_uid,
    'submission.created',
    format('Submitted work (v%s) for review', v_next_version),
    jsonb_build_object('submission_id', v_submission_id, 'version', v_next_version)
  );

  for v_admin in
    select cm.user_id
    from public.company_members cm
    where cm.company_id = v_task.company_id
      and cm.status = 'active'
      and cm.role in ('super_admin', 'admin')
      and cm.user_id is not null
  loop
    insert into public.notifications (company_id, user_id, type, title, message, link)
    values (
      v_task.company_id,
      v_admin.user_id,
      'submission_received',
      'New work submission received',
      format('Submission v%s received for "%s"', v_next_version, v_task.title),
      format('/admin/tasks/%s', p_task_id)
    );
  end loop;

  return v_submission_id;
end;
$$;

-- Transactional admin review RPC (approve or reject submission)
create or replace function public.review_task_submission(
  p_submission_id uuid,
  p_decision text,
  p_feedback text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_sub public.task_submissions%rowtype;
  v_task public.tasks%rowtype;
  v_clean_feedback text := nullif(trim(coalesce(p_feedback, '')), '');
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;

  if p_decision = 'rejected' and v_clean_feedback is null then
    raise exception 'Rejection feedback is required';
  end if;

  select * into v_sub
  from public.task_submissions
  where id = p_submission_id
  for update;

  if not found then
    raise exception 'Submission not found';
  end if;

  if not public.is_company_admin(v_sub.company_id) then
    raise exception 'Only administrators can review submissions';
  end if;

  if v_sub.review_status <> 'pending' then
    raise exception 'This submission has already been reviewed';
  end if;

  select * into v_task
  from public.tasks
  where id = v_sub.task_id
  for update;

  update public.task_submissions
  set review_status = p_decision,
      reviewed_by = v_uid,
      reviewed_at = now(),
      review_feedback = v_clean_feedback
  where id = p_submission_id;

  if p_decision = 'approved' then
    update public.tasks
    set status = 'approved',
        approved_at = now()
    where id = v_task.id;
  else
    update public.tasks
    set status = 'changes_requested'
    where id = v_task.id;
  end if;

  insert into public.task_activity (company_id, task_id, actor_id, event_type, summary, metadata)
  values (
    v_task.company_id,
    v_task.id,
    v_uid,
    case when p_decision = 'approved' then 'submission.approved' else 'submission.rejected' end,
    case when p_decision = 'approved'
      then format('Approved submission v%s', v_sub.version)
      else format('Requested changes on submission v%s', v_sub.version)
    end,
    jsonb_build_object('submission_id', p_submission_id, 'decision', p_decision, 'feedback', v_clean_feedback)
  );

  insert into public.audit_events (company_id, actor_id, action, target_type, target_id, after_data)
  values (
    v_task.company_id,
    v_uid,
    case when p_decision = 'approved' then 'submission.approved' else 'submission.rejected' end,
    'task_submission',
    p_submission_id::text,
    jsonb_build_object('task_id', v_task.id, 'decision', p_decision)
  );

  insert into public.notifications (company_id, user_id, type, title, message, link)
  values (
    v_task.company_id,
    v_task.assigned_to,
    case when p_decision = 'approved' then 'submission_approved' else 'submission_rejected' end,
    case when p_decision = 'approved' then 'Work submission approved' else 'Changes requested on your submission' end,
    case when p_decision = 'approved'
      then format('Your submission for "%s" has been approved.', v_task.title)
      else format('Changes requested on "%s": %s', v_task.title, coalesce(v_clean_feedback, 'Please review feedback.'))
    end,
    format('/worker/tasks/%s', v_task.id)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Enable Row Level Security and define policies
-- ---------------------------------------------------------------------------

alter table public.companies enable row level security;
alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.company_members enable row level security;
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.task_submissions enable row level security;
alter table public.task_activity enable row level security;
alter table public.extension_requests enable row level security;
alter table public.cancellation_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.announcements enable row level security;
alter table public.task_comments enable row level security;
alter table public.support_tickets enable row level security;
alter table public.login_activity enable row level security;
alter table public.audit_events enable row level security;

-- companies
create policy "companies_select_member"
  on public.companies for select
  to authenticated
  using (public.is_active_company_member(id));

create policy "companies_update_super_admin"
  on public.companies for update
  to authenticated
  using (public.has_company_role(id, array['super_admin']))
  with check (public.has_company_role(id, array['super_admin']));

-- profiles
create policy "profiles_select_self_or_colleague"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.company_members me
      join public.company_members them on them.company_id = me.company_id
      where me.user_id = auth.uid()
        and me.status = 'active'
        and me.role in ('super_admin', 'admin')
        and them.user_id = profiles.id
    )
  );

create policy "profiles_update_self"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- departments
create policy "departments_select_member"
  on public.departments for select
  to authenticated
  using (public.is_active_company_member(company_id));

create policy "departments_manage_admin"
  on public.departments for all
  to authenticated
  using (public.is_company_admin(company_id))
  with check (public.is_company_admin(company_id));

-- company_members
create policy "company_members_select_self_or_admin"
  on public.company_members for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_company_admin(company_id)
  );

create policy "company_members_insert_admin"
  on public.company_members for insert
  to authenticated
  with check (
    public.has_company_role(company_id, array['super_admin'])
    or (public.has_company_role(company_id, array['admin']) and role = 'worker')
  );

create policy "company_members_update_admin"
  on public.company_members for update
  to authenticated
  using (
    public.has_company_role(company_id, array['super_admin'])
    or (public.has_company_role(company_id, array['admin']) and role = 'worker')
  )
  with check (
    public.has_company_role(company_id, array['super_admin'])
    or (public.has_company_role(company_id, array['admin']) and role = 'worker')
  );

-- clients
create policy "clients_select_admin"
  on public.clients for select
  to authenticated
  using (public.is_company_admin(company_id));

create policy "clients_manage_admin"
  on public.clients for all
  to authenticated
  using (public.is_company_admin(company_id))
  with check (public.is_company_admin(company_id));

-- projects
create policy "projects_select_admin_or_assigned_worker"
  on public.projects for select
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (
      public.is_active_company_member(company_id)
      and exists (
        select 1 from public.tasks t
        where t.project_id = projects.id
          and t.assigned_to = auth.uid()
      )
    )
  );

create policy "projects_manage_admin"
  on public.projects for all
  to authenticated
  using (public.is_company_admin(company_id))
  with check (public.is_company_admin(company_id));

-- tasks
create policy "tasks_select_admin_or_assignee"
  on public.tasks for select
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and assigned_to = auth.uid())
  );

create policy "tasks_insert_admin"
  on public.tasks for insert
  to authenticated
  with check (public.is_company_admin(company_id));

create policy "tasks_update_admin_or_assignee"
  on public.tasks for update
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and assigned_to = auth.uid())
  )
  with check (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and assigned_to = auth.uid())
  );

create policy "tasks_delete_admin"
  on public.tasks for delete
  to authenticated
  using (public.is_company_admin(company_id));

-- task_submissions
create policy "submissions_select_admin_or_owner"
  on public.task_submissions for select
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (
      public.is_active_company_member(company_id)
      and exists (
        select 1 from public.tasks t
        where t.id = task_submissions.task_id
          and t.assigned_to = auth.uid()
      )
    )
  );

create policy "submissions_insert_worker_own_task"
  on public.task_submissions for insert
  to authenticated
  with check (
    submitted_by = auth.uid()
    and public.is_active_company_member(company_id)
    and exists (
      select 1 from public.tasks t
      where t.id = task_submissions.task_id
        and t.company_id = task_submissions.company_id
        and t.assigned_to = auth.uid()
    )
  );

create policy "submissions_update_admin"
  on public.task_submissions for update
  to authenticated
  using (public.is_company_admin(company_id))
  with check (public.is_company_admin(company_id));

-- task_activity (append-only for active company members with task visibility)
create policy "task_activity_select_visible"
  on public.task_activity for select
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (
      public.is_active_company_member(company_id)
      and exists (
        select 1 from public.tasks t
        where t.id = task_activity.task_id
          and t.assigned_to = auth.uid()
      )
    )
  );

create policy "task_activity_insert_actor"
  on public.task_activity for insert
  to authenticated
  with check (
    actor_id = auth.uid()
    and (
      public.is_company_admin(company_id)
      or (
        public.is_active_company_member(company_id)
        and exists (
          select 1 from public.tasks t
          where t.id = task_activity.task_id
            and t.assigned_to = auth.uid()
        )
      )
    )
  );

-- extension_requests
create policy "extension_requests_select_admin_or_requester"
  on public.extension_requests for select
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and requested_by = auth.uid())
  );

create policy "extension_requests_insert_worker"
  on public.extension_requests for insert
  to authenticated
  with check (
    requested_by = auth.uid()
    and public.is_active_company_member(company_id)
    and exists (
      select 1 from public.tasks t
      where t.id = extension_requests.task_id
        and t.company_id = extension_requests.company_id
        and t.assigned_to = auth.uid()
    )
  );

create policy "extension_requests_update_admin"
  on public.extension_requests for update
  to authenticated
  using (public.is_company_admin(company_id))
  with check (public.is_company_admin(company_id));

-- cancellation_requests
create policy "cancellation_requests_select_admin_or_requester"
  on public.cancellation_requests for select
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and requested_by = auth.uid())
  );

create policy "cancellation_requests_insert_worker"
  on public.cancellation_requests for insert
  to authenticated
  with check (
    requested_by = auth.uid()
    and public.is_active_company_member(company_id)
    and exists (
      select 1 from public.tasks t
      where t.id = cancellation_requests.task_id
        and t.company_id = cancellation_requests.company_id
        and t.assigned_to = auth.uid()
    )
  );

create policy "cancellation_requests_update_admin"
  on public.cancellation_requests for update
  to authenticated
  using (public.is_company_admin(company_id))
  with check (public.is_company_admin(company_id));

-- notifications
create policy "notifications_select_own"
  on public.notifications for select
  to authenticated
  using (user_id = auth.uid());

create policy "notifications_insert_admin"
  on public.notifications for insert
  to authenticated
  with check (public.is_company_admin(company_id));

create policy "notifications_update_own"
  on public.notifications for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- announcements
create policy "announcements_select_member"
  on public.announcements for select
  to authenticated
  using (public.is_active_company_member(company_id));

create policy "announcements_manage_admin"
  on public.announcements for all
  to authenticated
  using (public.is_company_admin(company_id))
  with check (public.is_company_admin(company_id));

-- task_comments
create policy "task_comments_select_visible"
  on public.task_comments for select
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (
      public.is_active_company_member(company_id)
      and exists (
        select 1 from public.tasks t
        where t.id = task_comments.task_id
          and t.assigned_to = auth.uid()
      )
    )
  );

create policy "task_comments_insert_visible"
  on public.task_comments for insert
  to authenticated
  with check (
    author_id = auth.uid()
    and (
      public.is_company_admin(company_id)
      or (
        public.is_active_company_member(company_id)
        and exists (
          select 1 from public.tasks t
          where t.id = task_comments.task_id
            and t.assigned_to = auth.uid()
        )
      )
    )
  );

-- support_tickets
create policy "support_tickets_select_admin_or_owner"
  on public.support_tickets for select
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and created_by = auth.uid())
  );

create policy "support_tickets_insert_member"
  on public.support_tickets for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and public.is_active_company_member(company_id)
  );

create policy "support_tickets_update_admin_or_owner"
  on public.support_tickets for update
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and created_by = auth.uid())
  )
  with check (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and created_by = auth.uid())
  );

-- login_activity
create policy "login_activity_select_own_or_super_admin"
  on public.login_activity for select
  to authenticated
  using (
    user_id = auth.uid()
    or (company_id is not null and public.has_company_role(company_id, array['super_admin', 'admin']))
  );

create policy "login_activity_insert_own"
  on public.login_activity for insert
  to authenticated
  with check (user_id = auth.uid());

-- audit_events (append-only; readable by super_admin and admin within company)
create policy "audit_events_select_admin"
  on public.audit_events for select
  to authenticated
  using (public.has_company_role(company_id, array['super_admin', 'admin']));

create policy "audit_events_insert_admin"
  on public.audit_events for insert
  to authenticated
  with check (
    actor_id = auth.uid()
    and public.is_company_admin(company_id)
  );
