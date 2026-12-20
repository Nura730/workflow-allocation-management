"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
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

export interface CalendarConflict {
  dateKey: string;
  assigneeLabel: string;
  count: number;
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

function parseYmdUtc(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function addDaysYmd(ymd: string, days: number): string {
  const dt = parseYmdUtc(ymd);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function getWeekDates(anchorYmd: string): string[] {
  const dt = parseYmdUtc(anchorYmd);
  const startOfWeek = addDaysYmd(anchorYmd, -dt.getUTCDay());
  return Array.from({ length: 7 }, (_, i) => addDaysYmd(startOfWeek, i));
}

export function detectCalendarConflicts(
  tasks: CalendarTaskItem[],
  timezone: string,
  threshold = 2
): CalendarConflict[] {
  const buckets = new Map<string, number>();
  for (const t of tasks) {
    if (t.status === "approved" || t.status === "cancelled") continue;
    if (!t.assigneeLabel) continue;
    const dateKey = getZonedDateKey(t.deadline, timezone);
    if (!dateKey) continue;
    const composite = `${dateKey}::${t.assigneeLabel}`;
    buckets.set(composite, (buckets.get(composite) ?? 0) + 1);
  }
  const conflicts: CalendarConflict[] = [];
  for (const [key, count] of buckets.entries()) {
    if (count >= threshold) {
      const [dateKey, assigneeLabel] = key.split("::");
      conflicts.push({ dateKey, assigneeLabel, count });
    }
  }
  return conflicts.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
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
  const [viewMode, setViewMode] = React.useState<
    "month" | "week" | "day" | "agenda"
  >("month");
  const [priorityFilter, setPriorityFilter] = React.useState("all");
  const [selectedYmd, setSelectedYmd] = React.useState(todayKey);

  const [initialYear, initialMonth] = React.useMemo(() => {
    const parts = todayKey.split("-").map(Number);
    return [parts[0] || 2026, (parts[1] || 1) - 1];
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

  const conflicts = React.useMemo(
    () => detectCalendarConflicts(filteredTasks, timezone, 2),
    [filteredTasks, timezone]
  );

  const conflictDates = React.useMemo(() => {
    const set = new Set<string>();
    for (const c of conflicts) set.add(c.dateKey);
    return set;
  }, [conflicts]);

  const monthCells = React.useMemo(
    () => getMonthDays(cursor.year, cursor.month),
    [cursor.year, cursor.month]
  );

  const weekDates = React.useMemo(
    () => getWeekDates(selectedYmd),
    [selectedYmd]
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

  function shiftPeriod(delta: number) {
    if (viewMode === "month") {
      shiftMonth(delta);
    } else if (viewMode === "week") {
      setSelectedYmd((prev) => addDaysYmd(prev, delta * 7));
    } else if (viewMode === "day") {
      setSelectedYmd((prev) => addDaysYmd(prev, delta));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
            {(
              [
                { id: "month", label: "Month", icon: CalendarIcon },
                { id: "week", label: "Week", icon: Columns3 },
                { id: "day", label: "Day", icon: Clock },
                { id: "agenda", label: "Agenda", icon: List },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                  viewMode === id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
                {label}
              </button>
            ))}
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

        {viewMode !== "agenda" ? (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => shiftPeriod(-1)}
              aria-label="Previous period"
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <span className="min-w-36 text-center text-xs font-semibold tabular-nums">
              {viewMode === "month"
                ? monthTitle
                : viewMode === "week"
                  ? `${weekDates[0]} to ${weekDates[6]}`
                  : selectedYmd}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => shiftPeriod(1)}
              aria-label="Next period"
            >
              <ChevronRight className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                setCursor({ year: initialYear, month: initialMonth });
                setSelectedYmd(todayKey);
              }}
            >
              Today
            </Button>
          </div>
        ) : null}
      </div>

      {conflicts.length > 0 ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Deadline Conflict Advisory ({conflicts.length} detected)
            </p>
            <p className="text-[11px] opacity-90">
              {conflicts
                .slice(0, 3)
                .map(
                  (c) => `${c.assigneeLabel} has ${c.count} tasks due on ${c.dateKey}`
                )
                .join(" · ")}
              {conflicts.length > 3 ? ` (+${conflicts.length - 3} more)` : ""}
            </p>
          </div>
        </div>
      ) : null}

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
                  const hasConflict = conflictDates.has(ymd);

                  return (
                    <div
                      key={ymd}
                      onClick={() => setSelectedYmd(ymd)}
                      className={cn(
                        "min-h-28 cursor-pointer p-2 transition-colors hover:bg-muted/20",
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
                        <div className="flex items-center gap-1">
                          {hasConflict ? (
                            <span
                              title="Same-day worker allocation conflict"
                              className="inline-flex size-4 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                            >
                              <AlertTriangle className="size-2.5" />
                            </span>
                          ) : null}
                          {dayItems.length > 0 ? (
                            <span className="text-[10px] text-muted-foreground tabular-nums">
                              {dayItems.length}
                            </span>
                          ) : null}
                        </div>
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
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedYmd(ymd);
                              setViewMode("day");
                            }}
                            className="px-1 text-[10px] font-medium text-primary hover:underline"
                          >
                            +{dayItems.length - 3} more
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      ) : viewMode === "week" ? (
        <div className="grid gap-3 md:grid-cols-7">
          {weekDates.map((ymd, i) => {
            const items = groupedByDate.get(ymd) ?? [];
            const isToday = ymd === todayKey;
            return (
              <Card
                key={ymd}
                className={cn(isToday ? "border-primary/50" : undefined)}
              >
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between text-xs">
                    <span>
                      {WEEKDAYS[i]} · {ymd.slice(5)}
                    </span>
                    {conflictDates.has(ymd) ? (
                      <AlertTriangle className="size-3.5 text-amber-600" />
                    ) : null}
                  </CardTitle>
                  <CardDescription className="text-[11px]">
                    {items.length} due
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-1.5">
                  {items.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">No tasks</p>
                  ) : (
                    items.map((item) => (
                      <Link
                        key={item.id}
                        href={`${detailBasePath}/${item.id}`}
                        className="block rounded border border-border/70 bg-muted/40 p-1.5 text-[11px] hover:bg-muted"
                      >
                        <div className="truncate font-medium">{item.title}</div>
                        {item.assigneeLabel ? (
                          <div className="truncate text-[10px] text-muted-foreground">
                            {item.assigneeLabel}
                          </div>
                        ) : null}
                      </Link>
                    ))
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : viewMode === "day" ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <span>{selectedYmd}</span>
              {selectedYmd === todayKey ? (
                <span className="rounded bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                  Today
                </span>
              ) : null}
            </CardTitle>
            <CardDescription>
              {(groupedByDate.get(selectedYmd) ?? []).length} scheduled task(s)
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {(groupedByDate.get(selectedYmd) ?? []).length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No tasks due on {selectedYmd}.
              </p>
            ) : (
              (groupedByDate.get(selectedYmd) ?? []).map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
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
              ))
            )}
          </CardContent>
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
                  {conflictDates.has(dateKey) ? (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                      Conflict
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
