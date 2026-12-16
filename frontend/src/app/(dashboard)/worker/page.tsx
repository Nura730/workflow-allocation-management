import Link from "next/link";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Send,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAuthContext } from "@/lib/auth/session";
import { isTaskOverdue } from "@/lib/permissions/roles";
import { formatDateTime, getZonedDateKey } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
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
import type { TaskStatus } from "@/types/database";

export default async function WorkerDashboardPage() {
  const ctx = await requireAuthContext("/worker");
  const supabase = await createClient();

  const [{ data: tasks }, { data: recentActivity }] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, priority, status, deadline, project_id")
      .eq("company_id", ctx.company.id)
      .eq("assigned_to", ctx.userId)
      .order("deadline", { ascending: true })
      .limit(500),
    supabase
      .from("task_activity")
      .select("id, task_id, summary, created_at")
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const myTasks = tasks ?? [];
  const todayKey = getZonedDateKey(new Date(), ctx.company.timezone);
  const taskTitleMap = new Map(myTasks.map((t) => [t.id, t.title]));

  const activeTasks = myTasks.filter((t) =>
    ["assigned", "in_progress", "changes_requested"].includes(t.status)
  );
  const dueToday = activeTasks.filter(
    (t) => getZonedDateKey(t.deadline, ctx.company.timezone) === todayKey
  );
  const completedTasks = myTasks.filter((t) => t.status === "approved");
  const rejectedTasks = myTasks.filter((t) => t.status === "changes_requested");
  const pendingApproval = myTasks.filter((t) => t.status === "submitted");
  const overdueCount = myTasks.filter((t) =>
    isTaskOverdue(t.deadline, t.status as TaskStatus)
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${ctx.member.full_name}`}
        description={`${ctx.member.employee_code} · ${ctx.member.designation || "Team Member"} · ${ctx.company.name}`}
        actions={
          <Link
            href="/worker/tasks"
            className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            View All My Tasks
          </Link>
        }
      />

      {rejectedTasks.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-xs dark:border-rose-900/70 dark:bg-rose-950/30 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <div>
              <p className="font-semibold text-rose-900 dark:text-rose-200">
                {rejectedTasks.length} submission
                {rejectedTasks.length === 1 ? "" : "s"} require resubmission
              </p>
              <p className="text-rose-700 dark:text-rose-300">
                Review administrator feedback and submit a revised Google Drive link.
              </p>
            </div>
          </div>
          <Link
            href="/worker/tasks?filter=action"
            className="inline-flex h-7 shrink-0 items-center rounded-lg border border-rose-300 bg-background px-2.5 font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
          >
            Review Feedback
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Assigned Tasks"
          value={myTasks.length}
          hint={`${activeTasks.length} active`}
          icon={<ClipboardList className="size-4" />}
          href="/worker/tasks"
        />
        <StatCard
          label="Due Today"
          value={dueToday.length}
          tone={dueToday.length > 0 ? "warning" : "default"}
          icon={<Clock className="size-4" />}
          href="/worker/calendar"
        />
        <StatCard
          label="Overdue"
          value={overdueCount}
          tone={overdueCount > 0 ? "danger" : "default"}
          icon={<CalendarClock className="size-4" />}
          href="/worker/tasks?filter=overdue"
        />
        <StatCard
          label="Pending Approval"
          value={pendingApproval.length}
          icon={<Send className="size-4" />}
          href="/worker/tasks?filter=submitted"
        />
        <StatCard
          label="Changes Requested"
          value={rejectedTasks.length}
          tone={rejectedTasks.length > 0 ? "danger" : "default"}
          icon={<AlertCircle className="size-4" />}
          href="/worker/tasks?filter=action"
        />
        <StatCard
          label="Completed"
          value={completedTasks.length}
          tone="success"
          icon={<CheckCircle2 className="size-4" />}
          href="/worker/tasks?filter=approved"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Upcoming Deadlines &amp; Action Needed</CardTitle>
              <CardDescription>
                Tasks currently assigned or awaiting resubmission.
              </CardDescription>
            </div>
            <Link
              href="/worker/tasks?filter=action"
              className="text-xs font-medium hover:underline"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {activeTasks.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No active tasks pending submission.
              </p>
            ) : (
              activeTasks.slice(0, 8).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/worker/tasks/${t.id}`}
                      className="block truncate text-sm font-medium hover:underline"
                    >
                      {t.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      Due {formatDateTime(t.deadline, ctx.company.timezone)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <TaskPriorityBadge priority={t.priority} />
                    <TaskStatusBadge
                      status={t.status as TaskStatus}
                      isOverdue={isTaskOverdue(
                        t.deadline,
                        t.status as TaskStatus
                      )}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Latest updates on your assigned work.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {(recentActivity ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No task activity recorded yet.
              </p>
            ) : (
              (recentActivity ?? []).map((act) => {
                const taskTitle = taskTitleMap.get(act.task_id);
                return (
                  <Link
                    key={act.id}
                    href={`/worker/tasks/${act.task_id}`}
                    className="block border-l-2 border-border pl-3 text-xs transition-colors hover:border-foreground"
                  >
                    <p className="font-medium">
                      {taskTitle ? `${taskTitle}: ` : ""}
                      {act.summary}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatDateTime(act.created_at, ctx.company.timezone)}
                    </p>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
