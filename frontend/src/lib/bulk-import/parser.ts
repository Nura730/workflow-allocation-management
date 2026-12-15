export type BulkTargetField =
  | "title"
  | "description"
  | "employeeCode"
  | "projectName"
  | "clientName"
  | "priority"
  | "startDate"
  | "deadline"
  | "customFields";

export interface BulkColumnMapping {
  title: string;
  description: string;
  employeeCode: string;
  projectName: string;
  clientName: string;
  priority: string;
  startDate: string;
  deadline: string;
  customFields: string;
  extraCustomColumns: string[];
}

export interface ParsedSpreadsheet {
  headers: string[];
  rows: Record<string, string>[];
}

const HEADER_ALIASES: Record<Exclude<BulkTargetField, "customFields">, string[]> = {
  title: ["task title", "title", "task", "task name", "work item", "allocation"],
  description: ["description", "details", "instructions", "notes", "scope"],
  employeeCode: [
    "employee id",
    "emp id",
    "worker id",
    "employee code",
    "emp code",
    "staff id",
  ],
  projectName: ["project", "project name"],
  clientName: ["client", "client name", "customer"],
  priority: ["priority", "urgency"],
  startDate: ["start date", "start", "begin date", "commencement date"],
  deadline: ["deadline", "due date", "due", "end date", "target date"],
};

const CUSTOM_FIELD_ALIASES = ["custom fields", "custom", "metadata"];

export function autoDetectColumnMapping(headers: string[]): BulkColumnMapping {
  const normalizedMap = new Map<string, string>();
  for (const h of headers) {
    const norm = h.trim().toLowerCase().replace(/[_-]+/g, " ");
    if (norm && !normalizedMap.has(norm)) {
      normalizedMap.set(norm, h);
    }
  }

  const usedHeaders = new Set<string>();

  function pick(aliases: string[]): string {
    for (const alias of aliases) {
      const exact = normalizedMap.get(alias);
      if (exact && !usedHeaders.has(exact)) {
        usedHeaders.add(exact);
        return exact;
      }
    }
    return "";
  }

  const mapping: BulkColumnMapping = {
    title: pick(HEADER_ALIASES.title),
    description: pick(HEADER_ALIASES.description),
    employeeCode: pick(HEADER_ALIASES.employeeCode),
    projectName: pick(HEADER_ALIASES.projectName),
    clientName: pick(HEADER_ALIASES.clientName),
    priority: pick(HEADER_ALIASES.priority),
    startDate: pick(HEADER_ALIASES.startDate),
    deadline: pick(HEADER_ALIASES.deadline),
    customFields: pick(CUSTOM_FIELD_ALIASES),
    extraCustomColumns: [],
  };

  mapping.extraCustomColumns = headers.filter((h) => !usedHeaders.has(h));
  return mapping;
}

/**
 * RFC-4180 compliant CSV parser supporting quoted fields, embedded commas/newlines,
 * escaped quotes (""), CRLF/LF, and UTF-8 BOM.
 */
export function parseCsvText(rawText: string): ParsedSpreadsheet {
  const text = rawText.replace(/^\uFEFF/, "");
  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField);
      currentField = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") {
        i += 1;
      }
      currentRow.push(currentField);
      matrix.push(currentRow);
      currentRow = [];
      currentField = "";
    } else if (ch === "\n") {
      currentRow.push(currentField);
      matrix.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    matrix.push(currentRow);
  }

  const nonEmptyRows = matrix.filter((row) =>
    row.some((cell) => cell.trim().length > 0)
  );

  if (nonEmptyRows.length === 0) {
    return { headers: [], rows: [] };
  }

  const rawHeaders = nonEmptyRows[0].map((h, idx) => {
    const cleaned = h.trim();
    return cleaned || `Column ${idx + 1}`;
  });

  // Ensure unique header names
  const headers: string[] = [];
  const seen = new Map<string, number>();
  for (const h of rawHeaders) {
    const count = seen.get(h) ?? 0;
    seen.set(h, count + 1);
    headers.push(count === 0 ? h : `${h} (${count + 1})`);
  }

  const rows = nonEmptyRows.slice(1).map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = (cells[idx] ?? "").trim();
    });
    return record;
  });

  return { headers, rows };
}
