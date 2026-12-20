"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FilterX,
  ListTodo,
  Percent,
  PlayCircle,
  XCircle,
} from "lucide-react";
import { formatDateOnly, formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { useToast } from "@/components/ui/toast";
import type {
  ComputedReportData,
  ReportClientInput,
  ReportDepartmentInput,
  ReportFilters,
  ReportMemberInput,
  ReportProjectInput,
  ReportType,
} from "@/lib/reports/analytics";
import { StatCard } from "@/components/shared/stat-card";
import {
  ProjectStatusBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
} from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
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
import type { ProjectStatus, TaskPriority, TaskStatus } from "@/types/database";

const REPORT_OPTIONS: { value: ReportType; label: string }[] = [
  { value: "employee_performance", label: "Employee Performance Report" },
  { value: "project_progress", label: "Project Progress Report" },
  { value: "task_allocation", label: "Task Allocation Report" },
  { value: "task_completion", label: "Task Completion Report" },
  { value: "overdue_tasks", label: "Overdue Tasks Report" },
  { value: "submission_approval", label: "Submission & Approval Report" },
];

const VIEW_TABS = [
  { id: "employee_performance", label: "Employee Performance" },
  { id: "project_progress", label: "Project Progress" },
  { id: "task_allocation", label: "Task Allocations" },
  { id: "overdue_tasks", label: "Overdue Tasks" },
  { id: "submission_approval", label: "Submissions & Approvals" },
] as const;

type ViewTabId = (typeof VIEW_TABS)[number]["id"];

const REPORTS_PAGE_SIZE = 15;

export function ReportsClient({
  data,
  filters,
  filterOptions,
}: {
  data: ComputedReportData;
  filters: ReportFilters;
  filterOptions: {
    members: ReportMemberInput[];
    departments: ReportDepartmentInput[];
    projects: ReportProjectInput[];
    clients: ReportClientInput[];
  };
}) {
  const router = useRouter();
  const toast = useToast();
  const [activeTab, setActiveTab] = React.useState<ViewTabId>("employee_performance");
  const [exportType, setExportType] = React.useState<ReportType>("employee_performance");
  const [tablePage, setTablePage] = React.useState(0);

  function switchTab(tab: ViewTabId) {
    setActiveTab(tab);
    setTablePage(0);
  }

  function paginateRows<T>(rows: T[]): {
    slice: T[];
    pageCount: number;
    safePage: number;
  } {
    const pageCount = Math.max(1, Math.ceil(rows.length / REPORTS_PAGE_SIZE));
    const safePage = Math.min(tablePage, pageCount - 1);
    const start = safePage * REPORTS_PAGE_SIZE;
    return {
      slice: rows.slice(start, start + REPORTS_PAGE_SIZE),
      pageCount,
      safePage,
    };
  }

  function buildQueryString(nextFilters: ReportFilters): string {
    const params = new URLSearchParams();
    if (nextFilters.dateFrom) params.set("dateFrom", nextFilters.dateFrom);
    if (nextFilters.dateTo) params.set("dateTo", nextFilters.dateTo);
    if (nextFilters.employeeUserId)
      params.set("employeeUserId", nextFilters.employeeUserId);
    if (nextFilters.departmentId)
      params.set("departmentId", nextFilters.departmentId);
    if (nextFilters.projectId) params.set("projectId", nextFilters.projectId);
    if (nextFilters.clientId) params.set("clientId", nextFilters.clientId);
    if (nextFilters.priority) params.set("priority", nextFilters.priority);
    if (nextFilters.status) params.set("status", nextFilters.status);
    return params.toString();
  }

  function applyFilterPatch(patch: Partial<ReportFilters>) {
    const next: ReportFilters = { ...filters, ...patch };
    const qs = buildQueryString(next);
    router.push(qs ? `/admin/reports?${qs}` : "/admin/reports");
  }

  function buildExportHref(format: "excel" | "pdf" | "csv"): string {
    const params = new URLSearchParams(buildQueryString(filters));
    params.set("format", format);
    params.set("reportType", exportType);
    return `/api/admin/reports/export?${params.toString()}`;
  }

  const maxTrendValue = React.useMemo(() => {
    let max = 1;
    for (const t of data.completionTrends) {
      if (t.allocated > max) max = t.allocated;
    }
    return max;
  }, [data.completionTrends]);

  const { summary } = data;
  const tz = data.timezone;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description={`Real-time operational analytics, employee delivery metrics, and printable Excel/PDF exports for ${data.companyName}.`}
        breadcrumbs={[
          { label: "Insights", href: "/admin" },
          { label: "Reports & Analytics" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={exportType}
              onChange={(e) => setExportType(e.target.value as ReportType)}
              className="h-9 w-56 sm:w-60"
              aria-label="Select report type to export"
            >
              {REPORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            <a
              href={buildExportHref("csv")}
              onClick={() => toast.info("Generating CSV export...")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
            >
              <FileSpreadsheet className="size-3.5" />
              Export CSV
            </a>
            <a
              href={buildExportHref("excel")}
              onClick={() => toast.info("Generating Excel export...")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
            >
              <FileSpreadsheet className="size-3.5" />
              Export Excel
            </a>
            <a
              href={buildExportHref("pdf")}
              onClick={() => toast.info("Generating PDF report...")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              <FileText className="size-3.5" />
              Export PDF
            </a>
          </div>
        }
      />

      {/* Filters */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle>Report Filters</CardTitle>
            <CardDescription>
              Filters apply identically to KPI cards, trends, tables, and Excel/PDF
              exports.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => router.push("/admin/reports")}
          >
            <FilterX className="size-3.5" />
            Reset Filters
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="f-from">Deadline From</Label>
              <Input
                id="f-from"
                type="date"
                value={filters.dateFrom ?? ""}
                onChange={(e) =>
                  applyFilterPatch({ dateFrom: e.target.value || undefined })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-to">Deadline To</Label>
              <Input
                id="f-to"
                type="date"
                value={filters.dateTo ?? ""}
                onChange={(e) =>
                  applyFilterPatch({ dateTo: e.target.value || undefined })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-emp">Employee</Label>
              <Select
                id="f-emp"
                value={filters.employeeUserId ?? ""}
                onChange={(e) =>
                  applyFilterPatch({
                    employeeUserId: e.target.value || undefined,
                  })
                }
              >
                <option value="">All Employees</option>
                {filterOptions.members
                  .filter((m) => m.user_id)
                  .map((m) => (
                    <option key={m.id} value={m.user_id!}>
                      {m.full_name} ({m.employee_code})
                    </option>
                  ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-dept">Department</Label>
              <Select
                id="f-dept"
                value={filters.departmentId ?? ""}
                onChange={(e) =>
                  applyFilterPatch({
                    departmentId: e.target.value || undefined,
                  })
                }
              >
                <option value="">All Departments</option>
                {filterOptions.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-proj">Project</Label>
              <Select
                id="f-proj"
                value={filters.projectId ?? ""}
                onChange={(e) =>
                  applyFilterPatch({ projectId: e.target.value || undefined })
                }
              >
                <option value="">All Projects</option>
                {filterOptions.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-cli">Client</Label>
              <Select
                id="f-cli"
                value={filters.clientId ?? ""}
                onChange={(e) =>
                  applyFilterPatch({ clientId: e.target.value || undefined })
                }
              >
                <option value="">All Clients</option>
                {filterOptions.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-prio">Priority</Label>
              <Select
                id="f-prio"
                value={filters.priority ?? ""}
                onChange={(e) =>
                  applyFilterPatch({
                    priority: (e.target.value as TaskPriority) || undefined,
                  })
                }
              >
                <option value="">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-status">Task Status</Label>
              <Select
                id="f-status"
                value={filters.status ?? ""}
                onChange={(e) =>
                  applyFilterPatch({
                    status: (e.target.value as TaskStatus) || undefined,
                  })
                }
              >
                <option value="">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="submitted">Pending Review</option>
                <option value="changes_requested">Changes Requested</option>
                <option value="approved">Approved</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPI Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Tasks"
          value={summary.totalTasks}
          hint={`${summary.cancelledTasks} cancelled`}
          icon={<ListTodo className="size-4" />}
        />
        <StatCard
          label="Completed Tasks"
          value={summary.completedTasks}
          tone="success"
          icon={<CheckCircle2 className="size-4" />}
        />
        <StatCard
          label="Pending Tasks"
          value={summary.pendingTasks}
          hint="Assigned / Changes req."
          icon={<Clock className="size-4" />}
        />
        <StatCard
          label="In-Progress Tasks"
          value={summary.inProgressTasks}
          icon={<PlayCircle className="size-4" />}
        />
        <StatCard
          label="Awaiting Approval"
          value={summary.awaitingApprovalTasks}
          tone={summary.awaitingApprovalTasks > 0 ? "warning" : "default"}
          icon={<ClipboardCheck className="size-4" />}
        />
        <StatCard
          label="Overdue Tasks"
          value={summary.overdueTasks}
          tone={summary.overdueTasks > 0 ? "danger" : "default"}
          icon={<AlertTriangle className="size-4" />}
        />
        <StatCard
          label="Completion Rate"
          value={`${summary.completionPercentage}%`}
          hint="Approved / Non-cancelled"
          tone="success"
          icon={<Percent className="size-4" />}
        />
        <StatCard
          label="Rejected Submissions"
          value={summary.rejectedSubmissions}
          hint={`of ${summary.totalSubmissions} total`}
          tone={summary.rejectedSubmissions > 0 ? "danger" : "default"}
          icon={<XCircle className="size-4" />}
        />
      </div>

      {/* Completion Trends */}
      <Card>
        <CardHeader>
          <CardTitle>Task Completion Trends (by Deadline Date)</CardTitle>
          <CardDescription>
            Allocated vs approved vs overdue tasks grouped by date in{" "}
            {data.timezone}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.completionTrends.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No task data matches the selected filters.
            </p>
          ) : (
            <div className="space-y-3">
              {data.completionTrends.slice(-14).map((pt) => {
                const allocW = Math.round((pt.allocated / maxTrendValue) * 100);
                const compW = Math.round((pt.completed / maxTrendValue) * 100);
                return (
                  <div key={pt.dateKey} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-medium">{pt.dateKey}</span>
                      <span className="text-muted-foreground">
                        {pt.completed} completed / {pt.allocated} allocated
                        {pt.overdue > 0 ? (
                          <span className="ml-2 text-rose-600 dark:text-rose-400">
                            ({pt.overdue} overdue)
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <div className="relative h-2.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-slate-300 dark:bg-slate-700"
                        style={{ width: `${allocW}%` }}
                      />
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-emerald-600 dark:bg-emerald-500"
                        style={{ width: `${compW}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Detailed Report Tabs */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {VIEW_TABS.map((tab) => (
            <Button
              key={tab.id}
              type="button"
              size="sm"
              variant={activeTab === tab.id ? "default" : "outline"}
              onClick={() => switchTab(tab.id)}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        {activeTab === "employee_performance" ? (
          <Card>
            <CardHeader>
              <CardTitle>
                Employee Performance ({data.employeePerformance.length})
              </CardTitle>
              <CardDescription>
                Task delivery, overdue count, and rejected submission count per
                employee.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Emp ID</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Completed</TableHead>
                    <TableHead className="text-right">Pending</TableHead>
                    <TableHead className="text-right">In Progress</TableHead>
                    <TableHead className="text-right">Awaiting</TableHead>
                    <TableHead className="text-right">Overdue</TableHead>
                    <TableHead className="text-right">Rejected Subs</TableHead>
                    <TableHead className="text-right">Completion %</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.employeePerformance.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={11}
                        className="h-20 text-center text-xs text-muted-foreground"
                      >
                        No employee records match the selected filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginateRows(data.employeePerformance).slice.map((emp) => (
                      <TableRow key={emp.userId}>
                        <TableCell className="font-mono text-xs">
                          {emp.employeeCode}
                        </TableCell>
                        <TableCell className="font-medium">
                          {emp.fullName}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {emp.departmentName}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {emp.totalTasks}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                          {emp.completedTasks}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {emp.pendingTasks}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {emp.inProgressTasks}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {emp.awaitingApprovalTasks}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-rose-600 dark:text-rose-400">
                          {emp.overdueTasks}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {emp.rejectedSubmissions}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {emp.completionRate}%
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : null}

        {activeTab === "project_progress" ? (
          <Card>
            <CardHeader>
              <CardTitle>
                Project Progress ({data.projectProgress.length})
              </CardTitle>
              <CardDescription>
                Completion progress and overdue counts across projects.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Project</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Completed</TableHead>
                    <TableHead className="text-right">Overdue</TableHead>
                    <TableHead className="text-right">Completion %</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.projectProgress.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="h-20 text-center text-xs text-muted-foreground"
                      >
                        No project records match the selected filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginateRows(data.projectProgress).slice.map((p) => (
                      <TableRow key={p.projectId}>
                        <TableCell className="font-medium">
                          {p.projectName}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {p.clientName}
                        </TableCell>
                        <TableCell>
                          <ProjectStatusBadge
                            status={p.status as ProjectStatus}
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateOnly(p.deadline, tz)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {p.totalTasks}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                          {p.completedTasks}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-rose-600 dark:text-rose-400">
                          {p.overdueTasks}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {p.completionRate}%
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : null}

        {activeTab === "task_allocation" ? (
          <Card>
            <CardHeader>
              <CardTitle>Task Allocations ({data.taskRows.length})</CardTitle>
              <CardDescription>
                Showing up to 100 matching tasks (export Excel/PDF for full
                datasets).
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Task</TableHead>
                    <TableHead>Assignee</TableHead>
                    <TableHead>Project</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Deadline</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.taskRows.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="h-20 text-center text-xs text-muted-foreground"
                      >
                        No tasks match the selected filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginateRows(data.taskRows).slice.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-medium">
                          <Link
                            href={`/admin/tasks/${t.id}`}
                            className="hover:underline"
                          >
                            {t.title}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {t.assigneeName} ({t.employeeCode})
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {t.projectName}
                        </TableCell>
                        <TableCell>
                          <TaskPriorityBadge priority={t.priority} />
                        </TableCell>
                        <TableCell>
                          <TaskStatusBadge
                            status={t.status}
                            isOverdue={t.isOverdue}
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTime(t.deadline, tz)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : null}

        {activeTab === "overdue_tasks" ? (
          <Card>
            <CardHeader>
              <CardTitle>
                Overdue Tasks ({data.overdueTaskRows.length})
              </CardTitle>
              <CardDescription>
                Non-approved, non-cancelled tasks past their deadline.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Task</TableHead>
                    <TableHead>Assignee</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Project</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead className="text-right">Days Overdue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.overdueTaskRows.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={8}
                        className="h-20 text-center text-xs text-muted-foreground"
                      >
                        No overdue tasks match the selected filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginateRows(data.overdueTaskRows).slice.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-medium">
                          <Link
                            href={`/admin/tasks/${t.id}`}
                            className="hover:underline"
                          >
                            {t.title}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {t.assigneeName} ({t.employeeCode})
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {t.departmentName}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {t.projectName}
                        </TableCell>
                        <TableCell>
                          <TaskPriorityBadge priority={t.priority} />
                        </TableCell>
                        <TableCell>
                          <TaskStatusBadge status={t.status} isOverdue />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTime(t.deadline, tz)}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                          {t.daysOverdue}d
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : null}

        {activeTab === "submission_approval" ? (
          <Card>
            <CardHeader>
              <CardTitle>
                Submissions &amp; Approvals ({data.submissionRows.length})
              </CardTitle>
              <CardDescription>
                Submission versions, Google Drive URLs, and review outcomes.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Task</TableHead>
                    <TableHead>Ver</TableHead>
                    <TableHead>Submitted By</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Reviewed</TableHead>
                    <TableHead>Link</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.submissionRows.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="h-20 text-center text-xs text-muted-foreground"
                      >
                        No submissions match the selected filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginateRows(data.submissionRows).slice.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-medium">
                          <Link
                            href={`/admin/tasks/${s.taskId}`}
                            className="hover:underline"
                          >
                            {s.taskTitle}
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          v{s.version}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {s.employeeName} ({s.employeeCode})
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={
                              s.reviewStatus === "approved"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : s.reviewStatus === "rejected"
                                  ? "border-rose-200 bg-rose-50 text-rose-700"
                                  : "border-amber-200 bg-amber-50 text-amber-700"
                            }
                          >
                            {s.reviewStatus}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTime(s.submittedAt, tz)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateTime(s.reviewedAt, tz)}
                        </TableCell>
                        <TableCell>
                          <a
                            href={s.driveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline dark:text-blue-400"
                          >
                            <ExternalLink className="size-3" />
                            Drive
                          </a>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : null}

        {(() => {
          const totalForTab =
            activeTab === "employee_performance"
              ? data.employeePerformance.length
              : activeTab === "project_progress"
                ? data.projectProgress.length
                : activeTab === "task_allocation"
                  ? data.taskRows.length
                  : activeTab === "overdue_tasks"
                    ? data.overdueTaskRows.length
                    : data.submissionRows.length;
          const pageCount = Math.max(1, Math.ceil(totalForTab / REPORTS_PAGE_SIZE));
          const safePage = Math.min(tablePage, pageCount - 1);
          if (totalForTab <= REPORTS_PAGE_SIZE) return null;
          return (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Showing {safePage * REPORTS_PAGE_SIZE + 1}–
                {Math.min((safePage + 1) * REPORTS_PAGE_SIZE, totalForTab)} of{" "}
                {totalForTab} records
              </span>
              <div className="flex items-center gap-2">
                <span>
                  Page {safePage + 1} of {pageCount}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={safePage === 0}
                  onClick={() => setTablePage((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft className="size-3.5" />
                  Prev
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={safePage >= pageCount - 1}
                  onClick={() =>
                    setTablePage((p) => Math.min(pageCount - 1, p + 1))
                  }
                >
                  Next
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
