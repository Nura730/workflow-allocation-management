# User Guide — WorkFlow

## Workspace & Multi-Organization Switching
- Every user signs in with email and password at `/login`.
- If you belong to multiple organizations, use the **Organization** dropdown selector in the left sidebar to switch active company context immediately.
- Click **+ New** next to **Organization** (or open `/onboarding?mode=new`) to initialize an additional isolated organization with a 14-day Free Trial.

## Roles & Capabilities
1. **Super Admin (`super_admin`)**: Accesses `/super-admin` governance, `/super-admin/audit` security logs, `/super-admin/platform` (when listed in `platform_admins`), `/admin/billing`, and the full `/admin` operations desk.
2. **Organization Owner (`owner`)**: Full control over organization operations, member provisioning (including Admins, Managers, Team Leads, and Employees), and subscription plan selection (`/admin/billing`).
3. **Admin (`admin`)**: Provisions `manager`, `team_lead`, and `worker` accounts; manages departments, projects, tasks, bulk imports, templates, recurring schedules, reports, announcements, support, and views billing quotas.
4. **Manager (`manager`)** & **Team Lead (`team_lead`)**: Manage operational tasks, review submissions, oversee project deadlines, export reports, and coordinate calendar conflicts.
5. **Employee / Worker (`worker`)**: Views personal tasks (`/worker/tasks`), submits Google Drive links, requests extensions or cancellations, replies in task conversations, tracks personal calendar schedules (`/worker/calendar`), reads announcements (`/worker/announcements`), and opens support tickets (`/worker/support`).

## Key Workflows
- **Bulk Employee Import**: In `/admin/employees`, click **Import CSV / Excel**, download the CSV template, upload `.csv` or `.xlsx`, review validation errors/duplicates, and import valid accounts.
- **Task Allocation with Workload Guard**: On `/admin/tasks`, the assignee dropdown shows active task load per worker and highlights an overload advisory when an employee already carries 5+ open allocations.
- **Calendar & Conflict Detection**: Switch between Month, Week, Day, and Agenda views; same-day multi-task assignee conflicts appear highlighted with an advisory banner.
- **Reports Export**: Filter metrics on `/admin/reports` by date, employee, department, project, client, priority, or status, then download **Export CSV**, **Export Excel**, or **Export PDF**.
