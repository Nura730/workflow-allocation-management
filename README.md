# WorkFlow

**Smarter Work Allocation. Better Workforce Management.**

WorkFlow is a multi-tenant enterprise SaaS platform for structured work allocation, Google Drive submission reviews, team workload governance, recurring schedules, operational analytics, and commercial workspace subscriptions — backed by Supabase Auth, PostgreSQL Row Level Security (RLS), and Next.js App Router.

## Key Capabilities

- **Multi-Organization SaaS Architecture**:
  - Users can belong to multiple isolated organizations, switch workspaces via the sidebar organization switcher (server-validated `wf_company_id` cookie), or provision additional workspaces from `/onboarding?mode=new`.
  - Commercial 5-tier subscription governance (`Free Trial`, `Starter`, `Professional`, `Business`, `Enterprise`) via `/admin/billing` with active seat/project/task quota enforcement and Stripe checkout/webhook readiness.
  - Platform-level administration at `/super-admin/platform`, strictly isolated from organization-level admins via PostgreSQL `public.platform_admins`.
- **6-Tier Role-Based Access Control (RBAC)**:
  - **Super Admin (`super_admin`)**: Organization governance (`/super-admin`), audit & login telemetry (`/super-admin/audit`), platform view (`/super-admin/platform`), and full operations.
  - **Organization Owner (`owner`)**: Full organization management, billing plan management, and all operational modules.
  - **Admin (`admin`)**: Employee provisioning (`manager`, `team_lead`, `worker`), bulk CSV/Excel employee import, billing view, projects, tasks, submissions, reports, support, and announcements.
  - **Manager (`manager`)** & **Team Lead (`team_lead`)**: Operational allocation desk (`/admin`), projects, tasks, templates, recurring allocations, submissions, calendar, reports, support, and announcements within their organization.
  - **Employee / Worker (`worker`)**: Personal task dashboard (`/worker`), Google Drive work submission/resubmission, extension/cancellation requests, task conversations, personal calendar, announcement read tracking, support tickets with private attachments, and notifications.
- **Core Operational Workflows**:
  - Employee directory with auto-generated `EMP-XXXX` IDs and Bulk CSV/Excel Import (`/admin/employees`, `/api/admin/employees/import`).
  - Independent task allocations with live worker workload counts and overload advisories (`/admin/tasks`), plus Bulk Task Import (`/admin/tasks/bulk`), Task Templates (`/admin/task-templates`), and Timezone-aware Recurring Allocations (`/admin/tasks/recurring`).
  - Month, Week, Day, and Agenda Calendar views with same-day assignee deadline conflict detection (`/admin/calendar`, `/worker/calendar`).
  - Real-time operational analytics and 6 report types with CSV, Excel (`.xlsx`), and PDF exports (`/admin/reports`, `/api/admin/reports/export`).
- **Authentication & Security**:
  - Email and password authentication, email verification, and password reset (no mandatory MFA/TOTP).
  - Server-side authorization (`src/lib/auth/session.ts`, `src/lib/permissions/roles.ts`), rate limiting (`src/lib/rate-limit.ts`), HTTP security headers (`frontend/next.config.ts`), private Storage bucket policies, and PostgreSQL RLS across all tables.
  - Responsive Light/Dark themes and English (`EN`) / Tamil (`தமிழ்`) UI localization.

## Technology Stack

- **Frontend**: Next.js 16.5.1 (App Router, `cacheComponents`), React 19, TypeScript, Tailwind CSS v4, Lucide icons, TanStack Table v8, React Hook Form, Zod
- **Backend**: Supabase Auth, PostgreSQL with Row Level Security (RLS), Supabase Storage
- **Exports & Spreadsheets**: ExcelJS (`.xlsx`), jsPDF + jspdf-autotable (`.pdf`), RFC-4180 CSV
- **Testing & Quality**: Vitest, Playwright, ESLint, TypeScript (`tsc --noEmit`)
- **Hosting & Scheduling**: Vercel + Vercel Cron

## Local Installation

```bash
cd frontend
npm install
cp ../.env.example .env.local
# Populate NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

Apply all migrations in `supabase/migrations/` to your Supabase project (`supabase db push --remote`).

## Verification Commands

```bash
cd frontend
npm run test              # Vitest unit, security & SaaS logic suite
npm run typecheck         # TypeScript check
npm run lint              # ESLint check
npx next build --webpack  # Production bundle build
npm run test:e2e          # Playwright end-to-end suite
```

## Documentation Index

- [Project Architecture](docs/PROJECT_ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Security Audit](docs/SECURITY_AUDIT.md)
- [Environment Variables](docs/ENVIRONMENT_VARIABLES.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Production Checklist](docs/PRODUCTION_CHECKLIST.md)
- [Testing Guide](docs/TESTING_GUIDE.md)
- [User Guide](docs/USER_GUIDE.md)
- [Changelog](docs/CHANGELOG.md)
- [Final Product Report](docs/FINAL_PRODUCT_REPORT.md)
