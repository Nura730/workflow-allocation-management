# Environment Variables — WorkFlow

Never commit `.env.local`, service-role credentials, or private API keys to Git.

## Public Client Variables (`NEXT_PUBLIC_*`)

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL used by browser and server clients. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase publishable / anon key used with Row Level Security. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional | Fallback alias supported when `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is omitted. |

## Server-Only Private Secrets (NEVER prefix with `NEXT_PUBLIC_`)

| Variable | Required | Purpose |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Optional (Recommended) | Needed for direct initial-password employee creation and automated cron recurring generation (`src/lib/supabase/admin.ts`). |
| `CRON_SECRET` | Required for Cron | Bearer secret authenticating `/api/cron/recurring-tasks`. |
| `RESEND_API_KEY` | Optional | Enables optional Resend transactional emails when configured; safely skipped otherwise. |
| `RESEND_FROM_EMAIL` | Optional | Custom sender address when `RESEND_API_KEY` is enabled. |
| `STRIPE_SECRET_KEY` | Optional | Future commercial Stripe Checkout integration (`src/lib/billing/stripe-adapter.ts`). |
| `STRIPE_WEBHOOK_SECRET` | Optional | Webhook signature secret required before enabling `/api/billing/webhook/stripe`. |

## Automated E2E Test Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `E2E_ADMIN_EMAIL` | For authenticated E2E suite | Synthetic Admin test user email (staging database only). |
| `E2E_ADMIN_PASSWORD` | For authenticated E2E suite | Password for synthetic Admin test user. |
| `E2E_WORKER_EMAIL` | For authenticated E2E suite | Synthetic Worker test user email (staging database only). |
| `E2E_WORKER_PASSWORD` | For authenticated E2E suite | Password for synthetic Worker test user. |
| `PLAYWRIGHT_BASE_URL` | Optional | Override default `http://127.0.0.1:3099` target URL. |
