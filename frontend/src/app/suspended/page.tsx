import { Suspense } from "react";
import { ShieldAlert } from "lucide-react";
import { signOutAction } from "@/features/auth/actions";
import { getAuthContext } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { getDefaultDashboardPath } from "@/lib/permissions/roles";
import { Button } from "@/components/ui/button";

async function SuspendedStatusCheck() {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login");
  }
  if (ctx.member && ctx.member.status === "active" && ctx.role) {
    redirect(getDefaultDashboardPath(ctx.role));
  }

  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      Account <span className="font-medium text-foreground">{ctx.email}</span>{" "}
      is currently suspended by your company administrator. Please contact your
      Super Admin or Operations Manager to restore access.
    </p>
  );
}

export default function SuspendedPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4">
      <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 text-center shadow-sm">
        <div className="mx-auto flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <ShieldAlert className="size-5" />
        </div>
        <h1 className="text-lg font-semibold">Account Suspended</h1>
        <Suspense
          fallback={<div className="h-10 animate-pulse rounded bg-muted" />}
        >
          <SuspendedStatusCheck />
        </Suspense>
        <form action={signOutAction}>
          <Button type="submit" variant="outline" className="w-full">
            Sign out
          </Button>
        </form>
      </div>
    </div>
  );
}
