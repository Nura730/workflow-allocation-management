-- Phase 2.2: Task Templates & Recurring Allocations

-- ---------------------------------------------------------------------------
-- 1. Task Templates
-- ---------------------------------------------------------------------------

create table if not exists public.task_templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 140),
  title text not null check (char_length(trim(title)) between 2 and 200),
  description text,
  default_priority text not null default 'medium' check (default_priority in ('low', 'medium', 'high', 'urgent')),
  deadline_offset_hours integer not null default 48 check (deadline_offset_hours >= 1 and deadline_offset_hours <= 8760),
  default_project_id uuid references public.projects(id) on delete set null,
  default_client_id uuid references public.clients(id) on delete set null,
  custom_fields jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists task_templates_company_status_idx
  on public.task_templates (company_id, status, name);

create trigger trg_task_templates_updated_at
  before update on public.task_templates
  for each row execute function public.set_updated_at();

alter table public.task_templates enable row level security;

create policy "task_templates_select_admin"
  on public.task_templates for select
  to authenticated
  using (public.is_company_admin(company_id));

create policy "task_templates_insert_admin"
  on public.task_templates for insert
  to authenticated
  with check (public.is_company_admin(company_id));

create policy "task_templates_update_admin"
  on public.task_templates for update
  to authenticated
  using (public.is_company_admin(company_id))
  with check (public.is_company_admin(company_id));

create policy "task_templates_delete_admin"
  on public.task_templates for delete
  to authenticated
  using (public.is_company_admin(company_id));

-- ---------------------------------------------------------------------------
-- 2. Recurring Task Schedules
-- ---------------------------------------------------------------------------

create table if not exists public.recurring_task_schedules (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  template_id uuid references public.task_templates(id) on delete set null,
  title text not null check (char_length(trim(title)) between 2 and 200),
  description text,
  assigned_to uuid not null references auth.users(id) on delete restrict,
  project_id uuid references public.projects(id) on delete set null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  custom_fields jsonb not null default '{}'::jsonb,
  recurrence_type text not null check (recurrence_type in ('daily', 'weekly', 'monthly', 'custom_interval')),
  interval_value integer not null default 1 check (interval_value >= 1 and interval_value <= 365),
  weekdays integer[] not null default '{}' check (weekdays <@ array[0, 1, 2, 3, 4, 5, 6]),
  monthly_day integer check (monthly_day is null or (monthly_day between 1 and 31)),
  timezone text not null default 'Asia/Kolkata',
  run_time_hhmm text not null default '09:00' check (run_time_hhmm ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  start_date date not null,
  end_date date,
  max_occurrences integer check (max_occurrences is null or max_occurrences >= 1),
  generated_count integer not null default 0 check (generated_count >= 0),
  deadline_offset_hours integer not null default 48 check (deadline_offset_hours >= 1 and deadline_offset_hours <= 8760),
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled', 'completed')),
  next_run_at timestamptz,
  last_run_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);

create index if not exists recurring_schedules_company_status_idx
  on public.recurring_task_schedules (company_id, status, next_run_at);

create index if not exists recurring_schedules_active_due_idx
  on public.recurring_task_schedules (next_run_at)
  where status = 'active';

create trigger trg_recurring_schedules_updated_at
  before update on public.recurring_task_schedules
  for each row execute function public.set_updated_at();

alter table public.recurring_task_schedules enable row level security;

create policy "recurring_schedules_select_admin"
  on public.recurring_task_schedules for select
  to authenticated
  using (public.is_company_admin(company_id));

create policy "recurring_schedules_insert_admin"
  on public.recurring_task_schedules for insert
  to authenticated
  with check (public.is_company_admin(company_id));

create policy "recurring_schedules_update_admin"
  on public.recurring_task_schedules for update
  to authenticated
  using (public.is_company_admin(company_id))
  with check (public.is_company_admin(company_id));

create policy "recurring_schedules_delete_admin"
  on public.recurring_task_schedules for delete
  to authenticated
  using (public.is_company_admin(company_id));

-- ---------------------------------------------------------------------------
-- 3. Link tasks to templates & recurring occurrences (idempotency guard)
-- ---------------------------------------------------------------------------

alter table public.tasks
  add column if not exists template_id uuid references public.task_templates(id) on delete set null,
  add column if not exists recurring_schedule_id uuid references public.recurring_task_schedules(id) on delete set null,
  add column if not exists occurrence_key text;

create unique index if not exists tasks_recurring_occurrence_uidx
  on public.tasks (recurring_schedule_id, occurrence_key)
  where recurring_schedule_id is not null and occurrence_key is not null;

-- Update worker column-protection trigger to include new columns
create or replace function public.enforce_task_update_permissions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_admin boolean;
begin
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
     or new.start_date is distinct from old.start_date
     or new.deadline is distinct from old.deadline
     or new.custom_fields is distinct from old.custom_fields
     or new.is_recurring is distinct from old.is_recurring
     or new.recurrence_rule is distinct from old.recurrence_rule
     or new.template_id is distinct from old.template_id
     or new.recurring_schedule_id is distinct from old.recurring_schedule_id
     or new.occurrence_key is distinct from old.occurrence_key
     or new.approved_at is distinct from old.approved_at
     or new.cancelled_at is distinct from old.cancelled_at then
    raise exception 'Workers cannot modify protected task assignment or deadline fields';
  end if;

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

-- ---------------------------------------------------------------------------
-- 4. Recurring Generation Logs
-- ---------------------------------------------------------------------------

create table if not exists public.recurring_task_generation_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  schedule_id uuid not null references public.recurring_task_schedules(id) on delete cascade,
  occurrence_key text not null,
  scheduled_for timestamptz not null,
  task_id uuid references public.tasks(id) on delete set null,
  status text not null check (status in ('generated', 'skipped_duplicate', 'skipped_inactive', 'failed')),
  attempt_count integer not null default 1 check (attempt_count >= 1),
  error_message text,
  triggered_by text not null default 'cron' check (triggered_by in ('cron', 'manual', 'api')),
  created_at timestamptz not null default now()
);

create unique index if not exists recurring_logs_schedule_occurrence_gen_uidx
  on public.recurring_task_generation_logs (schedule_id, occurrence_key)
  where status = 'generated';

create index if not exists recurring_logs_company_created_idx
  on public.recurring_task_generation_logs (company_id, created_at desc);

create index if not exists recurring_logs_schedule_created_idx
  on public.recurring_task_generation_logs (schedule_id, created_at desc);

alter table public.recurring_task_generation_logs enable row level security;

create policy "recurring_logs_select_admin"
  on public.recurring_task_generation_logs for select
  to authenticated
  using (public.is_company_admin(company_id));

create policy "recurring_logs_insert_admin"
  on public.recurring_task_generation_logs for insert
  to authenticated
  with check (public.is_company_admin(company_id));
