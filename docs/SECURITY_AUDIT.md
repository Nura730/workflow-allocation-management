# Security Audit Report — WorkFlow

**Audit Date:** 2026-12-15  
**Scope:** PostgreSQL migrations, RLS policies, Storage policies, Next.js Proxy, Server Actions, API routes, and client bundles.

## 1. Automated Supabase Security Linter & Remediation

Ran `supabase issues --remote` against `workflow-production` (`jvwqsafuqqhaidoobcro`) and remediated all actionable findings in migration `20261215170000_announcements_support_and_security_hardening.sql`:

| Finding | Severity | Remediation Applied |
|---|---|---|
| `anon_security_definer_function_executable` | Warning | Revoked `EXECUTE` from `anon` and `public` on all 10 `SECURITY DEFINER` functions; granted `EXECUTE` to `authenticated` only for user-callable RPCs/RLS helpers; revoked all direct `EXECUTE` on trigger functions. |
| `function_search_path_mutable` (`set_updated_at`) | Warning | Recreated `public.set_updated_at()` with explicit `set search_path = public`. |
| `auth_rls_initplan` (25 policies) | Warning | Rewrote `auth.uid()` calls inside RLS policies as `(select auth.uid())` for single-evaluation per query. |
| `multiple_permissive_policies` (4 tables) | Warning | Split admin `for all` policies on `departments`, `clients`, `projects`, and `announcements` into explicit `insert`, `update`, and `delete` policies alongside `select`. |
| Unindexed foreign keys | Info | Added 21 covering indexes across foreign keys on tasks, submissions, projects, members, tickets, activity, and audit tables. |

## 2. Server-Side & Cross-Tenant Authorization Audit

During manual code review of all Server Actions and API routes, the following cross-tenant foreign-key validation gaps were discovered and fixed:

1. **`updateTaskAction` & `createTaskAction`** (`frontend/src/features/tasks/actions.ts`):
   - Added explicit verification that `projectId` belongs to `ctx.company.id` (and is not archived on creation).
   - Added verification in `updateTaskAction` that `assignedTo` is an active member of `ctx.company.id`.
   - Added `.eq("company_id", ctx.company.id)` to `.update()` in `decideExtensionAction` and `decideCancellationAction`.
2. **`createProjectAction`** (`frontend/src/features/projects/actions.ts`):
   - Added explicit verification that `clientId` and `managerId` belong to `ctx.company.id`.
3. **`createEmployeeAction` & `updateEmployeeAction`** (`frontend/src/features/employees/actions.ts`):
   - Added explicit verification that `departmentId` belongs to `ctx.company.id`.
4. **Private Storage Bucket** (`support-attachments`):
   - Configured `public = false`, 5 MB max file size, strict MIME allowlist (`png`, `jpeg`, `webp`, `pdf`, `txt`, `csv`), and path-based Storage RLS (`<company_id>/<ticket_id>/<user_id>/<filename>`).
   - Downloads require server-side ticket ownership or company admin validation in `/api/support/tickets/[id]/attachments` before issuing a 60-second signed URL.
5. **HTTP Security Headers** (`frontend/next.config.ts`):
   - Configured `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.

## 3. Security Control Matrix

| Control | Verification |
|---|---|
| Anonymous access to private routes | Redirected to `/login` by `src/proxy.ts` and `requireAuthContext()`; verified by Playwright. |
| Unauthenticated API calls | Return `401` JSON (`export`, `bulk/template`, `bulk/parse`, `bulk/import`, `attachments`, `cron`). |
| Worker access to Admin routes/APIs | Redirected to `/worker` in SSR; `403` JSON on admin APIs and service layer; verified by Vitest & Playwright specs. |
| Worker tampering with task fields | Blocked by PostgreSQL `BEFORE UPDATE` trigger `enforce_task_update_permissions` + RLS. |
| Service-role credential isolation | `createAdminClient()` is strictly server-only (`src/lib/supabase/admin.ts`) and never imported by client components. |
| Cron endpoint authentication | `/api/cron/recurring-tasks` validates `Authorization: Bearer <CRON_SECRET>` using `crypto.timingSafeEqual`. |

## 4. Residual Risks / Operational Notes
- Rate limiting (`src/lib/rate-limit.ts`) uses per-instance in-memory buckets; for high-scale multi-region deployments, back this with Upstash Redis alongside Supabase Auth rate limits.
- `CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` must be configured in production Vercel environment variables for automated background recurring task generation.
