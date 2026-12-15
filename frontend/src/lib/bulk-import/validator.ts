import type { TaskPriority } from "@/types/database";

export interface BulkTaskDraftRow {
  rowNumber: number;
  title: string;
  description: string;
  employeeCode: string;
  projectName: string;
  clientName: string;
  priority: string;
  startDate: string;
  deadline: string;
  customFieldsRaw?: string;
  customFields?: Record<string, string | number | boolean>;
}

export interface BulkEmployeeRef {
  userId: string | null;
  employeeCode: string;
  fullName: string;
  status: "active" | "suspended" | "invited";
}

export interface BulkProjectRef {
  id: string;
  name: string;
  clientId: string | null;
  status: "active" | "completed" | "archived";
  deadline: string | null;
}

export interface BulkClientRef {
  id: string;
  name: string;
  status: "active" | "archived";
}

export interface ExistingTaskRef {
  id: string;
  title: string;
  assignedTo: string;
  projectId: string | null;
  deadline: string;
  status: string;
}

export interface BulkValidationContext {
  employees: BulkEmployeeRef[];
  projects: BulkProjectRef[];
  clients: BulkClientRef[];
  existingTasks: ExistingTaskRef[];
  now?: Date;
}

export interface ValidatedBulkRow {
  rowNumber: number;
  draft: BulkTaskDraftRow;
  valid: boolean;
  errors: string[];
  warnings: string[];
  resolved?: {
    title: string;
    description: string | null;
    assignedTo: string;
    employeeName: string;
    employeeCode: string;
    projectId: string | null;
    projectName: string | null;
    priority: TaskPriority;
    startDateIso: string | null;
    deadlineIso: string;
    customFields: Record<string, string | number | boolean>;
  };
}

export interface BulkValidationReport {
  totalRows: number;
  validCount: number;
  errorCount: number;
  warningCount: number;
  duplicateCount: number;
  rows: ValidatedBulkRow[];
}

const VALID_PRIORITIES = new Set<TaskPriority>([
  "low",
  "medium",
  "high",
  "urgent",
]);

/**
 * Parses flexible date inputs (YYYY-MM-DD, YYYY-MM-DD HH:mm, ISO 8601, DD/MM/YYYY)
 * and rejects impossible calendar dates like 2026-02-30.
 */
export function parseFlexibleDate(
  raw: string,
  kind: "start" | "deadline"
): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // YYYY-MM-DD exact check (prevents JS Date rollover like Feb 30 -> Mar 2)
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const timePart = kind === "start" ? "00:00:00.000Z" : "23:59:59.000Z";
    const candidate = new Date(`${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}T${timePart}`);
    if (
      Number.isNaN(candidate.getTime()) ||
      candidate.getUTCFullYear() !== year ||
      candidate.getUTCMonth() + 1 !== month ||
      candidate.getUTCDate() !== day
    ) {
      return null;
    }
    return candidate;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const isoDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return parseFlexibleDate(isoDate, kind);
  }

  // ISO / datetime string
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

export function parseCustomFieldsValue(
  raw?: string,
  extra?: Record<string, string | number | boolean>
): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = { ...(extra ?? {}) };
  if (!raw || !raw.trim()) return result;

  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const [k, v] of Object.entries(parsed)) {
        if (
          typeof v === "string" ||
          typeof v === "number" ||
          typeof v === "boolean"
        ) {
          result[k.trim()] = v;
        }
      }
      return result;
    }
  } catch {
    // Parse "Key: Value" pairs separated by newlines or semicolons
    for (const part of raw.split(/[\n;]+/)) {
      const idx = part.indexOf(":");
      if (idx > 0) {
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        if (key && val) {
          result[key] = val;
        }
      }
    }
  }

  return result;
}

export function validateBulkTaskRows(
  rows: BulkTaskDraftRow[],
  context: BulkValidationContext
): BulkValidationReport {
  const now = context.now ?? new Date();

  const employeeByCode = new Map<string, BulkEmployeeRef>();
  for (const emp of context.employees) {
    employeeByCode.set(emp.employeeCode.trim().toUpperCase(), emp);
  }

  const projectByName = new Map<string, BulkProjectRef>();
  for (const proj of context.projects) {
    projectByName.set(proj.name.trim().toLowerCase(), proj);
  }

  const clientByName = new Map<string, BulkClientRef>();
  for (const cli of context.clients) {
    clientByName.set(cli.name.trim().toLowerCase(), cli);
  }

  // Index existing non-cancelled tasks for duplicate detection
  const activeExistingTasks = context.existingTasks.filter(
    (t) => t.status !== "cancelled"
  );
  const existingExactKeys = new Set<string>();
  const existingTitleWorkerKeys = new Set<string>();

  for (const t of activeExistingTasks) {
    const titleNorm = t.title.trim().toLowerCase();
    const dateKey = new Date(t.deadline).toISOString().slice(0, 10);
    existingExactKeys.add(`${titleNorm}::${t.assignedTo}::${dateKey}`);
    existingTitleWorkerKeys.add(`${titleNorm}::${t.assignedTo}`);
  }

  const inFileKeys = new Map<string, number>();
  const validatedRows: ValidatedBulkRow[] = [];
  let duplicateCount = 0;

  for (const draft of rows) {
    const errors: string[] = [];
    const warnings: string[] = [];

    const title = draft.title.trim();
    const description = draft.description.trim();
    const empCodeInput = draft.employeeCode.trim().toUpperCase();
    const projectInput = draft.projectName.trim();
    const clientInput = draft.clientName.trim();
    const priorityInput = draft.priority.trim().toLowerCase();
    const startInput = draft.startDate.trim();
    const deadlineInput = draft.deadline.trim();

    if (!title) {
      errors.push("Task title is required.");
    } else if (title.length < 2 || title.length > 200) {
      errors.push("Task title must be between 2 and 200 characters.");
    }

    // Employee resolution
    let resolvedEmp: BulkEmployeeRef | undefined;
    if (!empCodeInput) {
      errors.push("Employee ID is required.");
    } else {
      resolvedEmp = employeeByCode.get(empCodeInput);
      if (!resolvedEmp) {
        errors.push(`Employee ID "${empCodeInput}" does not exist in this company.`);
      } else if (resolvedEmp.status === "suspended") {
        errors.push(`Employee "${empCodeInput}" is suspended.`);
      } else if (resolvedEmp.status === "invited" || !resolvedEmp.userId) {
        errors.push(
          `Employee "${empCodeInput}" is still invited and has not activated their account.`
        );
      }
    }

    // Client resolution
    let resolvedClient: BulkClientRef | undefined;
    if (clientInput) {
      resolvedClient = clientByName.get(clientInput.toLowerCase());
      if (!resolvedClient) {
        errors.push(`Client "${clientInput}" does not exist in this company.`);
      } else if (resolvedClient.status === "archived") {
        warnings.push(`Client "${resolvedClient.name}" is archived.`);
      }
    }

    // Project resolution
    let resolvedProject: BulkProjectRef | undefined;
    if (projectInput) {
      resolvedProject = projectByName.get(projectInput.toLowerCase());
      if (!resolvedProject) {
        errors.push(`Project "${projectInput}" does not exist in this company.`);
      } else {
        if (resolvedProject.status === "archived") {
          errors.push(`Project "${resolvedProject.name}" is archived.`);
        } else if (resolvedProject.status === "completed") {
          warnings.push(`Project "${resolvedProject.name}" is already marked completed.`);
        }
        if (
          resolvedClient &&
          resolvedProject.clientId &&
          resolvedProject.clientId !== resolvedClient.id
        ) {
          errors.push(
            `Project "${resolvedProject.name}" does not belong to client "${resolvedClient.name}".`
          );
        } else if (resolvedClient && !resolvedProject.clientId) {
          warnings.push(
            `Project "${resolvedProject.name}" has no client linked, while "${resolvedClient.name}" was specified.`
          );
        }
      }
    }

    // Priority validation
    let resolvedPriority: TaskPriority = "medium";
    if (priorityInput) {
      if (VALID_PRIORITIES.has(priorityInput as TaskPriority)) {
        resolvedPriority = priorityInput as TaskPriority;
      } else {
        errors.push(
          `Invalid priority "${draft.priority}". Allowed: low, medium, high, urgent.`
        );
      }
    }

    // Date validation
    let parsedStart: Date | null = null;
    if (startInput) {
      parsedStart = parseFlexibleDate(startInput, "start");
      if (!parsedStart) {
        errors.push(`Invalid start date "${startInput}". Use YYYY-MM-DD.`);
      }
    }

    let parsedDeadline: Date | null = null;
    if (!deadlineInput) {
      errors.push("Deadline is required.");
    } else {
      parsedDeadline = parseFlexibleDate(deadlineInput, "deadline");
      if (!parsedDeadline) {
        errors.push(`Invalid deadline "${deadlineInput}". Use YYYY-MM-DD.`);
      }
    }

    if (parsedStart && parsedDeadline && parsedDeadline.getTime() < parsedStart.getTime()) {
      errors.push("Deadline cannot be earlier than start date.");
    }

    if (parsedDeadline && parsedDeadline.getTime() < now.getTime()) {
      warnings.push("Deadline is in the past; task will immediately be marked overdue.");
    }

    if (
      parsedDeadline &&
      resolvedProject?.deadline &&
      parsedDeadline.getTime() > new Date(resolvedProject.deadline).getTime()
    ) {
      warnings.push("Task deadline is later than the project's target deadline.");
    }

    // Duplicate detection (in-file & existing DB)
    if (title && empCodeInput && parsedDeadline) {
      const deadlineDateKey = parsedDeadline.toISOString().slice(0, 10);
      const fileDupKey = `${title.toLowerCase()}::${empCodeInput}::${deadlineDateKey}`;

      const firstRow = inFileKeys.get(fileDupKey);
      if (firstRow !== undefined) {
        errors.push(
          `Duplicate row inside file (matches row #${firstRow} for ${empCodeInput} on ${deadlineDateKey}).`
        );
        duplicateCount += 1;
      } else {
        inFileKeys.set(fileDupKey, draft.rowNumber);
      }

      if (resolvedEmp?.userId) {
        const dbExactKey = `${title.toLowerCase()}::${resolvedEmp.userId}::${deadlineDateKey}`;
        const dbTitleWorkerKey = `${title.toLowerCase()}::${resolvedEmp.userId}`;
        if (existingExactKeys.has(dbExactKey)) {
          errors.push(
            `Existing duplicate allocation in database for ${resolvedEmp.employeeCode} on ${deadlineDateKey}.`
          );
          duplicateCount += 1;
        } else if (existingTitleWorkerKeys.has(dbTitleWorkerKey)) {
          warnings.push(
            `${resolvedEmp.employeeCode} already has an active task titled "${title}" on another date.`
          );
        }
      }
    }

    const customFields = parseCustomFieldsValue(
      draft.customFieldsRaw,
      draft.customFields
    );

    const isValid = errors.length === 0 && Boolean(resolvedEmp?.userId && parsedDeadline);

    validatedRows.push({
      rowNumber: draft.rowNumber,
      draft,
      valid: isValid,
      errors,
      warnings,
      resolved:
        isValid && resolvedEmp?.userId && parsedDeadline
          ? {
              title,
              description: description || null,
              assignedTo: resolvedEmp.userId,
              employeeName: resolvedEmp.fullName,
              employeeCode: resolvedEmp.employeeCode,
              projectId: resolvedProject?.id ?? null,
              projectName: resolvedProject?.name ?? null,
              priority: resolvedPriority,
              startDateIso: parsedStart ? parsedStart.toISOString() : null,
              deadlineIso: parsedDeadline.toISOString(),
              customFields,
            }
          : undefined,
    });
  }

  return {
    totalRows: validatedRows.length,
    validCount: validatedRows.filter((r) => r.valid).length,
    errorCount: validatedRows.filter((r) => r.errors.length > 0).length,
    warningCount: validatedRows.filter((r) => r.warnings.length > 0).length,
    duplicateCount,
    rows: validatedRows,
  };
}
