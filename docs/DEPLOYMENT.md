# Deployment Guide — WorkFlow

## 1. Supabase Production Setup

1. Create a production Supabase project (recommended: Pro plan for daily backups + Point-in-Time Recovery).
2. Link and apply all database migrations:
   ```bash
   supabase link --project-ref <prod-project-ref>
   supabase db push --remote
   ```
3. Verify `supabase issues --remote` shows no unresolved security warnings.
4. In Supabase Dashboard -> **Authentication**:
   - Enable Email/Password provider and **Confirm email**.
   - Set **Site URL** to `https://<your-domain>`.
   - Add Redirect URLs:
     - `https://<your-domain>/auth/callback`
     - `https://<your-domain>/auth/confirm`
   - Leave Supabase MFA enforcement disabled (WorkFlow uses email/password authentication without mandatory TOTP/MFA).

## 2. Vercel Deployment Setup

1. Import the GitHub repository into Vercel.
2. Set **Root Directory** to `frontend`.
3. Framework Preset: **Next.js**.
   - Build command: `npm run build` (or `npx next build --webpack` if custom webpack build is preferred).
4. Configure Environment Variables in Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(Server-only)*
   - `CRON_SECRET` *(Server-only, 32+ char random string)*
   - `RESEND_API_KEY` *(Optional, server-only)*

## 3. Recurring Task Cron Compatibility

`frontend/vercel.json` defines:
```json
{
  "crons": [
    {
      "path": "/api/cron/recurring-tasks",
      "schedule": "*/15 * * * *"
    }
  ]
}
```
- **Vercel Pro / Enterprise**: Supports `*/15 * * * *` directly. Vercel automatically passes `Authorization: Bearer $CRON_SECRET`.
- **Vercel Hobby**: Hobby plan limits cron jobs to once per day (e.g., `0 3 * * *`). Update `frontend/vercel.json` to `0 3 * * *` if deploying on Hobby, or invoke `GET https://<your-domain>/api/cron/recurring-tasks` with header `Authorization: Bearer <CRON_SECRET>` from an external scheduler (such as GitHub Actions or Supabase `pg_cron` + `pg_net`).

## 4. Initial Company Bootstrap

1. Visit `https://<your-domain>/signup` and create the initial Super Admin account.
2. Confirm the email address via the verification email link.
3. Complete `/onboarding` to initialize the company workspace as `EMP-0001` (`super_admin`).
4. Navigate to `/super-admin` to verify company defaults (`employee_code_prefix`, language, and timezone).
5. Add Admin and Worker accounts in `/admin/employees`.
