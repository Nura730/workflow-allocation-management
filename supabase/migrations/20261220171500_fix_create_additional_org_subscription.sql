-- Fix duplicate company_subscriptions insert inside create_additional_organization()
-- because trg_companies_default_subscription already creates the default trial row
-- on companies INSERT.

create or replace function public.create_additional_organization(
  p_company_name text,
  p_full_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_company_id uuid;
  v_slug_base text;
  v_slug text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if char_length(trim(coalesce(p_company_name, ''))) < 2 then
    raise exception 'Organization name must be at least 2 characters';
  end if;

  if char_length(trim(coalesce(p_full_name, ''))) < 2 then
    raise exception 'Full name must be at least 2 characters';
  end if;

  select lower(email) into v_email from auth.users where id = v_uid;

  insert into public.profiles (id, email, full_name)
  values (v_uid, v_email, trim(p_full_name))
  on conflict (id) do update set full_name = excluded.full_name;

  v_slug_base := regexp_replace(lower(trim(p_company_name)), '[^a-z0-9]+', '-', 'g');
  v_slug_base := trim(both '-' from v_slug_base);
  if v_slug_base = '' then
    v_slug_base := 'organization';
  end if;
  v_slug := v_slug_base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  insert into public.companies (name, slug, next_employee_seq)
  values (trim(p_company_name), v_slug, 2)
  returning id into v_company_id;

  insert into public.company_members (
    company_id, user_id, email, full_name, role, employee_code, designation, joining_date, status, created_by
  ) values (
    v_company_id, v_uid, v_email, trim(p_full_name), 'owner', 'EMP-0001', 'Organization Owner', current_date, 'active', v_uid
  );

  insert into public.company_subscriptions (
    company_id, plan_id, status, billing_cycle,
    trial_starts_at, trial_ends_at, current_period_start, current_period_end
  ) values (
    v_company_id,
    'free_trial',
    'trialing',
    'monthly',
    now(),
    now() + interval '14 days',
    now(),
    now() + interval '14 days'
  )
  on conflict (company_id) do nothing;

  insert into public.subscription_events (company_id, actor_id, event_type, to_plan_id, metadata)
  values (
    v_company_id,
    v_uid,
    'subscription.trial_started',
    'free_trial',
    jsonb_build_object('organization_name', trim(p_company_name))
  );

  insert into public.audit_events (company_id, actor_id, action, target_type, target_id, after_data)
  values (
    v_company_id,
    v_uid,
    'company.bootstrapped',
    'company',
    v_company_id::text,
    jsonb_build_object('company_name', trim(p_company_name), 'owner_email', v_email)
  );

  return v_company_id;
end;
$$;
