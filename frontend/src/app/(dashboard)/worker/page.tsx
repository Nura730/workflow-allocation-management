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
import { formatDateTime } from "@/lib/format";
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
      .order("deadline", { ascending: true }),
    supabase
      .from("task_activity")
      .select("id, task_id, summary, created_at")
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const myTasks = tasks ?? [];
  const todayKey = new Date().toISOString().slice(0, 10);

  const activeTasks = myTasks.filter((t) =>
    ["assigned", "in_progress", "changes_requested"].includes(t.status)
  );
  const dueToday = activeTasks.filter(
    (t) => new Date(t.deadline).toISOString().slice(0, 10) === todayKey
  );
  const completedTasks = myTasks.filter((t) => t.status === "approved");
  const rejectedTasks = myTasks.filter((t) => t.status === "changes_requested");
  const pendingApproval = myTasks.filter((t) => t.status === "submitted");
  const overdueCount = myTasks.filter((t) =>
    isTaskOverdue(t.deadline, t.status as TaskStatus)
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Welcome, {ctx.member.full_name}
          </h1>
          <p className="text-xs text-muted-foreground">
            {ctx.member.employee_code} ·{" "}
            {ctx.member.designation || "Team Member"} ·{" "}
            {ctx.company.name}
          </p>
        </div>
        <Link
          href="/worker/tasks"
          className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
        >
          View All My Tasks
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Assigned Tasks"
          value={myTasks.length}
          icon={<ClipboardList className="size-4" />}
          href="/worker/tasks"
        />
        <StatCard
          label="Due Today"
          value={dueToday.length}
          tone={dueToday.length > 0 ? "warning" : "default"}
          icon={<Clock className="size-4" />}
        />
        <StatCard
          label="Overdue"
          value={overdueCount}
          tone={overdueCount > 0 ? "danger" : "default"}
          icon={<CalendarClock className="size-4" />}
        />
        <StatCard
          label="Pending Approval"
          value={pendingApproval.length}
          icon={<Send className="size-4" />}
        />
        <StatCard
          label="Changes Requested"
          value={rejectedTasks.length}
          tone={rejectedTasks.length > 0 ? "danger" : "default"}
          icon={<AlertCircle className="size-4" />}
        />
        <StatCard
          label="Completed"
          value={completedTasks.length}
          tone="success"
          icon={<CheckCircle2 className="size-4" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Upcoming Deadlines &amp; Action Needed</CardTitle>
            <CardDescription>
              Tasks currently assigned or awaiting resubmission.
            </CardDescription>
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
              (recentActivity ?? []).map((act) => (
                <Link
                  key={act.id}
                  href={`/worker/tasks/${act.task_id}`}
                  className="block border-l-2 border-border pl-3 text-xs hover:border-foreground"
                >
                  <p className="font-medium">{act.summary}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDateTime(act.created_at, ctx.company.timezone)}
                  </p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
