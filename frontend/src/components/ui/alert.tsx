import * as React from "react";
import { cn } from "@/lib/utils";

export function Alert({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & {
  variant?: "default" | "destructive" | "success";
}) {
  const variantStyles =
    variant === "destructive"
      ? "border-destructive/30 bg-destructive/10 text-destructive"
      : variant === "success"
        ? "border-emerald-500/30 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
        : "border-border bg-muted/40 text-foreground";

  return (
    <div
      role="alert"
      className={cn(
        "rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed",
        variantStyles,
        className
      )}
      {...props}
    />
  );
}
