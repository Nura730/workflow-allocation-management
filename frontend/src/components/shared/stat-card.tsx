import * as React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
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
      ? "border-rose-200/80 dark:border-rose-900/70"
      : tone === "warning"
        ? "border-amber-200/80 dark:border-amber-900/70"
        : tone === "success"
          ? "border-emerald-200/80 dark:border-emerald-900/70"
          : "";

  const iconBg =
    tone === "danger"
      ? "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400"
      : tone === "warning"
        ? "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400"
        : tone === "success"
          ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
          : "bg-muted text-muted-foreground";

  const content = (
    <Card
      className={cn(
        "group relative overflow-hidden transition-all duration-150",
        href
          ? "hover:-translate-y-px hover:border-foreground/25 hover:shadow-sm"
          : "",
        toneBorder
      )}
    >
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-medium text-muted-foreground">
            {label}
          </span>
          {icon ? (
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-lg",
                iconBg
              )}
            >
              {icon}
            </span>
          ) : null}
        </div>
        <div className="mt-2.5 flex items-baseline justify-between gap-2">
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {value}
          </span>
          {hint ? (
            <span className="inline-flex items-center gap-0.5 truncate text-[11px] text-muted-foreground">
              {hint}
              {href ? (
                <ArrowUpRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" />
              ) : null}
            </span>
          ) : href ? (
            <ArrowUpRight className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
          ) : null}
        </div>
      </CardContent>
    </Card>
  );

  if (href) {
    return (
      <Link href={href} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {content}
      </Link>
    );
  }
  return content;
}
