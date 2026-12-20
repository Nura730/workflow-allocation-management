# Staging UAT Readiness Report — WorkFlow

**Branch:** `feature/product-experience-upgrade`  
**Date:** 2026-12-20  
**Target Safety Rule:** Never modify or apply migrations to `workflow-production` (`jvwqsafuqqhaidoobcro`).

---

## 1. Environment Readiness & Blocker Assessment

| Component | Current State Inspected | Readiness |
|---|---|---|
| Linked Supabase CLI project | Only `workflow-production` (`jvwqsafuqqhaidoobcro`, `ACTIVE_HEALTHY`, `linked: true`) exists among WorkFlow projects on the connected CLI org; no `workflow-staging` project exists. | **Blocked externally** (staging project creation required). |
| Local `frontend/.env.local` | Sets `NEXT_PUBLIC_SUPABASE_URL` -> `jvwqsafuqqhaidoobcro` (`workflow-production`) and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; omits `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `RESEND_API_KEY`, `STRIPE_*`, and `E2E_*`. | Must switch to staging keys before running staging UAT. |
| Local Docker / Supabase Local | `docker` CLI not installed (`docker not found`), so local ephemeral PostgreSQL cannot run on this host. | Blocked on remote staging Supabase project. |
| Staging env template & safety guard | Added [`.env.staging.example`](file:///Users/aruns/Desktop/Anand/workflow-allocation-management/.env.staging.example) and [`frontend/scripts/prepare-staging-uat.mjs`](file:///Users/aruns/Desktop/Anand/workflow-allocation-management/frontend/scripts/prepare-staging-uat.mjs) (verified to abort cleanly if `jvwqsafuqqhaidoobcro` URL is supplied). | **Ready**. |

---

## 2. Migration Status & SQL Audit

### Migrations Reviewed (`supabase/migrations/`)
1. `20261215150000_initial_workflow_schema.sql` through `20261216111500_remove_admin_mfa_policy.sql`
2. `20261220150000_saas_multi_tenant_and_subscriptions.sql` (multi-org RPC, 6 roles, `platform_admins`, commercial plans & backfills)
3. `20261220160000_security_hardening_subscriptions_and_quotas.sql` (locks down client writes on `company_subscriptions` / `subscription_events`, adds SQL quota enforcement trigger, scopes `is_company_manager_or_above`)

### Execution Status
- **Not applied remotely**: Because the only active WorkFlow Supabase target in this environment is `workflow-production` (`jvwqsafuqqhaidoobcro`), migrations `20261220150000` and `20261220160000` were **intentionally NOT pushed**.
- **Defect Caught & Fixed During Trigger Review**:
  - Identified that `trg_quota_company_members` and `trg_quota_projects` previously fired only `BEFORE INSERT`, allowing a workspace at full capacity (`15/15` members or `10/10` active projects) to suspend/archive an item, add a new one, and un-suspend/un-archive via `UPDATE` to bypass quotas.
  - Updated [`20261220160000_security_hardening_subscriptions_and_quotas.sql`](file:///Users/aruns/Desktop/Anand/workflow-allocation-management/supabase/migrations/20261220160000_security_hardening_subscriptions_and_quotas.sql) (`BEFORE INSERT OR UPDATE OF status`) and [`frontend/src/features/employees/actions.ts`](file:///Users/aruns/Desktop/Anand/workflow-allocation-management/frontend/src/features/employees/actions.ts) (`updateEmployeeAction`, `toggleEmployeeStatusAction`) to enforce member seat limits on reactivation as well.

---

## 3. Staging Test Account Setup

- Created automated staging seeder & PostgREST RLS verification harness at [`frontend/scripts/prepare-staging-uat.mjs`](file:///Users/aruns/Desktop/Anand/workflow-allocation-management/frontend/scripts/prepare-staging-uat.mjs) covering:
  - Org A (`Acme Staging Operations`): synthetic `owner`, `admin`, `manager`, `team_lead`, `worker`, `super_admin` (`uat-*@staging.workflow.local`).
  - Org B (`Beta Tenant Isolation Corp`): separate synthetic `owner` (`uat-org2-admin@staging.workflow.local`) for cross-tenant isolation tests.
  - Direct user-JWT PostgREST assertions checking denial on: `company_subscriptions` tamper update, cross-org `company_members` select, and `team_lead` project insertion.
- Guard verified locally: running `node scripts/prepare-staging-uat.mjs --confirm-staging` against `https://jvwqsafuqqhaidoobcro.supabase.co` exited safely with `REFUSED: NEXT_PUBLIC_SUPABASE_URL references production project "jvwqsafuqqhaidoobcro". Aborting.`

---

## 4. Authenticated Playwright & Static Verification Results

| Check | Result After Latest Changes | Honest Notes |
|---|---|---|
| `cd frontend && npm run test` (Vitest) | **7 files, 60 passed, 0 failed** | Pure/mocked unit checks only; does not test live Postgres/Auth. |
| `cd frontend && npm run typecheck` (`tsc --noEmit`) | **0 errors** | Clean across all updated E2E, actions, and components. |
| `cd frontend && npm run lint` (`eslint`) | **0 errors** (`1` pre-existing warning) | TanStack Table `useReactTable()` notice in `data-table.tsx`. |
| `cd frontend && npx next build --webpack` | **Succeeded (exit `0`)**, 50 routes compiled | Turbopack build fails inside macOS sandbox (`EPERM 127.0.0.1`). |
| `cd frontend && PORT=3099 npx playwright test` | **3 passed, 1 skipped** (`7.5s`) | Public responsive layout checks (`360px`–`1920px`), anonymous route redirects, and unauthenticated API `401`/`503`/`500` gates passed. **Authenticated multi-role workflow spec (`workflows.spec.ts` Workflow 1–10 + `team_lead` + Org B isolation) was SKIPPED** because no staging Supabase instance or `E2E_*` credentials exist yet. |

---

## 5. Exact Operator Commands Once Staging Project Is Provisioned

```bash
# 1. Create a dedicated staging project in Supabase (NEVER use jvwqsafuqqhaidoobcro)
supabase link --project-ref <STAGING_REF>
supabase db push --remote

# 2. Configure frontend/.env.local (or staging env) with <STAGING_REF> URL, publishable key,
#    SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET, and add http://localhost:3099/auth/callback
#    + preview Vercel URL to Supabase Auth Redirect URLs.

# 3. Seed synthetic 6-role + cross-org accounts & run live PostgREST RLS assertions
cd frontend
node scripts/prepare-staging-uat.mjs --confirm-staging

# 4. Export the printed E2E_* env vars and execute full authenticated Playwright suite
PORT=3099 npx playwright test
```

---

## 6. Staging Readiness Verdict

**Verdict: INFRASTRUCTURE & TEST HARNESS READY FOR STAGING PROVISIONING — LIVE STAGING UAT EXECUTION BLOCKED ON STAGING SUPABASE PROJECT CREATION**

All code, SQL hardening migrations, quota reactivation fixes, expanded multi-role Playwright specs, and production-refusal safeguards are complete and verified locally. Live database migration push, seeded 6-role PostgREST security verification, and authenticated Playwright UAT execution await creation of a separate staging Supabase project (refusing any execution against `workflow-production`).
