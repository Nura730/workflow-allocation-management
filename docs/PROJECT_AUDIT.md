# WorkFlow — Comprehensive Project Audit (Phase 0)

**Date:** 2026-12-20  
**Branch:** `feature/product-experience-upgrade` (`eab70cd`)  
**Stack:** Next.js 16.5.1 (App Router, `cacheComponents`), React 19.3.1, TypeScript 5, Tailwind CSS 4.3.3, Supabase Auth / PostgreSQL 17 / RLS / Storage

---

## 1. Existing Architecture Overview

- **Frontend App Router (`frontend/src/app/`):**
  - Public & Auth routes: `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/onboarding`, `/suspended`, `/auth/callback`, `/auth/confirm`, `/mfa-setup` (redirects cleanly to `/dashboard`).
  - Role-scoped workspaces inside `(dashboard)/layout.tsx`:
    - `/super-admin`, `/super-admin/audit`
    - `/admin`, `/admin/employees`, `/admin/employees/[id]`, `/admin/projects`, `/admin/tasks`, `/admin/tasks/[id]`, `/admin/tasks/bulk`, `/admin/task-templates`, `/admin/tasks/recurring`, `/admin/submissions`, `/admin/calendar`, `/admin/reports`, `/admin/announcements`, `/admin/support`, `/admin/support/[id]`, `/admin/notifications`
    - `/worker`, `/worker/tasks`, `/worker/tasks/[id]`, `/worker/calendar`, `/worker/announcements`, `/worker/support`, `/worker/support/[id]`, `/worker/notifications`
  - API Route Handlers: `/api/search`, `/api/tasks/[id]`, `/api/admin/reports/export`, `/api/admin/tasks/bulk/template`, `/api/admin/tasks/bulk/parse`, `/api/admin/tasks/bulk/import`, `/api/cron/recurring-tasks`, `/api/support/tickets/[id]/attachments`.
- **Server Auth & Tenancy (`src/lib/auth/session.ts`, `src/lib/supabase/proxy.ts`):**
  - `proxy.ts` validates session presence with fast cookie check + `getClaims()`.
  - `getAuthContext()` enforces `await connection()`, validates session via `getUser()`, fetches `profile` and active `company_members` + `departments` + `companies`, resolves language preference (`wf_lang` cookie / profile / company default).
  - Email + password authentication only (mandatory MFA removed cleanly in `eab70cd`).
- **Database Schema (`supabase/migrations/`):**
  - 6 migrations defining `companies`, `profiles`, `departments`, `company_members`, `clients`, `projects`, `tasks`, `task_submissions`, `task_activity`, `extension_requests`, `cancellation_requests`, `notifications`, `announcements`, `announcement_views`, `task_comments`, `support_tickets`, `support_ticket_comments`, `support_ticket_attachments`, `login_activity`, `audit_events`, `task_import_batches`, `task_templates`, `recurring_task_schedules`, `recurring_task_generation_logs`, private Storage bucket `support-attachments`, transactional RPCs (`submit_task_work`, `review_task_submission`, `claim_pending_membership`, `bootstrap_company_workspace`), and Row Level Security across all tables.

---

## 2. Implemented Features Inventory

| Domain | Status | Evidence in Code |
| --- | --- | --- |
| Auth & Session Security | Complete (Email/Password) | `(auth)/*`, `session.ts`, `proxy.ts`, `rate-limit.ts`, `login_activity` |
| RBAC & RLS Isolation | Solid (3 roles) | `enforce_task_update_permissions` trigger, `is_company_admin()`, `has_company_role()` |
| Employee & Department Management | Implemented (Single-create + Edit) | `admin/employees/*`, `features/employees/actions.ts` |
| Project & Client Management | Implemented | `admin/projects/*`, `features/projects/actions.ts` |
| Task Allocation & Approvals | Implemented (Submissions + Ext/Cancel + Comments) | `admin/tasks/*`, `worker/tasks/*`, `submit_task_work`, `review_task_submission` |
| Bulk Task Import | Implemented (CSV/XLSX parse, validate, idempotent import) | `admin/tasks/bulk/*`, `features/tasks/bulk-import.ts` |
| Task Templates & Recurring | Implemented (Timezone-aware scheduler + Vercel cron) | `admin/task-templates/*`, `admin/tasks/recurring/*`, `api/cron/recurring-tasks` |
| Reports & Exports | Implemented (6 reports, Excel + PDF) | `admin/reports/*`, `lib/reports/excel-export.ts`, `pdf-export.ts` |
| Announcements & Support Tickets | Implemented (Private attachments + comments + views) | `admin/announcements`, `worker/announcements`, `admin/support`, `worker/support` |
| Shell, Search, Performance | Upgraded (`b89a996`, `723902d`) | Collapsible sidebar, `Cmd+K` search, `<Suspense>` streaming bell, composite indexes |

---

## 3. Gaps, Bugs & Commercial SaaS Deficiencies Found

### Architecture & Multi-Tenancy (Phase 1)
1. **Single-Organization Lock-in:** `getAuthContext()` always picks `.limit(1)` from `company_members` without supporting an active-organization cookie (`wf_company_id`), organization switcher UI, or multi-organization onboarding (`bootstrap_company_workspace` currently returns the user's first existing company instead of allowing creation of a second organization!).
2. **Coarse 3-Role Model:** Only `super_admin`, `admin`, and `worker` exist; commercial enterprise teams require finer operational roles (`owner`, `manager`, `team_lead`, plus `worker`/Employee and separate platform governance).

### Commercial SaaS Capabilities (Phase 3)
3. **Missing Subscription & Plan Architecture:** No database tables or enforcement for `subscription_plans` (`Free Trial`, `Starter`, `Professional`, `Business`, `Enterprise`), `company_subscriptions`, `subscription_events`, trial expiration banners, employee/project quota enforcement on mutations, billing portal (`/admin/billing`), or payment webhook integration architecture.
4. **Platform Super Admin vs Tenant Admin Separation:** `/super-admin` currently manages single-tenant company settings (`company_members` of the active org) rather than providing multi-organization SaaS usage, subscription overview, and platform health across organizations when a platform admin manages multiple tenants.

### Core Workflow & Security Gaps (Phase 2 & 6)
5. **Cross-Company FK Gap in `createProjectAction`:** `src/features/projects/actions.ts` inserts `clientId` and `managerId` without verifying both belong to `ctx.company.id`.
6. **Missing Notification on Task Reassignment:** `updateTaskAction` does not send a notification when `assigned_to` changes to another employee.
7. **Missing Employee Bulk Import & Workload Visibility:** Admins can bulk-import tasks, but cannot bulk-import employees (CSV/XLSX) or see active workload counts / overload warnings during task assignment.
8. **Calendar Missing Day & Week Views + Conflict Detection:** `CalendarView` currently supports Month + Agenda only, without Day/Week timeviews or multi-deadline workload conflict indicators.
9. **Reports Missing Direct CSV Export:** `/api/admin/reports/export` supports Excel and PDF but not CSV (`format=csv`), despite Phase 2.H requiring CSV & Excel exports.
10. **No Server-Side Email Notification Adapter:** Notifications are in-app only; `RESEND_API_KEY` env support lacks a clean transactional dispatch helper with explicit configuration checks.
11. **SaaS Documentation Gaps:** Missing dedicated `PROJECT_ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, `ENVIRONMENT_VARIABLES.md`, `USER_GUIDE.md`, `TESTING_GUIDE.md`, `CHANGELOG.md`, and `FINAL_PRODUCT_REPORT.md`.

---

## 4. Implementation Roadmap

- **Phase 1:** Expand role taxonomy (`super_admin`, `owner`, `admin`, `manager`, `team_lead`, `worker`), multi-org membership selection (`wf_company_id` cookie + `switchOrganizationAction` + Workspace Switcher in `AppShell`), and multi-org creation via `/onboarding`.
- **Phase 2:** Fix `createProjectAction` cross-company FK validation; add task reassignment notification; add employee workload indicator + conflict/overload guard in task assignment; add Bulk Employee CSV/XLSX Import (`/admin/employees` import tab/modal); expand `CalendarView` with Day/Week/Month/Agenda + daily conflict alerts; add CSV export to `/api/admin/reports/export` & `ReportsClient`; add optional verified `RESEND_API_KEY` email dispatcher helper.
- **Phase 3:** Design & migrate commercial SaaS subscription schema (`subscription_plans`, `company_subscriptions`, `subscription_events`), server-side quota enforcement (`checkEmployeeQuota`, plan feature flags), `/admin/billing` subscription & usage management console, documented Stripe integration adapter/architecture (zero fake checkout claims), and `/super-admin/platform` multi-organization SaaS overview.
- **Phase 4–6:** Security hardening & `SECURITY_AUDIT.md`, UI polish across billing/onboarding/workspace switcher, verified database & bundle checks.
- **Phase 7–10:** Comprehensive Vitest + Playwright verification across multi-tenant isolation, RBAC, quota limits, bulk employee import, CSV exports, and all complete docs + `FINAL_PRODUCT_REPORT.md`.
