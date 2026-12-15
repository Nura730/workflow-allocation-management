import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderKanban,
  ListTodo,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { isTaskOverdue } from "@/lib/permissions/roles";
import { formatDateOnly, formatDateTime } from "@/lib/format";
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
  const ctx = await requireRole(["super_admin", "admin"], "/admin");
  const supabase = await createClient();

  const [
    { data: members },
    { data: projects },
    { data: tasks },
    { data: pendingSubmissions },
    { data: pendingExtensions },
    { data: pendingCancellations },
  ] = await Promise.all([
    supabase
      .from("company_members")
      .select("id, user_id, full_name, employee_code, role, status")
      .eq("company_id", ctx.company.id),
    supabase
      .from("projects")
      .select("id, name, status")
      .eq("company_id", ctx.company.id),
    supabase
      .from("tasks")
      .select("id, title, assigned_to, project_id, priority, status, deadline")
      .eq("company_id", ctx.company.id)
      .order("deadline", { ascending: true }),
    supabase
      .from("task_submissions")
      .select("id, task_id, submitted_by, version, drive_url, submitted_at")
      .eq("company_id", ctx.company.id)
      .eq("review_status", "pending")
      .order("submitted_at", { ascending: false })
      .limit(8),
    supabase
      .from("extension_requests")
      .select("id, task_id, requested_by, requested_deadline, reason")
      .eq("company_id", ctx.company.id)
      .eq("status", "pending"),
    supabase
      .from("cancellation_requests")
      .select("id, task_id, requested_by, reason")
      .eq("company_id", ctx.company.id)
      .eq("status", "pending"),
  ]);

  const allMembers = members ?? [];
  const allProjects = projects ?? [];
  const allTasks = tasks ?? [];

  const totalEmployees = allMembers.filter((m) => m.status !== "suspended").length;
  const totalProjects = allProjects.filter((p) => p.status !== "archived").length;
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter((t) => t.status === "approved").length;
  const pendingTasks = allTasks.filter((t) =>
    ["draft", "assigned", "in_progress", "changes_requested"].includes(t.status)
  ).length;
  const overdueTasks = allTasks.filter((t) =>
    isTaskOverdue(t.deadline, t.status as TaskStatus)
  ).length;
  const pendingApprovals = (pendingSubmissions ?? []).length;

  const memberByUserId = new Map(
    allMembers
      .filter((m) => m.user_id)
      .map((m) => [m.user_id as string, m])
  );
  const taskById = new Map(allTasks.map((t) => [t.id, t]));

  // Employee performance summary derived directly from tasks
  const workerPerformance = allMembers
    .filter((m) => m.user_id && m.status === "active")
    .map((m) => {
      const assigned = allTasks.filter((t) => t.assigned_to === m.user_id);
      const approved = assigned.filter((t) => t.status === "approved").length;
      const inReview = assigned.filter((t) => t.status === "submitted").length;
      const overdue = assigned.filter((t) =>
        isTaskOverdue(t.deadline, t.status as TaskStatus)
      ).length;
      return {
        member: m,
        total: assigned.length,
        approved,
        inReview,
        overdue,
      };
    })
    .sort((a, b) => b.total - a.total);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Admin Operations Dashboard
          </h1>
          <p className="text-xs text-muted-foreground">
            Live allocation metrics, submission queue, and workforce delivery
            status for {ctx.company.name}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/tasks?new=1"
            className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            Allocate Task
          </Link>
          <Link
            href="/admin/submissions"
            className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
          >
            Review Queue ({pendingApprovals})
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <StatCard
          label="Employees"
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
          label="Assigned Tasks"
          value={totalTasks}
          icon={<ListTodo className="size-4" />}
          href="/admin/tasks"
        />
        <StatCard
          label="Pending Work"
          value={pendingTasks}
          icon={<Clock className="size-4" />}
          href="/admin/tasks"
        />
        <StatCard
          label="Completed"
          value={completedTasks}
          tone="success"
          icon={<CheckCircle2 className="size-4" />}
        />
        <StatCard
          label="Overdue"
          value={overdueTasks}
          tone={overdueTasks > 0 ? "danger" : "default"}
          icon={<AlertTriangle className="size-4" />}
        />
        <StatCard
          label="Pending Approvals"
          value={pendingApprovals}
          tone={pendingApprovals > 0 ? "warning" : "default"}
          icon={<ClipboardCheck className="size-4" />}
          href="/admin/submissions"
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
                      className="flex items-center justify-between rounded-lg border border-border p-3 hover:bg-muted/40"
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
                      className="flex items-center justify-between rounded-lg border border-border p-3 hover:bg-muted/40"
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
        <CardHeader>
          <CardTitle>Employee Performance Overview</CardTitle>
          <CardDescription>
            Live breakdown of allocated, approved, in-review, and overdue tasks
            per active member.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>ID</TableHead>
                <TableHead>Role</TableHead>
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
                workerPerformance.map((row) => (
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
                    <TableCell className="text-xs capitalize text-muted-foreground">
                      {row.member.role.replace("_", " ")}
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
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Upcoming &amp; Active Deadlines</CardTitle>
            <CardDescription>
              Next tasks approaching deadline across the company.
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
              {allTasks.slice(0, 6).length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="h-20 text-center text-xs text-muted-foreground"
                  >
                    No tasks created yet.
                  </TableCell>
                </TableRow>
              ) : (
                allTasks.slice(0, 6).map((task) => {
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
                            task.status as TaskStatus
                          )}
                        />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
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
