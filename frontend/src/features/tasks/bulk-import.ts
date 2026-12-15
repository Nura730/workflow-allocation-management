import { isAdminRole } from "@/lib/permissions/roles";
import {
  validateBulkTaskRows,
  type BulkClientRef,
  type BulkEmployeeRef,
  type BulkProjectRef,
  type BulkTaskDraftRow,
  type BulkValidationReport,
  type ExistingTaskRef,
} from "@/lib/bulk-import/validator";
import type { UserRole } from "@/types/database";

export interface BulkImportActor {
  userId: string;
  companyId: string;
  role: UserRole;
  status: "active" | "suspended" | "invited";
}

export interface BulkImportInput {
  rows: BulkTaskDraftRow[];
  sourceType: "csv" | "xlsx" | "manual_bulk";
  fileName?: string | null;
  idempotencyKey: string;
  allowPartial?: boolean;
}

export interface BulkImportFailureItem {
  rowNumber: number;
  title: string;
  reason: string;
}

export interface BulkImportResult {
  ok: boolean;
  statusCode: number;
  error?: string;
  batchId?: string;
  importedCount: number;
  failedCount: number;
  skippedInvalidCount: number;
  failedRows: BulkImportFailureItem[];
  report?: BulkValidationReport;
}

export interface BulkQueryResult<T = unknown> {
  data: T | null;
  error?: { message: string } | null;
}

export interface BulkQueryBuilder {
  select: (columns: string) => BulkQueryBuilder;
  eq: (column: string, value: unknown) => BulkQueryBuilder;
  neq: (column: string, value: unknown) => BulkQueryBuilder;
  maybeSingle: () => PromiseLike<BulkQueryResult<unknown>>;
  single: () => PromiseLike<BulkQueryResult<unknown>>;
  insert: (
    payload: Record<string, unknown> | Record<string, unknown>[]
  ) => BulkQueryBuilder;
  then: PromiseLike<BulkQueryResult<unknown[]>>["then"];
}

// Structural Supabase client subset (satisfied by SupabaseClient and test doubles)
export interface BulkSupabaseLike {
  from: (table: string) => unknown;
}

interface MemberRow {
  user_id: string | null;
  employee_code: string;
  full_name: string;
  status: "active" | "suspended" | "invited";
}

interface ProjectRow {
  id: string;
  name: string;
  client_id: string | null;
  status: "active" | "completed" | "archived";
  deadline: string | null;
}

interface ClientRow {
  id: string;
  name: string;
  status: "active" | "archived";
}

interface TaskRow {
  id: string;
  title: string;
  assigned_to: string;
  project_id: string | null;
  deadline: string;
  status: string;
  priority?: string;
}

const CHUNK_SIZE = 50;
const MAX_IMPORT_ROWS = 2000;

export async function executeBulkTaskImport(
  supabase: BulkSupabaseLike,
  actor: BulkImportActor,
  input: BulkImportInput
): Promise<BulkImportResult> {
  if (!isAdminRole(actor.role) || actor.status !== "active") {
    return {
      ok: false,
      statusCode: 403,
      error: "Only active administrators can perform bulk task imports.",
      importedCount: 0,
      failedCount: 0,
      skippedInvalidCount: 0,
      failedRows: [],
    };
  }

  if (!input.idempotencyKey || input.idempotencyKey.trim().length < 6) {
    return {
      ok: false,
      statusCode: 400,
      error: "Missing valid idempotency key for bulk import.",
      importedCount: 0,
      failedCount: 0,
      skippedInvalidCount: 0,
      failedRows: [],
    };
  }

  if (!Array.isArray(input.rows) || input.rows.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      error: "No task rows provided for import.",
      importedCount: 0,
      failedCount: 0,
      skippedInvalidCount: 0,
      failedRows: [],
    };
  }

  if (input.rows.length > MAX_IMPORT_ROWS) {
    return {
      ok: false,
      statusCode: 400,
      error: `Maximum ${MAX_IMPORT_ROWS} rows per import batch.`,
      importedCount: 0,
      failedCount: 0,
      skippedInvalidCount: 0,
      failedRows: [],
    };
  }

  const from = (table: string) => supabase.from(table) as BulkQueryBuilder;

  // Prevent duplicate submission with same idempotencyKey in this company
  const { data: existingBatch } = (await from("task_import_batches")
    .select("id, imported_count")
    .eq("company_id", actor.companyId)
    .eq("idempotency_key", input.idempotencyKey.trim())
    .maybeSingle()) as BulkQueryResult<{ id: string; imported_count: number }>;

  if (existingBatch) {
    return {
      ok: false,
      statusCode: 409,
      error: `Duplicate submission blocked: batch already imported (${existingBatch.imported_count} tasks).`,
      batchId: existingBatch.id,
      importedCount: 0,
      failedCount: 0,
      skippedInvalidCount: 0,
      failedRows: [],
    };
  }

  // Load authoritative company-scoped lookup records (enforced by RLS too)
  const [membersRes, projectsRes, clientsRes, existingTasksRes] =
    (await Promise.all([
      from("company_members")
        .select("user_id, employee_code, full_name, status")
        .eq("company_id", actor.companyId),
      from("projects")
        .select("id, name, client_id, status, deadline")
        .eq("company_id", actor.companyId),
      from("clients")
        .select("id, name, status")
        .eq("company_id", actor.companyId),
      from("tasks")
        .select("id, title, assigned_to, project_id, deadline, status")
        .eq("company_id", actor.companyId)
        .neq("status", "cancelled"),
    ])) as unknown as [
      BulkQueryResult<MemberRow[]>,
      BulkQueryResult<ProjectRow[]>,
      BulkQueryResult<ClientRow[]>,
      BulkQueryResult<TaskRow[]>,
    ];

  const employees: BulkEmployeeRef[] = (membersRes.data ?? []).map((m) => ({
    userId: m.user_id,
    employeeCode: m.employee_code,
    fullName: m.full_name,
    status: m.status,
  }));

  const projects: BulkProjectRef[] = (projectsRes.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    clientId: p.client_id,
    status: p.status,
    deadline: p.deadline,
  }));

  const clients: BulkClientRef[] = (clientsRes.data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    status: c.status,
  }));

  const existingTasks: ExistingTaskRef[] = (existingTasksRes.data ?? []).map(
    (t) => ({
      id: t.id,
      title: t.title,
      assignedTo: t.assigned_to,
      projectId: t.project_id,
      deadline: t.deadline,
      status: t.status,
    })
  );

  const report = validateBulkTaskRows(input.rows, {
    employees,
    projects,
    clients,
    existingTasks,
  });

  const allowPartial = Boolean(input.allowPartial);
  if (!allowPartial && report.errorCount > 0) {
    return {
      ok: false,
      statusCode: 400,
      error: `Import blocked: ${report.errorCount} row(s) have validation errors. Fix errors or enable partial import.`,
      importedCount: 0,
      failedCount: report.errorCount,
      skippedInvalidCount: report.errorCount,
      failedRows: report.rows
        .filter((r) => !r.valid)
        .map((r) => ({
          rowNumber: r.rowNumber,
          title: r.draft.title || "(Untitled)",
          reason: r.errors.join(" "),
        })),
      report,
    };
  }

  const validRows = report.rows.filter((r) => r.valid && r.resolved);
  const invalidFailures: BulkImportFailureItem[] = report.rows
    .filter((r) => !r.valid)
    .map((r) => ({
      rowNumber: r.rowNumber,
      title: r.draft.title || "(Untitled)",
      reason: r.errors.join(" "),
    }));

  if (validRows.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      error: "No valid rows available to import.",
      importedCount: 0,
      failedCount: invalidFailures.length,
      skippedInvalidCount: invalidFailures.length,
      failedRows: invalidFailures,
      report,
    };
  }

  const createdTasks: {
    id: string;
    title: string;
    assignedTo: string;
    employeeName: string;
    priority: string;
    deadlineIso: string;
  }[] = [];
  const runtimeFailures: BulkImportFailureItem[] = [];

  for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
    const chunk = validRows.slice(i, i + CHUNK_SIZE);
    const payload = chunk.map((r) => ({
      company_id: actor.companyId,
      project_id: r.resolved!.projectId,
      assigned_to: r.resolved!.assignedTo,
      created_by: actor.userId,
      title: r.resolved!.title,
      description: r.resolved!.description,
      priority: r.resolved!.priority,
      status: "assigned",
      start_date: r.resolved!.startDateIso,
      deadline: r.resolved!.deadlineIso,
      custom_fields: r.resolved!.customFields,
    }));

    const { data: insertedChunk, error: chunkError } = (await from("tasks")
      .insert(payload)
      .select("id, title, assigned_to, priority, deadline")) as unknown as BulkQueryResult<
      TaskRow[]
    >;

    if (!chunkError && Array.isArray(insertedChunk)) {
      insertedChunk.forEach((created, idx) => {
        createdTasks.push({
          id: created.id,
          title: created.title,
          assignedTo: created.assigned_to,
          employeeName: chunk[idx]?.resolved?.employeeName ?? "Worker",
          priority: created.priority ?? "medium",
          deadlineIso: created.deadline,
        });
      });
      continue;
    }

    // Chunk insert failed -> retry row-by-row for partial resilience
    for (let j = 0; j < chunk.length; j += 1) {
      const row = chunk[j];
      const singlePayload = payload[j];
      const { data: singleInserted, error: singleErr } = (await from("tasks")
        .insert(singlePayload)
        .select("id, title, assigned_to, priority, deadline")
        .single()) as unknown as BulkQueryResult<TaskRow>;

      if (singleErr || !singleInserted) {
        runtimeFailures.push({
          rowNumber: row.rowNumber,
          title: row.resolved!.title,
          reason: singleErr?.message ?? "Database insert rejected this row.",
        });
      } else {
        createdTasks.push({
          id: singleInserted.id,
          title: singleInserted.title,
          assignedTo: singleInserted.assigned_to,
          employeeName: row.resolved!.employeeName,
          priority: singleInserted.priority ?? "medium",
          deadlineIso: singleInserted.deadline,
        });
      }
    }
  }

  // Record task_activity & worker notifications in chunks
  if (createdTasks.length > 0) {
    for (let i = 0; i < createdTasks.length; i += CHUNK_SIZE) {
      const slice = createdTasks.slice(i, i + CHUNK_SIZE);
      await Promise.all([
        from("task_activity").insert(
          slice.map((t) => ({
            company_id: actor.companyId,
            task_id: t.id,
            actor_id: actor.userId,
            event_type: "task.bulk_imported",
            summary: `Bulk allocated "${t.title}" to ${t.employeeName}`,
            metadata: {
              source_type: input.sourceType,
              file_name: input.fileName ?? null,
              priority: t.priority,
              deadline: t.deadlineIso,
            },
          }))
        ),
        from("notifications").insert(
          slice.map((t) => ({
            company_id: actor.companyId,
            user_id: t.assignedTo,
            type: "task_assigned",
            title: "New task assigned",
            message: `You have been assigned "${t.title}".`,
            link: `/worker/tasks/${t.id}`,
          }))
        ),
      ]);
    }
  }

  const allFailures = [...invalidFailures, ...runtimeFailures];
  const batchStatus: "completed" | "partial" | "failed" =
    createdTasks.length === 0
      ? "failed"
      : allFailures.length > 0
        ? "partial"
        : "completed";

  const { data: batchRecord } = (await from("task_import_batches")
    .insert({
      company_id: actor.companyId,
      created_by: actor.userId,
      source_type: input.sourceType,
      file_name: input.fileName ?? null,
      idempotency_key: input.idempotencyKey.trim(),
      total_rows: input.rows.length,
      imported_count: createdTasks.length,
      failed_count: allFailures.length,
      status: batchStatus,
      summary: {
        skipped_invalid: invalidFailures.length,
        runtime_failures: runtimeFailures.length,
      },
    })
    .select("id")
    .single()) as BulkQueryResult<{ id: string }>;

  await from("audit_events").insert({
    company_id: actor.companyId,
    actor_id: actor.userId,
    action: "tasks.bulk_imported",
    target_type: "task_import_batch",
    target_id: batchRecord?.id ?? null,
    after_data: {
      source_type: input.sourceType,
      file_name: input.fileName ?? null,
      total_rows: input.rows.length,
      imported_count: createdTasks.length,
      failed_count: allFailures.length,
    },
  });

  return {
    ok: createdTasks.length > 0,
    statusCode: createdTasks.length > 0 ? 200 : 400,
    batchId: batchRecord?.id,
    importedCount: createdTasks.length,
    failedCount: allFailures.length,
    skippedInvalidCount: invalidFailures.length,
    failedRows: allFailures,
    report,
  };
}
