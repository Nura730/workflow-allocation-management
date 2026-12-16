"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-xl border border-border bg-card p-8 text-center">
      <div className="flex size-11 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
        <AlertTriangle className="size-5" />
      </div>
      <h2 className="mt-4 text-base font-semibold tracking-tight">
        Unable to load this workspace view
      </h2>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
        {error.message ||
          "A temporary connection or authorization issue interrupted this request. Your saved data is unaffected."}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <Button type="button" size="sm" onClick={() => reset()}>
          <RotateCcw className="size-3.5" />
          Try again
        </Button>
        <Link
          href="/dashboard"
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium hover:bg-muted"
        >
          <Home className="size-3.5" />
          Workspace Home
        </Link>
      </div>
    </div>
  );
}
