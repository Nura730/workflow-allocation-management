import type { BillingCycle, SubscriptionPlanId } from "@/types/database";

export interface PaymentProviderStatus {
  provider: "stripe";
  configured: boolean;
  webhookConfigured: boolean;
  missingVariables: string[];
}

export function getPaymentProviderStatus(): PaymentProviderStatus {
  const missing: string[] = [];
  if (!process.env.STRIPE_SECRET_KEY?.trim()) {
    missing.push("STRIPE_SECRET_KEY");
  }
  if (!process.env.STRIPE_WEBHOOK_SECRET?.trim()) {
    missing.push("STRIPE_WEBHOOK_SECRET");
  }
  return {
    provider: "stripe",
    configured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
    webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim()),
    missingVariables: missing,
  };
}

export function getStripePriceEnvKey(
  planId: SubscriptionPlanId,
  cycle: BillingCycle
): string | null {
  if (planId === "free_trial") return null;
  return `STRIPE_PRICE_${planId.toUpperCase()}_${cycle.toUpperCase()}`;
}
