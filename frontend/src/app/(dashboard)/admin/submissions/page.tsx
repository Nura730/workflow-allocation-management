import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { formatDateTime } from "@/lib/format";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SubmissionReviewForm } from "@/app/(dashboard)/admin/tasks/[id]/admin-task-detail-client";

export default async function AdminSubmissionsPage() {
  const ctx = await requireRole(ADMIN_PANEL_ROLES, "/admin/submissions");
  const supabase = await createClient();

  const { data: submissions } = await supabase
    .from("task_submissions")
    .select("*")
    .eq("company_id", ctx.company.id)
    .order("submitted_at", { ascending: false })
    .limit(100);

  const all = submissions ?? [];
  const taskIds = Array.from(new Set(all.map((s) => s.task_id)));
  const submitterIds = Array.from(new Set(all.map((s) => s.submitted_by)));

  const [{ data: tasks }, { data: members }] = await Promise.all([
    taskIds.length > 0
      ? supabase
          .from("tasks")
          .select("id, title, deadline")
          .eq("company_id", ctx.company.id)
          .in("id", taskIds)
      : Promise.resolve({ data: [] as { id: string; title: string; deadline: string }[] }),
    submitterIds.length > 0
      ? supabase
          .from("company_members")
          .select("user_id, full_name, employee_code")
          .eq("company_id", ctx.company.id)
          .in("user_id", submitterIds)
      : Promise.resolve({
          data: [] as {
            user_id: string | null;
            full_name: string;
            employee_code: string;
          }[],
        }),
  ]);

  const taskMap = new Map((tasks ?? []).map((t) => [t.id, t]));
  const memberMap = new Map(
    (members ?? [])
      .filter((m) => m.user_id)
      .map((m) => [m.user_id as string, m])
  );

  const pending = all.filter((s) => s.review_status === "pending");
  const reviewed = all.filter((s) => s.review_status !== "pending");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Submission Review Queue
        </h1>
        <p className="text-xs text-muted-foreground">
          Review worker Google Drive links, approve completed deliverables, or
          request changes with feedback.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pending Reviews ({pending.length})</CardTitle>
          <CardDescription>
            Submissions waiting for administrator approval.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {pending.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              All caught up. No pending submissions right now.
            </p>
          ) : (
            pending.map((sub) => {
              const task = taskMap.get(sub.task_id);
              const worker = memberMap.get(sub.submitted_by);
              return (
                <div
                  key={sub.id}
                  className="rounded-xl border border-border p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Link
                        href={`/admin/tasks/${sub.task_id}`}
                        className="text-sm font-semibold hover:underline"
                      >
                        {task?.title ?? "Task"} — Version {sub.version}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        Submitted by{" "}
                        {worker
                          ? `${worker.full_name} (${worker.employee_code})`
                          : "Worker"}{" "}
                        · {formatDateTime(sub.submitted_at, ctx.company.timezone)}
                      </p>
                    </div>
                    <Badge className="border-amber-200 bg-amber-50 text-amber-700">
                      Pending Review
                    </Badge>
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
                      Note: {sub.comments}
                    </p>
                  ) : null}

                  <SubmissionReviewForm submissionId={sub.id} />
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Review History ({reviewed.length})</CardTitle>
          <CardDescription>Previously approved and rejected submissions.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {reviewed.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No reviewed submissions yet.
            </p>
          ) : (
            reviewed.map((sub) => {
              const task = taskMap.get(sub.task_id);
              const worker = memberMap.get(sub.submitted_by);
              return (
                <div
                  key={sub.id}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <Link
                      href={`/admin/tasks/${sub.task_id}`}
                      className="text-sm font-medium hover:underline"
                    >
                      {task?.title ?? "Task"} (v{sub.version})
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {worker?.full_name ?? "Worker"} ·{" "}
                      {formatDateTime(sub.reviewed_at, ctx.company.timezone)}
                      {sub.review_feedback ? ` · "${sub.review_feedback}"` : ""}
                    </p>
                  </div>
                  <Badge
                    className={
                      sub.review_status === "approved"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                    }
                  >
                    {sub.review_status}
                  </Badge>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
