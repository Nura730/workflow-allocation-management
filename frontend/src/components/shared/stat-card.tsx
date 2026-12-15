import * as React from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  href?: string;
  tone?: "default" | "warning" | "danger" | "success";
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  href,
  tone = "default",
}: StatCardProps) {
  const toneBorder =
    tone === "danger"
      ? "border-rose-200 dark:border-rose-900/70"
      : tone === "warning"
        ? "border-amber-200 dark:border-amber-900/70"
        : tone === "success"
          ? "border-emerald-200 dark:border-emerald-900/70"
          : "";

  const content = (
    <Card
      className={cn(
        "transition-colors",
        href ? "hover:border-foreground/30" : "",
        toneBorder
      )}
    >
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {label}
          </span>
          {icon ? (
            <span className="text-muted-foreground">{icon}</span>
          ) : null}
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {value}
          </span>
          {hint ? (
            <span className="text-[11px] text-muted-foreground">{hint}</span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );

  if (href) {
    return <Link href={href}>{content}</Link>;
  }
  return content;
}
