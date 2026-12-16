-- Performance optimization migration: composite & filtered indexes aligned with query patterns
-- Safe & additive; preserves all existing constraints, triggers, and RLS policies.

-- Worker dashboard, worker tasks list, and employee detail task history
create index if not exists tasks_company_assigned_deadline_idx
  on public.tasks (company_id, assigned_to, deadline);

-- Project progress counts & task-by-project filtering
create index if not exists tasks_company_project_status_idx
  on public.tasks (company_id, project_id, status);

-- Company calendar & upcoming deadlines (excluding cancelled tasks)
create index if not exists tasks_company_active_deadline_idx
  on public.tasks (company_id, deadline)
  where status <> 'cancelled';

-- Worker/admin recent activity feeds ordered by created_at desc per company
create index if not exists task_activity_company_created_idx
  on public.task_activity (company_id, created_at desc);

-- Announcement read counts scoped to company + announcement
create index if not exists announcement_views_company_ann_idx
  on public.announcement_views (company_id, announcement_id);

-- Task submissions by task ordered chronologically for quick history drawer
create index if not exists task_submissions_company_task_version_idx
  on public.task_submissions (company_id, task_id, version desc);
