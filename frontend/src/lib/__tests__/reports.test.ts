import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  computeReportDataset,
  type RawReportDataset,
} from "@/lib/reports/analytics";
import { buildReportExcelBuffer } from "@/lib/reports/excel-export";
import { buildReportPdfBuffer } from "@/lib/reports/pdf-export";
import {
  loadCompanyReportData,
  type ReportSupabaseLike,
} from "@/features/reports/service";

const NOW = new Date("2026-12-15T12:00:00Z");
const COMPANY_A = "11111111-1111-4111-8111-111111111111";
const COMPANY_B = "22222222-2222-4222-8222-222222222222";
const ADMIN_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const WORKER_1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const WORKER_2 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const DEPT_OPS = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const DEPT_FIN = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const CLIENT_1 = "12121212-1212-4121-8121-121212121212";
const PROJ_1 = "13131313-1313-4131-8131-131313131313";
const PROJ_2 = "14141414-1414-4141-8141-141414141414";

const sampleRaw: RawReportDataset = {
  companyName: "Acme Operations",
  timezone: "UTC",
  departments: [
    { id: DEPT_OPS, name: "Operations" },
    { id: DEPT_FIN, name: "Finance" },
  ],
  clients: [{ id: CLIENT_1, name: "Northwind Retail" }],
  projects: [
    {
      id: PROJ_1,
      name: "Q4 Operations",
      client_id: CLIENT_1,
      status: "active",
      deadline: "2026-12-31T23:59:59Z",
    },
    {
      id: PROJ_2,
      name: "Internal Finance",
      client_id: null,
      status: "active",
      deadline: null,
    },
  ],
  members: [
    {
      id: "m1",
      user_id: WORKER_1,
      full_name: "Priya Worker",
      employee_code: "EMP-0002",
      role: "worker",
      department_id: DEPT_OPS,
      designation: "Analyst",
      status: "active",
    },
    {
      id: "m2",
      user_id: WORKER_2,
      full_name: "Arjun Finance",
      employee_code: "EMP-0003",
      role: "worker",
      department_id: DEPT_FIN,
      designation: "Accountant",
      status: "active",
    },
  ],
  tasks: [
    // Approved task (past deadline, NOT overdue because approved)
    {
      id: "t1",
      project_id: PROJ_1,
      assigned_to: WORKER_1,
      title: "Completed Audit",
      priority: "high",
      status: "approved",
      deadline: "2026-12-10T12:00:00Z",
      submitted_at: "2026-12-09T10:00:00Z",
      approved_at: "2026-12-09T15:00:00Z",
      created_at: "2026-12-01T09:00:00Z",
    },
    // In-progress task (overdue by ~2 days)
    {
      id: "t2",
      project_id: PROJ_1,
      assigned_to: WORKER_1,
      title: "Overdue Reconciliation",
      priority: "urgent",
      status: "in_progress",
      deadline: "2026-12-13T12:00:00Z",
      submitted_at: null,
      approved_at: null,
      created_at: "2026-12-05T09:00:00Z",
    },
    // Submitted task awaiting approval (future deadline)
    {
      id: "t3",
      project_id: PROJ_2,
      assigned_to: WORKER_2,
      title: "Monthly Tax Summary",
      priority: "medium",
      status: "submitted",
      deadline: "2026-12-20T12:00:00Z",
      submitted_at: "2026-12-15T08:00:00Z",
      approved_at: null,
      created_at: "2026-12-08T09:00:00Z",
    },
    // Assigned (pending) future task
    {
      id: "t4",
      project_id: PROJ_2,
      assigned_to: WORKER_2,
      title: "Ledger Check",
      priority: "low",
      status: "assigned",
      deadline: "2026-12-22T12:00:00Z",
      submitted_at: null,
      approved_at: null,
      created_at: "2026-12-10T09:00:00Z",
    },
    // Cancelled task (excluded from completion denominator, not overdue)
    {
      id: "t5",
      project_id: PROJ_1,
      assigned_to: WORKER_1,
      title: "Cancelled Task",
      priority: "low",
      status: "cancelled",
      deadline: "2026-12-05T12:00:00Z",
      submitted_at: null,
      approved_at: null,
      created_at: "2026-12-01T09:00:00Z",
    },
  ],
  // Multiple submissions for t1 should NOT double-count t1
  submissions: [
    {
      id: "s1",
      task_id: "t1",
      submitted_by: WORKER_1,
      version: 1,
      drive_url: "https://drive.google.com/file/d/1/view",
      review_status: "rejected",
      submitted_at: "2026-12-08T10:00:00Z",
      reviewed_at: "2026-12-08T12:00:00Z",
      review_feedback: "Missing sheet 2",
    },
    {
      id: "s2",
      task_id: "t1",
      submitted_by: WORKER_1,
      version: 2,
      drive_url: "https://drive.google.com/file/d/2/view",
      review_status: "approved",
      submitted_at: "2026-12-09T10:00:00Z",
      reviewed_at: "2026-12-09T15:00:00Z",
      review_feedback: "Approved",
    },
    {
      id: "s3",
      task_id: "t3",
      submitted_by: WORKER_2,
      version: 1,
      drive_url: "https://drive.google.com/file/d/3/view",
      review_status: "pending",
      submitted_at: "2026-12-15T08:00:00Z",
      reviewed_at: null,
      review_feedback: null,
    },
  ],
};

describe("Reports KPI calculations & double-counting prevention", () => {
  it("computes accurate task & submission KPIs without double counting", () => {
    const res = computeReportDataset(sampleRaw, {}, NOW);

    expect(res.summary.totalTasks).toBe(5);
    expect(res.summary.completedTasks).toBe(1);
    expect(res.summary.pendingTasks).toBe(1); // t4 (assigned)
    expect(res.summary.inProgressTasks).toBe(1); // t2
    expect(res.summary.awaitingApprovalTasks).toBe(1); // t3
    expect(res.summary.cancelledTasks).toBe(1); // t5
    expect(res.summary.overdueTasks).toBe(1); // only t2
    // Completion % = 1 / (5 - 1 cancelled) = 25%
    expect(res.summary.completionPercentage).toBe(25);
    expect(res.summary.totalSubmissions).toBe(3);
    expect(res.summary.rejectedSubmissions).toBe(1);

    // Overdue calculation check
    expect(res.overdueTaskRows).toHaveLength(1);
    expect(res.overdueTaskRows[0].id).toBe("t2");
    expect(res.overdueTaskRows[0].daysOverdue).toBe(2);
  });

  it("handles empty datasets cleanly with 0% completion rate", () => {
    const res = computeReportDataset(
      {
        ...sampleRaw,
        tasks: [],
        submissions: [],
      },
      {},
      NOW
    );

    expect(res.summary.totalTasks).toBe(0);
    expect(res.summary.completionPercentage).toBe(0);
    expect(res.overdueTaskRows).toHaveLength(0);
    expect(res.completionTrends).toHaveLength(0);
  });
});

describe("Report filters consistency", () => {
  it("filters by date range accurately", () => {
    const res = computeReportDataset(
      sampleRaw,
      { dateFrom: "2026-12-13", dateTo: "2026-12-20" },
      NOW
    );

    expect(res.taskRows.map((t) => t.id)).toEqual(["t2", "t3"]);
    expect(res.summary.totalTasks).toBe(2);
    expect(res.summary.overdueTasks).toBe(1);
    expect(res.summary.awaitingApprovalTasks).toBe(1);
    expect(res.submissionRows.map((s) => s.id)).toEqual(["s3"]);
  });

  it("filters by employee, department, project, client, and priority", () => {
    const byEmp = computeReportDataset(
      sampleRaw,
      { employeeUserId: WORKER_1 },
      NOW
    );
    expect(byEmp.summary.totalTasks).toBe(3);
    expect(byEmp.summary.completedTasks).toBe(1);
    // Worker 1 has 1 approved out of 2 non-cancelled = 50%
    expect(byEmp.summary.completionPercentage).toBe(50);

    const byDept = computeReportDataset(
      sampleRaw,
      { departmentId: DEPT_FIN },
      NOW
    );
    expect(byDept.summary.totalTasks).toBe(2);
    expect(byDept.employeePerformance).toHaveLength(1);
    expect(byDept.employeePerformance[0].employeeCode).toBe("EMP-0003");

    const byClient = computeReportDataset(
      sampleRaw,
      { clientId: CLIENT_1 },
      NOW
    );
    expect(byClient.summary.totalTasks).toBe(3);

    const byProjAndPrio = computeReportDataset(
      sampleRaw,
      { projectId: PROJ_1, priority: "urgent" },
      NOW
    );
    expect(byProjAndPrio.summary.totalTasks).toBe(1);
    expect(byProjAndPrio.taskRows[0].id).toBe("t2");
  });
});

describe("Excel and PDF report export generation", () => {
  it("builds valid multi-sheet Excel workbooks with summary, detail, and totals", async () => {
    const computed = computeReportDataset(sampleRaw, {}, NOW);
    const bytes = await buildReportExcelBuffer(computed, "employee_performance");

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(
      Buffer.from(bytes) as unknown as Parameters<typeof wb.xlsx.load>[0]
    );

    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Summary",
      "Employee Performance Report",
      "Completion Trends",
    ]);

    const summarySheet = wb.getWorksheet("Summary")!;
    expect(summarySheet.getCell("B2").value).toBe("Acme Operations");
    expect(summarySheet.getCell("B15").value).toBe("25%");

    const detailSheet = wb.getWorksheet("Employee Performance Report")!;
    expect(detailSheet.getCell("A1").value).toBe("Employee ID");
    // 1 header + 2 employees + 1 totals row = 4 rows
    expect(detailSheet.rowCount).toBe(4);
    expect(detailSheet.getCell("A4").value).toBe("TOTAL");
  });

  it("builds readable multi-table PDF reports for populated and empty datasets", () => {
    const computed = computeReportDataset(sampleRaw, {}, NOW);
    const pdfBytes = buildReportPdfBuffer(computed, "overdue_tasks");
    const header = new TextDecoder().decode(pdfBytes.slice(0, 8));
    expect(header.startsWith("%PDF-")).toBe(true);
    expect(pdfBytes.byteLength).toBeGreaterThan(1000);

    const emptyComputed = computeReportDataset(
      { ...sampleRaw, tasks: [], submissions: [] },
      { priority: "urgent" },
      NOW
    );
    const emptyPdfBytes = buildReportPdfBuffer(emptyComputed, "task_allocation");
    expect(new TextDecoder().decode(emptyPdfBytes.slice(0, 8)).startsWith("%PDF-")).toBe(
      true
    );
  });
});

describe("Report authorization & cross-company isolation", () => {
  function createFakeReportDb(): {
    supabase: ReportSupabaseLike;
    selectedColumns: Record<string, string>;
  } {
    const selectedColumns: Record<string, string> = {};
    const members = [
      {
        company_id: COMPANY_A,
        id: "m1",
        user_id: WORKER_1,
        full_name: "Priya Worker",
        employee_code: "EMP-0002",
        role: "worker",
        department_id: DEPT_OPS,
        designation: "Analyst",
        status: "active",
      },
      {
        company_id: COMPANY_B,
        id: "m-b",
        user_id: "99999999-9999-4999-8999-999999999999",
        full_name: "Company B Secret Worker",
        employee_code: "EMP-9999",
        role: "worker",
        department_id: null,
        designation: "Secret",
        status: "active",
      },
    ];
    const tasks = [
      {
        company_id: COMPANY_A,
        ...sampleRaw.tasks[0],
      },
      {
        company_id: COMPANY_B,
        id: "task-company-b",
        project_id: null,
        assigned_to: "99999999-9999-4999-8999-999999999999",
        title: "Company B Confidential Task",
        priority: "urgent",
        status: "assigned",
        deadline: "2026-12-20T12:00:00Z",
        submitted_at: null,
        approved_at: null,
        created_at: "2026-12-01T00:00:00Z",
      },
    ];

    const supabase: ReportSupabaseLike = {
      from(table: string) {
        const filters: Record<string, unknown> = {};
        const builder: Record<string, unknown> = {
          select(cols: string) {
            selectedColumns[table] = cols;
            return builder;
          },
          eq(col: string, val: unknown) {
            filters[col] = val;
            return builder;
          },
          order() {
            return builder;
          },
          limit() {
            return builder;
          },
          then(onfulfilled?: (val: { data: unknown[]; error: null }) => unknown) {
            const cid = filters.company_id;
            let data: unknown[] = [];
            if (table === "company_members") {
              data = members.filter((r) => r.company_id === cid);
            } else if (table === "tasks") {
              data = tasks.filter((r) => r.company_id === cid);
            } else if (table === "departments") {
              data = cid === COMPANY_A ? sampleRaw.departments : [];
            } else if (table === "projects") {
              data = cid === COMPANY_A ? sampleRaw.projects : [];
            } else if (table === "clients") {
              data = cid === COMPANY_A ? sampleRaw.clients : [];
            } else if (table === "task_submissions") {
              data = cid === COMPANY_A ? sampleRaw.submissions : [];
            }
            return Promise.resolve(
              onfulfilled ? onfulfilled({ data, error: null }) : { data, error: null }
            );
          },
        };
        return builder;
      },
    };

    return { supabase, selectedColumns };
  }

  it("blocks unauthorized workers and suspended accounts with 403", async () => {
    const { supabase } = createFakeReportDb();

    const workerRes = await loadCompanyReportData(
      supabase,
      {
        userId: WORKER_1,
        companyId: COMPANY_A,
        companyName: "Acme Operations",
        timezone: "UTC",
        role: "worker",
        status: "active",
      },
      {},
      NOW
    );
    expect(workerRes.ok).toBe(false);
    expect(workerRes.statusCode).toBe(403);

    const suspendedAdminRes = await loadCompanyReportData(
      supabase,
      {
        userId: ADMIN_A,
        companyId: COMPANY_A,
        companyName: "Acme Operations",
        timezone: "UTC",
        role: "admin",
        status: "suspended",
      },
      {},
      NOW
    );
    expect(suspendedAdminRes.ok).toBe(false);
    expect(suspendedAdminRes.statusCode).toBe(403);
  });

  it("enforces company isolation and omits private employee columns", async () => {
    const { supabase, selectedColumns } = createFakeReportDb();

    const res = await loadCompanyReportData(
      supabase,
      {
        userId: ADMIN_A,
        companyId: COMPANY_A,
        companyName: "Acme Operations",
        timezone: "UTC",
        role: "admin",
        status: "active",
      },
      {},
      NOW
    );

    expect(res.ok).toBe(true);
    expect(res.data?.taskRows).toHaveLength(1);
    expect(res.data?.taskRows[0].title).toBe("Completed Audit");
    expect(
      res.data?.employeePerformance.some((e) => e.employeeCode === "EMP-9999")
    ).toBe(false);
    expect(selectedColumns.company_members).not.toContain("internal_remarks");
    expect(selectedColumns.company_members).not.toContain("phone");
  });
});
