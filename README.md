# WorkFlow

**Smarter Work Allocation. Better Workforce Management.**

WorkFlow is an enterprise work allocation, submission tracking, approval, and operational analytics platform designed to replace spreadsheet-based employee allocation workflows with strict server-side authorization and PostgreSQL Row Level Security (RLS).

## Implemented Features

- **Role-Based Workspaces**:
  - **Super Admin (`/super-admin`)**: Company governance, administrator management, mandatory admin MFA enforcement settings, company defaults, immutable audit logs, and login telemetry (`/super-admin/audit`).
  - **Admin (`/admin`)**: Operations dashboard, employee directory with auto-generated employee IDs (`EMP-0001`), department management, project & client management, independent task allocations, bulk allocation & CSV/Excel import (`/admin/tasks/bulk`), task templates (`/admin/task-templates`), recurring task schedules (`/admin/tasks/recurring`), submission review queue (`/admin/submissions`), company calendar (`/admin/calendar`), reports & Excel/PDF exports (`/admin/reports`), announcements (`/admin/announcements`), and support ticket management (`/admin/support`).
  - **Worker (`/worker`)**: Personal dashboard, assigned tasks view (`/worker/tasks`), Google Drive link submission & resubmission, deadline extension & cancellation requests, task conversations, personal calendar (`/worker/calendar`), announcement feed with read/unread tracking (`/worker/announcements`), support tickets with private attachments (`/worker/support`), and notifications (`/worker/notifications`).
- **Security & Isolation**:
  - Supabase Auth (email/password, email confirmation, password reset, TOTP MFA enrollment & verification via `/mfa-setup`).
  - Server-side session & role validation (`src/lib/auth/session.ts`, `src/proxy.ts`), sliding-window rate limiting, HTTP security headers, and company-scoped foreign-key checks.
  - PostgreSQL RLS across all 23 public tables + private `support-attachments` Storage bucket + `enforce_task_update_permissions` trigger preventing workers from altering protected task fields.
- **UX & Localization**:
  - Responsive desktop & mobile navigation, Light/Dark themes, and English (`EN`) / Tamil (`தமிழ்`) UI translation switcher.

## Technology Stack

- **Frontend**: Next.js 16.5.1 (App Router, `cacheComponents`), React 19, TypeScript, Tailwind CSS v4, Lucide icons, TanStack Table v8, React Hook Form, Zod
- **Backend**: Supabase Auth, PostgreSQL 17 with RLS, Supabase Storage
- **Exports & Spreadsheets**: ExcelJS (`.xlsx` parse/export), jsPDF + jspdf-autotable (`.pdf` export)
- **Testing & Quality**: Vitest, Playwright, ESLint, TypeScript (`tsc --noEmit`)
- **Hosting & Cron**: Vercel + Vercel Cron

## Repository Layout

```text
docs/                   # Requirements, architecture, security audit, testing, deployment guides
supabase/
  migrations/           # PostgreSQL schema, triggers, RPCs, storage bucket & RLS policies
frontend/
  e2e/                  # Playwright end-to-end test suite
  src/
    app/                # App Router pages, layouts, and API route handlers
    components/         # Reusable UI primitives, AppShell, DataTable, status badges
    features/           # Server Actions and domain services
    lib/                # Supabase SSR clients, permissions, validations, bulk/recurring/report engines
    types/              # Database & domain TypeScript interfaces
```

## Local Installation & Setup

### Prerequisites
- Node.js 20+ and npm
- Supabase CLI (`supabase`) and a Supabase project

### 1. Environment Variables
Create `frontend/.env.local` based on `.env.example`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-or-anon-key>

# Server-only secrets (NEVER expose in NEXT_PUBLIC_*)
SUPABASE_SERVICE_ROLE_KEY=
RESEND_API_KEY=
CRON_SECRET=
```

### 2. Database Setup
Link and push all migrations in `supabase/migrations/`:

```bash
supabase link --project-ref <your-project-ref>
supabase db push --remote
```

### 3. Authentication Setup (Supabase Dashboard)
1. Enable **Email** provider and **Confirm email** in Authentication -> Providers.
2. Add your local and production callback URLs under Authentication -> URL Configuration:
   - `http://localhost:3000/auth/callback`
   - `https://<your-domain>/auth/callback`
3. Enable **TOTP (App Authenticator)** under Authentication -> Multi-Factor Authentication so Super Admins & Admins can enroll via `/mfa-setup`.

### 4. Run Locally

```bash
cd frontend
npm install
npm run dev
```

## Verification & Testing Commands

```bash
cd frontend
npm run test          # Vitest unit, security & business-logic tests
npm run typecheck     # TypeScript strict check
npm run lint          # ESLint check
npx next build --webpack
npm run test:e2e      # Playwright E2E tests (see docs/TESTING.md)
```

## Documentation

- [Production Checklist](docs/PRODUCTION_CHECKLIST.md)
- [Security Audit](docs/SECURITY_AUDIT.md)
- [Testing Guide](docs/TESTING.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Requirements](docs/REQUIREMENTS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database Plan](docs/DATABASE.md)
