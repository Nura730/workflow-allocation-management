import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_SUBSCRIPTION_PLANS,
  evaluateResourceQuota,
  getPlanById,
  type QuotaCheckResult,
} from "@/lib/billing/plans";
import type {
  CompanySubscription,
  SubscriptionEvent,
  SubscriptionPlan,
  SubscriptionPlanId,
} from "@/types/database";

export interface BillingSnapshot {
  plans: SubscriptionPlan[];
  subscription: CompanySubscription | null;
  activePlan: SubscriptionPlan;
  events: SubscriptionEvent[];
  usage: {
    members: number;
    projects: number;
    tasks: number;
  };
  schemaReady: boolean;
}

export async function loadCompanyBillingSnapshot(
  supabase: SupabaseClient,
  companyId: string
): Promise<BillingSnapshot> {
  const [
    { data: plansRows, error: plansErr },
    { data: subRow, error: subErr },
    { data: eventRows },
    { count: memberCount },
    { count: projectCount },
    { count: taskCount },
  ] = await Promise.all([
    supabase
      .from("subscription_plans")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("company_subscriptions")
      .select("*")
      .eq("company_id", companyId)
      .maybeSingle(),
    supabase
      .from("subscription_events")
      .select("*")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("company_members")
      .select("*", { count: "exact", head: true })
      .eq("company_id", companyId)
      .neq("status", "suspended"),
    supabase
      .from("projects")
      .select("*", { count: "exact", head: true })
      .eq("company_id", companyId)
      .neq("status", "archived"),
    supabase
      .from("tasks")
      .select("*", { count: "exact", head: true })
      .eq("company_id", companyId),
  ]);

  const schemaReady = !plansErr && !subErr;
  const plans =
    plansRows && plansRows.length > 0
      ? (plansRows as SubscriptionPlan[])
      : DEFAULT_SUBSCRIPTION_PLANS;

  const subscription = (subRow as CompanySubscription | null) ?? null;
  const activePlan = getPlanById(
    plans,
    (subscription?.plan_id as SubscriptionPlanId | undefined) ?? "free_trial"
  );

  return {
    plans,
    subscription,
    activePlan,
    events: (eventRows as SubscriptionEvent[]) ?? [],
    usage: {
      members: memberCount ?? 0,
      projects: projectCount ?? 0,
      tasks: taskCount ?? 0,
    },
    schemaReady,
  };
}

export async function checkCompanyQuota(
  supabase: SupabaseClient,
  companyId: string,
  resource: "members" | "projects" | "tasks",
  increment = 1
): Promise<QuotaCheckResult> {
  const [{ data: subRow }, { data: plansRows }, { count }] = await Promise.all([
    supabase
      .from("company_subscriptions")
      .select("plan_id, status, trial_ends_at")
      .eq("company_id", companyId)
      .maybeSingle(),
    supabase
      .from("subscription_plans")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    resource === "members"
      ? supabase
          .from("company_members")
          .select("*", { count: "exact", head: true })
          .eq("company_id", companyId)
          .neq("status", "suspended")
      : resource === "projects"
        ? supabase
            .from("projects")
            .select("*", { count: "exact", head: true })
            .eq("company_id", companyId)
            .neq("status", "archived")
        : supabase
            .from("tasks")
            .select("*", { count: "exact", head: true })
            .eq("company_id", companyId),
  ]);

  const plans =
    plansRows && plansRows.length > 0
      ? (plansRows as SubscriptionPlan[])
      : DEFAULT_SUBSCRIPTION_PLANS;
  const planId =
    (subRow?.plan_id as SubscriptionPlanId | undefined) ?? "free_trial";
  const plan = getPlanById(plans, planId);

  return evaluateResourceQuota({
    resource,
    currentCount: count ?? 0,
    increment,
    plan,
    subscription: subRow
      ? {
          status: subRow.status,
          trial_ends_at: subRow.trial_ends_at,
        }
      : null,
  });
}
