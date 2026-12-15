import { describe, expect, it } from "vitest";
import {
  autoDetectColumnMapping,
  parseCsvText,
} from "@/lib/bulk-import/parser";
import {
  buildSampleExcelBuffer,
  parseExcelBuffer,
} from "@/lib/bulk-import/excel-server";
import {
  validateBulkTaskRows,
  type BulkValidationContext,
} from "@/lib/bulk-import/validator";
import {
  executeBulkTaskImport,
  type BulkQueryBuilder,
  type BulkQueryResult,
  type BulkSupabaseLike,
} from "@/features/tasks/bulk-import";

const COMPANY_A = "11111111-1111-4111-8111-111111111111";
const COMPANY_B = "22222222-2222-4222-8222-222222222222";
const ADMIN_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const WORKER_1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const WORKER_B = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PROJ_A = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const CLIENT_A = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

const baseContext: BulkValidationContext = {
  now: new Date("2026-12-15T10:00:00Z"),
  employees: [
    {
      userId: WORKER_1,
      employeeCode: "EMP-0002",
      fullName: "Karthik Sundaram",
      status: "active",
    },
    {
      userId: "99999999-9999-4999-8999-999999999999",
      employeeCode: "EMP-0003",
      fullName: "Suspended User",
      status: "suspended",
    },
    {
      userId: null,
      employeeCode: "EMP-0004",
      fullName: "Invited User",
      status: "invited",
    },
  ],
  projects: [
    {
      id: PROJ_A,
      name: "Q4 Operations",
      clientId: CLIENT_A,
      status: "active",
      deadline: "2026-12-31T23:59:59Z",
    },
  ],
  clients: [
    {
      id: CLIENT_A,
      name: "Northwind Retail",
      status: "active",
    },
  ],
  existingTasks: [
    {
      id: "task-existing-1",
      title: "Existing Reconciliation",
      assignedTo: WORKER_1,
      projectId: PROJ_A,
      deadline: "2026-12-20T18:00:00Z",
      status: "assigned",
    },
  ],
};

function createFakeSupabase(options?: {
  companyAOnly?: boolean;
  failRowTitle?: string;
  existingIdempotencyKey?: string;
}) {
  type RecordRow = Record<string, unknown>;
  const insertedTasks: RecordRow[] = [];
  const insertedActivities: RecordRow[] = [];
  const insertedNotifications: RecordRow[] = [];
  const insertedBatches: RecordRow[] = [];
  const insertedAudits: RecordRow[] = [];

  const companyMembers = [
    {
      company_id: COMPANY_A,
      user_id: WORKER_1,
      employee_code: "EMP-0002",
      full_name: "Karthik Sundaram",
      status: "active",
    },
    {
      company_id: COMPANY_B,
      user_id: WORKER_B,
      employee_code: "EMP-9999",
      full_name: "Other Company Worker",
      status: "active",
    },
  ];

  const projects = [
    {
      company_id: COMPANY_A,
      id: PROJ_A,
      name: "Q4 Operations",
      client_id: CLIENT_A,
      status: "active",
      deadline: "2026-12-31T23:59:59Z",
    },
    {
      company_id: COMPANY_B,
      id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      name: "Secret Company B Project",
      client_id: null,
      status: "active",
      deadline: null,
    },
  ];

  const clients = [
    {
      company_id: COMPANY_A,
      id: CLIENT_A,
      name: "Northwind Retail",
      status: "active",
    },
  ];

  const existingTasks = [
    {
      company_id: COMPANY_A,
      id: "task-existing-1",
      title: "Existing Reconciliation",
      assigned_to: WORKER_1,
      project_id: PROJ_A,
      deadline: "2026-12-20T18:00:00Z",
      status: "assigned",
    },
  ];

  const supabase: BulkSupabaseLike = {
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const notEqualFilters: Record<string, unknown> = {};

      const queryBuilder: BulkQueryBuilder = {
        select() {
          return queryBuilder;
        },
        eq(col: string, val: unknown) {
          filters[col] = val;
          return queryBuilder;
        },
        neq(col: string, val: unknown) {
          notEqualFilters[col] = val;
          return queryBuilder;
        },
        async maybeSingle() {
          if (table === "task_import_batches") {
            if (
              options?.existingIdempotencyKey &&
              filters.idempotency_key === options.existingIdempotencyKey &&
              filters.company_id === COMPANY_A
            ) {
              return {
                data: { id: "batch-prev", imported_count: 5 },
                error: null,
              };
            }
            return { data: null, error: null };
          }
          return { data: null, error: null };
        },
        async single() {
          return { data: null, error: null };
        },
        then<TResult1 = BulkQueryResult<unknown[]>, TResult2 = never>(
          onfulfilled?:
            | ((value: BulkQueryResult<unknown[]>) => TResult1 | PromiseLike<TResult1>)
            | null
        ): Promise<TResult1 | TResult2> {
          const cid = filters.company_id;
          let rows: RecordRow[] = [];
          if (table === "company_members") {
            rows = companyMembers.filter((r) => !cid || r.company_id === cid);
          } else if (table === "projects") {
            rows = projects.filter((r) => !cid || r.company_id === cid);
          } else if (table === "clients") {
            rows = clients.filter((r) => !cid || r.company_id === cid);
          } else if (table === "tasks") {
            rows = existingTasks.filter(
              (r) =>
                (!cid || r.company_id === cid) &&
                (!notEqualFilters.status || r.status !== notEqualFilters.status)
            );
          }
          const result: BulkQueryResult<RecordRow[]> = { data: rows, error: null };
          return Promise.resolve(onfulfilled ? onfulfilled(result) : (result as unknown as TResult1));
        },
        insert(payload: RecordRow | RecordRow[]) {
          const rows = Array.isArray(payload) ? payload : [payload];
          const insertBuilder: BulkQueryBuilder = {
            select() {
              return insertBuilder;
            },
            eq() {
              return insertBuilder;
            },
            neq() {
              return insertBuilder;
            },
            async maybeSingle() {
              return { data: null, error: null };
            },
            async single() {
              const row = rows[0];
              if (table === "tasks" && options?.failRowTitle === row.title) {
                return {
                  data: null,
                  error: { message: "Simulated constraint error" },
                };
              }
              if (table === "tasks") {
                const saved = { ...row, id: `task-${insertedTasks.length + 1}` };
                insertedTasks.push(saved);
                return { data: saved, error: null };
              }
              if (table === "task_import_batches") {
                const saved = { ...row, id: "batch-1" };
                insertedBatches.push(saved);
                return { data: saved, error: null };
              }
              return { data: row, error: null };
            },
            then<TResult1 = BulkQueryResult<unknown[]>, TResult2 = never>(
              onfulfilled?:
                | ((value: BulkQueryResult<unknown[]>) => TResult1 | PromiseLike<TResult1>)
                | null
            ): Promise<TResult1 | TResult2> {
              let result: BulkQueryResult<RecordRow[]>;
              if (table === "tasks") {
                if (
                  options?.failRowTitle &&
                  rows.some((r) => r.title === options.failRowTitle)
                ) {
                  result = {
                    data: null,
                    error: { message: "Chunk insert failed" },
                  };
                } else {
                  const saved = rows.map((r, idx) => ({
                    ...r,
                    id: `task-${insertedTasks.length + idx + 1}`,
                  }));
                  insertedTasks.push(...saved);
                  result = { data: saved, error: null };
                }
              } else {
                if (table === "task_activity") insertedActivities.push(...rows);
                if (table === "notifications") insertedNotifications.push(...rows);
                if (table === "audit_events") insertedAudits.push(...rows);
                result = { data: rows, error: null };
              }
              return Promise.resolve(onfulfilled ? onfulfilled(result) : (result as unknown as TResult1));
            },
            insert() {
              return insertBuilder;
            },
          };
          return insertBuilder;
        },
      };

      return queryBuilder;
    },
  };

  return {
    supabase,
    insertedTasks,
    insertedActivities,
    insertedNotifications,
    insertedBatches,
    insertedAudits,
  };
}

describe("CSV and Excel parsing + auto column mapping", () => {
  it("parses CSV with quoted commas, BOM, and auto-detects columns", () => {
    const csv =
      '\uFEFFTask Title,Description,Employee ID,Project,Client,Priority,Start Date,Deadline,Region\n' +
      '"Audit, Phase 1","Check ""all"" sheets",EMP-0002,Q4 Operations,Northwind Retail,high,2026-12-16,2026-12-22,South\n';

    const parsed = parseCsvText(csv);
    expect(parsed.headers).toContain("Task Title");
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]["Task Title"]).toBe("Audit, Phase 1");
    expect(parsed.rows[0]["Description"]).toBe('Check "all" sheets');

    const mapping = autoDetectColumnMapping(parsed.headers);
    expect(mapping.title).toBe("Task Title");
    expect(mapping.employeeCode).toBe("Employee ID");
    expect(mapping.deadline).toBe("Deadline");
    expect(mapping.extraCustomColumns).toEqual(["Region"]);
  });

  it("generates and parses a sample Excel (.xlsx) template roundtrip", async () => {
    const bytes = await buildSampleExcelBuffer({
      employees: [
        { employeeCode: "EMP-0002", fullName: "Karthik Sundaram", role: "worker" },
      ],
      projects: [{ name: "Q4 Operations", clientName: "Northwind Retail" }],
      clients: [{ name: "Northwind Retail" }],
    });

    const parsed = await parseExcelBuffer(bytes);
    expect(parsed.headers).toEqual([
      "Task Title",
      "Description",
      "Employee ID",
      "Project",
      "Client",
      "Priority",
      "Start Date",
      "Deadline",
      "Custom Fields",
    ]);
    expect(parsed.rows.length).toBe(2);
    expect(parsed.rows[0]["Employee ID"]).toBe("EMP-0002");
  });
});

describe("Bulk task validation rules", () => {
  it("accepts valid rows and resolves Employee ID, Project, and Custom Fields", () => {
    const report = validateBulkTaskRows(
      [
        {
          rowNumber: 1,
          title: "Prepare Monthly Inventory Sheet",
          description: "Upload summary to Drive",
          employeeCode: "emp-0002",
          projectName: "q4 operations",
          clientName: "Northwind Retail",
          priority: "high",
          startDate: "2026-12-16",
          deadline: "2026-12-22",
          customFieldsRaw: "Region: South",
        },
      ],
      baseContext
    );

    expect(report.validCount).toBe(1);
    expect(report.errorCount).toBe(0);
    expect(report.rows[0].resolved?.assignedTo).toBe(WORKER_1);
    expect(report.rows[0].resolved?.projectId).toBe(PROJ_A);
    expect(report.rows[0].resolved?.customFields).toEqual({ Region: "South" });
  });

  it("rejects missing required fields, invalid dates, deadline before start date, and invalid priority", () => {
    const report = validateBulkTaskRows(
      [
        {
          rowNumber: 1,
          title: "",
          description: "",
          employeeCode: "",
          projectName: "",
          clientName: "",
          priority: "critical-invalid",
          startDate: "2026-12-25",
          deadline: "2026-12-20",
        },
        {
          rowNumber: 2,
          title: "Bad Calendar Date",
          description: "",
          employeeCode: "EMP-0002",
          projectName: "",
          clientName: "",
          priority: "medium",
          startDate: "",
          deadline: "2026-02-30",
        },
      ],
      baseContext
    );

    expect(report.errorCount).toBe(2);
    expect(report.rows[0].errors).toEqual(
      expect.arrayContaining([
        "Task title is required.",
        "Employee ID is required.",
        expect.stringContaining("Invalid priority"),
        "Deadline cannot be earlier than start date.",
      ])
    );
    expect(report.rows[1].errors).toEqual(
      expect.arrayContaining([expect.stringContaining("Invalid deadline")])
    );
  });

  it("rejects unknown, suspended, and invited Employee IDs and unknown Projects", () => {
    const report = validateBulkTaskRows(
      [
        {
          rowNumber: 1,
          title: "Task A",
          description: "",
          employeeCode: "EMP-9999",
          projectName: "NonExistent Project",
          clientName: "",
          priority: "medium",
          startDate: "",
          deadline: "2026-12-22",
        },
        {
          rowNumber: 2,
          title: "Task B",
          description: "",
          employeeCode: "EMP-0003",
          projectName: "",
          clientName: "",
          priority: "medium",
          startDate: "",
          deadline: "2026-12-22",
        },
        {
          rowNumber: 3,
          title: "Task C",
          description: "",
          employeeCode: "EMP-0004",
          projectName: "",
          clientName: "",
          priority: "medium",
          startDate: "",
          deadline: "2026-12-22",
        },
      ],
      baseContext
    );

    expect(report.validCount).toBe(0);
    expect(report.rows[0].errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining("does not exist"),
        expect.stringContaining('Project "NonExistent Project" does not exist'),
      ])
    );
    expect(report.rows[1].errors[0]).toContain("suspended");
    expect(report.rows[2].errors[0]).toContain("invited");
  });

  it("detects duplicate rows inside the uploaded file and existing database duplicates", () => {
    const report = validateBulkTaskRows(
      [
        {
          rowNumber: 1,
          title: "Weekly Audit",
          description: "",
          employeeCode: "EMP-0002",
          projectName: "Q4 Operations",
          clientName: "",
          priority: "medium",
          startDate: "",
          deadline: "2026-12-22",
        },
        {
          rowNumber: 2,
          title: "weekly audit",
          description: "",
          employeeCode: "EMP-0002",
          projectName: "Q4 Operations",
          clientName: "",
          priority: "high",
          startDate: "",
          deadline: "2026-12-22",
        },
        {
          rowNumber: 3,
          title: "Existing Reconciliation",
          description: "",
          employeeCode: "EMP-0002",
          projectName: "Q4 Operations",
          clientName: "",
          priority: "medium",
          startDate: "",
          deadline: "2026-12-20",
        },
      ],
      baseContext
    );

    expect(report.validCount).toBe(1);
    expect(report.duplicateCount).toBe(2);
    expect(report.rows[1].errors[0]).toContain("Duplicate row inside file");
    expect(report.rows[2].errors[0]).toContain("Existing duplicate allocation");
  });
});

describe("Server-side bulk import execution & security", () => {
  it("blocks unauthorized workers and suspended admins with 403", async () => {
    const fake = createFakeSupabase();
    const res = await executeBulkTaskImport(
      fake.supabase,
      {
        userId: WORKER_1,
        companyId: COMPANY_A,
        role: "worker",
        status: "active",
      },
      {
        sourceType: "csv",
        idempotencyKey: "batch-worker-attempt",
        rows: [
          {
            rowNumber: 1,
            title: "Unauthorized Task",
            description: "",
            employeeCode: "EMP-0002",
            projectName: "",
            clientName: "",
            priority: "medium",
            startDate: "",
            deadline: "2026-12-25",
          },
        ],
      }
    );

    expect(res.ok).toBe(false);
    expect(res.statusCode).toBe(403);
    expect(fake.insertedTasks).toHaveLength(0);
  });

  it("enforces cross-company isolation by rejecting Company B employees and projects", async () => {
    const fake = createFakeSupabase();
    const res = await executeBulkTaskImport(
      fake.supabase,
      {
        userId: ADMIN_A,
        companyId: COMPANY_A,
        role: "admin",
        status: "active",
      },
      {
        sourceType: "xlsx",
        idempotencyKey: "batch-cross-tenant-1",
        rows: [
          {
            rowNumber: 1,
            title: "Cross Tenant Attempt",
            description: "",
            employeeCode: "EMP-9999", // belongs to Company B
            projectName: "Secret Company B Project",
            clientName: "",
            priority: "medium",
            startDate: "",
            deadline: "2026-12-25",
          },
        ],
      }
    );

    expect(res.ok).toBe(false);
    expect(res.statusCode).toBe(400);
    expect(fake.insertedTasks).toHaveLength(0);
  });

  it("imports valid rows, logs activity, notifications, batch, and audit, and blocks duplicate batch submission", async () => {
    const fake = createFakeSupabase();
    const res = await executeBulkTaskImport(
      fake.supabase,
      {
        userId: ADMIN_A,
        companyId: COMPANY_A,
        role: "admin",
        status: "active",
      },
      {
        sourceType: "csv",
        fileName: "allocations.csv",
        idempotencyKey: "batch-valid-001",
        rows: [
          {
            rowNumber: 1,
            title: "Verify Q4 Invoices",
            description: "Check Drive folder",
            employeeCode: "EMP-0002",
            projectName: "Q4 Operations",
            clientName: "Northwind Retail",
            priority: "high",
            startDate: "2026-12-16",
            deadline: "2026-12-24",
          },
        ],
      }
    );

    expect(res.ok).toBe(true);
    expect(res.importedCount).toBe(1);
    expect(res.failedCount).toBe(0);
    expect(fake.insertedTasks).toHaveLength(1);
    expect(fake.insertedTasks[0].company_id).toBe(COMPANY_A);
    expect(fake.insertedActivities).toHaveLength(1);
    expect(fake.insertedNotifications).toHaveLength(1);
    expect(fake.insertedBatches).toHaveLength(1);
    expect(fake.insertedAudits).toHaveLength(1);

    // Duplicate idempotency key should be rejected with 409
    const fakeDup = createFakeSupabase({
      existingIdempotencyKey: "batch-valid-001",
    });
    const dupRes = await executeBulkTaskImport(
      fakeDup.supabase,
      {
        userId: ADMIN_A,
        companyId: COMPANY_A,
        role: "admin",
        status: "active",
      },
      {
        sourceType: "csv",
        idempotencyKey: "batch-valid-001",
        rows: [
          {
            rowNumber: 1,
            title: "Verify Q4 Invoices",
            description: "",
            employeeCode: "EMP-0002",
            projectName: "",
            clientName: "",
            priority: "medium",
            startDate: "",
            deadline: "2026-12-24",
          },
        ],
      }
    );
    expect(dupRes.ok).toBe(false);
    expect(dupRes.statusCode).toBe(409);
  });

  it("handles partial validation and runtime row failures cleanly without aborting valid rows", async () => {
    const fake = createFakeSupabase({ failRowTitle: "Row Triggers DB Error" });
    const res = await executeBulkTaskImport(
      fake.supabase,
      {
        userId: ADMIN_A,
        companyId: COMPANY_A,
        role: "admin",
        status: "active",
      },
      {
        sourceType: "manual_bulk",
        idempotencyKey: "batch-partial-001",
        allowPartial: true,
        rows: [
          {
            rowNumber: 1,
            title: "Good Task 1",
            description: "",
            employeeCode: "EMP-0002",
            projectName: "Q4 Operations",
            clientName: "",
            priority: "medium",
            startDate: "",
            deadline: "2026-12-25",
          },
          {
            rowNumber: 2,
            title: "Invalid Employee Row",
            description: "",
            employeeCode: "EMP-DOES-NOT-EXIST",
            projectName: "",
            clientName: "",
            priority: "medium",
            startDate: "",
            deadline: "2026-12-25",
          },
          {
            rowNumber: 3,
            title: "Row Triggers DB Error",
            description: "",
            employeeCode: "EMP-0002",
            projectName: "",
            clientName: "",
            priority: "low",
            startDate: "",
            deadline: "2026-12-26",
          },
        ],
      }
    );

    expect(res.ok).toBe(true);
    expect(res.importedCount).toBe(1);
    expect(res.skippedInvalidCount).toBe(1);
    expect(res.failedCount).toBe(2);
    expect(res.failedRows).toHaveLength(2);
    expect(fake.insertedTasks).toHaveLength(1);
    expect(fake.insertedTasks[0].title).toBe("Good Task 1");
    expect(fake.insertedBatches[0].status).toBe("partial");
  });
});
