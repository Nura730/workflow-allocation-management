import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Shield,
  Users,
} from "lucide-react";
import { getAuthContext } from "@/lib/auth/session";
import { getDefaultDashboardPath } from "@/lib/permissions/roles";

async function HeaderSessionActions() {
  const ctx = await getAuthContext();
  if (ctx?.role) {
    return (
      <Link
        href={getDefaultDashboardPath(ctx.role)}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
      >
        Open Workspace
        <ArrowRight className="size-3.5" />
      </Link>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Link
        href="/login"
        className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
      >
        Sign in
      </Link>
      <Link
        href="/signup"
        className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
      >
        Create Workspace
      </Link>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex size-7 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
              W
            </div>
            <span className="text-sm font-semibold tracking-tight">
              WorkFlow
            </span>
          </div>
          <Suspense
            fallback={
              <div className="h-8 w-32 animate-pulse rounded-lg bg-muted" />
            }
          >
            <HeaderSessionActions />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-16 sm:px-6">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/50 px-3 py-1 text-xs font-medium text-muted-foreground">
            <Shield className="size-3.5 text-foreground" />
            Enterprise Work Allocation & Approval Platform
          </div>
          <h1 className="mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">
            Replace fragile allocation spreadsheets with controlled task delivery.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
            WorkFlow gives administrators complete control over employee work
            allocations, deadlines, and submission approvals while giving workers
            a focused workspace to track deadlines and submit Google Drive
            deliverables.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/login"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Sign in to WorkFlow
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/signup"
              className="inline-flex h-10 items-center rounded-lg border border-border bg-background px-4 text-sm font-medium hover:bg-muted"
            >
              Set up Company Account
            </Link>
          </div>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-5">
            <Lock className="size-4 text-foreground" />
            <h2 className="mt-3 text-sm font-semibold">
              Locked Allocations
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              PostgreSQL Row Level Security and server validation prevent workers
              from altering assignments, deadlines, or approval states.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <Users className="size-4 text-foreground" />
            <h2 className="mt-3 text-sm font-semibold">
              Employee Directory
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Auto-generated employee IDs, department mapping, account
              activation/suspension, and per-worker performance tracking.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <ClipboardCheck className="size-4 text-foreground" />
            <h2 className="mt-3 text-sm font-semibold">
              Drive Submissions & Review
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Validated Google Drive links with versioned resubmissions,
              rejection feedback, and full approval audit trails.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <CheckCircle2 className="size-4 text-foreground" />
            <h2 className="mt-3 text-sm font-semibold">
              Accountability History
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Every task assignment, status transition, extension request, and
              review decision is recorded in an append-only timeline.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
