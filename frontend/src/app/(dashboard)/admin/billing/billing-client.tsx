"use client";

import * as React from "react";
import { AlertTriangle, Check, CreditCard, ShieldCheck } from "lucide-react";
import { updateWorkspaceSubscriptionAction } from "@/features/billing/actions";
import type { ActionState } from "@/features/auth/actions";
import type { BillingSnapshot } from "@/features/billing/service";
import type { PaymentProviderStatus } from "@/lib/billing/stripe-adapter";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { BillingCycle } from "@/types/database";

const initialState: ActionState = {};

function formatUsd(cents: number): string {
  if (cents === 0) return "$0";
  return `$${(cents / 100).toFixed(0)}`;
}

function UsageBar({
  label,
  used,
  limit,
}: {
  label: string;
  used: number;
  limit: number;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {used} / {limit} ({pct}%)
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={
            pct >= 90
              ? "h-full bg-rose-500 transition-all"
              : pct >= 70
                ? "h-full bg-amber-500 transition-all"
                : "h-full bg-primary transition-all"
          }
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function BillingClient({
  companyName,
  timezone,
  canManageBilling,
  snapshot,
  paymentProvider,
}: {
  companyName: string;
  timezone: string;
  canManageBilling: boolean;
  snapshot: BillingSnapshot;
  paymentProvider: PaymentProviderStatus;
}) {
  const [billingCycle, setBillingCycle] = React.useState<BillingCycle>(
    snapshot.subscription?.billing_cycle ?? "monthly"
  );
  const [state, formAction, isPending] = React.useActionState(
    updateWorkspaceSubscriptionAction,
    initialState
  );

  const sub = snapshot.subscription;
  const activePlan = snapshot.activePlan;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plan & Billing"
        description={`Subscription tier, resource quotas, and commercial governance for ${companyName}.`}
        breadcrumbs={[
          { label: "Operations", href: "/admin" },
          { label: "Plan & Billing" },
        ]}
        actions={
          <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
            {(["monthly", "annual"] as const).map((cycle) => (
              <button
                key={cycle}
                type="button"
                onClick={() => setBillingCycle(cycle)}
                className={
                  billingCycle === cycle
                    ? "rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
                    : "rounded-md px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                }
              >
                {cycle === "monthly" ? "Monthly" : "Annual (Save 16%)"}
              </button>
            ))}
          </div>
        }
      />

      {!snapshot.schemaReady ? (
        <Alert variant="destructive">
          Subscription database tables are not active yet in the connected
          Supabase instance. Apply migration{" "}
          <code>20261220150000_saas_multi_tenant_and_subscriptions.sql</code> to
          persist plan updates.
        </Alert>
      ) : null}

      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      {state.success ? <Alert variant="success">{state.success}</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="size-4 text-primary" />
                  Current Plan: {activePlan.name}
                </CardTitle>
                <CardDescription className="mt-1">
                  {activePlan.tagline}
                </CardDescription>
              </div>
              <Badge className="border-border bg-muted uppercase text-foreground">
                {sub?.status ?? "trialing"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <UsageBar
                label="Employee Seats"
                used={snapshot.usage.members}
                limit={activePlan.max_members}
              />
              <UsageBar
                label="Active Projects"
                used={snapshot.usage.projects}
                limit={activePlan.max_projects}
              />
              <UsageBar
                label="Total Tasks"
                used={snapshot.usage.tasks}
                limit={activePlan.max_tasks}
              />
            </div>

            {sub?.trial_ends_at && sub.status === "trialing" ? (
              <p className="text-xs text-muted-foreground">
                Trial window ends on{" "}
                <span className="font-medium text-foreground">
                  {formatDateOnly(sub.trial_ends_at, timezone)}
                </span>
                .
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              {paymentProvider.configured ? (
                <ShieldCheck className="size-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="size-4 text-amber-600" />
              )}
              Payment Gateway Status
            </CardTitle>
            <CardDescription>
              Stripe integration & webhook verification
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Checkout API</span>
              <span className="font-medium">
                {paymentProvider.configured ? "Configured" : "Not configured"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Webhook Signature</span>
              <span className="font-medium">
                {paymentProvider.webhookConfigured
                  ? "Verified"
                  : "Not configured"}
              </span>
            </div>
            {paymentProvider.missingVariables.length > 0 ? (
              <p className="rounded-md border border-border bg-muted/40 p-2 text-[11px] text-muted-foreground">
                To enable live Stripe billing, configure{" "}
                <code>{paymentProvider.missingVariables.join(", ")}</code> in server
                environment variables. Selecting plans below updates evaluation
                quotas only.
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {snapshot.plans.map((plan) => {
          const isCurrent = plan.id === activePlan.id;
          const price =
            billingCycle === "annual"
              ? plan.annual_price_cents
              : plan.monthly_price_cents;

          return (
            <Card
              key={plan.id}
              className={
                isCurrent ? "border-primary/60 shadow-sm" : "flex flex-col"
              }
            >
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">{plan.name}</CardTitle>
                  {isCurrent ? <Badge>Active</Badge> : null}
                </div>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-bold tabular-nums">
                    {formatUsd(price)}
                  </span>
                  {price > 0 ? (
                    <span className="text-xs text-muted-foreground">
                      /{billingCycle === "annual" ? "year" : "mo"}
                    </span>
                  ) : null}
                </div>
                <CardDescription className="min-h-10 text-xs">
                  {plan.tagline}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between space-y-4">
                <ul className="space-y-1.5 text-xs text-muted-foreground">
                  <li className="flex items-center gap-1.5">
                    <Check className="size-3.5 text-primary" />
                    Up to {plan.max_members.toLocaleString()} seats
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="size-3.5 text-primary" />
                    Up to {plan.max_projects.toLocaleString()} active projects
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="size-3.5 text-primary" />
                    Up to {plan.max_tasks.toLocaleString()} allocations
                  </li>
                  {plan.features.recurringTasks ? (
                    <li className="flex items-center gap-1.5">
                      <Check className="size-3.5 text-primary" />
                      Recurring task scheduler
                    </li>
                  ) : null}
                </ul>

                {canManageBilling ? (
                  <form action={formAction}>
                    <input type="hidden" name="planId" value={plan.id} />
                    <input
                      type="hidden"
                      name="billingCycle"
                      value={billingCycle}
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant={isCurrent ? "outline" : "default"}
                      disabled={
                        isCurrent ||
                        isPending ||
                        !snapshot.schemaReady ||
                        (plan.id !== "free_trial" && !paymentProvider.configured)
                      }
                      title={
                        plan.id !== "free_trial" && !paymentProvider.configured
                          ? "Configure STRIPE_SECRET_KEY to enable paid upgrades"
                          : undefined
                      }
                      className="w-full"
                    >
                      {isCurrent
                        ? "Current Plan"
                        : plan.id !== "free_trial" && !paymentProvider.configured
                          ? "Requires Stripe Setup"
                          : `Select ${plan.name}`}
                    </Button>
                  </form>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Owner approval required to change plans.
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Subscription History</CardTitle>
          <CardDescription>
            Audited plan transitions and trial initialization events
          </CardDescription>
        </CardHeader>
        <CardContent>
          {snapshot.events.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No subscription changes recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-border text-xs">
              {snapshot.events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <span className="font-mono font-medium">
                      {ev.event_type}
                    </span>
                    {ev.to_plan_id ? (
                      <span className="ml-2 text-muted-foreground">
                        {ev.from_plan_id
                          ? `${ev.from_plan_id} → ${ev.to_plan_id}`
                          : ev.to_plan_id}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-muted-foreground">
                    {formatDateTime(ev.created_at, timezone)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
