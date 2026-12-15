import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/layouts/app-shell";
import { createClient } from "@/lib/supabase/server";
import { requireAuthContext } from "@/lib/auth/session";
import { signOutAction, switchLanguageAction } from "@/features/auth/actions";

async function DashboardShellGate({ children }: { children: ReactNode }) {
  const ctx = await requireAuthContext();
  const supabase = await createClient();

  const { count: unreadCount } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("user_id", ctx.userId)
    .eq("is_read", false);

  return (
    <AppShell
      companyName={ctx.company.name}
      userName={ctx.member.full_name}
      userEmail={ctx.email}
      employeeCode={ctx.member.employee_code}
      role={ctx.role}
      language={ctx.language}
      unreadNotifications={unreadCount ?? 0}
      onSignOut={signOutAction}
      onSwitchLanguage={switchLanguageAction}
    >
      {children}
    </AppShell>
  );
}

function DashboardShellSkeleton() {
  return (
    <div className="flex min-h-screen bg-background">
      <div className="hidden w-64 border-r border-border bg-sidebar lg:block" />
      <div className="flex-1 p-6">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-24 animate-pulse rounded-xl bg-muted" />
          <div className="h-24 animate-pulse rounded-xl bg-muted" />
          <div className="h-24 animate-pulse rounded-xl bg-muted" />
          <div className="h-24 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <DashboardShellGate>{children}</DashboardShellGate>
    </Suspense>
  );
}
