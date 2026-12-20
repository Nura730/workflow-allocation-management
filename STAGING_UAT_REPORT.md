# Staging UAT Report — WorkFlow SaaS

**Branch:** `feature/product-experience-upgrade`  
**Staging Project:** `workflow-staging` (ref: `apulocfipjncvgwidtyg`, region: `eu-central-1`, status: `ACTIVE_HEALTHY`)  
**Production Protection:** `workflow-production` (`jvwqsafuqqhaidoobcro`) was **never modified, migrated, or queried**; `frontend/.env.local` remains untouched.  
**Verification Date:** 2026-12-20

---

## 1. Playwright E2E Test Breakdown (`PORT=3099 npx playwright test` against `workflow-staging`)

**Summary:** **4 passed · 0 failed · 0 skipped** (`1.5m`)

| # | Playwright Spec | Status | Runtime | Coverage |
|---|---|---|---|---|
| 1 | `renders landing page and auth screens cleanly on desktop & mobile` | **PASSED** | 801ms | Public landing, `/login`, `/signup`, `/forgot-password`, password visibility toggle, custom `/404`, zero horizontal overflow across `360px`, `390px`, `768px`, `1024px`, `1440px`, and `1920px`. |
| 2 | `redirects anonymous users away from all protected routes` | **PASSED** | 722ms | Unauthenticated redirects to `/login` across `/dashboard`, `/super-admin`, `/super-admin/audit`, `/super-admin/platform`, `/admin`, `/admin/billing`, `/admin/*`, `/worker/*`, and non-enrollment check on `/mfa-setup`. |
| 3 | `returns 401/403/500 on unauthenticated protected API & cron endpoints` | **PASSED** | 90ms | Unauthenticated requests rejected across `/api/admin/reports/export` (Excel & CSV `401`), `/api/admin/tasks/bulk/*` (`401`), `/api/admin/employees/import` (`401`), `/api/search` (`401`), `/api/tasks/[id]` (`401`), `/api/cron/recurring-tasks` (`401`/`500`), and `/api/billing/webhook/stripe` (`503`). |
| 4 | `Workflows 1-10: onboarding, allocation, submission, resubmission, bulk import, recurring, reports, announcements, tickets, and worker isolation` | **PASSED** | 1.4m | Full authenticated browser run against live `workflow-staging` covering all 6 Org A roles (`owner`, `admin`, `manager`, `team_lead`, `worker`, `super_admin`) plus `Org B` cross-tenant Admin (`Beta Tenant Isolation Corp`): project creation, task assignment to `UAT Worker`, recurring schedule creation, CSV/Excel/PDF report exports, CSV employee import preview (`200`), announcement publish & worker read, Drive submission v1 -> Admin reject -> Worker resubmit v2 -> Manager approve (`Approved`), support ticket creation/reply/resolution, Worker `/admin/*` & API `403` denials, Team Lead billing redirect & `403`, Owner billing lock & `/onboarding?mode=new`, Super Admin `/super-admin`, `/super-admin/audit`, & `/super-admin/platform` isolation, and Org B zero task visibility. |

---

## 2. Live Database, Multi-Role & Quota Enforcement Results (`workflow-staging`)

Verified via [`frontend/scripts/prepare-staging-uat.mjs`](file:///Users/aruns/Desktop/Anand/workflow-allocation-management/frontend/scripts/prepare-staging-uat.mjs) (`--confirm-staging`):
- **All 10 migrations applied** on `apulocfipjncvgwidtyg` (`supabase db push --remote=apulocfipjncvgwidtyg`).
- **Subscription DML Hardening**: Authenticated `owner` JWT PostgREST `UPDATE` on `company_subscriptions` explicitly denied (`SQLSTATE 42501`); plan stayed `free_trial` / `trialing`.
- **Cross-Tenant Isolation**: `Org B` Admin JWT `SELECT` on `Org A` `company_members` returned `0` rows; browser verification on `/admin/tasks` confirmed zero visibility into `Org A` tasks.
- **Role Restrictions**: `team_lead` JWT PostgREST `INSERT` into `projects` denied; `worker` self-escalation (`role = 'owner'`) blocked.
- **Subscription Quota Trigger**: Disposable Free Trial organization created via `create_additional_organization()` accepted `1..10` projects cleanly and rejected the `11th` project via PostgreSQL `enforce_company_plan_quota()` trigger.

---

## 3. Static Analysis, Unit Tests & Production Build

| Command | Result | Details |
|---|---|---|
| `cd frontend && npm run test` (Vitest) | **Passed (7 files, 60/60 tests)** | Unit & validation checks cleanly pass. |
| `cd frontend && npm run typecheck` | **Passed (0 errors)** | Full TypeScript strict check. |
| `cd frontend && npm run lint` | **Passed (0 errors, 1 warning)** | Pre-existing TanStack Table `useReactTable()` notice in `data-table.tsx`. |
| `cd frontend && npx next build --webpack` | **Passed (exit `0`)** | All 50 App Router routes compiled cleanly (Turbopack default `npm run build` remains blocked by macOS sandbox loopback `EPERM 127.0.0.1`). |

---

## 4. Defects Caught & Remediated During Verification
1. **Stale Staging Project Cleanup & 6th Role Browser Check**: Added `Super Admin` (`/super-admin`, `/super-admin/audit`, `/super-admin/platform`) verification to `e2e/workflows.spec.ts` and archived previous synthetic `E2E Project %` rows in `prepare-staging-uat.mjs` so repeated test runs stay cleanly inside Free Trial limits without weakening real quota checks.
2. **All Previously Confirmed Fixes Preserved & Verified Live**:
   - `20261220170000_revoke_client_subscription_dml.sql` (explicit `42501` denial on client billing DML).
   - `20261220171500_fix_create_additional_org_subscription.sql` (`ON CONFLICT DO NOTHING` fix for multi-org onboarding trigger).
   - `signOutAction()` clearing `wf_company_id` cleanly.

---

## 5. Final Verdict & Remaining Blockers

**FINAL VERDICT: STAGING READY WITH LIMITATIONS**

Core multi-tenant workflows, all 6 SaaS roles, cross-organization data isolation, PostgreSQL quota enforcement, and authenticated Playwright E2E flows (`4/4` passed, `0` skipped) are operational on `workflow-staging`. The following external blockers remain before full commercial production launch:

1. **Stripe Paid Billing Integration Unwired**: `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are unset, and live Stripe Checkout sessions plus SDK `constructEvent()` processing in `/api/billing/webhook/stripe` remain intentionally disabled (`Requires Stripe Setup` / `503`).
2. **Transactional Email & Cron Execution Untested Against Live External Senders**: `RESEND_API_KEY` is unset (`dispatchTransactionalEmail` safely skips delivery), and `/api/cron/recurring-tasks` has not yet been triggered externally by a deployed Vercel Cron runner against staging.
3. **Production Deployment & Migration Approvals Pending**: Migrations `20261220150000`–`20261220171500` have not been pushed to `workflow-production` (`jvwqsafuqqhaidoobcro`), and `feature/product-experience-upgrade` awaits approval before merging or deploying.
