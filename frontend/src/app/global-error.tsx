"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center text-foreground font-sans">
        <div className="flex size-12 items-center justify-center rounded-2xl border border-destructive/30 bg-destructive/10 text-destructive">
          <AlertTriangle className="size-6" />
        </div>
        <h1 className="mt-4 text-xl font-semibold tracking-tight">
          Unexpected application error
        </h1>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
          {error.message ||
            "WorkFlow encountered an unexpected error while loading this screen."}
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground hover:bg-primary/90"
        >
          <RotateCcw className="size-3.5" />
          Retry loading
        </button>
      </body>
    </html>
  );
}
