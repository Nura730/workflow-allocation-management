# API Documentation — WorkFlow

All authenticated routes read the user's Supabase session cookie and resolve their verified `company_members` record via `getAuthContext()`. Unauthenticated requests return `401 Unauthorized`; insufficient roles or suspended accounts return `403 Forbidden`.

## Route Handlers

| Method | Path | Authorization | Purpose |
|---|---|---|---|
| `GET` | `/api/search?q=<query>` | Active company member (role-scoped results) | Command palette search across permitted tasks, projects, announcements, and (for admins) employees. |
| `GET` | `/api/tasks/[id]` | Active assignee or Company Admin | Fetch task summary for quick drawer view. |
| `GET` | `/api/admin/employees/import` | Active Admin (`ADMIN_PANEL_ROLES`) | Download sample CSV template (`workflow-employee-import-template.csv`). |
| `POST` | `/api/admin/employees/import` | Active Admin (`ADMIN_PANEL_ROLES`) | Preview (`mode=preview`) or import (`mode=import`) CSV/`.xlsx` employees with quota check and duplicate detection. |
| `GET` | `/api/admin/tasks/bulk/template` | Active Admin (`ADMIN_PANEL_ROLES`) | Download sample Excel task import workbook. |
| `POST` | `/api/admin/tasks/bulk/parse` | Active Admin (`ADMIN_PANEL_ROLES`) | Parse uploaded CSV/Excel file headers and sample rows. |
| `POST` | `/api/admin/tasks/bulk/import` | Active Admin (`ADMIN_PANEL_ROLES`) | Validate and insert bulk task allocations with duplicate protection. |
| `GET` | `/api/admin/reports/export` | Active Admin (`ADMIN_PANEL_ROLES`) | Export 6 analytics reports in `format=csv`, `excel`, or `pdf` with full filter support and audit logging. |
| `GET` / `POST` | `/api/support/tickets/[id]/attachments` | Ticket creator or Company Admin | Generate 60s signed download URLs / upload validated attachments (`<= 5MB`) to `support-attachments` bucket. |
| `GET` / `POST` | `/api/cron/recurring-tasks` | `Authorization: Bearer <CRON_SECRET>` | Execute idempotent recurring schedule task generation (`0 3 * * *` via Vercel Cron). |
| `POST` | `/api/billing/webhook/stripe` | Stripe Signature (`STRIPE_WEBHOOK_SECRET`) | Commercial billing webhook ingestion endpoint (`503` when unconfigured, never trusts unsigned payloads). |
| `GET` | `/auth/callback` | Auth PKCE callback | Exchanges Supabase auth code cleanly for password reset / email confirmation. |

## Server Actions Index (`frontend/src/features/*`)
- **Auth (`auth/actions.ts`)**: `loginAction`, `signupAction`, `forgotPasswordAction`, `resetPasswordAction`, `bootstrapWorkspaceAction` (supports `?mode=new`), `switchOrganizationAction`, `switchLanguageAction`, `signOutAction`.
- **Employees (`employees/actions.ts`)**: `createDepartmentAction`, `createEmployeeAction` (enforces role hierarchy & seat quota), `updateEmployeeAction`, `toggleEmployeeStatusAction`.
- **Projects (`projects/actions.ts`)**: `createClientAction`, `createProjectAction` (enforces project quota + same-company `clientId`/`managerId` verification), `updateProjectStatusAction`.
- **Tasks (`tasks/actions.ts`)**: `createTaskAction`, `updateTaskAction` (with reassignment notifications + optional Resend email), `bulkUpdateTasksAction`, `submitWorkAction`, `reviewSubmissionAction`, `requestExtensionAction`, `decideExtensionAction`, `requestCancellationAction`, `decideCancellationAction`, `addTaskCommentAction`.
- **Billing (`billing/actions.ts`)**: `updateWorkspaceSubscriptionAction` (Owner/Super Admin plan updates + audit/subscription events).
- **Templates & Recurring (`templates/actions.ts`, `recurring/actions.ts`)**, **Announcements (`announcements/actions.ts`)**, **Support (`support/actions.ts`)**, **Governance (`admin/actions.ts`)**.
