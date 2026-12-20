import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { BILLING_ROLES, isOrganizationOwner } from "@/lib/permissions/roles";
import { loadCompanyBillingSnapshot } from "@/features/billing/service";
import { getPaymentProviderStatus } from "@/lib/billing/stripe-adapter";
import { BillingClient } from "./billing-client";

export default async function AdminBillingPage() {
  const ctx = await requireRole(BILLING_ROLES, "/admin/billing");
  const supabase = await createClient();

  const snapshot = await loadCompanyBillingSnapshot(supabase, ctx.company.id);
  const paymentProvider = getPaymentProviderStatus();

  return (
    <BillingClient
      companyName={ctx.company.name}
      timezone={ctx.company.timezone}
      canManageBilling={isOrganizationOwner(ctx.role)}
      snapshot={snapshot}
      paymentProvider={paymentProvider}
    />
  );
}
