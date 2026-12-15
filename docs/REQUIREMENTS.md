# Product Requirements

## 1. Purpose

WorkFlow replaces spreadsheet-based work allocation with a controlled system for administrators and workers. The system must prevent unauthorized changes to assignments and provide traceable work submission and approval.

## 2. User roles

### Super Admin
- Monitor company-wide activity and administrator actions.
- Manage privileged company settings and oversight.
- Review audit records and operational reports.

### Admin
- Create and manage worker accounts and worker IDs.
- Manage projects/clients.
- Create, assign, edit, cancel, and reassign allocations.
- Review submissions and approve or reject work.
- Process worker extension and cancellation requests.
- Manage templates, recurring work, announcements, and support tickets.
- View operational analytics and export reports.

### Worker
- View only their own allocations, submissions, and calendar.
- Submit a Google Drive URL for each task.
- Track task status and review feedback.
- Request deadline extensions or cancellation with a reason.
- Participate in task clarification conversations.
- Update permitted profile fields; email changes require verification.

## 3. Authentication and account security

- Email/password authentication.
- Email verification and password reset.
- Mandatory multi-factor authentication for Super Admins and Admins.
- Strong password policy and common/compromised password checks where supported.
- Rate limiting and temporary lockout for repeated failed attempts.
- Login activity and session/device management.
- Secure, server-managed session cookies; do not store session tokens in localStorage.
- Admin-controlled worker activation and suspension.

## 4. Allocation workflow

- Each allocation is an independent task record.
- One worker is assigned to each task.
- Admins can create tasks manually, from templates, in bulk, through spreadsheet import, or on a recurring schedule.
- Each task has its own assignment, deadline, priority, status, and details.
- Templates can be saved, edited, duplicated, and archived. Tasks created from templates remain independent.
- Bulk operations support different workers, deadlines, priorities, and task details per task.
- CSV/Excel import includes column mapping, preview, validation, duplicate detection, and explicit confirmation.
- Admins can configure custom fields: text, number, date, dropdown, checkbox, and URL.
- Projects and clients can group tasks.

## 5. Task work and review

- Workers cannot directly change assignment, deadline, or cancellation state.
- A worker submits a Google Drive link for each task.
- Admins can approve or reject a submission with feedback.
- Resubmission history must be retained.
- Task activity timeline records creation, assignment, work status changes, submissions, review decisions, reassignment, comments, requests, and deadline changes.
- Workers can request deadline extensions and cancellation, with a reason.
- Admins approve or reject those requests.

## 6. Discovery and views

- Search and filter by worker, task, project/client, status, priority, and date range.
- Workers can search only their own tasks.
- Calendar supports daily, weekly, and monthly views.
- Admin calendar is company-wide; worker calendar is personal.
- Include deadlines, overdue work, submissions, approvals, and recurring schedules.
- Export appropriate records to Excel and PDF.

## 7. Communication

- In-app and email notifications for assignments, due dates, submissions, decisions, and requests.
- Task clarification and message threads.
- Announcements targeted to everyone, selected workers, or projects, with scheduling, expiry, and view tracking.
- Support tickets with category, priority, comments, status, resolution, and reopening.

## 8. Worker profiles

- Profile fields: name, picture, worker ID, email, phone, joining date, account status, assigned projects, and performance summaries.
- Workers may update permitted personal profile fields.
- Worker ID, joining date, account status, employment information, and internal remarks are admin-controlled.
- Sensitive employment data is admin-only.

## 9. Reporting and audit

- Operational analytics and performance reports.
- Super Admin visibility into administrator actions.
- Record security-relevant events, including authentication events, account changes, task changes, review decisions, exports, and permission changes.
- Audit records must not be editable or deletable by ordinary admins or workers.

## 10. Localization and recovery

- English and Tamil UI.
- Task content remains in the language entered by the administrator.
- Automated database backups, retention policies, and documented recovery procedures.
- Point-in-time recovery where the selected platform plan supports it.
- Scheduled exports of important records and periodic restore testing.
- Restrict backup access and avoid silently overwriting newer production data during restoration.

## 11. Company isolation

The first deployment targets one company, but tenant boundaries must exist from the beginning. Company-owned records must carry a company scope, and database access policies must enforce that scope. Billing and subscription features are out of scope for the initial release.

## 12. Delivery order

1. Foundation, design system, and project scaffold.
2. Authentication, roles, MFA, and RLS.
3. Worker/project management and core allocation lifecycle.
4. Google Drive submission and review workflows.
5. Dashboards, search, filters, calendar, and notifications.
6. Bulk import, templates, recurring tasks, analytics, and exports.
7. Requests, messages, announcements, support, and Tamil localization.
8. Security testing, backups, deployment, and operational documentation.
