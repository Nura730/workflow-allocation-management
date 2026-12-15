# WorkFlow

**Smarter Work Allocation. Better Workforce Management.**

WorkFlow is a centralized work allocation and workforce management platform built with Next.js (App Router), TypeScript, Tailwind CSS, and Supabase PostgreSQL.

## Implemented Capabilities (Phase 1 MVP)

- **Role-based Workspaces**:
  - **Super Admin (`/super-admin`)**: Company governance, administrator oversight, company/MFA security configuration, audit logs, and login activity.
  - **Admin (`/admin`)**: Operations dashboard, employee directory with auto-generated IDs (`EMP-0001`, etc.), department management, project & client management, independent task allocations, bulk task allocation & CSV/Excel import (`/admin/tasks/bulk`), task templates (`/admin/task-templates`), recurring allocations (`/admin/tasks/recurring`), reports & analytics with Excel/PDF exports (`/admin/reports`), Google Drive submission review queue, extension/cancellation request approvals, company calendar, and notifications.
  - **Worker (`/worker`)**: Personal dashboard, assigned tasks view, Google Drive link submission & resubmission, deadline extension & cancellation requests, task clarification conversations, personal calendar, and notifications.
- **Security & Isolation**:
  - Supabase Auth with email/password, password reset, email confirmation routes, and TOTP MFA enrollment/verification (`/mfa-setup`) when enforced by company policy.
  - Server-side session & role enforcement in `src/lib/auth/session.ts` and `src/proxy.ts`.
  - PostgreSQL Row Level Security (RLS) across all 17 tables plus `BEFORE UPDATE` triggers preventing workers from modifying protected assignment, deadline, or approval fields.
  - Append-only `task_activity` and `audit_events` trails.
  - English (`EN`) and Tamil (`தமிழ்`) UI switcher with Light & Dark themes.

## Repository Structure

```text
supabase/
  migrations/           # PostgreSQL schema, triggers, RPCs, and RLS policies
frontend/
  src/
    app/                # Next.js App Router pages ((auth), (dashboard), onboarding, mfa-setup)
    components/         # Reusable UI primitives, layout shell, DataTable, status badges
    features/           # Server Actions (auth, employees, projects, tasks, admin)
    lib/                # Supabase SSR clients, permissions, Zod validations, i18n, rate limiter
    types/              # Domain TypeScript interfaces
```

## Local Development

### Prerequisites
- Node.js 20+
- npm
- Supabase CLI (`supabase`) and a Supabase project

### Setup

1. Configure `frontend/.env.local` using `.env.example` as reference:
   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<your-publishable-or-anon-key>
   # Optional server-only key for direct admin user provisioning & background recurring cron
   SUPABASE_SERVICE_ROLE_KEY=
   # Server-only secret for authenticating /api/cron/recurring-tasks
   CRON_SECRET=
   ```

### Recurring Task Scheduler (Production)

- Configured in `frontend/vercel.json` to trigger `/api/cron/recurring-tasks` every 15 minutes (`*/15 * * * *`). Note: Vercel Hobby plans support once-daily cron jobs (e.g., `0 3 * * *`), while Vercel Pro supports sub-daily schedules like `*/15 * * * *`.
- In Vercel Project Settings -> Environment Variables, set `CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` (and set Vercel Root Directory to `frontend` so `frontend/vercel.json` is picked up automatically).
- Admins can also trigger due schedules immediately on demand from `/admin/tasks/recurring`.
2. Push database migrations to your Supabase project:
   ```bash
   supabase link --project-ref <your-project-ref>
   supabase db push --remote
   ```
3. Install dependencies and start the frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

## Verification Commands

```bash
cd frontend
npm run test       # Vitest unit & authorization validation tests
npm run typecheck  # TypeScript strict check
npm run lint       # ESLint check
npx next build --webpack
```

## Documentation

- [Requirements](docs/REQUIREMENTS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Security](docs/SECURITY.md)
- [Database plan](docs/DATABASE.md)
- [Contribution guide](CONTRIBUTING.md)
