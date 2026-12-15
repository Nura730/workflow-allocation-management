-- Phase 3 / Final Readiness:
-- 1. Complete Announcements (scheduling, department targeting, read/unread views)
-- 2. Complete Support Tickets (waiting_for_response status, comments, private storage attachments)
-- 3. Remediate Supabase security & performance linter findings

-- ---------------------------------------------------------------------------
-- 1. Complete Announcements
-- ---------------------------------------------------------------------------

alter table public.announcements
  drop constraint if exists announcements_target_scope_check;

alter table public.announcements
  add constraint announcements_target_scope_check
  check (target_scope in ('all', 'departments', 'project', 'selected'));

alter table public.announcements
  add column if not exists target_department_ids uuid[] not null default '{}',
  add column if not exists status text not null default 'published' check (status in ('draft', 'scheduled', 'published', 'archived')),
  add column if not exists published_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

update public.announcements
set published_at = coalesce(published_at, created_at)
where status = 'published' and published_at is null;

create index if not exists announcements_company_status_pub_idx
  on public.announcements (company_id, status, published_at desc);

drop trigger if exists trg_announcements_updated_at on public.announcements;
create trigger trg_announcements_updated_at
  before update on public.announcements
  for each row execute function public.set_updated_at();

create table if not exists public.announcement_views (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  unique (announcement_id, user_id)
);

create index if not exists announcement_views_user_idx
  on public.announcement_views (user_id, announcement_id);

alter table public.announcement_views enable row level security;

create policy "announcement_views_select_own_or_admin"
  on public.announcement_views for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_company_admin(company_id)
  );

create policy "announcement_views_insert_own"
  on public.announcement_views for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_active_company_member(company_id)
  );

-- ---------------------------------------------------------------------------
-- 2. Complete Support Tickets & Attachments Storage
-- ---------------------------------------------------------------------------

alter table public.support_tickets
  drop constraint if exists support_tickets_status_check;

alter table public.support_tickets
  add constraint support_tickets_status_check
  check (status in ('open', 'in_progress', 'waiting_for_response', 'resolved', 'closed'));

create index if not exists support_tickets_company_status_idx
  on public.support_tickets (company_id, status, created_at desc);

create table if not exists public.support_ticket_comments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) >= 1),
  created_at timestamptz not null default now()
);

create index if not exists support_ticket_comments_ticket_idx
  on public.support_ticket_comments (ticket_id, created_at asc);

alter table public.support_ticket_comments enable row level security;

create policy "ticket_comments_select_admin_or_owner"
  on public.support_ticket_comments for select
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (
      public.is_active_company_member(company_id)
      and exists (
        select 1 from public.support_tickets st
        where st.id = support_ticket_comments.ticket_id
          and st.created_by = (select auth.uid())
      )
    )
  );

create policy "ticket_comments_insert_admin_or_owner"
  on public.support_ticket_comments for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      public.is_company_admin(company_id)
      or (
        public.is_active_company_member(company_id)
        and exists (
          select 1 from public.support_tickets st
          where st.id = support_ticket_comments.ticket_id
            and st.company_id = support_ticket_comments.company_id
            and st.created_by = (select auth.uid())
        )
      )
    )
  );

create table if not exists public.support_ticket_attachments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  file_name text not null check (char_length(trim(file_name)) between 1 and 255),
  mime_type text not null,
  file_size integer not null check (file_size > 0 and file_size <= 5242880),
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists support_ticket_attachments_ticket_idx
  on public.support_ticket_attachments (ticket_id, created_at asc);

alter table public.support_ticket_attachments enable row level security;

create policy "ticket_attachments_select_admin_or_owner"
  on public.support_ticket_attachments for select
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (
      public.is_active_company_member(company_id)
      and exists (
        select 1 from public.support_tickets st
        where st.id = support_ticket_attachments.ticket_id
          and st.created_by = (select auth.uid())
      )
    )
  );

create policy "ticket_attachments_insert_admin_or_owner"
  on public.support_ticket_attachments for insert
  to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and (
      public.is_company_admin(company_id)
      or (
        public.is_active_company_member(company_id)
        and exists (
          select 1 from public.support_tickets st
          where st.id = support_ticket_attachments.ticket_id
            and st.company_id = support_ticket_attachments.company_id
            and st.created_by = (select auth.uid())
        )
      )
    )
  );

-- Private storage bucket for support ticket attachments (5 MB max, safe MIME types)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'support-attachments',
  'support-attachments',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain', 'text/csv']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain', 'text/csv'];

-- Storage path convention: <company_id>/<ticket_id>/<user_id>/<filename>
drop policy if exists "support_attachments_storage_select" on storage.objects;
create policy "support_attachments_storage_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'support-attachments'
    and array_length(storage.foldername(name), 1) >= 3
    and (
      public.is_company_admin(((storage.foldername(name))[1])::uuid)
      or exists (
        select 1
        from public.support_tickets st
        where st.id = ((storage.foldername(name))[2])::uuid
          and st.company_id = ((storage.foldername(name))[1])::uuid
          and st.created_by = (select auth.uid())
          and public.is_active_company_member(st.company_id)
      )
    )
  );

drop policy if exists "support_attachments_storage_insert" on storage.objects;
create policy "support_attachments_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'support-attachments'
    and array_length(storage.foldername(name), 1) >= 3
    and (storage.foldername(name))[3] = (select auth.uid())::text
    and (
      public.is_company_admin(((storage.foldername(name))[1])::uuid)
      or exists (
        select 1
        from public.support_tickets st
        where st.id = ((storage.foldername(name))[2])::uuid
          and st.company_id = ((storage.foldername(name))[1])::uuid
          and st.created_by = (select auth.uid())
          and public.is_active_company_member(st.company_id)
      )
    )
  );

drop policy if exists "support_attachments_storage_delete" on storage.objects;
create policy "support_attachments_storage_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'support-attachments'
    and array_length(storage.foldername(name), 1) >= 1
    and public.is_company_admin(((storage.foldername(name))[1])::uuid)
  );

-- ---------------------------------------------------------------------------
-- 3. Security Hardening: search_path & function EXECUTE privileges
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Revoke anon/public execution from all SECURITY DEFINER functions
revoke all on function public.bootstrap_company_workspace(text, text) from anon, public;
revoke all on function public.claim_pending_membership() from anon, public;
revoke all on function public.generate_next_employee_code(uuid) from anon, public;
revoke all on function public.submit_task_work(uuid, text, text) from anon, public;
revoke all on function public.review_task_submission(uuid, text, text) from anon, public;
revoke all on function public.is_active_company_member(uuid) from anon, public;
revoke all on function public.has_company_role(uuid, text[]) from anon, public;
revoke all on function public.is_company_admin(uuid) from anon, public;
revoke all on function public.enforce_task_update_permissions() from anon, authenticated, public;
revoke all on function public.handle_new_auth_user() from anon, authenticated, public;

grant execute on function public.bootstrap_company_workspace(text, text) to authenticated;
grant execute on function public.claim_pending_membership() to authenticated;
grant execute on function public.generate_next_employee_code(uuid) to authenticated;
grant execute on function public.submit_task_work(uuid, text, text) to authenticated;
grant execute on function public.review_task_submission(uuid, text, text) to authenticated;
grant execute on function public.is_active_company_member(uuid) to authenticated;
grant execute on function public.has_company_role(uuid, text[]) to authenticated;
grant execute on function public.is_company_admin(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Eliminate multiple permissive SELECT policies & optimize auth.uid() initplan
-- ---------------------------------------------------------------------------

-- departments: split for all into insert/update/delete
drop policy if exists "departments_manage_admin" on public.departments;
create policy "departments_insert_admin" on public.departments for insert to authenticated with check (public.is_company_admin(company_id));
create policy "departments_update_admin" on public.departments for update to authenticated using (public.is_company_admin(company_id)) with check (public.is_company_admin(company_id));
create policy "departments_delete_admin" on public.departments for delete to authenticated using (public.is_company_admin(company_id));

-- clients: split for all into insert/update/delete
drop policy if exists "clients_manage_admin" on public.clients;
create policy "clients_insert_admin" on public.clients for insert to authenticated with check (public.is_company_admin(company_id));
create policy "clients_update_admin" on public.clients for update to authenticated using (public.is_company_admin(company_id)) with check (public.is_company_admin(company_id));
create policy "clients_delete_admin" on public.clients for delete to authenticated using (public.is_company_admin(company_id));

-- projects: split for all into insert/update/delete + optimize auth.uid()
drop policy if exists "projects_manage_admin" on public.projects;
create policy "projects_insert_admin" on public.projects for insert to authenticated with check (public.is_company_admin(company_id));
create policy "projects_update_admin" on public.projects for update to authenticated using (public.is_company_admin(company_id)) with check (public.is_company_admin(company_id));
create policy "projects_delete_admin" on public.projects for delete to authenticated using (public.is_company_admin(company_id));

drop policy if exists "projects_select_admin_or_assigned_worker" on public.projects;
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
          and t.assigned_to = (select auth.uid())
      )
    )
  );

-- announcements: split for all into insert/update/delete + restrict workers to published/in-window
drop policy if exists "announcements_manage_admin" on public.announcements;
create policy "announcements_insert_admin" on public.announcements for insert to authenticated with check (public.is_company_admin(company_id));
create policy "announcements_update_admin" on public.announcements for update to authenticated using (public.is_company_admin(company_id)) with check (public.is_company_admin(company_id));
create policy "announcements_delete_admin" on public.announcements for delete to authenticated using (public.is_company_admin(company_id));

drop policy if exists "announcements_select_member" on public.announcements;
create policy "announcements_select_member"
  on public.announcements for select
  to authenticated
  using (
    public.is_company_admin(company_id)
    or (
      public.is_active_company_member(company_id)
      and status in ('published', 'scheduled')
      and (published_at is null or published_at <= now())
      and (expires_at is null or expires_at > now())
      and (
        target_scope <> 'departments'
        or exists (
          select 1 from public.company_members cm
          where cm.company_id = announcements.company_id
            and cm.user_id = (select auth.uid())
            and cm.status = 'active'
            and cm.department_id = any(announcements.target_department_ids)
        )
      )
    )
  );

-- Optimize initplan (select auth.uid()) on core policies
drop policy if exists "profiles_select_self_or_colleague" on public.profiles;
create policy "profiles_select_self_or_colleague"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1
      from public.company_members me
      join public.company_members them on them.company_id = me.company_id
      where me.user_id = (select auth.uid())
        and me.status = 'active'
        and me.role in ('super_admin', 'admin')
        and them.user_id = profiles.id
    )
  );

drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "company_members_select_self_or_admin" on public.company_members;
create policy "company_members_select_self_or_admin"
  on public.company_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_company_admin(company_id));

drop policy if exists "tasks_select_admin_or_assignee" on public.tasks;
create policy "tasks_select_admin_or_assignee"
  on public.tasks for select to authenticated
  using (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and assigned_to = (select auth.uid()))
  );

drop policy if exists "tasks_update_admin_or_assignee" on public.tasks;
create policy "tasks_update_admin_or_assignee"
  on public.tasks for update to authenticated
  using (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and assigned_to = (select auth.uid()))
  )
  with check (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and assigned_to = (select auth.uid()))
  );

drop policy if exists "submissions_select_admin_or_owner" on public.task_submissions;
create policy "submissions_select_admin_or_owner"
  on public.task_submissions for select to authenticated
  using (
    public.is_company_admin(company_id)
    or (
      public.is_active_company_member(company_id)
      and exists (
        select 1 from public.tasks t
        where t.id = task_submissions.task_id
          and t.assigned_to = (select auth.uid())
      )
    )
  );

drop policy if exists "submissions_insert_worker_own_task" on public.task_submissions;
create policy "submissions_insert_worker_own_task"
  on public.task_submissions for insert to authenticated
  with check (
    submitted_by = (select auth.uid())
    and public.is_active_company_member(company_id)
    and exists (
      select 1 from public.tasks t
      where t.id = task_submissions.task_id
        and t.company_id = task_submissions.company_id
        and t.assigned_to = (select auth.uid())
    )
  );

drop policy if exists "task_activity_select_visible" on public.task_activity;
create policy "task_activity_select_visible"
  on public.task_activity for select to authenticated
  using (
    public.is_company_admin(company_id)
    or (
      public.is_active_company_member(company_id)
      and exists (
        select 1 from public.tasks t
        where t.id = task_activity.task_id
          and t.assigned_to = (select auth.uid())
      )
    )
  );

drop policy if exists "task_activity_insert_actor" on public.task_activity;
create policy "task_activity_insert_actor"
  on public.task_activity for insert to authenticated
  with check (
    actor_id = (select auth.uid())
    and (
      public.is_company_admin(company_id)
      or (
        public.is_active_company_member(company_id)
        and exists (
          select 1 from public.tasks t
          where t.id = task_activity.task_id
            and t.assigned_to = (select auth.uid())
        )
      )
    )
  );

drop policy if exists "extension_requests_select_admin_or_requester" on public.extension_requests;
create policy "extension_requests_select_admin_or_requester"
  on public.extension_requests for select to authenticated
  using (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and requested_by = (select auth.uid()))
  );

drop policy if exists "extension_requests_insert_worker" on public.extension_requests;
create policy "extension_requests_insert_worker"
  on public.extension_requests for insert to authenticated
  with check (
    requested_by = (select auth.uid())
    and public.is_active_company_member(company_id)
    and exists (
      select 1 from public.tasks t
      where t.id = extension_requests.task_id
        and t.company_id = extension_requests.company_id
        and t.assigned_to = (select auth.uid())
    )
  );

drop policy if exists "cancellation_requests_select_admin_or_requester" on public.cancellation_requests;
create policy "cancellation_requests_select_admin_or_requester"
  on public.cancellation_requests for select to authenticated
  using (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and requested_by = (select auth.uid()))
  );

drop policy if exists "cancellation_requests_insert_worker" on public.cancellation_requests;
create policy "cancellation_requests_insert_worker"
  on public.cancellation_requests for insert to authenticated
  with check (
    requested_by = (select auth.uid())
    and public.is_active_company_member(company_id)
    and exists (
      select 1 from public.tasks t
      where t.id = cancellation_requests.task_id
        and t.company_id = cancellation_requests.company_id
        and t.assigned_to = (select auth.uid())
    )
  );

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own"
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "task_comments_select_visible" on public.task_comments;
create policy "task_comments_select_visible"
  on public.task_comments for select to authenticated
  using (
    public.is_company_admin(company_id)
    or (
      public.is_active_company_member(company_id)
      and exists (
        select 1 from public.tasks t
        where t.id = task_comments.task_id
          and t.assigned_to = (select auth.uid())
      )
    )
  );

drop policy if exists "task_comments_insert_visible" on public.task_comments;
create policy "task_comments_insert_visible"
  on public.task_comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      public.is_company_admin(company_id)
      or (
        public.is_active_company_member(company_id)
        and exists (
          select 1 from public.tasks t
          where t.id = task_comments.task_id
            and t.assigned_to = (select auth.uid())
        )
      )
    )
  );

drop policy if exists "support_tickets_select_admin_or_owner" on public.support_tickets;
create policy "support_tickets_select_admin_or_owner"
  on public.support_tickets for select to authenticated
  using (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and created_by = (select auth.uid()))
  );

drop policy if exists "support_tickets_insert_member" on public.support_tickets;
create policy "support_tickets_insert_member"
  on public.support_tickets for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.is_active_company_member(company_id)
  );

drop policy if exists "support_tickets_update_admin_or_owner" on public.support_tickets;
create policy "support_tickets_update_admin_or_owner"
  on public.support_tickets for update to authenticated
  using (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and created_by = (select auth.uid()))
  )
  with check (
    public.is_company_admin(company_id)
    or (public.is_active_company_member(company_id) and created_by = (select auth.uid()))
  );

drop policy if exists "login_activity_select_own_or_super_admin" on public.login_activity;
create policy "login_activity_select_own_or_super_admin"
  on public.login_activity for select to authenticated
  using (
    user_id = (select auth.uid())
    or (company_id is not null and public.has_company_role(company_id, array['super_admin', 'admin']))
  );

drop policy if exists "login_activity_insert_own" on public.login_activity;
create policy "login_activity_insert_own"
  on public.login_activity for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "audit_events_insert_admin" on public.audit_events;
create policy "audit_events_insert_admin"
  on public.audit_events for insert to authenticated
  with check (actor_id = (select auth.uid()) and public.is_company_admin(company_id));

drop policy if exists "task_import_batches_insert_admin" on public.task_import_batches;
create policy "task_import_batches_insert_admin"
  on public.task_import_batches for insert to authenticated
  with check (created_by = (select auth.uid()) and public.is_company_admin(company_id));

-- ---------------------------------------------------------------------------
-- 5. Covering Foreign Key Indexes for Query Performance
-- ---------------------------------------------------------------------------

create index if not exists idx_tasks_created_by on public.tasks (created_by);
create index if not exists idx_tasks_template_id on public.tasks (template_id);
create index if not exists idx_task_submissions_submitted_by on public.task_submissions (submitted_by);
create index if not exists idx_task_submissions_reviewed_by on public.task_submissions (reviewed_by);
create index if not exists idx_projects_client_id on public.projects (client_id);
create index if not exists idx_projects_manager_id on public.projects (manager_id);
create index if not exists idx_company_members_department_id on public.company_members (department_id);
create index if not exists idx_extension_requests_task_id on public.extension_requests (task_id);
create index if not exists idx_extension_requests_requested_by on public.extension_requests (requested_by);
create index if not exists idx_cancellation_requests_task_id on public.cancellation_requests (task_id);
create index if not exists idx_cancellation_requests_requested_by on public.cancellation_requests (requested_by);
create index if not exists idx_task_activity_actor_id on public.task_activity (actor_id);
create index if not exists idx_task_comments_author_id on public.task_comments (author_id);
create index if not exists idx_notifications_company_id on public.notifications (company_id);
create index if not exists idx_audit_events_actor_id on public.audit_events (actor_id);
create index if not exists idx_login_activity_user_id on public.login_activity (user_id);
create index if not exists idx_support_tickets_created_by on public.support_tickets (created_by);
create index if not exists idx_support_tickets_assigned_to on public.support_tickets (assigned_to);
create index if not exists idx_support_ticket_comments_company_id on public.support_ticket_comments (company_id);
create index if not exists idx_support_ticket_attachments_company_id on public.support_ticket_attachments (company_id);
create index if not exists idx_announcement_views_company_id on public.announcement_views (company_id);
