import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderKanban,
  ListTodo,
  Plus,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import {isTaskOverdue, ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { formatDateOnly, formatDateTime } from "@/lib/format";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { TaskStatus } from "@/types/database";

export default async function AdminDashboardPage() {
  const ctx = await requireRole(ADMIN_PANEL_ROLES, "/admin");
  const supabase = await createClient();

  const [
    { data: members },
    { count: activeProjectCount },
    { data: tasks, count: totalTaskCount },
    { data: pendingSubmissions, count: pendingSubmissionCount },
    { data: pendingExtensions },
    { data: pendingCancellations },
  ] = await Promise.all([
    supabase
      .from("company_members")
      .select("id, user_id, full_name, employee_code, role, status")
      .eq("company_id", ctx.company.id),
    supabase
      .from("projects")
      .select("*", { count: "exact", head: true })
      .eq("company_id", ctx.company.id)
      .neq("status", "archived"),
    supabase
      .from("tasks")
      .select("id, title, assigned_to, project_id, priority, status, deadline", {
        count: "exact",
      })
      .eq("company_id", ctx.company.id)
      .order("deadline", { ascending: true })
      .limit(1000),
    supabase
      .from("task_submissions")
      .select("id, task_id, submitted_by, version, drive_url, submitted_at", {
        count: "exact",
      })
      .eq("company_id", ctx.company.id)
      .eq("review_status", "pending")
      .order("submitted_at", { ascending: false })
      .limit(8),
    supabase
      .from("extension_requests")
      .select("id, task_id, requested_by, requested_deadline, reason")
      .eq("company_id", ctx.company.id)
      .eq("status", "pending")
      .limit(10),
    supabase
      .from("cancellation_requests")
      .select("id, task_id, requested_by, reason")
      .eq("company_id", ctx.company.id)
      .eq("status", "pending")
      .limit(10),
  ]);

  const allMembers = members ?? [];
  const allTasks = tasks ?? [];

  const totalEmployees = allMembers.filter((m) => m.status !== "suspended").length;
  const totalProjects = activeProjectCount ?? 0;
  const totalTasks = totalTaskCount ?? allTasks.length;

  // Single-pass O(T) calculation for company KPIs + per-worker metrics
  let completedTasks = 0;
  let pendingTasks = 0;
  let overdueTasks = 0;
  const statsByUser = new Map<
    string,
    { total: number; approved: number; inReview: number; overdue: number }
  >();

  const now = new Date();
  for (const t of allTasks) {
    const overdue = isTaskOverdue(t.deadline, t.status as TaskStatus, now);
    if (t.status === "approved") completedTasks += 1;
    if (["draft", "assigned", "in_progress", "changes_requested"].includes(t.status)) {
      pendingTasks += 1;
    }
    if (overdue) overdueTasks += 1;

    const bucket = statsByUser.get(t.assigned_to) ?? {
      total: 0,
      approved: 0,
      inReview: 0,
      overdue: 0,
    };
    bucket.total += 1;
    if (t.status === "approved") bucket.approved += 1;
    if (t.status === "submitted") bucket.inReview += 1;
    if (overdue) bucket.overdue += 1;
    statsByUser.set(t.assigned_to, bucket);
  }

  const pendingApprovals = pendingSubmissionCount ?? (pendingSubmissions ?? []).length;

  const memberByUserId = new Map(
    allMembers
      .filter((m) => m.user_id)
      .map((m) => [m.user_id as string, m])
  );
  const taskById = new Map(allTasks.map((t) => [t.id, t]));

  const workerPerformance = allMembers
    .filter((m) => m.user_id && m.status === "active")
    .map((m) => {
      const s = statsByUser.get(m.user_id as string) ?? {
        total: 0,
        approved: 0,
        inReview: 0,
        overdue: 0,
      };
      return { member: m, ...s };
    })
    .sort((a, b) => b.total - a.total);

  const activeUpcoming = allTasks
    .filter((t) => !["approved", "cancelled"].includes(t.status))
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Operations Dashboard"
        description={`Live allocation metrics, submission queue, and workforce delivery health for ${ctx.company.name}.`}
        actions={
          <>
            <Link
              href="/admin/tasks/bulk"
              className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
            >
              Bulk Import
            </Link>
            <Link
              href="/admin/submissions"
              className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
            >
              Review Queue ({pendingApprovals})
            </Link>
            <Link
              href="/admin/tasks?new=1"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="size-3.5" />
              Allocate Task
            </Link>
          </>
        }
      />

      {/* Primary KPI Grid (Balanced 4-col responsive layout) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Assigned Tasks"
          value={totalTasks}
          hint={`${completedTasks} completed`}
          icon={<ListTodo className="size-4" />}
          href="/admin/tasks"
        />
        <StatCard
          label="Pending Work"
          value={pendingTasks}
          hint="Active deliverables"
          icon={<Clock className="size-4" />}
          href="/admin/tasks"
        />
        <StatCard
          label="Pending Approvals"
          value={pendingApprovals}
          tone={pendingApprovals > 0 ? "warning" : "default"}
          hint="Drive review queue"
          icon={<ClipboardCheck className="size-4" />}
          href="/admin/submissions"
        />
        <StatCard
          label="Overdue Tasks"
          value={overdueTasks}
          tone={overdueTasks > 0 ? "danger" : "default"}
          hint={overdueTasks > 0 ? "Needs attention" : "On schedule"}
          icon={<AlertTriangle className="size-4" />}
          href="/admin/tasks?filter=overdue"
        />
      </div>

      {/* Workforce & Capacity Snapshot */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Active Workforce"
          value={totalEmployees}
          icon={<Users className="size-4" />}
          href="/admin/employees"
        />
        <StatCard
          label="Active Projects"
          value={totalProjects}
          icon={<FolderKanban className="size-4" />}
          href="/admin/projects"
        />
        <StatCard
          label="Completed Tasks"
          value={completedTasks}
          tone="success"
          hint={
            totalTasks > 0
              ? `${Math.round((completedTasks / totalTasks) * 100)}% overall`
              : undefined
          }
          icon={<CheckCircle2 className="size-4" />}
          href="/admin/reports"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Pending Submission Reviews</CardTitle>
              <CardDescription>
                Worker Google Drive submissions awaiting approval
              </CardDescription>
            </div>
            <Link
              href="/admin/submissions"
              className="text-xs font-medium hover:underline"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {(pendingSubmissions ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No pending submissions right now.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {(pendingSubmissions ?? []).map((sub) => {
                  const task = taskById.get(sub.task_id);
                  const worker = memberByUserId.get(sub.submitted_by);
                  return (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/admin/tasks/${sub.task_id}`}
                          className="block truncate text-sm font-medium hover:underline"
                        >
                          {task?.title ?? "Task"} (v{sub.version})
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {worker?.full_name ?? "Worker"} ·{" "}
                          {formatDateTime(sub.submitted_at, ctx.company.timezone)}
                        </p>
                      </div>
                      <Link
                        href={`/admin/tasks/${sub.task_id}`}
                        className="shrink-0 rounded-lg border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                      >
                        Review
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pending Worker Requests</CardTitle>
            <CardDescription>
              Deadline extensions ({(pendingExtensions ?? []).length}) &amp;
              cancellations ({(pendingCancellations ?? []).length})
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(pendingExtensions ?? []).length === 0 &&
            (pendingCancellations ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No pending extension or cancellation requests.
              </p>
            ) : (
              <>
                {(pendingExtensions ?? []).map((ext) => {
                  const task = taskById.get(ext.task_id);
                  const worker = memberByUserId.get(ext.requested_by);
                  return (
                    <Link
                      key={ext.id}
                      href={`/admin/tasks/${ext.task_id}`}
                      className="flex items-center justify-between rounded-lg border border-border p-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">
                          Extension: {task?.title ?? "Task"}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {worker?.full_name ?? "Worker"} → Requested{" "}
                          {formatDateOnly(
                            ext.requested_deadline,
                            ctx.company.timezone
                          )}
                        </p>
                      </div>
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                        Review
                      </span>
                    </Link>
                  );
                })}
                {(pendingCancellations ?? []).map((can) => {
                  const task = taskById.get(can.task_id);
                  const worker = memberByUserId.get(can.requested_by);
                  return (
                    <Link
                      key={can.id}
                      href={`/admin/tasks/${can.task_id}`}
                      className="flex items-center justify-between rounded-lg border border-border p-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">
                          Cancellation: {task?.title ?? "Task"}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {worker?.full_name ?? "Worker"} · {can.reason}
                        </p>
                      </div>
                      <span className="rounded bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        Review
                      </span>
                    </Link>
                  );
                })}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Employee Workload &amp; Performance</CardTitle>
            <CardDescription>
              Completion rate, pending review queue, and overdue tasks per active
              member.
            </CardDescription>
          </div>
          <Link
            href="/admin/reports"
            className="text-xs font-medium hover:underline"
          >
            Full analytics
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>ID</TableHead>
                <TableHead>Completion</TableHead>
                <TableHead className="text-right">Assigned</TableHead>
                <TableHead className="text-right">Pending Review</TableHead>
                <TableHead className="text-right">Approved</TableHead>
                <TableHead className="text-right">Overdue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {workerPerformance.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="h-20 text-center text-xs text-muted-foreground"
                  >
                    No active employees found. Add employees to start allocating
                    tasks.
                  </TableCell>
                </TableRow>
              ) : (
                workerPerformance.slice(0, 12).map((row) => {
                  const pct =
                    row.total > 0
                      ? Math.round((row.approved / row.total) * 100)
                      : 0;
                  return (
                    <TableRow key={row.member.id}>
                      <TableCell className="font-medium">
                        <Link
                          href={`/admin/employees/${row.member.id}`}
                          className="hover:underline"
                        >
                          {row.member.full_name}
                        </Link>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {row.member.employee_code}
                      </TableCell>
                      <TableCell>
                        <div className="flex w-28 items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-8 text-right text-[11px] tabular-nums text-muted-foreground">
                            {pct}%
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.total}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.inReview}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                        {row.approved}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-rose-600 dark:text-rose-400">
                        {row.overdue}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Upcoming &amp; Urgent Deadlines</CardTitle>
            <CardDescription>
              Next uncompleted tasks approaching deadline across the company.
            </CardDescription>
          </div>
          <Link
            href="/admin/tasks"
            className="text-xs font-medium hover:underline"
          >
            All tasks
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Task</TableHead>
                <TableHead>Assignee</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Deadline</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeUpcoming.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="h-20 text-center text-xs text-muted-foreground"
                  >
                    All current allocations are complete.
                  </TableCell>
                </TableRow>
              ) : (
                activeUpcoming.map((task) => {
                  const assignee = memberByUserId.get(task.assigned_to);
                  return (
                    <TableRow key={task.id}>
                      <TableCell className="font-medium">
                        <Link
                          href={`/admin/tasks/${task.id}`}
                          className="hover:underline"
                        >
                          {task.title}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {assignee
                          ? `${assignee.full_name} (${assignee.employee_code})`
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <TaskPriorityBadge priority={task.priority} />
                      </TableCell>
                      <TableCell>
                        <TaskStatusBadge
                          status={task.status as TaskStatus}
                          isOverdue={isTaskOverdue(
                            task.deadline,
                            task.status as TaskStatus,
                            now
                          )}
                        />
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                        {formatDateTime(task.deadline, ctx.company.timezone)}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
