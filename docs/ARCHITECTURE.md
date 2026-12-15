# Architecture

## Architectural approach

Start with a modular monolith: one Next.js application with clearly separated feature modules and server-side application services. Avoid microservices until a measured operational need exists.

## Logical flow

```text
Browser
  |
  v
Next.js App Router
  |-- Authentication and session handling
  |-- Server-side authorization
  |-- Feature modules / application services
  |     |-- Workers and memberships
  |     |-- Projects
  |     |-- Allocations and task lifecycle
  |     |-- Submissions and reviews
  |     |-- Requests and conversations
  |     |-- Notifications and announcements
  |     |-- Analytics and reports
  |     |-- Audit
  |
  v
Supabase
  |-- PostgreSQL + Row Level Security
  |-- Auth
  |-- Storage
  |-- Realtime (only where useful)
  |
  +--> Resend for transactional email (planned)
  |
  v
Vercel deployment
```

## Proposed repository layout

```text
src/
  app/
    (auth)/
    (dashboard)/
      super-admin/
      admin/
      worker/
    api/
  components/
    ui/
    layouts/
    shared/
  features/
    authentication/
    allocations/
    workers/
    projects/
    submissions/
    notifications/
    analytics/
    reports/
  lib/
    supabase/
    permissions/
    validations/
  types/
  config/
supabase/
  migrations/
  seed.sql
  tests/
docs/
tests/
```

## Architectural rules

- Keep route components thin; business rules belong in feature services.
- Use typed validation schemas at trust boundaries.
- Read the authenticated identity on the server.
- Check role and company membership on the server for every protected operation.
- Enforce row visibility and permitted writes with PostgreSQL RLS.
- Use database transactions for multi-step state transitions.
- Use explicit status transition rules; do not accept arbitrary status strings from clients.
- Store timestamps in UTC and render them in the user's configured timezone.
- Store Google Drive URLs as submitted references; do not assume the app can access private Drive file contents.
- Keep service-role credentials in server-only code.
- Use migrations as the source of truth for schema changes.

## Core domain modules

Authentication, company membership, workers, projects, allocations, allocation fields, templates, recurring schedules, submissions, review decisions, extension requests, cancellation requests, task activity, notifications, conversations, announcements, support tickets, audit events, and report exports.

## Initial deployment

- Web application: Vercel.
- Data/auth/storage: Supabase.
- Email delivery: Resend or another approved transactional provider.
- Source control: GitHub.

Production infrastructure and database plans must be selected with backup, MFA, and recovery requirements in mind.
