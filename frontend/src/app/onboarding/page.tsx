import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import { getDefaultDashboardPath } from "@/lib/permissions/roles";
import { OnboardingForm } from "./onboarding-form";

async function OnboardingGate() {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login");
  }
  if (ctx.member && ctx.member.status === "suspended") {
    redirect("/suspended");
  }
  if (ctx.member && ctx.member.status === "active" && ctx.role) {
    redirect(getDefaultDashboardPath(ctx.role));
  }

  return (
    <OnboardingForm
      defaultName={ctx.profile?.full_name ?? ""}
      email={ctx.email}
    />
  );
}

export default function OnboardingPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-12">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-border bg-card p-6 shadow-sm">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">
            Workspace Onboarding
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Link your company membership or create a new company workspace.
          </p>
        </div>
        <Suspense
          fallback={<div className="h-44 animate-pulse rounded-lg bg-muted" />}
        >
          <OnboardingGate />
        </Suspense>
      </div>
    </div>
  );
}
