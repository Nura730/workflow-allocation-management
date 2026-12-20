-- Revoke table-level DML privileges for client roles on billing & platform tables
-- so unauthorized REST writes raise explicit SQLSTATE 42501 permission denied.

revoke insert, update, delete on public.company_subscriptions from anon, authenticated;
revoke insert, update, delete on public.subscription_events from anon, authenticated;
revoke insert, update, delete on public.subscription_plans from anon, authenticated;
revoke insert, update, delete on public.platform_admins from anon, authenticated;
