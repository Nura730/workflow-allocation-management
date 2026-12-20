# Project Architecture — WorkFlow

## 1. System Architecture

WorkFlow is implemented as a modular monolith built on **Next.js 16.5.1 App Router** paired with **Supabase** (PostgreSQL + RLS, Auth, Storage) and **Vercel** hosting/cron scheduling.

```text
Browser / Mobile Web
   |
   +--> Next.js Proxy (src/proxy.ts) & Server Components (RSC + Suspense)
           |
           +--> Auth & Active Org Context (src/lib/auth/session.ts)
           |      - Reads Supabase auth session
           |      - Resolves verified memberships & wf_company_id cookie
           |      - Enforces 6-tier RBAC (src/lib/permissions/roles.ts)
           |
           +--> Feature Server Actions & Services (frontend/src/features/*)
           |      - auth, employees, projects, tasks, templates, recurring,
           |        reports, announcements, support, billing, admin
           |
           +--> Route Handlers (frontend/src/app/api/*)
           |      - Reports export (CSV, XLSX, PDF)
           |      - Bulk Task & Bulk Employee imports
           |      - Support ticket private attachments
           |      - Command palette search, Cron recurring task execution
           |      - Stripe webhook readiness endpoint
           |
           +--> Supabase PostgreSQL (RLS + SECURITY DEFINER RPCs + Triggers)
           +--> Optional Transactional Email (Resend API if RESEND_API_KEY set)
```

## 2. Multi-Tenant & Platform Separation Model

1. **Tenant Isolation (`company_id`)**: Every operational table stores `company_id` enforced by RLS helper functions (`is_active_company_member`, `has_company_role`, `is_company_admin`, `is_company_governance_admin`, `is_company_owner`).
2. **Multi-Organization Membership**: Users may hold memberships across multiple companies. `selectActiveMembership()` checks the `wf_company_id` HttpOnly cookie exclusively against the authenticated user's verified `company_members` database rows. Unmatched or suspended company IDs are ignored safely.
3. **Platform Administration Separation**: Cross-organization visibility on `/super-admin/platform` is gated by `public.platform_admins` (`is_platform_admin()` + `get_platform_organizations_overview()`), completely independent from tenant-level `super_admin` or `owner` roles.

## 3. Caching & Dynamic Rendering Rules

- Next.js `cacheComponents: true` is enabled in `frontend/next.config.ts`.
- Any server layout, page, or helper that touches per-user sessions, cookies, headers, or live clocks calls `await connection()` (`src/lib/auth/session.ts`) inside a `<Suspense>` boundary to avoid prerender non-determinism.
- Sensitive multi-tenant data is never cached globally across users.
