# Deployment Guide — WorkFlow

## 1. Hosting & Database Configuration

- **Hosting Platform**: Vercel
- **Root Directory**: `frontend` (`frontend/vercel.json`)
- **Cron Schedule**: `0 3 * * *` (daily UTC run on `/api/cron/recurring-tasks`, compatible with Vercel Hobby plan)
- **Database & Storage**: Supabase PostgreSQL + Auth + `support-attachments` private bucket

## 2. Database Migration Checklist

1. Apply all migrations in chronological order up to `20261220150000_saas_multi_tenant_and_subscriptions.sql`:
   ```bash
   supabase link --project-ref <project-ref>
   supabase db push --remote
   ```
2. Verify all 5 plans exist inside `public.subscription_plans` and existing companies have `company_subscriptions` rows backfilled.
3. Explicitly grant platform operator access ONLY if needed by inserting the operator UUID into `public.platform_admins`:
   ```sql
   insert into public.platform_admins (user_id, notes)
   values ('<auth-user-uuid>', 'Platform SRE Operator');
   ```

## 3. Supabase Auth Setup

1. Enable Email/Password sign-in and email confirmation in **Authentication -> Providers**.
2. Do NOT enforce mandatory TOTP MFA (`20261216110000_remove_mandatory_mfa.sql`).
3. Configure Redirect URLs under **Authentication -> URL Configuration**:
   - `https://<your-domain>/auth/callback`
   - `http://localhost:3000/auth/callback`

## 4. Vercel Deployment Checklist

- Set Vercel Root Directory to `frontend`.
- Configure all required environment variables from [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md).
- Verify build passes (`npx next build --webpack` cleanly builds all routes).
- Verify preview deployment HTTP security headers, `/login` rendering, `/api/cron/recurring-tasks` auth rejection (`401`/`500`), and `/api/billing/webhook/stripe` (`503` until Stripe configured) prior to production promotion.
- Do NOT promote to production without explicit stakeholder approval.
