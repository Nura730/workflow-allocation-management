"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Download,
  FileSpreadsheet,
  Plus,
  Trash2,
  UploadCloud,
  XCircle,
} from "lucide-react";
import type { BulkColumnMapping } from "@/lib/bulk-import/parser";
import {
  validateBulkTaskRows,
  type BulkClientRef,
  type BulkEmployeeRef,
  type BulkProjectRef,
  type BulkTaskDraftRow,
  type ExistingTaskRef,
} from "@/lib/bulk-import/validator";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import type { TaskImportBatch } from "@/types/database";

const PAGE_SIZE = 25;

interface ParsedUploadState {
  fileName: string;
  fileType: "csv" | "xlsx";
  headers: string[];
  rawRows: Record<string, string>[];
  mapping: BulkColumnMapping;
}

interface ImportApiResponse {
  ok: boolean;
  error?: string;
  batchId?: string;
  importedCount: number;
  failedCount: number;
  skippedInvalidCount: number;
  failedRows: { rowNumber: number; title: string; reason: string }[];
}

function projectRawRowsWithMapping(
  rawRows: Record<string, string>[],
  mapping: BulkColumnMapping
): BulkTaskDraftRow[] {
  return rawRows.map((raw, idx) => {
    const customFields: Record<string, string> = {};
    for (const extraCol of mapping.extraCustomColumns) {
      const val = raw[extraCol]?.trim();
      if (val) customFields[extraCol] = val;
    }

    return {
      rowNumber: idx + 1,
      title: mapping.title ? (raw[mapping.title] ?? "") : "",
      description: mapping.description ? (raw[mapping.description] ?? "") : "",
      employeeCode: mapping.employeeCode ? (raw[mapping.employeeCode] ?? "") : "",
      projectName: mapping.projectName ? (raw[mapping.projectName] ?? "") : "",
      clientName: mapping.clientName ? (raw[mapping.clientName] ?? "") : "",
      priority: mapping.priority ? (raw[mapping.priority] ?? "medium") : "medium",
      startDate: mapping.startDate ? (raw[mapping.startDate] ?? "") : "",
      deadline: mapping.deadline ? (raw[mapping.deadline] ?? "") : "",
      customFieldsRaw: mapping.customFields ? (raw[mapping.customFields] ?? "") : "",
      customFields,
    };
  });
}

function createEmptyManualRow(
  rowNumber: number,
  defaultDeadline: string,
  defaultStart: string
): BulkTaskDraftRow {
  return {
    rowNumber,
    title: "",
    description: "",
    employeeCode: "",
    projectName: "",
    clientName: "",
    priority: "medium",
    startDate: defaultStart,
    deadline: defaultDeadline,
    customFieldsRaw: "",
    customFields: {},
  };
}

export function BulkTasksClient({
  employees,
  projects,
  clients,
  existingTasks,
  recentBatches,
  timezone,
  defaultStartDate,
  defaultDeadlineDate,
}: {
  employees: BulkEmployeeRef[];
  projects: BulkProjectRef[];
  clients: BulkClientRef[];
  existingTasks: ExistingTaskRef[];
  recentBatches: TaskImportBatch[];
  timezone: string;
  defaultStartDate: string;
  defaultDeadlineDate: string;
}) {
  const [mode, setMode] = React.useState<"upload" | "manual">("upload");
  const [uploadState, setUploadState] = React.useState<ParsedUploadState | null>(null);
  const [draftRows, setDraftRows] = React.useState<BulkTaskDraftRow[]>([]);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [parsing, setParsing] = React.useState(false);
  const [dragActive, setDragActive] = React.useState(false);
  const [filterMode, setFilterMode] = React.useState<"all" | "errors" | "warnings" | "valid">("all");
  const [page, setPage] = React.useState(1);
  const [allowPartial, setAllowPartial] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const [importResult, setImportResult] = React.useState<ImportApiResponse | null>(null);
  const [batchToken, setBatchToken] = React.useState<string>("");

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const generateBatchToken = React.useCallback(
    () =>
      typeof crypto !== "undefined"
        ? crypto.randomUUID()
        : `batch-${Date.now()}`,
    []
  );

  const refreshBatchToken = React.useCallback(() => {
    setBatchToken(generateBatchToken());
  }, [generateBatchToken]);

  const report = React.useMemo(
    () =>
      validateBulkTaskRows(draftRows, {
        employees,
        projects,
        clients,
        existingTasks,
      }),
    [draftRows, employees, projects, clients, existingTasks]
  );

  const filteredRows = React.useMemo(() => {
    return report.rows.filter((r) => {
      if (filterMode === "errors") return r.errors.length > 0;
      if (filterMode === "warnings") return r.warnings.length > 0;
      if (filterMode === "valid") return r.valid;
      return true;
    });
  }, [report.rows, filterMode]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = React.useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, currentPage]);

  async function handleFileUpload(file: File) {
    setParseError(null);
    setImportResult(null);
    setParsing(true);

    try {
      const body = new FormData();
      body.append("file", file);

      const res = await fetch("/api/admin/tasks/bulk/parse", {
        method: "POST",
        body,
      });
      const json = await res.json();
      if (!res.ok) {
        setParseError(json.error ?? "Failed to parse spreadsheet.");
        return;
      }

      const nextUpload: ParsedUploadState = {
        fileName: json.fileName,
        fileType: json.fileType,
        headers: json.headers,
        rawRows: json.rows,
        mapping: json.suggestedMapping,
      };
      setUploadState(nextUpload);
      setDraftRows(projectRawRowsWithMapping(nextUpload.rawRows, nextUpload.mapping));
      setPage(1);
      setFilterMode("all");
      refreshBatchToken();
    } catch {
      setParseError("Network error while parsing file.");
    } finally {
      setParsing(false);
    }
  }

  function updateMapping(
    field: Exclude<keyof BulkColumnMapping, "extraCustomColumns">,
    headerName: string
  ) {
    if (!uploadState) return;
    const nextMapping: BulkColumnMapping = {
      ...uploadState.mapping,
      [field]: headerName,
    };
    const used = new Set(
      [
        nextMapping.title,
        nextMapping.description,
        nextMapping.employeeCode,
        nextMapping.projectName,
        nextMapping.clientName,
        nextMapping.priority,
        nextMapping.startDate,
        nextMapping.deadline,
        nextMapping.customFields,
      ].filter(Boolean)
    );
    nextMapping.extraCustomColumns = uploadState.headers.filter((h) => !used.has(h));

    setUploadState({ ...uploadState, mapping: nextMapping });
    setDraftRows(projectRawRowsWithMapping(uploadState.rawRows, nextMapping));
    setImportResult(null);
    refreshBatchToken();
  }

  function switchToManualMode() {
    setMode("manual");
    setParseError(null);
    setImportResult(null);
    if (draftRows.length === 0) {
      setDraftRows([
        createEmptyManualRow(1, defaultDeadlineDate, defaultStartDate),
        createEmptyManualRow(2, defaultDeadlineDate, defaultStartDate),
        createEmptyManualRow(3, defaultDeadlineDate, defaultStartDate),
      ]);
    }
    setPage(1);
    refreshBatchToken();
  }

  function addManualRows(count: number) {
    setDraftRows((prev) => {
      const maxNum = prev.reduce((acc, r) => Math.max(acc, r.rowNumber), 0);
      const added = Array.from({ length: count }, (_, idx) =>
        createEmptyManualRow(maxNum + idx + 1, defaultDeadlineDate, defaultStartDate)
      );
      return [...prev, ...added];
    });
    setImportResult(null);
    refreshBatchToken();
  }

  function duplicateLastRow() {
    setDraftRows((prev) => {
      if (prev.length === 0) {
        return [createEmptyManualRow(1, defaultDeadlineDate, defaultStartDate)];
      }
      const last = prev[prev.length - 1];
      const maxNum = prev.reduce((acc, r) => Math.max(acc, r.rowNumber), 0);
      return [
        ...prev,
        {
          ...last,
          rowNumber: maxNum + 1,
          title: last.title ? `${last.title} (Copy)` : "",
        },
      ];
    });
    setImportResult(null);
    refreshBatchToken();
  }

  function updateDraftCell(
    rowNumber: number,
    field: keyof BulkTaskDraftRow,
    value: string
  ) {
    setDraftRows((prev) =>
      prev.map((row) =>
        row.rowNumber === rowNumber ? { ...row, [field]: value } : row
      )
    );
    setImportResult(null);
    refreshBatchToken();
  }

  function removeDraftRow(rowNumber: number) {
    setDraftRows((prev) => prev.filter((row) => row.rowNumber !== rowNumber));
    setImportResult(null);
    refreshBatchToken();
  }

  async function handleConfirmImport() {
    if (draftRows.length === 0) return;
    setImporting(true);
    setImportResult(null);

    try {
      const sourceType =
        mode === "manual"
          ? "manual_bulk"
          : uploadState?.fileType ?? "csv";

      const token = batchToken || generateBatchToken();
      if (!batchToken) setBatchToken(token);

      const res = await fetch("/api/admin/tasks/bulk/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType,
          fileName: mode === "upload" ? uploadState?.fileName ?? null : null,
          idempotencyKey: token,
          allowPartial,
          rows: draftRows,
        }),
      });
      const json: ImportApiResponse = await res.json();
      setImportResult(json);

      if (json.ok && json.importedCount > 0) {
        // Keep only failed rows in editor if partial import, or clear if all succeeded
        if (json.failedRows.length > 0) {
          const failedNums = new Set(json.failedRows.map((f) => f.rowNumber));
          setDraftRows((prev) => prev.filter((r) => failedNums.has(r.rowNumber)));
        } else {
          setDraftRows([]);
          setUploadState(null);
        }
        refreshBatchToken();
      }
    } catch {
      setImportResult({
        ok: false,
        error: "Network error during bulk import.",
        importedCount: 0,
        failedCount: draftRows.length,
        skippedInvalidCount: 0,
        failedRows: [],
      });
    } finally {
      setImporting(false);
    }
  }

  const canImport =
    draftRows.length > 0 &&
    report.validCount > 0 &&
    (allowPartial || report.errorCount === 0) &&
    !importing;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/admin/tasks"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Back to Task Allocations
          </Link>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">
            Bulk Task Allocation &amp; Import
          </h1>
          <p className="text-xs text-muted-foreground">
            Upload CSV/Excel spreadsheets or allocate multiple tasks manually
            with row-level validation and duplicate detection.
          </p>
        </div>

        <a
          href="/api/admin/tasks/bulk/template"
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-background px-3.5 text-xs font-medium hover:bg-muted"
        >
          <Download className="size-3.5" />
          Download Sample Excel (.xlsx)
        </a>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={mode === "upload" ? "default" : "outline"}
          onClick={() => setMode("upload")}
        >
          <FileSpreadsheet className="size-3.5" />
          CSV / Excel Import
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "manual" ? "default" : "outline"}
          onClick={switchToManualMode}
        >
          <Plus className="size-3.5" />
          Manual Bulk Entry
        </Button>
      </div>

      {importResult ? (
        <Alert variant={importResult.ok ? "success" : "destructive"}>
          <div className="space-y-1.5">
            <div className="font-semibold">
              {importResult.ok
                ? `Imported ${importResult.importedCount} task(s) successfully.`
                : importResult.error ?? "Bulk import failed."}
            </div>
            {importResult.batchId ? (
              <div className="text-[11px]">
                Batch ID: <span className="font-mono">{importResult.batchId}</span>{" "}
                · Imported: {importResult.importedCount} · Failed/Skipped:{" "}
                {importResult.failedCount}
              </div>
            ) : null}
            {importResult.failedRows.length > 0 ? (
              <ul className="list-disc pl-4 text-[11px]">
                {importResult.failedRows.slice(0, 10).map((f) => (
                  <li key={`${f.rowNumber}-${f.title}`}>
                    Row #{f.rowNumber} ({f.title}): {f.reason}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Alert>
      ) : null}

      {mode === "upload" ? (
        <Card>
          <CardHeader>
            <CardTitle>Upload Spreadsheet</CardTitle>
            <CardDescription>
              Drag and drop a .csv or .xlsx file (up to 2,000 rows). Existing
              Employee IDs and Project names are matched automatically.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {parseError ? <Alert variant="destructive">{parseError}</Alert> : null}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void handleFileUpload(dropped);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                dragActive
                  ? "border-primary bg-muted/60"
                  : "border-border bg-muted/20 hover:bg-muted/40"
              }`}
            >
              <UploadCloud className="size-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">
                {parsing
                  ? "Parsing spreadsheet..."
                  : uploadState
                    ? `Loaded: ${uploadState.fileName} (${uploadState.rawRows.length} rows)`
                    : "Drop CSV or Excel (.xlsx) file here, or click to browse"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Required columns: Task Title, Employee ID, Deadline. Optional:
                Description, Project, Client, Priority, Start Date, Custom Fields.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx"
                className="hidden"
                onChange={(e) => {
                  const selected = e.target.files?.[0];
                  if (selected) void handleFileUpload(selected);
                  e.target.value = "";
                }}
              />
            </div>

            {uploadState ? (
              <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Column Mapping
                  </h3>
                  {uploadState.mapping.extraCustomColumns.length > 0 ? (
                    <span className="text-[11px] text-muted-foreground">
                      Unmapped columns mapped as Custom Fields:{" "}
                      {uploadState.mapping.extraCustomColumns.join(", ")}
                    </span>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {(
                    [
                      ["title", "Task Title *"],
                      ["employeeCode", "Employee ID *"],
                      ["deadline", "Deadline *"],
                      ["projectName", "Project"],
                      ["clientName", "Client"],
                      ["priority", "Priority"],
                      ["startDate", "Start Date"],
                      ["description", "Description"],
                      ["customFields", "Custom Fields"],
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field} className="space-y-1">
                      <Label htmlFor={`map-${field}`}>{label}</Label>
                      <Select
                        id={`map-${field}`}
                        value={uploadState.mapping[field]}
                        onChange={(e) => updateMapping(field, e.target.value)}
                      >
                        <option value="">— Not Mapped —</option>
                        {uploadState.headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </Select>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Manual Bulk Entry Grid</CardTitle>
              <CardDescription>
                Create multiple tasks quickly with live Employee ID and Project
                validation.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addManualRows(1)}
              >
                <Plus className="size-3.5" />
                Add Row
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addManualRows(5)}
              >
                +5 Rows
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={duplicateLastRow}
              >
                <CopyPlus className="size-3.5" />
                Duplicate Last
              </Button>
            </div>
          </CardHeader>
        </Card>
      )}

      {/* Preview, Validation Summary, Inline Correction & Confirmation */}
      {draftRows.length > 0 ? (
        <Card>
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <CardTitle>Validation &amp; Import Preview</CardTitle>
                <CardDescription>
                  Review row-level errors, warnings, and duplicates. Edit any cell
                  inline before confirming import.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="border-border bg-muted text-foreground">
                  Total: {report.totalRows}
                </Badge>
                <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Ready: {report.validCount}
                </Badge>
                <Badge
                  className={
                    report.errorCount > 0
                      ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300"
                      : "border-border bg-muted text-muted-foreground"
                  }
                >
                  Errors: {report.errorCount}
                </Badge>
                <Badge className="border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                  Warnings: {report.warningCount}
                </Badge>
                {report.duplicateCount > 0 ? (
                  <Badge className="border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
                    Duplicates: {report.duplicateCount}
                  </Badge>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ["all", `All (${report.totalRows})`],
                    ["errors", `Errors (${report.errorCount})`],
                    ["warnings", `Warnings (${report.warningCount})`],
                    ["valid", `Valid (${report.validCount})`],
                  ] as const
                ).map(([key, label]) => (
                  <Button
                    key={key}
                    type="button"
                    size="xs"
                    variant={filterMode === key ? "default" : "outline"}
                    onClick={() => {
                      setFilterMode(key);
                      setPage(1);
                    }}
                  >
                    {label}
                  </Button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={allowPartial}
                    onChange={(e) => setAllowPartial(e.target.checked)}
                    className="size-4 rounded border-border"
                  />
                  Skip invalid rows &amp; import valid only
                </label>

                <Button
                  type="button"
                  size="sm"
                  disabled={!canImport}
                  onClick={handleConfirmImport}
                >
                  {importing
                    ? "Importing..."
                    : `Confirm & Import ${report.validCount} Task${report.validCount === 1 ? "" : "s"}`}
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-3 p-0 pb-4">
            <datalist id="bulk-employee-codes">
              {employees
                .filter((e) => e.status === "active" && e.userId)
                .map((e) => (
                  <option key={e.employeeCode} value={e.employeeCode}>
                    {e.fullName}
                  </option>
                ))}
            </datalist>
            <datalist id="bulk-project-names">
              {projects
                .filter((p) => p.status !== "archived")
                .map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
            </datalist>
            <datalist id="bulk-client-names">
              {clients.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Task Title *</TableHead>
                  <TableHead>Employee ID *</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Start Date</TableHead>
                  <TableHead>Deadline *</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedRows.map((row) => (
                  <React.Fragment key={row.rowNumber}>
                    <TableRow
                      className={
                        !row.valid
                          ? "bg-rose-50/40 dark:bg-rose-950/15"
                          : row.warnings.length > 0
                            ? "bg-amber-50/30 dark:bg-amber-950/10"
                            : ""
                      }
                    >
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {row.rowNumber}
                      </TableCell>
                      <TableCell>
                        {!row.valid ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                            <XCircle className="size-3.5" />
                            Error
                          </span>
                        ) : row.warnings.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="size-3.5" />
                            Warn
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="size-3.5" />
                            Ready
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="min-w-48">
                        <Input
                          value={row.draft.title}
                          onChange={(e) =>
                            updateDraftCell(row.rowNumber, "title", e.target.value)
                          }
                          placeholder="Task title"
                          className="h-8 text-xs"
                        />
                      </TableCell>
                      <TableCell className="min-w-32">
                        <Input
                          list="bulk-employee-codes"
                          value={row.draft.employeeCode}
                          onChange={(e) =>
                            updateDraftCell(
                              row.rowNumber,
                              "employeeCode",
                              e.target.value
                            )
                          }
                          placeholder="EMP-0001"
                          className="h-8 font-mono text-xs"
                        />
                      </TableCell>
                      <TableCell className="min-w-36">
                        <Input
                          list="bulk-project-names"
                          value={row.draft.projectName}
                          onChange={(e) =>
                            updateDraftCell(
                              row.rowNumber,
                              "projectName",
                              e.target.value
                            )
                          }
                          placeholder="Project"
                          className="h-8 text-xs"
                        />
                      </TableCell>
                      <TableCell className="min-w-32">
                        <Input
                          list="bulk-client-names"
                          value={row.draft.clientName}
                          onChange={(e) =>
                            updateDraftCell(
                              row.rowNumber,
                              "clientName",
                              e.target.value
                            )
                          }
                          placeholder="Client"
                          className="h-8 text-xs"
                        />
                      </TableCell>
                      <TableCell className="min-w-28">
                        <Select
                          value={row.draft.priority.toLowerCase() || "medium"}
                          onChange={(e) =>
                            updateDraftCell(row.rowNumber, "priority", e.target.value)
                          }
                          className="h-8 text-xs"
                        >
                          <option value="low">low</option>
                          <option value="medium">medium</option>
                          <option value="high">high</option>
                          <option value="urgent">urgent</option>
                        </Select>
                      </TableCell>
                      <TableCell className="min-w-36">
                        <Input
                          value={row.draft.startDate}
                          onChange={(e) =>
                            updateDraftCell(row.rowNumber, "startDate", e.target.value)
                          }
                          placeholder="YYYY-MM-DD"
                          className="h-8 font-mono text-xs"
                        />
                      </TableCell>
                      <TableCell className="min-w-36">
                        <Input
                          value={row.draft.deadline}
                          onChange={(e) =>
                            updateDraftCell(row.rowNumber, "deadline", e.target.value)
                          }
                          placeholder="YYYY-MM-DD"
                          className="h-8 font-mono text-xs"
                        />
                      </TableCell>
                      <TableCell className="min-w-44">
                        <Input
                          value={row.draft.description}
                          onChange={(e) =>
                            updateDraftCell(
                              row.rowNumber,
                              "description",
                              e.target.value
                            )
                          }
                          placeholder="Instructions"
                          className="h-8 text-xs"
                        />
                      </TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => removeDraftRow(row.rowNumber)}
                          aria-label={`Remove row ${row.rowNumber}`}
                        >
                          <Trash2 className="size-3.5 text-muted-foreground" />
                        </Button>
                      </TableCell>
                    </TableRow>
                    {row.errors.length > 0 || row.warnings.length > 0 ? (
                      <TableRow className="bg-muted/20 hover:bg-muted/20">
                        <TableCell colSpan={11} className="py-1.5 px-4 text-[11px]">
                          {row.errors.map((err, i) => (
                            <div
                              key={`err-${i}`}
                              className="text-rose-600 dark:text-rose-400"
                            >
                              Error: {err}
                            </div>
                          ))}
                          {row.warnings.map((warn, i) => (
                            <div
                              key={`warn-${i}`}
                              className="text-amber-600 dark:text-amber-400"
                            >
                              Warning: {warn}
                            </div>
                          ))}
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </React.Fragment>
                ))}
              </TableBody>
            </Table>

            <div className="flex items-center justify-between px-4 text-xs text-muted-foreground">
              <span>
                Showing page {currentPage} of {totalPages} ({filteredRows.length} rows)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="size-3.5" />
                  Prev
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Recent Import Batches History */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Import Activity</CardTitle>
          <CardDescription>
            Audit history of CSV, Excel, and manual bulk task imports.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>File</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Imported</TableHead>
                <TableHead className="text-right">Failed</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentBatches.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="h-16 text-center text-xs text-muted-foreground"
                  >
                    No bulk imports executed yet.
                  </TableCell>
                </TableRow>
              ) : (
                recentBatches.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateTime(b.created_at, timezone)}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {b.source_type}
                    </TableCell>
                    <TableCell className="text-xs">
                      {b.file_name || "Manual entry"}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {b.total_rows}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
                      {b.imported_count}
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums text-rose-600 dark:text-rose-400">
                      {b.failed_count}
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={
                          b.status === "completed"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : b.status === "partial"
                              ? "border-amber-200 bg-amber-50 text-amber-700"
                              : "border-rose-200 bg-rose-50 text-rose-700"
                        }
                      >
                        {b.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
