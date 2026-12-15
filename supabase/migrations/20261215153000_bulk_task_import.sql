-- Phase 2.1: Bulk task allocation & spreadsheet import support

alter table public.tasks
  add column if not exists start_date timestamptz;

alter table public.tasks
  drop constraint if exists tasks_deadline_after_start_chk;

alter table public.tasks
  add constraint tasks_deadline_after_start_chk
  check (start_date is null or deadline >= start_date);

create index if not exists tasks_company_title_assignee_idx
  on public.tasks (company_id, lower(title), assigned_to);

-- Protect start_date from worker modification in trigger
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

-- Track bulk import batches & prevent duplicate batch submissions
create table if not exists public.task_import_batches (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  source_type text not null check (source_type in ('csv', 'xlsx', 'manual_bulk')),
  file_name text,
  idempotency_key text not null,
  total_rows integer not null default 0 check (total_rows >= 0),
  imported_count integer not null default 0 check (imported_count >= 0),
  failed_count integer not null default 0 check (failed_count >= 0),
  status text not null default 'completed' check (status in ('completed', 'partial', 'failed')),
  summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (company_id, idempotency_key)
);

create index if not exists task_import_batches_company_created_idx
  on public.task_import_batches (company_id, created_at desc);

alter table public.task_import_batches enable row level security;

create policy "task_import_batches_select_admin"
  on public.task_import_batches for select
  to authenticated
  using (public.is_company_admin(company_id));

create policy "task_import_batches_insert_admin"
  on public.task_import_batches for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and public.is_company_admin(company_id)
  );
