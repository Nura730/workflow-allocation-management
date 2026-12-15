# Database Plan

This document describes the initial domain model. It is not yet an executable schema. Concrete migrations will define column types, constraints, indexes, foreign keys, triggers, and RLS policies.

## Modeling rules

- Every company-owned record is scoped by `company_id`.
- Use stable UUID primary keys for application entities.
- Store timestamps in UTC.
- Use foreign keys and constraints rather than relying solely on application checks.
- Keep task activity and audit events as append-oriented history.
- Enforce company consistency across relationships, preferably with composite uniqueness/foreign-key constraints where appropriate.
- Avoid storing derived dashboard totals as authoritative data.

## Proposed tables

| Table | Purpose |
|---|---|
| companies | Tenant/company settings |
| profiles | User profile data linked to auth identity |
| company_members | Company membership and role |
| projects | Client or project grouping |
| allocations | Independent task records |
| allocation_fields | Configurable custom field definitions |
| allocation_field_values | Values for custom fields on individual tasks |
| allocation_templates | Reusable task templates |
| recurring_schedules | Rules for generating independent future tasks |
| submissions | Per-task Google Drive submissions and resubmission history |
| review_decisions | Approval/rejection decisions and feedback |
| extension_requests | Worker deadline extension requests |
| cancellation_requests | Worker cancellation requests |
| task_activity | Task timeline events |
| notifications | In-app notification records |
| conversations | Task clarification threads |
| conversation_messages | Messages within threads |
| announcements | Targeted company/project/worker announcements |
| announcement_views | Announcement read/view tracking |
| support_tickets | Worker support requests |
| support_ticket_comments | Ticket discussion history |
| audit_events | Privileged and security-sensitive activity |

## Important relationship rules

- A company has many members, projects, templates, schedules, and allocations.
- A company membership links an authenticated user to a company and assigns a role.
- Each allocation belongs to one company and may belong to one project.
- Each allocation has at most one current worker assignee.
- Every submission belongs to one allocation and one submitting user.
- A task can have many submissions and review decisions over time.
- Requests and messages must reference both the company and their owning task/context.
- Audit events identify the actor and target without exposing secrets.

## Allocation lifecycle (initial proposal)

```text
draft -> assigned -> in_progress -> submitted -> approved
                                  ^       |
                                  |       +-> changes_requested -> in_progress
                                  |
                                  +-- overdue is a derived condition, not necessarily a status

assigned/in_progress -> cancellation_requested -> cancelled (admin decision)
assigned/in_progress -> extension_requested -> deadline updated (admin decision)
```

Final transitions, reopen behavior, and whether a task can be resubmitted after approval must be decided before implementing database constraints.

## RLS design requirements

- Enable RLS on every tenant-owned table.
- Derive the current user from the authenticated database session.
- Permit access only when the user has an active membership in the record's company.
- For worker access, additionally require that the allocation is assigned to that worker.
- Restrict worker inserts to their own submission/request records.
- Prevent workers from updating protected task fields.
- Restrict admin access to records in their company.
- Restrict privileged operations and audit access to appropriate roles.
- Test both permitted and denied cases in automated database tests.

## Open implementation decisions

- Whether a person's profile is global or duplicated per company membership.
- Whether a task can be reopened after approval.
- Whether admins may edit a task after a submission exists, and which changes need an audit reason.
- Final retention rules for submissions, notifications, and audit events.
- Exact strategy for unique worker IDs across one company or multiple companies.

These decisions will be resolved before the first production migration.
