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
      error: "Only Organization Owners or Super Admins may manage billing.",
    };
  }

  const parsed = updatePlanSchema.safeParse({
    planId: formData.get("planId"),
    billingCycle: formData.get("billingCycle") || "monthly",
  });

  if (!parsed.success) {
    return { error: "Invalid subscription plan selection." };
  }

  const providerStatus = getPaymentProviderStatus();
  if (parsed.data.planId !== "free_trial" && !providerStatus.configured) {
    const supabase = await createClient();
    await supabase.from("audit_events").insert({
      company_id: ctx.company.id,
      actor_id: ctx.userId,
      action: "subscription.checkout_blocked_unconfigured",
      target_type: "company_subscription",
      target_id: ctx.company.id,
      after_data: {
        requested_plan: parsed.data.planId,
        billing_cycle: parsed.data.billingCycle,
      },
    });
    revalidatePath("/admin/billing");
    return {
      error:
        "Live billing is not configured (STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET missing). Paid plan quotas cannot be activated without verified Stripe payment.",
    };
  }

  return {
    error:
      "Paid subscription transitions must complete via verified Stripe Checkout & signed webhook events (/api/billing/webhook/stripe).",
  };
}
