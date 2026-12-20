# Staging UAT Report — WorkFlow SaaS

**Branch:** `feature/product-experience-upgrade`  
**Staging Project:** `workflow-staging` (ref: `apulocfipjncvgwidtyg`, region: `eu-central-1`, status: `ACTIVE_HEALTHY`)  
**Production Project Protection:** `workflow-production` (`jvwqsafuqqhaidoobcro`) was **never touched, queried, or migrated**; `frontend/.env.local` remains untouched.  
**Report Date:** 2026-12-20

---

## 1. Environment Configuration & Isolation Status

| Item | Status | Notes |
|---|---|---|
| Dedicated staging Supabase project | **Created & Active** | `workflow-staging` (`apulocfipjncvgwidtyg`, Postgres 17 in `eu-central-1`) inside org `jewioyipqviikeppkdca`. |
| Separate staging env file | **Configured (Gitignored)** | Stored in gitignored `frontend/.env.staging.local` (`0600`) with dedicated staging URL, publishable key, service-role key, unique DB password, random `CRON_SECRET`, and synthetic `E2E_*` credentials. Never printed or committed. |
| Production safety guard (`prepare-staging-uat.mjs`) | **Verified** | Confirmed to abort cleanly when `NEXT_PUBLIC_SUPABASE_URL` references `jvwqsafuqqhaidoobcro`. |
| Transactional Email & Live Billing | **Unconfigured (External)** | `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET` are intentionally unset; paid upgrades remain blocked cleanly (`Requires Stripe Setup` / `503`). |

---

## 2. Database Migration & Live SQL Verification (`workflow-staging`)

Applied all **8** migrations cleanly in chronological order (`supabase db push --remote=apulocfipjncvgwidtyg`):
1. `20261215150000_initial_workflow_schema.sql`
2. `20261215153000_bulk_task_import.sql`
3. `20261215160000_task_templates_and_recurring.sql`
4. `20261215170000_announcements_support_and_security_hardening.sql`
5. `20261216093000_performance_indexes.sql`
6. `20261216111500_remove_admin_mfa_policy.sql`
7. `20261220150000_saas_multi_tenant_and_subscriptions.sql`
8. `20261220160000_security_hardening_subscriptions_and_quotas.sql`
9. `20261220170000_revoke_client_subscription_dml.sql` *(added during UAT)*
10. `20261220171500_fix_create_additional_org_subscription.sql` *(added during UAT)*

> *(All 10 migrations synced cleanly onto `apulocfipjncvgwidtyg`; `supabase issues --remote=apulocfipjncvgwidtyg` reported zero `error`-severity issues.)*

### Live PostgREST & Database Security Tests (`prepare-staging-uat.mjs`)
- **Direct Client Subscription Tamper**: Authenticated `owner` JWT `UPDATE` on `company_subscriptions` -> **Denied (SQLSTATE `42501`)**, plan remained `free_trial` / `trialing`.
- **Cross-Organization Read Isolation**: Authenticated `Org B` Admin JWT `SELECT` on `Org A` `company_members` -> **0 rows returned**.
- **`team_lead` Write Restriction**: Authenticated `team_lead` JWT `INSERT` into `projects` -> **Denied**.
- **Worker Self-Escalation Attempt**: Authenticated `worker` JWT `UPDATE` on `company_members` setting `role = 'owner'` -> **Blocked cleanly**.
- **Additional Organization Provisioning**: Authenticated `owner` invoked `create_additional_organization(...)` RPC -> **Created second isolated workspace with automatic Free Trial subscription**.
- **Subscription Quota Trigger**: Inserted 10 active projects on disposable Free Trial org -> **Allowed (`1..10`)**; 11th insert -> **Rejected by `enforce_company_plan_quota()` trigger**.

---

## 3. Synthetic Staging Accounts Provisioned (Zero Production Data)
All accounts use synthetic `@staging.workflow.local` addresses (passwords stored strictly in gitignored `.env.staging.local`, omitted here):
- **Org A (`Acme Staging Operations`)**: `owner`, `admin`, `manager`, `team_lead`, `worker`, `super_admin` (`EMP-0001`..`EMP-0006`).
- **Org B (`Beta Tenant Isolation Corp`)**: `uat-org2-admin@staging.workflow.local` (`owner`).

---

## 4. Defects Discovered & Fixed During Live Staging UAT

1. **Duplicate `company_subscriptions` Error in `create_additional_organization()` (CRITICAL DB BUG Caught Live)**:
   - *Symptom*: Live staging execution failed with `duplicate key value violates unique constraint "company_subscriptions_company_id_key"` because `trg_companies_default_subscription` already inserted the trial row before `create_additional_organization()` explicitly inserted into `company_subscriptions`.
   - *Fix*: Added migration `20261220171500_fix_create_additional_org_subscription.sql` with `ON CONFLICT (company_id) DO NOTHING`.
2. **Silent `0 rows` vs Explicit `42501` Permission Denied on Client Billing DML (SECURITY HARDENING)**:
   - *Symptom*: Without table-level `REVOKE`, RLS-filtered `UPDATE` on `company_subscriptions` silently matched 0 rows (`HTTP 204`) instead of rejecting client DML.
   - *Fix*: Added migration `20261220170000_revoke_client_subscription_dml.sql` revoking `INSERT, UPDATE, DELETE` from `anon, authenticated` on `company_subscriptions`, `subscription_events`, `subscription_plans`, and `platform_admins`.
3. **Stale `wf_company_id` Cookie Across Account Sign-Out (SESSION HYGIENE BUG Caught in E2E)**:
   - *Symptom & Fix*: Updated `signOutAction()` in [frontend/src/features/auth/actions.ts](file:///Users/aruns/Desktop/Anand/workflow-allocation-management/frontend/src/features/auth/actions.ts) to explicitly `cookieStore.delete(ACTIVE_ORG_COOKIE)` on sign-out, and updated Playwright tests to await redirect to `/login`.

---

## 5. Final Verification Suite Results

| Check | Result | Scope |
|---|---|---|
| `cd frontend && npm run test` (Vitest) | **7 files, 60 passed, 0 failed** | Deterministic unit & security helper tests |
| `cd frontend && npm run typecheck` | **0 errors** | Full TypeScript codebase |
| `cd frontend && npm run lint` | **0 errors** (`1` pre-existing TanStack Table notice) | Full ESLint check |
| `cd frontend && npx next build --webpack` | **Succeeded (exit `0`)**, 50 routes built | Next.js webpack production build |
| `cd frontend && PORT=3099 npx playwright test` | **4 passed, 0 failed, 0 skipped** (`1.7m`) | Live Chrome E2E against `workflow-staging`: public/mobile viewports, anonymous redirects, unauthenticated API 401/503 gates, **AND full 8-actor authenticated multi-org business & isolation workflow (`Admin`, `Worker`, `Manager`, `Owner`, `Team Lead`, `Org B Admin`)**. |

---

## 6. Remaining Blockers Before Customer Production Deployment
1. **Production DB Migration Approval**: Apply migrations `20261220150000`, `20261220160000`, `20261220170000`, and `20261220171500` to `workflow-production` (`jvwqsafuqqhaidoobcro`) only after explicit approval.
2. **External Credentials**: Supply `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (and implement full Stripe Checkout Session + SDK webhook event verification) before accepting live paid upgrades, plus `RESEND_API_KEY`, `CRON_SECRET`, and `SUPABASE_SERVICE_ROLE_KEY` in Vercel production env settings.
3. **Production Branch & Vercel Deployment**: Approval needed before merging `feature/product-experience-upgrade` into `develop`/`main` and promoting to Vercel production.

---

## 7. Staging Readiness Verdict

**STAGING STATUS: OPERATIONAL AND ACCEPTED FOR STAGING UAT**  
All staging migrations, PostgREST RLS/quota checks, 6-role synthetic accounts, isolated secondary organization, static checks, production build, and **4/4 Playwright E2E specs (0 skipped)** pass against live `workflow-staging`. Commercial production launch awaits production DB migration approval and live Stripe/Resend/Vercel production credentials.
