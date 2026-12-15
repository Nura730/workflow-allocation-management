import { isTaskOverdue } from "@/lib/permissions/roles";
import { getZonedParts } from "@/lib/recurring/engine";
import type { TaskPriority, TaskStatus } from "@/types/database";

export type ReportType =
  | "employee_performance"
  | "project_progress"
  | "task_allocation"
  | "task_completion"
  | "overdue_tasks"
  | "submission_approval";

export interface ReportFilters {
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string; // YYYY-MM-DD
  employeeUserId?: string;
  departmentId?: string;
  projectId?: string;
  clientId?: string;
  priority?: TaskPriority | "";
  status?: TaskStatus | "";
}

export interface ReportMemberInput {
  id: string;
  user_id: string | null;
  full_name: string;
  employee_code: string;
  role: string;
  department_id: string | null;
  designation: string | null;
  status: string;
}

export interface ReportDepartmentInput {
  id: string;
  name: string;
}

export interface ReportProjectInput {
  id: string;
  name: string;
  client_id: string | null;
  status: string;
  deadline: string | null;
}

export interface ReportClientInput {
  id: string;
  name: string;
}

export interface ReportTaskInput {
  id: string;
  project_id: string | null;
  assigned_to: string;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  start_date?: string | null;
  deadline: string;
  submitted_at: string | null;
  approved_at: string | null;
  created_at: string;
}

export interface ReportSubmissionInput {
  id: string;
  task_id: string;
  submitted_by: string;
  version: number;
  drive_url: string;
  review_status: "pending" | "approved" | "rejected";
  submitted_at: string;
  reviewed_at: string | null;
  review_feedback: string | null;
}

export interface RawReportDataset {
  companyName: string;
  timezone: string;
  members: ReportMemberInput[];
  departments: ReportDepartmentInput[];
  projects: ReportProjectInput[];
  clients: ReportClientInput[];
  tasks: ReportTaskInput[];
  submissions: ReportSubmissionInput[];
}

export interface ReportSummaryMetrics {
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  awaitingApprovalTasks: number;
  overdueTasks: number;
  cancelledTasks: number;
  completionPercentage: number;
  totalSubmissions: number;
  rejectedSubmissions: number;
  approvedSubmissions: number;
  pendingReviewSubmissions: number;
}

export interface EmployeePerformanceRow {
  userId: string;
  employeeCode: string;
  fullName: string;
  departmentName: string;
  designation: string;
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  awaitingApprovalTasks: number;
  overdueTasks: number;
  rejectedSubmissions: number;
  completionRate: number;
}

export interface ProjectProgressRow {
  projectId: string;
  projectName: string;
  clientName: string;
  status: string;
  deadline: string | null;
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  awaitingApprovalTasks: number;
  overdueTasks: number;
  completionRate: number;
}

export interface TrendPoint {
  dateKey: string;
  allocated: number;
  completed: number;
  overdue: number;
}

export interface EnrichedTaskRow {
  id: string;
  title: string;
  employeeCode: string;
  assigneeName: string;
  departmentName: string;
  projectName: string;
  clientName: string;
  priority: TaskPriority;
  status: TaskStatus;
  startDate: string | null;
  deadline: string;
  approvedAt: string | null;
  createdAt: string;
  isOverdue: boolean;
  daysOverdue: number;
  submissionCount: number;
  rejectedCount: number;
}

export interface EnrichedSubmissionRow {
  id: string;
  taskId: string;
  taskTitle: string;
  employeeCode: string;
  employeeName: string;
  projectName: string;
  version: number;
  driveUrl: string;
  reviewStatus: "pending" | "approved" | "rejected";
  submittedAt: string;
  reviewedAt: string | null;
  reviewFeedback: string | null;
}

export interface ComputedReportData {
  companyName: string;
  timezone: string;
  generatedAtIso: string;
  filters: ReportFilters;
  summary: ReportSummaryMetrics;
  employeePerformance: EmployeePerformanceRow[];
  projectProgress: ProjectProgressRow[];
  completionTrends: TrendPoint[];
  taskRows: EnrichedTaskRow[];
  completedTaskRows: EnrichedTaskRow[];
  overdueTaskRows: EnrichedTaskRow[];
  submissionRows: EnrichedSubmissionRow[];
}

export function roundPercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

export function computeReportDataset(
  raw: RawReportDataset,
  filters: ReportFilters = {},
  now: Date = new Date()
): ComputedReportData {
  const tz = raw.timezone || "Asia/Kolkata";
  const deptMap = new Map(raw.departments.map((d) => [d.id, d.name]));
  const clientMap = new Map(raw.clients.map((c) => [c.id, c.name]));
  const projectMap = new Map(raw.projects.map((p) => [p.id, p]));
  const memberByUserId = new Map(
    raw.members
      .filter((m) => m.user_id)
      .map((m) => [m.user_id as string, m])
  );

  // Deduplicate tasks & submissions by ID as a safeguard against accidental joins
  const uniqueTasks = Array.from(
    new Map(raw.tasks.map((t) => [t.id, t])).values()
  );
  const uniqueSubmissions = Array.from(
    new Map(raw.submissions.map((s) => [s.id, s])).values()
  );

  // Apply filters consistently across all metrics & export views
  const filteredTasks = uniqueTasks.filter((t) => {
    const deadlineYmd = getZonedParts(new Date(t.deadline), tz).ymd;
    if (filters.dateFrom && deadlineYmd < filters.dateFrom) return false;
    if (filters.dateTo && deadlineYmd > filters.dateTo) return false;
    if (filters.employeeUserId && t.assigned_to !== filters.employeeUserId) {
      return false;
    }
    if (filters.departmentId) {
      const member = memberByUserId.get(t.assigned_to);
      if (!member || member.department_id !== filters.departmentId) {
        return false;
      }
    }
    if (filters.projectId && t.project_id !== filters.projectId) return false;
    if (filters.clientId) {
      const proj = t.project_id ? projectMap.get(t.project_id) : null;
      if (!proj || proj.client_id !== filters.clientId) return false;
    }
    if (filters.priority && t.priority !== filters.priority) return false;
    if (filters.status && t.status !== filters.status) return false;
    return true;
  });

  const filteredTaskIds = new Set(filteredTasks.map((t) => t.id));
  const filteredTaskMap = new Map(filteredTasks.map((t) => [t.id, t]));

  // Scope submissions strictly to filtered tasks (and never inflate task counts)
  const filteredSubmissions = uniqueSubmissions.filter((s) =>
    filteredTaskIds.has(s.task_id)
  );

  const submissionsByTaskId = new Map<string, ReportSubmissionInput[]>();
  for (const s of filteredSubmissions) {
    const arr = submissionsByTaskId.get(s.task_id) ?? [];
    arr.push(s);
    submissionsByTaskId.set(s.task_id, arr);
  }

  let completedTasks = 0;
  let pendingTasks = 0;
  let inProgressTasks = 0;
  let awaitingApprovalTasks = 0;
  let overdueTasks = 0;
  let cancelledTasks = 0;

  const taskRows: EnrichedTaskRow[] = filteredTasks.map((t) => {
    const member = memberByUserId.get(t.assigned_to);
    const deptName = member?.department_id
      ? (deptMap.get(member.department_id) ?? "Unassigned")
      : "Unassigned";
    const proj = t.project_id ? projectMap.get(t.project_id) : null;
    const clientName = proj?.client_id
      ? (clientMap.get(proj.client_id) ?? "—")
      : "—";

    const overdue = isTaskOverdue(t.deadline, t.status, now);
    const daysOverdue = overdue
      ? Math.max(
          1,
          Math.ceil(
            (now.getTime() - new Date(t.deadline).getTime()) / 86_400_000
          )
        )
      : 0;

    if (t.status === "approved") completedTasks += 1;
    else if (t.status === "in_progress") inProgressTasks += 1;
    else if (t.status === "submitted") awaitingApprovalTasks += 1;
    else if (t.status === "cancelled") cancelledTasks += 1;
    else pendingTasks += 1; // draft, assigned, changes_requested

    if (overdue) overdueTasks += 1;

    const taskSubs = submissionsByTaskId.get(t.id) ?? [];
    const rejectedCount = taskSubs.filter(
      (s) => s.review_status === "rejected"
    ).length;

    return {
      id: t.id,
      title: t.title,
      employeeCode: member?.employee_code ?? "—",
      assigneeName: member?.full_name ?? "Unknown",
      departmentName: deptName,
      projectName: proj?.name ?? "General",
      clientName,
      priority: t.priority,
      status: t.status,
      startDate: t.start_date ?? null,
      deadline: t.deadline,
      approvedAt: t.approved_at,
      createdAt: t.created_at,
      isOverdue: overdue,
      daysOverdue,
      submissionCount: taskSubs.length,
      rejectedCount,
    };
  });

  const nonCancelledCount = Math.max(0, filteredTasks.length - cancelledTasks);
  const completionPercentage = roundPercent(completedTasks, nonCancelledCount);

  const rejectedSubmissions = filteredSubmissions.filter(
    (s) => s.review_status === "rejected"
  ).length;
  const approvedSubmissions = filteredSubmissions.filter(
    (s) => s.review_status === "approved"
  ).length;
  const pendingReviewSubmissions = filteredSubmissions.filter(
    (s) => s.review_status === "pending"
  ).length;

  // Employee performance aggregation
  const perfByUser = new Map<string, EmployeePerformanceRow>();
  for (const m of raw.members) {
    if (!m.user_id) continue;
    if (filters.employeeUserId && m.user_id !== filters.employeeUserId) continue;
    if (filters.departmentId && m.department_id !== filters.departmentId) {
      continue;
    }
    if (m.status === "suspended") continue;

    perfByUser.set(m.user_id, {
      userId: m.user_id,
      employeeCode: m.employee_code,
      fullName: m.full_name,
      departmentName: m.department_id
        ? (deptMap.get(m.department_id) ?? "Unassigned")
        : "Unassigned",
      designation: m.designation ?? "—",
      totalTasks: 0,
      completedTasks: 0,
      pendingTasks: 0,
      inProgressTasks: 0,
      awaitingApprovalTasks: 0,
      overdueTasks: 0,
      rejectedSubmissions: 0,
      completionRate: 0,
    });
  }

  const cancelledByUser = new Map<string, number>();
  for (const row of taskRows) {
    const task = filteredTaskMap.get(row.id);
    if (!task) continue;
    let entry = perfByUser.get(task.assigned_to);
    if (!entry) {
      entry = {
        userId: task.assigned_to,
        employeeCode: row.employeeCode,
        fullName: row.assigneeName,
        departmentName: row.departmentName,
        designation: "—",
        totalTasks: 0,
        completedTasks: 0,
        pendingTasks: 0,
        inProgressTasks: 0,
        awaitingApprovalTasks: 0,
        overdueTasks: 0,
        rejectedSubmissions: 0,
        completionRate: 0,
      };
      perfByUser.set(task.assigned_to, entry);
    }

    entry.totalTasks += 1;
    if (row.status === "approved") entry.completedTasks += 1;
    else if (row.status === "in_progress") entry.inProgressTasks += 1;
    else if (row.status === "submitted") entry.awaitingApprovalTasks += 1;
    else if (row.status === "cancelled") {
      cancelledByUser.set(
        task.assigned_to,
        (cancelledByUser.get(task.assigned_to) ?? 0) + 1
      );
    } else entry.pendingTasks += 1;

    if (row.isOverdue) entry.overdueTasks += 1;
    entry.rejectedSubmissions += row.rejectedCount;
  }

  const employeePerformance = Array.from(perfByUser.values())
    .map((e) => {
      const denom = Math.max(
        0,
        e.totalTasks - (cancelledByUser.get(e.userId) ?? 0)
      );
      return {
        ...e,
        completionRate: roundPercent(e.completedTasks, denom),
      };
    })
    .filter((e) => e.totalTasks > 0 || !filters.projectId)
    .sort((a, b) => b.totalTasks - a.totalTasks || b.completedTasks - a.completedTasks);

  // Project progress aggregation
  const projAgg = new Map<string, ProjectProgressRow>();
  for (const p of raw.projects) {
    if (filters.projectId && p.id !== filters.projectId) continue;
    if (filters.clientId && p.client_id !== filters.clientId) continue;
    if (p.status === "archived") continue;

    projAgg.set(p.id, {
      projectId: p.id,
      projectName: p.name,
      clientName: p.client_id ? (clientMap.get(p.client_id) ?? "—") : "Internal",
      status: p.status,
      deadline: p.deadline,
      totalTasks: 0,
      completedTasks: 0,
      pendingTasks: 0,
      inProgressTasks: 0,
      awaitingApprovalTasks: 0,
      overdueTasks: 0,
      completionRate: 0,
    });
  }

  const cancelledByProj = new Map<string, number>();
  for (const row of taskRows) {
    const task = filteredTaskMap.get(row.id);
    if (!task) continue;
    const pid = task.project_id ?? "__general__";
    let entry = projAgg.get(pid);
    if (!entry) {
      entry = {
        projectId: pid,
        projectName: row.projectName,
        clientName: row.clientName,
        status: "active",
        deadline: null,
        totalTasks: 0,
        completedTasks: 0,
        pendingTasks: 0,
        inProgressTasks: 0,
        awaitingApprovalTasks: 0,
        overdueTasks: 0,
        completionRate: 0,
      };
      projAgg.set(pid, entry);
    }

    entry.totalTasks += 1;
    if (row.status === "approved") entry.completedTasks += 1;
    else if (row.status === "in_progress") entry.inProgressTasks += 1;
    else if (row.status === "submitted") entry.awaitingApprovalTasks += 1;
    else if (row.status === "cancelled") {
      cancelledByProj.set(pid, (cancelledByProj.get(pid) ?? 0) + 1);
    } else entry.pendingTasks += 1;

    if (row.isOverdue) entry.overdueTasks += 1;
  }

  const projectProgress = Array.from(projAgg.values())
    .map((p) => {
      const denom = Math.max(
        0,
        p.totalTasks - (cancelledByProj.get(p.projectId) ?? 0)
      );
      return {
        ...p,
        completionRate: roundPercent(p.completedTasks, denom),
      };
    })
    .filter((p) => p.totalTasks > 0 || (!filters.employeeUserId && !filters.departmentId))
    .sort((a, b) => b.totalTasks - a.totalTasks || b.completionRate - a.completionRate);

  // Task completion trends (grouped by deadline date in company timezone)
  const trendMap = new Map<string, TrendPoint>();
  for (const row of taskRows) {
    const dateKey = getZonedParts(new Date(row.deadline), tz).ymd;
    const point = trendMap.get(dateKey) ?? {
      dateKey,
      allocated: 0,
      completed: 0,
      overdue: 0,
    };
    point.allocated += 1;
    if (row.status === "approved") point.completed += 1;
    if (row.isOverdue) point.overdue += 1;
    trendMap.set(dateKey, point);
  }
  const completionTrends = Array.from(trendMap.values()).sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey)
  );

  // Submission rows enriched
  const submissionRows: EnrichedSubmissionRow[] = filteredSubmissions
    .map((s) => {
      const task = filteredTaskMap.get(s.task_id);
      const member = memberByUserId.get(s.submitted_by);
      const proj = task?.project_id ? projectMap.get(task.project_id) : null;
      return {
        id: s.id,
        taskId: s.task_id,
        taskTitle: task?.title ?? "Task",
        employeeCode: member?.employee_code ?? "—",
        employeeName: member?.full_name ?? "Worker",
        projectName: proj?.name ?? "General",
        version: s.version,
        driveUrl: s.drive_url,
        reviewStatus: s.review_status,
        submittedAt: s.submitted_at,
        reviewedAt: s.reviewed_at,
        reviewFeedback: s.review_feedback,
      };
    })
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  return {
    companyName: raw.companyName,
    timezone: tz,
    generatedAtIso: now.toISOString(),
    filters,
    summary: {
      totalTasks: filteredTasks.length,
      completedTasks,
      pendingTasks,
      inProgressTasks,
      awaitingApprovalTasks,
      overdueTasks,
      cancelledTasks,
      completionPercentage,
      totalSubmissions: filteredSubmissions.length,
      rejectedSubmissions,
      approvedSubmissions,
      pendingReviewSubmissions,
    },
    employeePerformance,
    projectProgress,
    completionTrends,
    taskRows,
    completedTaskRows: taskRows.filter((r) => r.status === "approved"),
    overdueTaskRows: taskRows
      .filter((r) => r.isOverdue)
      .sort((a, b) => b.daysOverdue - a.daysOverdue),
    submissionRows,
  };
}
