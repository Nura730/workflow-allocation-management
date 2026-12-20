# Security Audit Report — WorkFlow

**Latest Audit:** 2026-12-20  
**Scope:** Multi-tenant RLS policies, 6-tier RBAC, multi-org switching, Storage policies, Next.js Proxy, Server Actions, API routes, billing webhook readiness, and client bundles.

## 1. Automated Supabase Security Linter & Remediation History

All baseline findings from `supabase issues --remote` remain remediated (`20261215170000` + `20261220150000`):
- `SECURITY DEFINER` RPCs revoke `EXECUTE` from `anon`/`public` and grant selectively to `authenticated` only.
- `auth.uid()` inside RLS policies uses `(select auth.uid())` initplan form.
- No service-role credential (`SUPABASE_SERVICE_ROLE_KEY`) is ever imported or bundled into client code (`src/lib/supabase/admin.ts` is strictly server-only).

## 2. Multi-Tenant & SaaS Security Review (2026-12-20)

| Check / Surface | Finding & Control | Status |
|---|---|---|
| `createProjectAction` (`clientId` / `managerId`) | Added explicit server verification ensuring both `clientId` and `managerId` belong to `ctx.company.id` before insert. | Fixed |
| Multi-org switching (`wf_company_id` cookie) | `selectActiveMembership()` validates requested company ID solely against DB-queried `company_members` for `auth.uid()`, ignoring spoofed or suspended company IDs. | Verified (Vitest) |
| 6-tier Role Hierarchy (`super_admin`, `owner`, `admin`, `manager`, `team_lead`, `worker`) | Enforced identically in TypeScript (`canManageMemberRole`, `requireRole`) AND PostgreSQL RLS policies (`company_members_insert_admin`, `company_members_update_admin`, `is_company_owner`, `is_company_governance_admin`). | Verified (Vitest + SQL) |
| Platform Admin Isolation | Cross-tenant overview on `/super-admin/platform` uses `public.platform_admins` + `get_platform_organizations_overview()`, preventing any organization `super_admin` or `owner` from reading other tenants. | Verified |
| Billing & Seat Quota Enforcement | Server actions (`createEmployeeAction`, `createProjectAction`, `createTaskAction`) and `/api/admin/employees/import` enforce plan limits server-side before creating records. | Verified (Vitest) |
| Stripe Webhook Safety | `/api/billing/webhook/stripe` rejects requests when `STRIPE_WEBHOOK_SECRET` is unset (`503`) or signature headers are missing (`400`); never applies unverified billing transitions. | Verified (Playwright) |
| Authentication Model | Email/password + verification + reset password cleanly enforced; mandatory TOTP/MFA completely removed across proxy, routes, UI, and DB settings. | Verified (Vitest + Playwright) |

## 3. Security Control Matrix

- **Anonymous Routes**: Redirected to `/login` by `src/proxy.ts` and `requireAuthContext()` (`Playwright` verified across all admin, super-admin, billing, platform, and worker routes).
- **Unauthenticated APIs**: Return `401` JSON (`Playwright` verified across report CSV/Excel exports, bulk employee/task import, search, task details, and cron `401/500`).
- **Suspended Users**: Blocked by `resolveSessionRedirect` (`/suspended`) and PostgreSQL `is_active_company_member()`.
- **HTTP Headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and strict `Permissions-Policy` in `frontend/next.config.ts`.

## 4. Residual Operational Notes
- `src/lib/rate-limit.ts` uses per-instance in-memory sliding windows; multi-region production scale can pair this with Redis alongside Supabase Auth rate limits.
- Configure `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET` (for live paid checkouts), and `RESEND_API_KEY` (for email delivery) in production deployment settings.
