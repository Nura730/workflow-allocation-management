import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/session";
import { getDefaultDashboardPath } from "@/lib/permissions/roles";
import { OnboardingForm } from "./onboarding-form";

async function OnboardingGate({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const supabase = await createClient();
  await supabase.rpc("claim_pending_membership");

  const [ctx, resolved] = await Promise.all([getAuthContext(), searchParams]);
  if (!ctx) {
    redirect("/login");
  }
  const createNewMode = resolved.mode === "new";
  if (ctx.member && ctx.member.status === "suspended" && !createNewMode) {
    redirect("/suspended");
  }
  if (
    ctx.member &&
    ctx.member.status === "active" &&
    ctx.role &&
    !createNewMode
  ) {
    redirect(getDefaultDashboardPath(ctx.role));
  }

  return (
    <OnboardingForm
      defaultName={ctx.profile?.full_name ?? ""}
      email={ctx.email}
      isAdditionalOrganization={createNewMode && Boolean(ctx.member)}
    />
  );
}

export default function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-12">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-border bg-card p-6 shadow-sm">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">
            Workspace Onboarding
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Link your company membership or launch a new isolated organization.
          </p>
        </div>
        <Suspense
          fallback={<div className="h-44 animate-pulse rounded-lg bg-muted" />}
        >
          <OnboardingGate searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
