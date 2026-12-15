# WorkFlow

**Smarter Work Allocation. Better Workforce Management.**

WorkFlow is a secure, company-focused work allocation and workforce management platform. It is designed to replace spreadsheet-based allocation workflows with controlled task assignment, worker-specific workspaces, Google Drive submissions, approval workflows, and a complete activity history.

> **Project status:** Planning and foundation. Core application features are not implemented yet.

## Product goals

- Centralized work allocation managed by authorized administrators.
- Role-based experiences for Super Admins, Admins, and Workers.
- Worker-specific task visibility and controlled task updates.
- Per-task Google Drive link submissions with review and approval.
- Requests for deadline extensions and task cancellations.
- Search, filters, calendar, notifications, reports, and audit history.
- English and Tamil interface support.
- Company-scoped data model that can support multiple companies later.

## Planned technology

| Area | Technology |
|---|---|
| Web application | Next.js (App Router) |
| Language | TypeScript |
| UI | Tailwind CSS, shadcn/ui, Lucide |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| Authorization | PostgreSQL Row Level Security (RLS) + server-side checks |
| File storage | Supabase Storage |
| Hosting | Vercel |
| Email | Resend (planned) |
| Testing | Vitest and Playwright (planned) |

Versions and package choices will be pinned when the application scaffold is created.

## Roles

- **Super Admin:** company-wide oversight, admin monitoring, and privileged configuration.
- **Admin:** worker and project management, task allocation, review, approvals, and operational reporting.
- **Worker:** access to assigned tasks, submission of work links, and request workflows.

All authorization must be enforced on the server and in database policies. Hiding controls in the interface is not an authorization mechanism.

## Development principles

1. Treat every task as an independent record, including tasks created from templates or bulk imports.
2. Scope company-owned records by `company_id`.
3. Derive user identity from the authenticated session; never trust a client-supplied user or role.
4. Keep privileged service credentials server-only.
5. Record sensitive state changes in an append-oriented audit history.
6. Validate input on the server and apply database constraints.
7. Test authorization boundaries, especially worker-to-worker isolation.
8. Never commit production secrets, personal data, or real company work records.

## Local development

Prerequisites:
- Node.js LTS
- npm
- Git
- A Supabase project for backend integration

The application scaffold will be added in the next implementation phase. Until then, this repository contains the project requirements and architecture baseline.

## Environment variables

A future `.env.local` will contain local development credentials. Never commit it.

Planned variables (names may be refined during implementation):

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
RESEND_API_KEY=
```

Only the public Supabase URL and anon/publishable key may be exposed to the browser. The service-role key and email provider key must remain server-side. Do not place secrets in source files, screenshots, issue descriptions, or client-side code.

## Documentation

- [Requirements](docs/REQUIREMENTS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Security](docs/SECURITY.md)
- [Database plan](docs/DATABASE.md)
- [Contribution guide](CONTRIBUTING.md)

## Company data and repository visibility

This repository is public. It must contain only generic application source code, synthetic test data, and non-confidential documentation. Before using this repository for work related to the company, obtain permission to publish the code. Keep real employee details, customer information, allocation records, private business rules, and company documents out of this repository.

## License

No license has been selected yet. Until one is added, all rights are reserved by the repository owner by default.
