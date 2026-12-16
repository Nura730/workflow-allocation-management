"use client";

import * as React from "react";
import Link from "next/link";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  List,
} from "lucide-react";
import { formatDateTime, getZonedDateKey } from "@/lib/format";
import { isTaskOverdue } from "@/lib/permissions/roles";
import { cn } from "@/lib/utils";
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { TaskPriority, TaskStatus } from "@/types/database";

export interface CalendarTaskItem {
  id: string;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  deadline: string;
  assigneeLabel?: string;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getMonthDays(year: number, monthIndex: number): (Date | null)[] {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const startDow = firstDay.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(new Date(Date.UTC(year, monthIndex, d)));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function CalendarView({
  tasks,
  timezone,
  todayKey,
  detailBasePath,
}: {
  tasks: CalendarTaskItem[];
  timezone: string;
  todayKey: string;
  detailBasePath: "/admin/tasks" | "/worker/tasks";
}) {
  const [viewMode, setViewMode] = React.useState<"month" | "agenda">("month");
  const [priorityFilter, setPriorityFilter] = React.useState("all");

  const [initialYear, initialMonth] = React.useMemo(() => {
    const parts = todayKey.split("-").map(Number);
    return [parts[0] || new Date().getUTCFullYear(), (parts[1] || 1) - 1];
  }, [todayKey]);

  const [cursor, setCursor] = React.useState({
    year: initialYear,
    month: initialMonth,
  });

  const filteredTasks = React.useMemo(
    () =>
      tasks.filter((t) =>
        priorityFilter === "all" ? true : t.priority === priorityFilter
      ),
    [tasks, priorityFilter]
  );

  const groupedByDate = React.useMemo(() => {
    const map = new Map<string, CalendarTaskItem[]>();
    for (const t of filteredTasks) {
      const key = getZonedDateKey(t.deadline, timezone);
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(t);
      map.set(key, list);
    }
    return map;
  }, [filteredTasks, timezone]);

  const monthCells = React.useMemo(
    () => getMonthDays(cursor.year, cursor.month),
    [cursor.year, cursor.month]
  );

  const monthTitle = React.useMemo(() => {
    return new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(cursor.year, cursor.month, 1)));
  }, [cursor.year, cursor.month]);

  function shiftMonth(delta: number) {
    setCursor((prev) => {
      const next = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("month")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                viewMode === "month"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <CalendarIcon className="size-3.5" />
              Month
            </button>
            <button
              type="button"
              onClick={() => setViewMode("agenda")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                viewMode === "agenda"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <List className="size-3.5" />
              Agenda
            </button>
          </div>

          <Select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-8 w-36 text-xs"
            aria-label="Filter calendar by priority"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
        </div>

        {viewMode === "month" ? (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <span className="min-w-32 text-center text-xs font-semibold">
              {monthTitle}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
            >
              <ChevronRight className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() =>
                setCursor({ year: initialYear, month: initialMonth })
              }
            >
              Today
            </Button>
          </div>
        ) : null}
      </div>

      {viewMode === "month" ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[680px]">
              <div className="grid grid-cols-7 border-b border-border bg-muted/40">
                {WEEKDAYS.map((day) => (
                  <div
                    key={day}
                    className="px-2.5 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-border">
                {monthCells.map((cell, idx) => {
                  if (!cell) {
                    return (
                      <div
                        key={`empty-${idx}`}
                        className="min-h-28 bg-muted/15 p-2"
                      />
                    );
                  }
                  const ymd = cell.toISOString().slice(0, 10);
                  const dayNum = cell.getUTCDate();
                  const isToday = ymd === todayKey;
                  const dayItems = groupedByDate.get(ymd) ?? [];

                  return (
                    <div
                      key={ymd}
                      className={cn(
                        "min-h-28 p-2 transition-colors",
                        isToday ? "bg-brand/5" : "bg-card"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={cn(
                            "inline-flex size-6 items-center justify-center rounded-full text-xs font-medium tabular-nums",
                            isToday
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground"
                          )}
                        >
                          {dayNum}
                        </span>
                        {dayItems.length > 0 ? (
                          <span className="text-[10px] text-muted-foreground tabular-nums">
                            {dayItems.length}
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-1.5 space-y-1">
                        {dayItems.slice(0, 3).map((item) => {
                          const overdue = isTaskOverdue(
                            item.deadline,
                            item.status
                          );
                          return (
                            <Link
                              key={item.id}
                              href={`${detailBasePath}/${item.id}`}
                              title={`${item.title}${item.assigneeLabel ? ` — ${item.assigneeLabel}` : ""}`}
                              className={cn(
                                "block truncate rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors",
                                overdue
                                  ? "bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300"
                                  : item.status === "approved"
                                    ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    : "bg-muted text-foreground hover:bg-accent"
                              )}
                            >
                              {item.title}
                            </Link>
                          );
                        })}
                        {dayItems.length > 3 ? (
                          <p className="px-1 text-[10px] font-medium text-muted-foreground">
                            +{dayItems.length - 3} more
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      ) : groupedByDate.size === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-xs text-muted-foreground">
            No scheduled task deadlines found for the selected filter.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {Array.from(groupedByDate.entries()).map(([dateKey, items]) => (
            <Card key={dateKey}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <span>{dateKey}</span>
                  {dateKey === todayKey ? (
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                      Today
                    </span>
                  ) : null}
                </CardTitle>
                <CardDescription>
                  {items.length} task{items.length === 1 ? "" : "s"} due
                </CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-border">
                {items.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`${detailBasePath}/${t.id}`}
                        className="block truncate text-sm font-medium hover:underline"
                      >
                        {t.title}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {t.assigneeLabel ? `${t.assigneeLabel} · ` : ""}
                        {formatDateTime(t.deadline, timezone)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <TaskPriorityBadge priority={t.priority} />
                      <TaskStatusBadge
                        status={t.status}
                        isOverdue={isTaskOverdue(t.deadline, t.status)}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
