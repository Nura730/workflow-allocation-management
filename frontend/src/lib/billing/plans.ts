import type {
  CompanySubscription,
  SubscriptionPlan,
  SubscriptionPlanId,
} from "@/types/database";

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: "free_trial",
    name: "Free Trial",
    tagline: "14-day full workflow evaluation for small teams",
    monthly_price_cents: 0,
    annual_price_cents: 0,
    max_members: 15,
    max_projects: 10,
    max_tasks: 250,
    features: {
      bulkImport: true,
      recurringTasks: true,
      reportsExport: true,
      customDomain: false,
      prioritySupport: false,
    },
    is_active: true,
    sort_order: 1,
  },
  {
    id: "starter",
    name: "Starter",
    tagline: "Structured task allocation and submission reviews for growing teams",
    monthly_price_cents: 2900,
    annual_price_cents: 29000,
    max_members: 25,
    max_projects: 25,
    max_tasks: 1500,
    features: {
      bulkImport: true,
      recurringTasks: false,
      reportsExport: true,
      customDomain: false,
      prioritySupport: false,
    },
    is_active: true,
    sort_order: 2,
  },
  {
    id: "professional",
    name: "Professional",
    tagline: "Recurring schedules, bulk spreadsheets, and client reporting",
    monthly_price_cents: 7900,
    annual_price_cents: 79000,
    max_members: 100,
    max_projects: 100,
    max_tasks: 10000,
    features: {
      bulkImport: true,
      recurringTasks: true,
      reportsExport: true,
      customDomain: false,
      prioritySupport: true,
    },
    is_active: true,
    sort_order: 3,
  },
  {
    id: "business",
    name: "Business",
    tagline: "Multi-department governance, audit trails, and large-scale allocation",
    monthly_price_cents: 19900,
    annual_price_cents: 199000,
    max_members: 500,
    max_projects: 500,
    max_tasks: 50000,
    features: {
      bulkImport: true,
      recurringTasks: true,
      reportsExport: true,
      customDomain: true,
      prioritySupport: true,
    },
    is_active: true,
    sort_order: 4,
  },
  {
    id: "enterprise",
    name: "Enterprise",
    tagline: "Dedicated capacity, SLA onboarding, and unlimited operational volume",
    monthly_price_cents: 49900,
    annual_price_cents: 499000,
    max_members: 10000,
    max_projects: 5000,
    max_tasks: 500000,
    features: {
      bulkImport: true,
      recurringTasks: true,
      reportsExport: true,
      customDomain: true,
      prioritySupport: true,
    },
    is_active: true,
    sort_order: 5,
  },
];

export function getPlanById(
  plans: SubscriptionPlan[],
  planId: SubscriptionPlanId
): SubscriptionPlan {
  return (
    plans.find((p) => p.id === planId) ??
    DEFAULT_SUBSCRIPTION_PLANS.find((p) => p.id === planId) ??
    DEFAULT_SUBSCRIPTION_PLANS[0]
  );
}

export interface QuotaCheckResult {
  allowed: boolean;
  reason?: string;
  currentUsage: number;
  limit: number;
  planName: string;
}

export function evaluateResourceQuota(params: {
  resource: "members" | "projects" | "tasks";
  currentCount: number;
  increment?: number;
  plan: SubscriptionPlan;
  subscription: Pick<CompanySubscription, "status" | "trial_ends_at"> | null;
  now?: Date;
}): QuotaCheckResult {
  const increment = params.increment ?? 1;
  const now = params.now ?? new Date();
  const status = params.subscription?.status ?? "trialing";

  if (status === "expired" || status === "canceled") {
    return {
      allowed: false,
      reason: `Your ${params.plan.name} subscription is ${status}. Update your plan in Plan & Billing to continue adding ${params.resource}.`,
      currentUsage: params.currentCount,
      limit: 0,
      planName: params.plan.name,
    };
  }

  if (
    status === "trialing" &&
    params.subscription?.trial_ends_at &&
    new Date(params.subscription.trial_ends_at).getTime() < now.getTime()
  ) {
    return {
      allowed: false,
      reason:
        "Your 14-day Free Trial has ended. Select a paid plan in Plan & Billing to continue creating new resources.",
      currentUsage: params.currentCount,
      limit: 0,
      planName: params.plan.name,
    };
  }

  const limit =
    params.resource === "members"
      ? params.plan.max_members
      : params.resource === "projects"
        ? params.plan.max_projects
        : params.plan.max_tasks;

  if (params.currentCount + increment > limit) {
    return {
      allowed: false,
      reason: `Plan quota reached: ${params.plan.name} allows up to ${limit} ${params.resource} (currently using ${params.currentCount}). Upgrade in Plan & Billing.`,
      currentUsage: params.currentCount,
      limit,
      planName: params.plan.name,
    };
  }

  return {
    allowed: true,
    currentUsage: params.currentCount,
    limit,
    planName: params.plan.name,
  };
}
