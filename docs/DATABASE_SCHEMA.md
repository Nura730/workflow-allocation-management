# Database Schema — WorkFlow

All schema definitions live cleanly inside `supabase/migrations/`:

1. `20261215150000_initial_workflow_schema.sql`
2. `20261215160000_bulk_task_allocation.sql`
3. `20261215170000_announcements_support_and_security_hardening.sql`
4. `20261215200000_task_templates_and_recurring.sql`
5. `20261216110000_remove_mandatory_mfa.sql`
6. `20261216140000_performance_composite_indexes.sql`
7. `20261220150000_saas_multi_tenant_and_subscriptions.sql`

## Core Entity Groups

### Identity, Multi-Tenancy & Access Control
- `companies`: Tenant workspace metadata (`id`, `name`, `slug`, `employee_code_prefix`, `next_employee_seq`, `default_language`, `timezone`).
- `profiles`: User preferences and display metadata (`preferred_language`, `timezone`, `avatar_url`).
- `company_members`: Links `auth.users` to `companies` with `role` (`super_admin`, `owner`, `admin`, `manager`, `team_lead`, `worker`), immutable `employee_code`, `department_id`, `status` (`active`, `suspended`, `invited`).
- `departments`: Company organizational units.
- `platform_admins`: Independent table listing global platform operators allowed to inspect cross-tenant platform metrics.
- `login_activity` & `audit_events`: Immutable authentication and administrative telemetry.

### Projects, Tasks & Collaboration
- `clients`, `projects`: Client directory and project containers with deadlines and manager references.
- `tasks`: Individual worker allocations (`assigned_to`, `project_id`, `priority`, `status`, `deadline`, `custom_fields`). Protected by `enforce_task_update_permissions` trigger.
- `task_submissions`, `task_activity`, `task_comments`, `extension_requests`, `cancellation_requests`, `notifications`.
- `task_templates`, `recurring_task_schedules`, `recurring_task_generation_logs`: Idempotent recurring task engine (`occurrence_key` uniqueness).
- `bulk_import_jobs`: Audit log for spreadsheet task imports.
- `announcements`, `announcement_views`: Targeted announcements and per-user read state.
- `support_tickets`, `support_ticket_comments`, `support_ticket_attachments`: Support workflow linked to private `support-attachments` Storage bucket.

### Commercial SaaS Subscriptions
- `subscription_plans`: Catalog of plans (`free_trial`, `starter`, `professional`, `business`, `enterprise`) storing price cents and hard limits (`max_members`, `max_projects`, `max_tasks`).
- `company_subscriptions`: Per-organization active subscription row (`plan_id`, `status`, `billing_cycle`, `trial_starts_at`, `trial_ends_at`, external billing IDs). Automatically seeded with a 14-day `free_trial` via `trg_companies_default_subscription`.
- `subscription_events`: Append-only subscription lifecycle audit log.

## Key Security Definer RPCs
- `bootstrap_company_workspace(p_company_name, p_full_name)`: Initializes a user's first organization (`super_admin`).
- `create_additional_organization(p_company_name, p_full_name)`: Provisions a 2nd+ isolated organization (`owner`) with automatic 14-day Free Trial.
- `claim_pending_membership()`: Links pre-invited `company_members` rows upon sign-up/login matching user email.
- `submit_task_work(...)` & `review_task_submission(...)`: Atomic submission & approval/rejection workflows.
- `get_platform_organizations_overview()`: Cross-tenant summary returning rows **only** when `public.is_platform_admin()` is true.
