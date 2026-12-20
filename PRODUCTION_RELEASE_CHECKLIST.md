# Production Release Checklist — WorkFlow SaaS

**Prepared Date:** 2026-12-20  
**Target Production Supabase Ref:** `jvwqsafuqqhaidoobcro` (`workflow-production`, **UNTOUCHED during release prep**)  
**Verified Staging Ref:** `apulocfipjncvgwidtyg` (`workflow-staging`, 4/4 Playwright E2E passed, 0 skipped)

---

## 1. Release Commit and Branch

- **Release Branch:** `feature/product-experience-upgrade`
- **Verified Code Baseline Commit:** `4df398a` (see [`STAGING_UAT_REPORT.md`](file:///Users/aruns/Desktop/Anand/workflow-allocation-management/STAGING_UAT_REPORT.md))
- **Integration Target:** Merge `feature/product-experience-upgrade` -> `develop` -> `main` **only after explicit release approval**
- **Git & Environment Hygiene Verified:**
  - `git ls-files` contains zero `.env.local`, `.env.staging.local`, or secret files (`.env*` except `.env.example` are ignored in `.gitignore`).
  - `frontend/.env.local` remains untouched and isolated from staging UAT files.
  - `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `STRIPE_*`, and `RESEND_*` never appear in any client component or client bundle.

---

## 2. Database Migration Sequence (`develop` `e522838` -> `feature/product-experience-upgrade` `4df398a`)

Exact chronological order of unapplied migrations (already verified sequentially on `workflow-staging`):

1. `20261216093000_performance_indexes.sql` — Additive composite & filtered indexes (`tasks`, `task_activity`, `announcement_views`, `task_submissions`). Zero downtime risk.
2. `20261216111500_remove_admin_mfa_policy.sql` — Drops `companies.require_admin_mfa` column without altering `auth.users` or existing TOTP factors.
3. `20261220150000_saas_multi_tenant_and_subscriptions.sql` — Expands `company_members.role` (`super_admin`, `owner`, `admin`, `manager`, `team_lead`, `worker`), adds `platform_admins`, adds `subscription_plans`, `company_subscriptions`, `subscription_events`, backfills existing companies, adds `create_additional_organization()`, `ensure_company_subscription_on_create()`, and `get_platform_organizations_overview()`.
4. `20261220160000_security_hardening_subscriptions_and_quotas.sql` — Removes client DML policies on subscription tables, adds `enforce_company_plan_quota()` trigger (`BEFORE INSERT OR UPDATE OF status` on `company_members`, `projects`, and `tasks`), restricts org structure/announcement writes via `is_company_manager_or_above()`.
5. `20261220170000_revoke_client_subscription_dml.sql` — Explicit `REVOKE INSERT, UPDATE, DELETE` from `anon, authenticated` on billing/platform tables (`SQLSTATE 42501`).
6. `20261220171500_fix_create_additional_org_subscription.sql` — Adds `ON CONFLICT (company_id) DO NOTHING` inside `create_additional_organization()`.

### CRITICAL Data-Impact Warning for Existing Production Companies
- In `20261220150000`, `company_subscriptions` backfills existing organizations with `trial_ends_at = c.created_at + interval '14 days'`.
- **Risk**: Any organization created in `workflow-production` more than `14` days prior to migration rollout will immediately fail `enforce_company_plan_quota()` checks on new member/project/task creation (`"Organization Free Trial has expired"`) unless adjusted!
- **Required Safeguard Immediately Upon Migration**: Run the approved SQL adjustment below cleanly in a production transaction (or assign appropriate active plan/grace period per customer) right after pushing migrations:
  ```sql
  -- Grant 14 days from release timestamp (or extend evaluation window) for existing tenants
  update public.company_subscriptions
  set trial_ends_at = greatest(trial_ends_at, now() + interval '14 days'),
      current_period_end = greatest(current_period_end, now() + interval '14 days')
  where status = 'trialing'
    and plan_id = 'free_trial'
    and trial_ends_at < now() + interval '1 day';
  ```
- Also verify pre-existing production companies do not already exceed `free_trial` limits (`15` members, `10` active projects, `250` tasks) if they should be placed onto a higher tier manually while Stripe Checkout is not yet live.

---

## 3. Required Production Environment Variables (Vercel Project Settings)

Configure in Vercel (`Root Directory`: `frontend`) before promoting:

| Variable | Visibility | Required For | Current Local / Staging Status |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Client + Server | Production Supabase (`jvwqsafuqqhaidoobcro`) | Set in production Vercel / `.env.local` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Client + Server | Production Supabase publishable/anon key | Set in production Vercel / `.env.local` |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-Only Secret** | Cron recurring tasks (`/api/cron/recurring-tasks`), optional initial-password provisioning | **Missing locally; must be set in Vercel** |
| `CRON_SECRET` | **Server-Only Secret** | Authenticates Vercel Cron `Bearer` requests | **Missing locally; must be set in Vercel** |
| `RESEND_API_KEY` | **Server-Only Secret** | Optional transactional emails via Resend | **Not configured** |
| `RESEND_FROM_EMAIL` | **Server-Only** | Sender address when Resend enabled | **Not configured** |
| `STRIPE_SECRET_KEY` | **Server-Only Secret** | Commercial Stripe Checkout billing | **Not configured (Placeholder blocker)** |
| `STRIPE_WEBHOOK_SECRET` | **Server-Only Secret** | Stripe webhook signature verification | **Not configured (Placeholder blocker)** |

---

## 4. External Integrations Classification Matrix

| Integration | Implemented | Configured | Tested | Not Implemented / Missing |
|---|---|---|---|---|
| **Vercel Cron** (`/api/cron/recurring-tasks`, `0 3 * * *`) | Yes (`frontend/vercel.json`, `timingSafeEqual` bearer validation, `runDueRecurringSchedules()`) | Vercel schedule `0 3 * * *` configured in repo; `CRON_SECRET` & `SUPABASE_SERVICE_ROLE_KEY` needed in Vercel | Unauthenticated `401`/`500` tested in Playwright | Live scheduled invocation on deployed Vercel preview/production runner |
| **Resend Email** (`src/lib/notifications/dispatch.ts`) | Yes (real `POST https://api.resend.com/emails` with 5s timeout + safe non-fake skip when unset) | Not configured (`RESEND_API_KEY` unset) | Fallback skip behavior verified | Live email delivery & domain SPF/DKIM verification against Resend |
| **Stripe Billing** (`src/lib/billing/stripe-adapter.ts`, `/api/billing/webhook/stripe`) | Quota schema, UI fail-closed state (`Requires Stripe Setup`), webhook `503`/`501` safety gate | Not configured (`STRIPE_SECRET_KEY` & `STRIPE_WEBHOOK_SECRET` unset) | Fail-closed HTTP `503` webhook check & UI disabled upgrade state tested on staging | Live Stripe Checkout Session creation, Customer Portal, and Stripe SDK `constructEvent()` event handlers |

---

## 5. Security Checks

- **Authentication & Auth Config**:
  - Verify Supabase Auth **Confirm Email** is enabled and callback URLs (`https://<prod-domain>/auth/callback`, `https://<prod-domain>/auth/confirm`) match the production domain.
  - Ensure Supabase Auth provider **does not require MFA/TOTP** (matching email/password product decision & migration `20261216111500`).
- **HTTP Security Headers (`frontend/next.config.ts`)**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
- **Database & API Security Verified on Staging**:
  - `company_subscriptions` / `subscription_events` / `platform_admins` client DML revoked (`SQLSTATE 42501`).
  - Cross-organization `company_members` / `tasks` / `projects` / `clients` isolation verified via RLS and server-side checks.
  - `platform_admins` separation verified independently from organization-level `super_admin` / `owner`.

---

## 6. Backup & Recovery Requirements

Before running `supabase db push` on `workflow-production` (`jvwqsafuqqhaidoobcro`):
1. Confirm automated daily backup status (and enable Point-in-Time Recovery if on Supabase Pro) in the Supabase Dashboard (`Project Settings -> Database -> Backups`).
2. Capture a logical pre-release schema & data backup checkpoint:
   ```bash
   pg_dump "$PRODUCTION_DB_URL" --format=custom --no-owner -f workflow-prod-pre-release-$(date +%Y%m%d%H%M).dump
   ```
3. Store the `.dump` archive securely offline/encrypted outside the Git repository.

---

## 7. Production Deployment & Verification Procedure (Upon Explicit Approval Only)

1. Verify backups & capture pre-release `pg_dump` checkpoint.
2. Link Supabase CLI cleanly to `jvwqsafuqqhaidoobcro` and apply pending migrations (`supabase db push --remote=jvwqsafuqqhaidoobcro`), then apply the existing-tenant trial grace SQL above if applicable.
3. Merge `feature/product-experience-upgrade` -> `develop` -> `main` (fast-forward or squash/merge per repo policy; zero force-push).
4. Set required production env vars in Vercel (`Root Directory`: `frontend`, build command `npm run build` or `npx next build --webpack`).
5. Trigger Vercel production build & inspect logs, security headers, `/login`, `/dashboard`, `/admin/billing`, `/api/cron/recurring-tasks` (`401` without secret, `200` with `CRON_SECRET`), and `/api/billing/webhook/stripe` (`503`).

---

## 8. Rollback Procedure

1. **Application Rollback**: In Vercel Dashboard -> Deployments -> select previous stable deployment on `main` -> click **Instant Rollback** (restores UI & Server Actions in seconds).
2. **Database Rollback (Non-Destructive Additive Reversal)**:
   - Do **not** restore full database over new customer writes unless critical corruption occurred.
   - To revert trigger enforcement & policy restrictions safely while preserving new data:
     ```sql
     drop trigger if exists trg_quota_company_members on public.company_members;
     drop trigger if exists trg_quota_projects on public.projects;
     drop trigger if exists trg_quota_tasks on public.tasks;
     drop trigger if exists trg_companies_default_subscription on public.companies;
     ```
   - Full logical rollback to pre-release checkpoint uses `pg_restore --clean` from the pre-migration `.dump` file (incurs maintenance downtime covering writes since deployment).

---

## 9. Final Quality Verification Snapshot (`frontend/`)

- `npm run test`: **7 files, 60 passed, 0 failed**
- `npm run typecheck`: **0 errors**
- `npm run lint`: **0 errors** (1 pre-existing TanStack Table warning in `data-table.tsx`)
- `npx next build --webpack`: **Passed (exit `0`)**, 50 routes built cleanly
- Staging E2E (`workflow-staging`): **4/4 passed, 0 skipped** (all 6 roles + cross-org isolation + PostgreSQL quotas)

---

## 10. Final Release Recommendation

**Recommendation: APPROVE FOR CONTROLLED PRODUCTION RELEASE OF CORE MULTI-TENANT WORKFLOWS — HOLD COMMERCIAL SELF-SERVE PAID BILLING**

- **Safe to Release (with Migration Grace Window + `CRON_SECRET`/`SUPABASE_SERVICE_ROLE_KEY`)**: Multi-organization workspaces, 6-tier RBAC, quota-enforced organization evaluations, platform-admin separation, bulk employee/task imports, templates/recurring tasks, CSV/Excel/PDF reporting, announcements, and support workflows (all live-verified on `workflow-staging`).
- **Hold Self-Serve Monetization**: Paid plan upgrades cannot collect revenue or auto-activate until Stripe Checkout Session creation, Stripe SDK webhook signature verification (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`), and Resend email credentials (`RESEND_API_KEY`) are configured and tested against test-mode external webhooks.
