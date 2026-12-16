import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/session";
import { classifyTotpFactors } from "@/lib/auth/mfa";
import { getDefaultDashboardPath } from "@/lib/permissions/roles";
import { MfaPanel } from "./mfa-panel";
import { signOutAction } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";

async function MfaGate() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");
  if (!ctx.role) redirect("/onboarding");
  if (!ctx.mfaRequired) redirect(getDefaultDashboardPath(ctx.role));

  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const classified = classifyTotpFactors(factors);

  return (
    <MfaPanel
      initialState={classified.state}
      initialFactorId={
        classified.state === "verified"
          ? classified.verifiedFactor.id
          : classified.state === "unverified"
            ? classified.unverifiedFactor.id
            : null
      }
    />
  );
}

export default function MfaSetupPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4">
      <div className="w-full max-w-md space-y-5 rounded-xl border border-border bg-card p-6 shadow-sm">
        <div>
          <h1 className="text-lg font-semibold">Admin MFA Verification</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Two-factor authentication is required for administrative access.
          </p>
        </div>
        <Suspense
          fallback={<div className="h-40 animate-pulse rounded-lg bg-muted" />}
        >
          <MfaGate />
        </Suspense>
        <form action={signOutAction}>
          <Button type="submit" variant="ghost" className="w-full">
            Sign out
          </Button>
        </form>
      </div>
    </div>
  );
}
