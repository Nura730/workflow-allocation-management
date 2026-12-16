import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center text-foreground">
      <div className="flex size-12 items-center justify-center rounded-2xl border border-border bg-muted/50 text-muted-foreground">
        <Compass className="size-6" />
      </div>
      <h1 className="mt-4 text-xl font-semibold tracking-tight">
        Page not found
      </h1>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
        The WorkFlow page or record you requested could not be found or you do
        not have access to view it.
      </p>
      <div className="mt-6 flex items-center gap-2">
        <Link
          href="/dashboard"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
        >
          <ArrowLeft className="size-3.5" />
          Return to Workspace
        </Link>
        <Link
          href="/login"
          className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}
