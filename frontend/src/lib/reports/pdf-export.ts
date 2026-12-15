import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import type { ComputedReportData, ReportType } from "@/lib/reports/analytics";
import {
  describeActiveFilters,
  REPORT_TYPE_LABELS,
} from "@/lib/reports/excel-export";

export function buildReportPdfBuffer(
  data: ComputedReportData,
  reportType: ReportType
): Uint8Array {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "pt",
    format: "a4",
  });

  const tz = data.timezone;
  const title = REPORT_TYPE_LABELS[reportType];
  const generatedLabel = formatDateTime(data.generatedAtIso, tz);
  const filtersLabel = describeActiveFilters(data.filters);

  // Header
  doc.setFontSize(16);
  doc.setTextColor(24, 24, 27);
  doc.text(`${data.companyName} — ${title}`, 40, 42);

  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text(`Generated: ${generatedLabel} (${tz})`, 40, 58);
  doc.text(`Filters: ${filtersLabel}`, 40, 72);

  // Summary metrics strip
  autoTable(doc, {
    startY: 86,
    head: [
      [
        "Total Tasks",
        "Completed",
        "Pending",
        "In Progress",
        "Awaiting Approval",
        "Overdue",
        "Completion %",
        "Rejected Submissions",
      ],
    ],
    body: [
      [
        String(data.summary.totalTasks),
        String(data.summary.completedTasks),
        String(data.summary.pendingTasks),
        String(data.summary.inProgressTasks),
        String(data.summary.awaitingApprovalTasks),
        String(data.summary.overdueTasks),
        `${data.summary.completionPercentage}%`,
        String(data.summary.rejectedSubmissions),
      ],
    ],
    styles: { fontSize: 8, cellPadding: 5 },
    headStyles: { fillColor: [39, 39, 42], textColor: 255 },
    theme: "grid",
    margin: { left: 40, right: 40 },
  });

  const afterSummaryY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 140;

  let head: string[] = [];
  let body: string[][] = [];

  if (reportType === "employee_performance") {
    head = [
      "Emp ID",
      "Employee",
      "Department",
      "Total",
      "Completed",
      "Pending",
      "In Progress",
      "Awaiting",
      "Overdue",
      "Rejected",
      "Rate",
    ];
    body = data.employeePerformance.map((e) => [
      e.employeeCode,
      e.fullName,
      e.departmentName,
      String(e.totalTasks),
      String(e.completedTasks),
      String(e.pendingTasks),
      String(e.inProgressTasks),
      String(e.awaitingApprovalTasks),
      String(e.overdueTasks),
      String(e.rejectedSubmissions),
      `${e.completionRate}%`,
    ]);
  } else if (reportType === "project_progress") {
    head = [
      "Project",
      "Client",
      "Status",
      "Deadline",
      "Total",
      "Completed",
      "Pending",
      "Overdue",
      "Completion %",
    ];
    body = data.projectProgress.map((p) => [
      p.projectName,
      p.clientName,
      p.status,
      formatDateOnly(p.deadline, tz),
      String(p.totalTasks),
      String(p.completedTasks),
      String(p.pendingTasks),
      String(p.overdueTasks),
      `${p.completionRate}%`,
    ]);
  } else if (reportType === "task_allocation") {
    head = [
      "Task Title",
      "Emp ID",
      "Assignee",
      "Project",
      "Priority",
      "Status",
      "Deadline",
      "Overdue",
    ];
    body = data.taskRows.map((t) => [
      t.title,
      t.employeeCode,
      t.assigneeName,
      t.projectName,
      t.priority,
      t.status,
      formatDateTime(t.deadline, tz),
      t.isOverdue ? "Yes" : "No",
    ]);
  } else if (reportType === "task_completion") {
    head = [
      "Task Title",
      "Emp ID",
      "Assignee",
      "Project",
      "Priority",
      "Deadline",
      "Approved At",
      "Submissions",
    ];
    body = data.completedTaskRows.map((t) => [
      t.title,
      t.employeeCode,
      t.assigneeName,
      t.projectName,
      t.priority,
      formatDateTime(t.deadline, tz),
      formatDateTime(t.approvedAt, tz),
      String(t.submissionCount),
    ]);
  } else if (reportType === "overdue_tasks") {
    head = [
      "Task Title",
      "Emp ID",
      "Assignee",
      "Department",
      "Project",
      "Priority",
      "Status",
      "Deadline",
      "Days Overdue",
    ];
    body = data.overdueTaskRows.map((t) => [
      t.title,
      t.employeeCode,
      t.assigneeName,
      t.departmentName,
      t.projectName,
      t.priority,
      t.status,
      formatDateTime(t.deadline, tz),
      String(t.daysOverdue),
    ]);
  } else {
    head = [
      "Task Title",
      "Ver",
      "Emp ID",
      "Submitted By",
      "Project",
      "Status",
      "Submitted At",
      "Feedback",
    ];
    body = data.submissionRows.map((s) => [
      s.taskTitle,
      `v${s.version}`,
      s.employeeCode,
      s.employeeName,
      s.projectName,
      s.reviewStatus,
      formatDateTime(s.submittedAt, tz),
      s.reviewFeedback ?? "",
    ]);
  }

  if (body.length === 0) {
    doc.setFontSize(10);
    doc.setTextColor(113, 113, 122);
    doc.text(
      "No matching records found for the selected filters.",
      40,
      afterSummaryY + 28
    );
  } else {
    autoTable(doc, {
      startY: afterSummaryY + 18,
      head: [head],
      body,
      styles: { fontSize: 8, cellPadding: 4, overflow: "linebreak" },
      headStyles: { fillColor: [24, 24, 27], textColor: 255 },
      alternateRowStyles: { fillColor: [244, 244, 245] },
      margin: { left: 40, right: 40, bottom: 40 },
      didDrawPage: (hookData) => {
        const pageCount = doc.getNumberOfPages();
        const pageSize = doc.internal.pageSize;
        doc.setFontSize(8);
        doc.setTextColor(113, 113, 122);
        doc.text(
          `WorkFlow • ${data.companyName} • Page ${hookData.pageNumber} of ${pageCount}`,
          40,
          pageSize.getHeight() - 18
        );
      },
    });
  }

  const out = doc.output("arraybuffer");
  return new Uint8Array(out);
}
