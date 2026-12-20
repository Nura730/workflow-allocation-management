import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { Bell } from "lucide-react";
import { AppShell } from "@/components/layouts/app-shell";
import { NotificationBellServer } from "@/components/layouts/notification-bell-server";
import { requireAuthContext } from "@/lib/auth/session";
import {
  signOutAction,
  switchLanguageAction,
  switchOrganizationAction,
} from "@/features/auth/actions";

function NotificationBellFallback() {
  return (
    <span
      className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground opacity-60"
      aria-label="Loading notifications"
    >
      <Bell className="size-4" />
    </span>
  );
}

async function DashboardShellGate({ children }: { children: ReactNode }) {
  await connection();
  const ctx = await requireAuthContext();

  return (
    <AppShell
      companyId={ctx.company.id}
      companyName={ctx.company.name}
      memberships={ctx.memberships}
      userName={ctx.member.full_name}
      userEmail={ctx.email}
      employeeCode={ctx.member.employee_code}
      role={ctx.role}
      language={ctx.language}
      onSignOut={signOutAction}
      onSwitchLanguage={switchLanguageAction}
      onSwitchOrganization={switchOrganizationAction}
      notificationSlot={
        <Suspense fallback={<NotificationBellFallback />}>
          <NotificationBellServer
            userId={ctx.userId}
            role={ctx.role}
            timezone={ctx.company.timezone}
          />
        </Suspense>
      }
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
