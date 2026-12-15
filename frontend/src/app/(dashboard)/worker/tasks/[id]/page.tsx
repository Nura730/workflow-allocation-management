import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Play } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAuthContext } from "@/lib/auth/session";
import { isTaskOverdue } from "@/lib/permissions/roles";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import { startTaskWorkAction } from "@/features/tasks/actions";
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from "@/components/shared/status-badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  WorkerCancellationForm,
  WorkerCommentForm,
  WorkerExtensionForm,
  WorkerSubmissionForm,
} from "./worker-task-detail-client";
import type {
  CancellationRequest,
  ExtensionRequest,
  Task,
  TaskActivity,
  TaskStatus,
  TaskSubmission,
} from "@/types/database";

export default async function WorkerTaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireAuthContext("/worker/tasks");
  const { id } = await params;
  const supabase = await createClient();

  const [
    { data: task },
    { data: submissions },
    { data: activity },
    { data: extensions },
    { data: cancellations },
    { data: comments },
  ] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("id", id)
      .eq("company_id", ctx.company.id)
      .eq("assigned_to", ctx.userId)
      .maybeSingle(),
    supabase
      .from("task_submissions")
      .select("*")
      .eq("task_id", id)
      .eq("company_id", ctx.company.id)
      .order("version", { ascending: false }),
    supabase
      .from("task_activity")
      .select("*")
      .eq("task_id", id)
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("extension_requests")
      .select("*")
      .eq("task_id", id)
      .eq("requested_by", ctx.userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("cancellation_requests")
      .select("*")
      .eq("task_id", id)
      .eq("requested_by", ctx.userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("task_comments")
      .select("*")
      .eq("task_id", id)
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: true }),
  ]);

  if (!task) notFound();

  const typedTask = task as Task;
  const canStart =
    typedTask.status === "assigned" ||
    typedTask.status === "changes_requested";
  const canSubmit = ["assigned", "in_progress", "changes_requested"].includes(
    typedTask.status
  );
  const canRequest = ["assigned", "in_progress", "changes_requested"].includes(
    typedTask.status
  );

  const customFieldEntries = Object.entries(typedTask.custom_fields ?? {});

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <Link
            href="/worker/tasks"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Back to My Tasks
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight">
              {typedTask.title}
            </h1>
            <TaskPriorityBadge priority={typedTask.priority} />
            <TaskStatusBadge
              status={typedTask.status as TaskStatus}
              isOverdue={isTaskOverdue(
                typedTask.deadline,
                typedTask.status as TaskStatus
              )}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Deadline: {formatDateTime(typedTask.deadline, ctx.company.timezone)}
          </p>
        </div>

        {canStart ? (
          <form action={startTaskWorkAction}>
            <input type="hidden" name="taskId" value={typedTask.id} />
            <Button type="submit" variant="outline" size="sm">
              <Play className="size-3.5" />
              Mark In Progress
            </Button>
          </form>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardHeader>
              <CardTitle>Task Instructions</CardTitle>
              <CardDescription>
                Read-only assignment specification controlled by your
                administrator.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="whitespace-pre-wrap leading-relaxed text-foreground">
                {typedTask.description || "No additional instructions provided."}
              </p>

              {customFieldEntries.length > 0 ? (
                <div className="grid gap-2 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-2">
                  {customFieldEntries.map(([k, v]) => (
                    <div key={k} className="text-xs">
                      <span className="text-muted-foreground">{k}: </span>
                      <span className="font-medium">{String(v)}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Submit Work (Google Drive)</CardTitle>
              <CardDescription>
                {canSubmit
                  ? "Paste your Google Drive deliverable URL for review."
                  : `Submissions are currently closed while task status is "${typedTask.status}".`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {canSubmit ? (
                <WorkerSubmissionForm
                  taskId={typedTask.id}
                  isResubmit={(submissions ?? []).length > 0}
                />
              ) : (
                <p className="text-xs text-muted-foreground">
                  {typedTask.status === "submitted"
                    ? "Your latest submission is pending administrator review."
                    : typedTask.status === "approved"
                      ? "This task has been approved."
                      : "This task is not accepting new submissions."}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Submission History ({(submissions ?? []).length})
              </CardTitle>
              <CardDescription>
                All submitted versions and reviewer feedback.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(submissions ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No submissions yet.
                </p>
              ) : (
                ((submissions as TaskSubmission[]) ?? []).map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-lg border border-border p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold">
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
                      <span className="text-muted-foreground">
                        {formatDateTime(sub.submitted_at, ctx.company.timezone)}
                      </span>
                    </div>

                    <a
                      href={sub.drive_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      <ExternalLink className="size-3.5" />
                      {sub.drive_url}
                    </a>

                    {sub.comments ? (
                      <p className="mt-1.5 text-muted-foreground">
                        Your note: {sub.comments}
                      </p>
                    ) : null}

                    {sub.review_feedback ? (
                      <div className="mt-2 rounded bg-muted/60 p-2 text-foreground">
                        <strong>Reviewer feedback:</strong>{" "}
                        {sub.review_feedback}
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          {canRequest ? (
            <Card>
              <CardHeader>
                <CardTitle>Requests</CardTitle>
                <CardDescription>
                  Request a deadline extension or admin cancellation.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <WorkerExtensionForm
                  taskId={typedTask.id}
                  currentDeadline={typedTask.deadline}
                />
                <div className="border-t border-border pt-4">
                  <WorkerCancellationForm taskId={typedTask.id} />
                </div>
              </CardContent>
            </Card>
          ) : null}

          {((extensions as ExtensionRequest[]) ?? []).length > 0 ||
          ((cancellations as CancellationRequest[]) ?? []).length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>My Request Status</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {((extensions as ExtensionRequest[]) ?? []).map((e) => (
                  <div
                    key={e.id}
                    className="flex items-center justify-between rounded border border-border p-2.5"
                  >
                    <span>
                      Extension →{" "}
                      {formatDateOnly(e.requested_deadline, ctx.company.timezone)}
                    </span>
                    <Badge>{e.status}</Badge>
                  </div>
                ))}
                {((cancellations as CancellationRequest[]) ?? []).map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded border border-border p-2.5"
                  >
                    <span>Cancellation request</span>
                    <Badge>{c.status}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Task Conversation</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {(comments ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No messages yet.
                  </p>
                ) : (
                  (comments ?? []).map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg border border-border bg-muted/30 p-2.5 text-xs"
                    >
                      <div className="flex justify-between text-[11px] text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          {c.author_id === ctx.userId ? "You" : "Administrator"}
                        </span>
                        <span>
                          {formatDateTime(c.created_at, ctx.company.timezone)}
                        </span>
                      </div>
                      <p className="mt-1">{c.body}</p>
                    </div>
                  ))
                )}
              </div>
              <WorkerCommentForm taskId={typedTask.id} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Task Timeline</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {((activity as TaskActivity[]) ?? []).map((evt) => (
                <div
                  key={evt.id}
                  className="border-l-2 border-border pl-3 text-xs"
                >
                  <p className="font-medium">{evt.summary}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDateTime(evt.created_at, ctx.company.timezone)}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
