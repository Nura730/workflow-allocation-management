# Changelog — WorkFlow

## [Unreleased / feature/product-experience-upgrade] — 2026-12-20

### Added (SaaS Transformation — Phases 1–3)
- **Multi-Organization Switching & Onboarding**: Users can belong to multiple isolated companies, switch active workspaces via sidebar organization selector (`wf_company_id` server-validated cookie in `src/lib/auth/session.ts`), and launch additional organizations at `/onboarding?mode=new` (`create_additional_organization` SQL RPC).
- **6-Tier Enterprise RBAC**: Added `owner`, `manager`, and `team_lead` alongside `super_admin`, `admin`, and `worker` with strict TypeScript + PostgreSQL RLS enforcement (`supabase/migrations/20261220150000_saas_multi_tenant_and_subscriptions.sql`).
- **Bulk Employee CSV / Excel Import**: Added preview, duplicate detection, department resolution, role guard, seat quota enforcement, and batch import via `/api/admin/employees/import` and `/admin/employees`.
- **Workload & Calendar Conflict Detection**: Added live active allocation counts + overload warnings on task assignment (`/admin/tasks`) and Day / Week / Month / Agenda calendar views with same-day assignee conflict advisories (`src/components/shared/calendar-view.tsx`).
- **CSV Analytics Export**: Added RFC-4180 CSV export (`format=csv`) across all 6 analytics reports in `/api/admin/reports/export` and `/admin/reports`.
- **Optional Email Dispatcher**: Added honest Resend transactional email dispatcher (`src/lib/notifications/dispatch.ts`) that activates when `RESEND_API_KEY` is configured.
- **Commercial Subscriptions & Platform Governance**: Added `subscription_plans`, `company_subscriptions`, `subscription_events`, and `platform_admins` tables; seat/project/task quota guards; `/admin/billing` plan management UI; `/super-admin/platform` governance console; and `/api/billing/webhook/stripe` readiness endpoint.

### Fixed
- **Cross-Company Reference Validation**: `createProjectAction` now verifies `clientId` and `managerId` belong to the caller's company before creating projects.
- **Prerendering & Type Safety**: Resolved Next.js `cacheComponents` dynamic gating and strict TS/ESLint compliance.
