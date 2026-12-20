import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import {isTaskOverdue, ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import {
  decideCancellationAction,
  decideExtensionAction,
} from "@/features/tasks/actions";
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
  AdminTaskEditForm,
  SubmissionReviewForm,
  TaskCommentForm,
} from "./admin-task-detail-client";
import type {
  CancellationRequest,
  CompanyMember,
  ExtensionRequest,
  Project,
  Task,
  TaskActivity,
  TaskStatus,
  TaskSubmission,
} from "@/types/database";

export default async function AdminTaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);
  const { id } = await params;
  const supabase = await createClient();

  const [
    { data: task },
    { data: workers },
    { data: projects },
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
      .maybeSingle(),
    supabase
      .from("company_members")
      .select("id, user_id, full_name, employee_code, status")
      .eq("company_id", ctx.company.id)
      .order("full_name", { ascending: true }),
    supabase
      .from("projects")
      .select("id, name, status")
      .eq("company_id", ctx.company.id)
      .order("name", { ascending: true }),
    supabase
      .from("task_submissions")
      .select("*")
      .eq("task_id", id)
      .eq("company_id", ctx.company.id)
      .order("version", { ascending: false })
      .limit(50),
    supabase
      .from("task_activity")
      .select("*")
      .eq("task_id", id)
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("extension_requests")
      .select("*")
      .eq("task_id", id)
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("cancellation_requests")
      .select("*")
      .eq("task_id", id)
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("task_comments")
      .select("*")
      .eq("task_id", id)
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: true })
      .limit(100),
  ]);

  if (!task) notFound();

  const typedTask = task as Task;
  const memberList = (workers as CompanyMember[]) ?? [];
  const memberByUserId = new Map(
    memberList
      .filter((m) => m.user_id)
      .map((m) => [m.user_id as string, m])
  );

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link
          href="/admin/tasks"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Back to Task Allocations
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

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardHeader>
              <CardTitle>Allocation Controls</CardTitle>
              <CardDescription>
                Update assignee, deadline, priority, or status.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AdminTaskEditForm
                task={typedTask}
                workers={memberList}
                projects={(projects as Project[]) ?? []}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Work Submissions ({(submissions ?? []).length})
              </CardTitle>
              <CardDescription>
                Google Drive deliverables and review history.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {(submissions ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No Google Drive link submitted yet.
                </p>
              ) : (
                ((submissions as TaskSubmission[]) ?? []).map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-lg border border-border p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold">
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
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(sub.submitted_at, ctx.company.timezone)}
                      </span>
                    </div>

                    <a
                      href={sub.drive_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      <ExternalLink className="size-3.5" />
                      {sub.drive_url}
                    </a>

                    {sub.comments ? (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Worker note: {sub.comments}
                      </p>
                    ) : null}

                    {sub.review_feedback ? (
                      <p className="mt-2 rounded bg-muted/50 p-2 text-xs">
                        <strong>Review feedback:</strong> {sub.review_feedback}
                      </p>
                    ) : null}

                    {sub.review_status === "pending" ? (
                      <SubmissionReviewForm submissionId={sub.id} />
                    ) : null}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          {((extensions as ExtensionRequest[]) ?? []).length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Extension Requests</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {((extensions as ExtensionRequest[]) ?? []).map((ext) => (
                  <div
                    key={ext.id}
                    className="rounded-lg border border-border p-3 text-xs space-y-2"
                  >
                    <div className="flex justify-between">
                      <span className="font-medium">
                        Requested:{" "}
                        {formatDateOnly(
                          ext.requested_deadline,
                          ctx.company.timezone
                        )}
                      </span>
                      <Badge>{ext.status}</Badge>
                    </div>
                    <p className="text-muted-foreground">{ext.reason}</p>
                    {ext.status === "pending" ? (
                      <form action={decideExtensionAction} className="flex gap-2">
                        <input type="hidden" name="requestId" value={ext.id} />
                        <Button
                          type="submit"
                          name="decision"
                          value="approved"
                          size="xs"
                        >
                          Approve Extension
                        </Button>
                        <Button
                          type="submit"
                          name="decision"
                          value="rejected"
                          variant="destructive"
                          size="xs"
                        >
                          Reject
                        </Button>
                      </form>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {((cancellations as CancellationRequest[]) ?? []).length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Cancellation Requests</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {((cancellations as CancellationRequest[]) ?? []).map((can) => (
                  <div
                    key={can.id}
                    className="rounded-lg border border-border p-3 text-xs space-y-2"
                  >
                    <div className="flex justify-between">
                      <span className="font-medium">Cancellation</span>
                      <Badge>{can.status}</Badge>
                    </div>
                    <p className="text-muted-foreground">{can.reason}</p>
                    {can.status === "pending" ? (
                      <form
                        action={decideCancellationAction}
                        className="flex gap-2"
                      >
                        <input type="hidden" name="requestId" value={can.id} />
                        <Button
                          type="submit"
                          name="decision"
                          value="approved"
                          variant="destructive"
                          size="xs"
                        >
                          Approve Cancel
                        </Button>
                        <Button
                          type="submit"
                          name="decision"
                          value="rejected"
                          variant="outline"
                          size="xs"
                        >
                          Decline
                        </Button>
                      </form>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Task Conversation</CardTitle>
              <CardDescription>
                Clarifications between admins and assigned worker.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="max-h-60 space-y-2 overflow-y-auto">
                {(comments ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No messages yet.
                  </p>
                ) : (
                  (comments ?? []).map((c) => {
                    const author = memberByUserId.get(c.author_id);
                    return (
                      <div
                        key={c.id}
                        className="rounded-lg border border-border bg-muted/30 p-2.5 text-xs"
                      >
                        <div className="flex justify-between text-[11px] text-muted-foreground">
                          <span className="font-semibold text-foreground">
                            {author?.full_name ?? "Member"}
                          </span>
                          <span>
                            {formatDateTime(c.created_at, ctx.company.timezone)}
                          </span>
                        </div>
                        <p className="mt-1">{c.body}</p>
                      </div>
                    );
                  })
                )}
              </div>
              <TaskCommentForm taskId={typedTask.id} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Activity Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {((activity as TaskActivity[]) ?? []).map((evt) => {
                  const actor = evt.actor_id
                    ? memberByUserId.get(evt.actor_id)
                    : null;
                  return (
                    <div
                      key={evt.id}
                      className="border-l-2 border-border pl-3 text-xs"
                    >
                      <p className="font-medium">{evt.summary}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {actor?.full_name ?? "System"} ·{" "}
                        {formatDateTime(evt.created_at, ctx.company.timezone)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
