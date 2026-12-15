import ExcelJS from "exceljs";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import type {
  ComputedReportData,
  ReportFilters,
  ReportType,
} from "@/lib/reports/analytics";

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  employee_performance: "Employee Performance Report",
  project_progress: "Project Progress Report",
  task_allocation: "Task Allocation Report",
  task_completion: "Task Completion Report",
  overdue_tasks: "Overdue Tasks Report",
  submission_approval: "Submission & Approval Report",
};

export function describeActiveFilters(filters: ReportFilters): string {
  const parts: string[] = [];
  if (filters.dateFrom) parts.push(`From: ${filters.dateFrom}`);
  if (filters.dateTo) parts.push(`To: ${filters.dateTo}`);
  if (filters.employeeUserId) parts.push(`Employee filtered`);
  if (filters.departmentId) parts.push(`Department filtered`);
  if (filters.projectId) parts.push(`Project filtered`);
  if (filters.clientId) parts.push(`Client filtered`);
  if (filters.priority) parts.push(`Priority: ${filters.priority}`);
  if (filters.status) parts.push(`Status: ${filters.status}`);
  return parts.length > 0 ? parts.join(" | ") : "All records (no filters)";
}

function styleHeaderRow(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF18181B" },
  };
  row.alignment = { vertical: "middle" };
}

export async function buildReportExcelBuffer(
  data: ComputedReportData,
  reportType: ReportType
): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "WorkFlow";
  workbook.created = new Date(data.generatedAtIso);

  const reportTitle = REPORT_TYPE_LABELS[reportType];
  const tz = data.timezone;

  // 1. Summary Sheet
  const summarySheet = workbook.addWorksheet("Summary");
  summarySheet.columns = [
    { header: "Metric", key: "metric", width: 32 },
    { header: "Value", key: "value", width: 48 },
  ];
  styleHeaderRow(summarySheet.getRow(1));

  summarySheet.addRows([
    { metric: "Company", value: data.companyName },
    { metric: "Report", value: reportTitle },
    { metric: "Generated At", value: formatDateTime(data.generatedAtIso, tz) },
    { metric: "Timezone", value: tz },
    { metric: "Applied Filters", value: describeActiveFilters(data.filters) },
    { metric: "", value: "" },
    { metric: "Total Tasks", value: data.summary.totalTasks },
    { metric: "Completed Tasks (Approved)", value: data.summary.completedTasks },
    { metric: "Pending Tasks", value: data.summary.pendingTasks },
    { metric: "In-Progress Tasks", value: data.summary.inProgressTasks },
    { metric: "Awaiting Approval", value: data.summary.awaitingApprovalTasks },
    { metric: "Overdue Tasks", value: data.summary.overdueTasks },
    { metric: "Cancelled Tasks", value: data.summary.cancelledTasks },
    {
      metric: "Completion Percentage",
      value: `${data.summary.completionPercentage}%`,
    },
    { metric: "Total Submissions", value: data.summary.totalSubmissions },
    { metric: "Rejected Submissions", value: data.summary.rejectedSubmissions },
  ]);

  // 2. Detail Sheet per Report Type
  const detailSheet = workbook.addWorksheet(reportTitle.slice(0, 31));

  if (reportType === "employee_performance") {
    detailSheet.columns = [
      { header: "Employee ID", key: "employeeCode", width: 16 },
      { header: "Employee Name", key: "fullName", width: 26 },
      { header: "Department", key: "departmentName", width: 22 },
      { header: "Designation", key: "designation", width: 22 },
      { header: "Total Tasks", key: "totalTasks", width: 14 },
      { header: "Completed", key: "completedTasks", width: 14 },
      { header: "Pending", key: "pendingTasks", width: 14 },
      { header: "In Progress", key: "inProgressTasks", width: 14 },
      { header: "Awaiting Approval", key: "awaitingApprovalTasks", width: 18 },
      { header: "Overdue", key: "overdueTasks", width: 14 },
      { header: "Rejected Submissions", key: "rejectedSubmissions", width: 20 },
      { header: "Completion %", key: "completionRate", width: 16 },
    ];
    styleHeaderRow(detailSheet.getRow(1));

    for (const r of data.employeePerformance) {
      detailSheet.addRow({
        ...r,
        completionRate: `${r.completionRate}%`,
      });
    }

    const totalsRow = detailSheet.addRow({
      employeeCode: "TOTAL",
      fullName: `${data.employeePerformance.length} employees`,
      departmentName: "",
      designation: "",
      totalTasks: data.summary.totalTasks,
      completedTasks: data.summary.completedTasks,
      pendingTasks: data.summary.pendingTasks,
      inProgressTasks: data.summary.inProgressTasks,
      awaitingApprovalTasks: data.summary.awaitingApprovalTasks,
      overdueTasks: data.summary.overdueTasks,
      rejectedSubmissions: data.summary.rejectedSubmissions,
      completionRate: `${data.summary.completionPercentage}%`,
    });
    totalsRow.font = { bold: true };
  } else if (reportType === "project_progress") {
    detailSheet.columns = [
      { header: "Project Name", key: "projectName", width: 28 },
      { header: "Client", key: "clientName", width: 22 },
      { header: "Status", key: "status", width: 14 },
      { header: "Target Deadline", key: "deadline", width: 18 },
      { header: "Total Tasks", key: "totalTasks", width: 14 },
      { header: "Completed", key: "completedTasks", width: 14 },
      { header: "Pending", key: "pendingTasks", width: 14 },
      { header: "In Progress", key: "inProgressTasks", width: 14 },
      { header: "Awaiting Approval", key: "awaitingApprovalTasks", width: 18 },
      { header: "Overdue", key: "overdueTasks", width: 14 },
      { header: "Completion %", key: "completionRate", width: 16 },
    ];
    styleHeaderRow(detailSheet.getRow(1));

    for (const p of data.projectProgress) {
      detailSheet.addRow({
        ...p,
        deadline: formatDateOnly(p.deadline, tz),
        completionRate: `${p.completionRate}%`,
      });
    }

    const totalsRow = detailSheet.addRow({
      projectName: "TOTAL",
      clientName: `${data.projectProgress.length} projects`,
      status: "",
      deadline: "",
      totalTasks: data.summary.totalTasks,
      completedTasks: data.summary.completedTasks,
      pendingTasks: data.summary.pendingTasks,
      inProgressTasks: data.summary.inProgressTasks,
      awaitingApprovalTasks: data.summary.awaitingApprovalTasks,
      overdueTasks: data.summary.overdueTasks,
      completionRate: `${data.summary.completionPercentage}%`,
    });
    totalsRow.font = { bold: true };
  } else if (reportType === "task_allocation") {
    detailSheet.columns = [
      { header: "Task Title", key: "title", width: 32 },
      { header: "Employee ID", key: "employeeCode", width: 15 },
      { header: "Assignee", key: "assigneeName", width: 24 },
      { header: "Department", key: "departmentName", width: 20 },
      { header: "Project", key: "projectName", width: 22 },
      { header: "Client", key: "clientName", width: 20 },
      { header: "Priority", key: "priority", width: 12 },
      { header: "Status", key: "status", width: 18 },
      { header: "Start Date", key: "startDate", width: 20 },
      { header: "Deadline", key: "deadline", width: 22 },
      { header: "Overdue", key: "isOverdue", width: 12 },
    ];
    styleHeaderRow(detailSheet.getRow(1));

    for (const t of data.taskRows) {
      detailSheet.addRow({
        ...t,
        startDate: formatDateOnly(t.startDate, tz),
        deadline: formatDateTime(t.deadline, tz),
        isOverdue: t.isOverdue ? "Yes" : "No",
      });
    }

    const totalsRow = detailSheet.addRow({
      title: `TOTAL: ${data.taskRows.length} task(s)`,
      isOverdue: `${data.summary.overdueTasks} overdue`,
    });
    totalsRow.font = { bold: true };
  } else if (reportType === "task_completion") {
    detailSheet.columns = [
      { header: "Task Title", key: "title", width: 32 },
      { header: "Employee ID", key: "employeeCode", width: 15 },
      { header: "Assignee", key: "assigneeName", width: 24 },
      { header: "Project", key: "projectName", width: 22 },
      { header: "Priority", key: "priority", width: 12 },
      { header: "Deadline", key: "deadline", width: 22 },
      { header: "Approved At", key: "approvedAt", width: 22 },
      { header: "Submissions", key: "submissionCount", width: 14 },
    ];
    styleHeaderRow(detailSheet.getRow(1));

    for (const t of data.completedTaskRows) {
      detailSheet.addRow({
        ...t,
        deadline: formatDateTime(t.deadline, tz),
        approvedAt: formatDateTime(t.approvedAt, tz),
      });
    }

    const totalsRow = detailSheet.addRow({
      title: `TOTAL COMPLETED: ${data.completedTaskRows.length}`,
      submissionCount: data.completedTaskRows.reduce(
        (acc, t) => acc + t.submissionCount,
        0
      ),
    });
    totalsRow.font = { bold: true };
  } else if (reportType === "overdue_tasks") {
    detailSheet.columns = [
      { header: "Task Title", key: "title", width: 32 },
      { header: "Employee ID", key: "employeeCode", width: 15 },
      { header: "Assignee", key: "assigneeName", width: 24 },
      { header: "Department", key: "departmentName", width: 20 },
      { header: "Project", key: "projectName", width: 22 },
      { header: "Priority", key: "priority", width: 12 },
      { header: "Status", key: "status", width: 18 },
      { header: "Deadline", key: "deadline", width: 22 },
      { header: "Days Overdue", key: "daysOverdue", width: 14 },
    ];
    styleHeaderRow(detailSheet.getRow(1));

    for (const t of data.overdueTaskRows) {
      detailSheet.addRow({
        ...t,
        deadline: formatDateTime(t.deadline, tz),
      });
    }

    const totalsRow = detailSheet.addRow({
      title: `TOTAL OVERDUE: ${data.overdueTaskRows.length}`,
    });
    totalsRow.font = { bold: true };
  } else {
    detailSheet.columns = [
      { header: "Task Title", key: "taskTitle", width: 30 },
      { header: "Version", key: "version", width: 10 },
      { header: "Employee ID", key: "employeeCode", width: 15 },
      { header: "Submitted By", key: "employeeName", width: 22 },
      { header: "Project", key: "projectName", width: 20 },
      { header: "Review Status", key: "reviewStatus", width: 16 },
      { header: "Submitted At", key: "submittedAt", width: 22 },
      { header: "Reviewed At", key: "reviewedAt", width: 22 },
      { header: "Google Drive URL", key: "driveUrl", width: 38 },
      { header: "Feedback", key: "reviewFeedback", width: 32 },
    ];
    styleHeaderRow(detailSheet.getRow(1));

    for (const s of data.submissionRows) {
      detailSheet.addRow({
        ...s,
        version: `v${s.version}`,
        submittedAt: formatDateTime(s.submittedAt, tz),
        reviewedAt: formatDateTime(s.reviewedAt, tz),
        reviewFeedback: s.reviewFeedback ?? "",
      });
    }

    const totalsRow = detailSheet.addRow({
      taskTitle: `TOTAL SUBMISSIONS: ${data.submissionRows.length}`,
      reviewStatus: `Rejected: ${data.summary.rejectedSubmissions}`,
    });
    totalsRow.font = { bold: true };
  }

  // 3. Trends Sheet
  const trendsSheet = workbook.addWorksheet("Completion Trends");
  trendsSheet.columns = [
    { header: "Deadline Date", key: "dateKey", width: 18 },
    { header: "Allocated Tasks", key: "allocated", width: 18 },
    { header: "Completed Tasks", key: "completed", width: 18 },
    { header: "Overdue Tasks", key: "overdue", width: 18 },
  ];
  styleHeaderRow(trendsSheet.getRow(1));
  for (const pt of data.completionTrends) {
    trendsSheet.addRow(pt);
  }

  const out = await workbook.xlsx.writeBuffer();
  return new Uint8Array(out);
}
