# Production Readiness Checklist

Complete every item below before onboarding real company data to WorkFlow.

## 1. Infrastructure & Hosting (Vercel)
- [ ] Vercel Project **Root Directory** is set to `frontend`.
- [ ] Production build command runs `npx next build --webpack` (or default `next build` on Vercel Linux build runners where loopback child IPC is unrestricted).
- [ ] Custom domain configured with enforced HTTPS/TLS.
- [ ] Vercel Cron schedule in `frontend/vercel.json` matches your Vercel plan (`*/15 * * * *` for Pro; `0 3 * * *` or external trigger for Hobby).

## 2. Environment Variables (Vercel Project Settings)
- [ ] `NEXT_PUBLIC_SUPABASE_URL` set to production Supabase URL.
- [ ] `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) set to production publishable/anon key.
- [ ] `SUPABASE_SERVICE_ROLE_KEY` set as a **server-only** secret (used for background recurring cron and optional direct admin user provisioning).
- [ ] `CRON_SECRET` set to a high-entropy random string (32+ bytes) to authenticate `/api/cron/recurring-tasks`.
- [ ] `RESEND_API_KEY` configured if transactional email delivery outside Supabase Auth is enabled.

## 3. Supabase Database & Auth Configuration
- [ ] All migrations in `supabase/migrations/` applied cleanly via `supabase db push --remote`.
- [ ] `supabase issues --remote` reviewed with zero `anon` executable `SECURITY DEFINER` warnings and zero `auth_rls_initplan` / `multiple_permissive_policies` warnings.
- [ ] Storage bucket `support-attachments` verified as `public = false` with 5 MB limit and strict MIME allowlist.
- [ ] Supabase Auth **Confirm Email** enabled and Redirect URLs restricted to exact production & staging callback URLs (`/auth/callback`, `/auth/confirm`).
- [ ] Supabase Auth **TOTP MFA** enabled; Super Admin enables `Mandatory MFA for Super Admin & Admin` in `/super-admin` after enrolling the initial Super Admin authenticator.
- [ ] Automated Supabase daily backups (and Point-in-Time Recovery on Pro plans) verified.

## 4. Operational Acceptance Testing
- [ ] First Super Admin signs up, confirms email, initializes company workspace via `/onboarding`, and verifies `/super-admin`.
- [ ] Staging E2E suite (`docs/TESTING.md`) executed against a non-production Supabase project across all 10 workflows.
- [ ] Real company acceptance test completed using non-confidential test tasks first.
