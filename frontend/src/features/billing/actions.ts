"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { isOrganizationOwner } from "@/lib/permissions/roles";
import { getPaymentProviderStatus } from "@/lib/billing/stripe-adapter";
import type { ActionState } from "@/features/auth/actions";

const updatePlanSchema = z.object({
  planId: z.enum([
    "free_trial",
    "starter",
    "professional",
    "business",
    "enterprise",
  ]),
  billingCycle: z.enum(["monthly", "annual"]),
});

export async function updateWorkspaceSubscriptionAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(["super_admin", "owner"], "/admin/billing");
  if (!isOrganizationOwner(ctx.role)) {
    return {
      error: "Only Organization Owners or Super Admins may change plans.",
    };
  }

  const parsed = updatePlanSchema.safeParse({
    planId: formData.get("planId"),
    billingCycle: formData.get("billingCycle") || "monthly",
  });

  if (!parsed.success) {
    return { error: "Invalid subscription plan selection." };
  }

  const supabase = await createClient();
  const { data: existingSub, error: lookupErr } = await supabase
    .from("company_subscriptions")
    .select("id, plan_id")
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (lookupErr) {
    return {
      error:
        "Subscription tables are not yet initialized in PostgreSQL. Apply the latest Supabase migration first.",
    };
  }

  const providerStatus = getPaymentProviderStatus();
  const nextStatus =
    parsed.data.planId === "free_trial"
      ? "trialing"
      : providerStatus.configured
        ? "active"
        : "trialing";

  const now = new Date();
  const periodDays = parsed.data.billingCycle === "annual" ? 365 : 30;
  const periodEnd = new Date(
    now.getTime() + periodDays * 86_400_000
  ).toISOString();

  if (existingSub) {
    const { error: updateErr } = await supabase
      .from("company_subscriptions")
      .update({
        plan_id: parsed.data.planId,
        billing_cycle: parsed.data.billingCycle,
        status: nextStatus,
        current_period_start: now.toISOString(),
        current_period_end: periodEnd,
      })
      .eq("id", existingSub.id)
      .eq("company_id", ctx.company.id);

    if (updateErr) {
      return { error: updateErr.message };
    }
  } else {
    const { error: insertErr } = await supabase
      .from("company_subscriptions")
      .insert({
        company_id: ctx.company.id,
        plan_id: parsed.data.planId,
        billing_cycle: parsed.data.billingCycle,
        status: nextStatus,
        current_period_start: now.toISOString(),
        current_period_end: periodEnd,
      });

    if (insertErr) {
      return { error: insertErr.message };
    }
  }

  await supabase.from("subscription_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    event_type: providerStatus.configured
      ? "subscription.plan_updated"
      : "subscription.evaluation_tier_selected",
    from_plan_id: existingSub?.plan_id ?? null,
    to_plan_id: parsed.data.planId,
    metadata: {
      billing_cycle: parsed.data.billingCycle,
      stripe_configured: providerStatus.configured,
    },
  });

  await supabase.from("audit_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    action: "subscription.updated",
    target_type: "company_subscription",
    target_id: ctx.company.id,
    after_data: {
      plan_id: parsed.data.planId,
      billing_cycle: parsed.data.billingCycle,
      status: nextStatus,
    },
  });

  revalidatePath("/admin/billing");
  return {
    success: providerStatus.configured
      ? `Plan updated to ${parsed.data.planId} (${parsed.data.billingCycle}).`
      : `Evaluation quota tier updated to ${parsed.data.planId} (${parsed.data.billingCycle}). Note: Stripe checkout is not configured yet, so no card billing was charged.`,
  };
}
