# Security Baseline

Security is a product requirement, not a final-stage enhancement.

## Identity and sessions

- Use Supabase Auth for identity.
- Require MFA for Super Admin and Admin roles.
- Verify email addresses.
- Use secure server-managed cookies through the supported Next.js/Supabase SSR integration.
- Never persist access or refresh tokens in localStorage.
- Provide session revocation and account suspension workflows.
- Rate-limit authentication and sensitive endpoints.

## Authorization

- Treat the browser as untrusted.
- Never trust a client-provided role, company ID, worker ID, or owner ID.
- Resolve the signed-in user from the validated server session.
- Check role and active company membership for each protected server operation.
- Implement PostgreSQL RLS for all company-owned tables.
- Workers may read only their own task and submission data.
- Workers must not directly update assignment, deadline, approval, or administrative status fields.
- Admin permissions must be limited to their authorized company.
- Super Admin privileges must be explicit and audited.

## Data handling

- Keep service-role keys and provider secrets server-side.
- Validate and normalize all input on the server.
- Use database constraints and transactions for critical state changes.
- Minimize collected personal data.
- Do not place real company data, customer details, employee information, or credentials in this public repository.
- Use synthetic data in tests and screenshots.
- Avoid logging passwords, tokens, private file URLs, and sensitive employee information.

## Audit

- Record actor, company, action, target record, timestamp, and relevant before/after metadata for sensitive operations.
- Prevent ordinary application roles from editing or deleting audit records.
- Restrict access to audit views and exports.
- Review privileged actions periodically.

## Google Drive submissions

- Validate URL syntax and allowed Google Drive hostnames.
- Treat a submitted URL as untrusted input.
- Do not claim the app has verified file contents unless an authorized integration actually performs that check.
- Do not make private Drive files public as a workaround.

## Deployment checklist

- Configure environment variables in the hosting platform; do not commit secrets.
- Use separate development, staging, and production Supabase projects where feasible.
- Enable MFA for privileged platform accounts.
- Review Supabase RLS policies before production.
- Configure appropriate rate limits and security headers.
- Test cross-company and cross-worker access attempts.
- Establish backup retention and perform restore drills.
- Review dependencies and apply security updates.
- Obtain company approval before publishing any code or operational detail in this public repository.

This document is a baseline, not a security certification. The implementation must be reviewed and tested before it handles real company data.
