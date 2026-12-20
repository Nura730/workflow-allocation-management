import type { ComputedReportData, ReportType } from "@/lib/reports/analytics";

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replaceAll('"', '""')}"`;
  }
  return raw;
}

function toCsvLines(
  headers: string[],
  rows: (string | number | null | undefined)[][]
): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return [headerLine, ...bodyLines].join("\r\n");
}

export function buildReportCsv(
  reportType: ReportType,
  data: ComputedReportData
): string {
  switch (reportType) {
    case "employee_performance":
      return toCsvLines(
        [
          "Employee ID",
          "Name",
          "Department",
          "Total Tasks",
          "Approved",
          "Pending / In Progress",
          "Awaiting Approval",
          "Overdue",
          "Rejected Submissions",
          "Completion Rate (%)",
        ],
        data.employeePerformance.map((e) => [
          e.employeeCode,
          e.fullName,
          e.departmentName,
          e.totalTasks,
          e.completedTasks,
          e.pendingTasks,
          e.awaitingApprovalTasks,
          e.overdueTasks,
          e.rejectedSubmissions,
          e.completionRate,
        ])
      );
    case "project_progress":
      return toCsvLines(
        [
          "Project",
          "Client",
          "Status",
          "Deadline",
          "Total Tasks",
          "Approved Tasks",
          "Overdue Tasks",
          "Completion (%)",
        ],
        data.projectProgress.map((p) => [
          p.projectName,
          p.clientName,
          p.status,
          p.deadline ?? "",
          p.totalTasks,
          p.completedTasks,
          p.overdueTasks,
          p.completionRate,
        ])
      );
    case "task_allocation":
      return toCsvLines(
        [
          "Title",
          "Assignee",
          "Employee ID",
          "Project",
          "Priority",
          "Status",
          "Deadline",
          "Created At",
        ],
        data.taskRows.map((t) => [
          t.title,
          t.assigneeName,
          t.employeeCode,
          t.projectName,
          t.priority,
          t.status,
          t.deadline,
          t.createdAt,
        ])
      );
    case "task_completion":
      return toCsvLines(
        [
          "Title",
          "Assignee",
          "Employee ID",
          "Project",
          "Priority",
          "Deadline",
          "Approved At",
        ],
        data.completedTaskRows.map((t) => [
          t.title,
          t.assigneeName,
          t.employeeCode,
          t.projectName,
          t.priority,
          t.deadline,
          t.approvedAt ?? "",
        ])
      );
    case "overdue_tasks":
      return toCsvLines(
        [
          "Title",
          "Assignee",
          "Employee ID",
          "Project",
          "Priority",
          "Status",
          "Deadline",
          "Days Overdue",
        ],
        data.overdueTaskRows.map((t) => [
          t.title,
          t.assigneeName,
          t.employeeCode,
          t.projectName,
          t.priority,
          t.status,
          t.deadline,
          t.daysOverdue,
        ])
      );
    case "submission_approval":
      return toCsvLines(
        [
          "Task",
          "Version",
          "Submitted By",
          "Review Status",
          "Drive URL",
          "Submitted At",
          "Reviewed At",
          "Feedback",
        ],
        data.submissionRows.map((s) => [
          s.taskTitle,
          s.version,
          s.employeeName,
          s.reviewStatus,
          s.driveUrl,
          s.submittedAt,
          s.reviewedAt ?? "",
          s.reviewFeedback ?? "",
        ])
      );
  }
}
