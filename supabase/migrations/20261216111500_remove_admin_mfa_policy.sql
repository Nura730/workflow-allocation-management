-- Remove obsolete application-level mandatory admin MFA enforcement policy column.
-- Does not alter auth.users or delete existing user Auth factors.

update public.companies
set require_admin_mfa = false
where require_admin_mfa = true;

alter table public.companies
  drop column if exists require_admin_mfa;
