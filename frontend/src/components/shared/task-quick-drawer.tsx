"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarClock,
  ExternalLink,
  FileCheck2,
  X,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { isTaskOverdue } from "@/lib/permissions/roles";
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { Task, TaskPriority, TaskStatus } from "@/types/database";

interface QuickDrawerSubmission {
  id: string;
  version: number;
  drive_url: string;
  review_status: string;
  review_feedback: string | null;
  submitted_at: string;
}

interface QuickDrawerActivity {
  id: string;
  summary: string;
  event_type: string;
  created_at: string;
}

function TaskQuickDrawerPanel({
  taskId,
  detailBasePath,
  timezone,
  onClose,
}: {
  taskId: string;
  detailBasePath: "/admin/tasks" | "/worker/tasks";
  timezone: string;
  onClose: () => void;
}) {
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [task, setTask] = React.useState<Task | null>(null);
  const [submissions, setSubmissions] = React.useState<QuickDrawerSubmission[]>(
    []
  );
  const [activity, setActivity] = React.useState<QuickDrawerActivity[]>([]);

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  React.useEffect(() => {
    const controller = new AbortController();

    fetch(`/api/tasks/${taskId}`, { signal: controller.signal })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error ?? "Unable to load task details.");
        }
        setTask(json.task as Task);
        setSubmissions(json.submissions ?? []);
        setActivity(json.activity ?? []);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") {
          setError(err.message || "Failed to load task.");
        }
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [taskId]);

  const customFieldEntries = Object.entries(task?.custom_fields ?? {});

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Task quick view"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="wf-fade-up flex h-full w-full max-w-lg flex-col border-l border-border bg-card text-card-foreground shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Task Quick View
            </p>
            <h2 className="mt-0.5 truncate text-base font-semibold tracking-tight">
              {task ? task.title : "Loading task..."}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href={`${detailBasePath}/${taskId}`}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-muted"
            >
              Full View
              <ArrowUpRight className="size-3.5" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {loading ? (
            <div className="space-y-4">
              <div className="flex gap-2">
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-5 w-24" />
              </div>
              <Skeleton className="h-24 w-full rounded-lg" />
              <Skeleton className="h-32 w-full rounded-lg" />
            </div>
          ) : error ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
              {error}
            </div>
          ) : task ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <TaskPriorityBadge priority={task.priority as TaskPriority} />
                <TaskStatusBadge
                  status={task.status as TaskStatus}
                  isOverdue={isTaskOverdue(
                    task.deadline,
                    task.status as TaskStatus
                  )}
                />
                {task.is_recurring ? (
                  <Badge className="border-border bg-muted text-muted-foreground">
                    Recurring
                  </Badge>
                ) : null}
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
                <CalendarClock className="size-4 shrink-0 text-muted-foreground" />
                <span className="text-muted-foreground">Deadline:</span>
                <span className="font-medium">
                  {formatDateTime(task.deadline, timezone)}
                </span>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Instructions
                </h3>
                <p className="rounded-lg border border-border bg-background/60 p-3 text-xs leading-relaxed whitespace-pre-wrap">
                  {task.description || "No detailed instructions provided."}
                </p>
              </div>

              {customFieldEntries.length > 0 ? (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Custom Fields
                  </h3>
                  <div className="grid gap-2 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-2">
                    {customFieldEntries.map(([k, v]) => (
                      <div key={k} className="text-xs">
                        <span className="text-muted-foreground">{k}: </span>
                        <span className="font-medium">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Latest Submissions ({submissions.length})
                  </h3>
                </div>
                {submissions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No Google Drive deliverables submitted yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {submissions.map((sub) => (
                      <div
                        key={sub.id}
                        className="rounded-lg border border-border p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-mono font-semibold">
                            <FileCheck2 className="size-3.5 text-muted-foreground" />
                            v{sub.version}
                          </span>
                          <Badge
                            className={
                              sub.review_status === "approved"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : sub.review_status === "rejected"
                                  ? "border-rose-200 bg-rose-50 text-rose-700"
                                  : "border-amber-200 bg-amber-50 text-amber-700"
                            }
                          >
                            {sub.review_status}
                          </Badge>
                        </div>
                        <a
                          href={sub.drive_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-flex max-w-full items-center gap-1 truncate font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          <ExternalLink className="size-3 shrink-0" />
                          <span className="truncate">{sub.drive_url}</span>
                        </a>
                        {sub.review_feedback ? (
                          <p className="mt-1.5 rounded bg-muted/50 p-2 text-[11px] text-muted-foreground">
                            Feedback: {sub.review_feedback}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Recent Activity
                </h3>
                {activity.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No activity recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2.5 border-l-2 border-border pl-3">
                    {activity.map((act) => (
                      <div key={act.id} className="text-xs">
                        <p className="font-medium">{act.summary}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatDateTime(act.created_at, timezone)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>

        <div className="flex items-center justify-between border-t border-border px-5 py-3">
          <span className="text-[11px] text-muted-foreground">
            Open full workspace view for actions &amp; comments
          </span>
          <Link
            href={`${detailBasePath}/${taskId}`}
            className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            Open Task Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}

export function TaskQuickDrawer({
  taskId,
  detailBasePath,
  timezone,
  onClose,
}: {
  taskId: string | null;
  detailBasePath: "/admin/tasks" | "/worker/tasks";
  timezone: string;
  onClose: () => void;
}) {
  if (!taskId) return null;
  return (
    <TaskQuickDrawerPanel
      key={taskId}
      taskId={taskId}
      detailBasePath={detailBasePath}
      timezone={timezone}
      onClose={onClose}
    />
  );
}
