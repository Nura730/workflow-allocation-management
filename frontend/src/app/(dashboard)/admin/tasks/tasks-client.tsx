"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { type ColumnDef } from "@tanstack/react-table";
import { Eye, Plus, Sparkles, X } from "lucide-react";
import {
  bulkUpdateTasksAction,
  createTaskAction,
} from "@/features/tasks/actions";
import type { ActionState } from "@/features/auth/actions";
import { isTaskOverdue } from "@/lib/permissions/roles";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DataTable } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { TaskQuickDrawer } from "@/components/shared/task-quick-drawer";
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import type { TaskAssigneeOption, TaskProjectOption } from "./page";
import type { TaskPriority, TaskStatus } from "@/types/database";

export interface AdminTaskRow {
  id: string;
  project_id: string | null;
  assigned_to: string;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  start_date: string | null;
  deadline: string;
  is_recurring: boolean;
  submitted_at: string | null;
  approved_at: string | null;
  created_at: string;
  assigneeName: string;
  assigneeCode: string;
  projectName: string;
}

type FilterPresetId =
  | "all"
  | "overdue"
  | "submitted"
  | "changes_requested"
  | "urgent";

const createTaskFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Task title must be at least 2 characters")
    .max(200),
  description: z.string().trim().max(4000).optional(),
  assignedTo: z.string().uuid("Select an active employee"),
  projectId: z.string().optional(),
  deadline: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), "Select a valid deadline"),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  status: z.enum(["assigned", "draft"]),
  customFields: z.string().optional(),
  isRecurring: z.boolean().optional(),
  recurrenceRule: z.string().optional(),
});

type CreateTaskFormValues = z.infer<typeof createTaskFormSchema>;

const PRESETS: { id: FilterPresetId; label: string }[] = [
  { id: "all", label: "All Tasks" },
  { id: "overdue", label: "Overdue" },
  { id: "submitted", label: "Pending Review" },
  { id: "changes_requested", label: "Changes Requested" },
  { id: "urgent", label: "Urgent & High" },
];

export function TasksClient({
  tasks,
  totalCount,
  workers,
  projects,
  timezone,
  defaultOpenCreate = false,
  defaultPreset,
  defaultDeadline,
}: {
  tasks: AdminTaskRow[];
  totalCount: number;
  workers: TaskAssigneeOption[];
  projects: TaskProjectOption[];
  timezone: string;
  defaultOpenCreate?: boolean;
  defaultPreset?: string;
  defaultDeadline: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [createOpen, setCreateOpen] = React.useState(defaultOpenCreate);
  const [drawerTaskId, setDrawerTaskId] = React.useState<string | null>(null);
  const [preset, setPreset] = React.useState<FilterPresetId>(
    PRESETS.some((p) => p.id === defaultPreset)
      ? (defaultPreset as FilterPresetId)
      : "all"
  );
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [priorityFilter, setPriorityFilter] = React.useState("all");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [bulkPriority, setBulkPriority] = React.useState("");
  const [bulkStatus, setBulkStatus] = React.useState("");
  const [bulkConfirmOpen, setBulkConfirmOpen] = React.useState(false);
  const [bulkPending, setBulkPending] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const form = useForm<CreateTaskFormValues>({
    resolver: zodResolver(createTaskFormSchema),
    defaultValues: {
      title: "",
      description: "",
      assignedTo: "",
      projectId: "",
      deadline: defaultDeadline,
      priority: "medium",
      status: "assigned",
      customFields: "",
      isRecurring: false,
      recurrenceRule: "weekly",
    },
  });

  const isRecurring = useWatch({ control: form.control, name: "isRecurring" });
  const selectedAssigneeId = useWatch({
    control: form.control,
    name: "assignedTo",
  });
  const isSubmitting = form.formState.isSubmitting;

  const activeWorkloadByWorker = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tasks) {
      if (
        t.status === "assigned" ||
        t.status === "in_progress" ||
        t.status === "changes_requested"
      ) {
        counts.set(t.assigned_to, (counts.get(t.assigned_to) ?? 0) + 1);
      }
    }
    return counts;
  }, [tasks]);

  const selectedAssigneeLoad = selectedAssigneeId
    ? activeWorkloadByWorker.get(selectedAssigneeId) ?? 0
    : 0;

  const filtered = React.useMemo(() => {
    return tasks.filter((t) => {
      if (preset === "overdue" && !isTaskOverdue(t.deadline, t.status)) {
        return false;
      }
      if (preset === "submitted" && t.status !== "submitted") return false;
      if (preset === "changes_requested" && t.status !== "changes_requested") {
        return false;
      }
      if (
        preset === "urgent" &&
        t.priority !== "urgent" &&
        t.priority !== "high"
      ) {
        return false;
      }
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) {
        return false;
      }
      return true;
    });
  }, [tasks, preset, statusFilter, priorityFilter]);

  const selectedSet = React.useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected =
    filtered.length > 0 && filtered.every((row) => selectedSet.has(row.id));

  function toggleRowSelection(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleAllVisible() {
    if (allVisibleSelected) {
      const visibleSet = new Set(filtered.map((r) => r.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set(selectedIds);
      for (const row of filtered.slice(0, 100)) {
        merged.add(row.id);
      }
      setSelectedIds(Array.from(merged));
    }
  }

  async function onCreateSubmit(values: CreateTaskFormValues) {
    setServerError(null);
    const fd = new FormData();
    fd.set("title", values.title);
    fd.set("description", values.description ?? "");
    fd.set("assignedTo", values.assignedTo);
    fd.set("projectId", values.projectId ?? "");
    fd.set("deadline", values.deadline);
    fd.set("priority", values.priority);
    fd.set("status", values.status);
    fd.set("customFields", values.customFields ?? "");
    fd.set("isRecurring", values.isRecurring ? "true" : "false");
    if (values.isRecurring && values.recurrenceRule) {
      fd.set("recurrenceRule", values.recurrenceRule);
    }

    const res: ActionState = await createTaskAction({}, fd);
    if (res.error) {
      setServerError(res.error);
      toast.error("Could not create task", res.error);
      return;
    }

    toast.success("Task assigned", res.success);
    form.reset({
      title: "",
      description: "",
      assignedTo: "",
      projectId: "",
      deadline: defaultDeadline,
      priority: "medium",
      status: "assigned",
      customFields: "",
      isRecurring: false,
      recurrenceRule: "weekly",
    });
    setCreateOpen(false);
    router.refresh();
  }

  async function handleBulkUpdateConfirm() {
    if (selectedIds.length === 0 || (!bulkPriority && !bulkStatus)) return;
    setBulkPending(true);
    try {
      const res = await bulkUpdateTasksAction({
        taskIds: selectedIds.slice(0, 100),
        priority: bulkPriority || undefined,
        status: bulkStatus || undefined,
      });
      if (res.error) {
        toast.error("Bulk update failed", res.error);
      } else {
        toast.success("Tasks updated", res.success);
        setSelectedIds([]);
        setBulkPriority("");
        setBulkStatus("");
        setBulkConfirmOpen(false);
        router.refresh();
      }
    } finally {
      setBulkPending(false);
    }
  }

  const columns: ColumnDef<AdminTaskRow>[] = React.useMemo(
    () => [
      {
        id: "select",
        enableSorting: false,
        enableHiding: false,
        header: () => (
          <input
            type="checkbox"
            checked={allVisibleSelected}
            onChange={toggleAllVisible}
            aria-label="Select visible tasks"
            className="size-3.5 rounded border-border"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={selectedSet.has(row.original.id)}
            onChange={() => toggleRowSelection(row.original.id)}
            aria-label={`Select task ${row.original.title}`}
            className="size-3.5 rounded border-border"
          />
        ),
      },
      {
        accessorKey: "title",
        header: "Task",
        cell: ({ row }) => (
          <div className="min-w-[180px]">
            <Link
              href={`/admin/tasks/${row.original.id}`}
              className="font-medium hover:underline"
            >
              {row.original.title}
            </Link>
            <div className="text-xs text-muted-foreground">
              {row.original.projectName}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "assigneeName",
        header: "Assigned To",
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium">{row.original.assigneeName}</div>
            <div className="font-mono text-[11px] text-muted-foreground">
              {row.original.assigneeCode}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "priority",
        header: "Priority",
        cell: ({ row }) => <TaskPriorityBadge priority={row.original.priority} />,
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <TaskStatusBadge
            status={row.original.status}
            isOverdue={isTaskOverdue(
              row.original.deadline,
              row.original.status
            )}
          />
        ),
      },
      {
        accessorKey: "deadline",
        header: "Deadline",
        cell: ({ row }) => (
          <span className="text-xs whitespace-nowrap text-muted-foreground">
            {formatDateTime(row.original.deadline, timezone)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              title="Quick view"
              aria-label={`Quick view ${row.original.title}`}
              onClick={() => setDrawerTaskId(row.original.id)}
            >
              <Eye className="size-3.5" />
            </Button>
            <Link
              href={`/admin/tasks/${row.original.id}`}
              className="rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
            >
              Open
            </Link>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [timezone, allVisibleSelected, selectedSet, filtered]
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Task Allocations"
        description={`Manage ${totalCount} independent company allocation${totalCount === 1 ? "" : "s"}, deadlines, and worker progress.`}
        breadcrumbs={[
          { label: "Operations", href: "/admin" },
          { label: "Task Allocations" },
        ]}
        actions={
          <>
            <Link
              href="/admin/task-templates"
              className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
            >
              Templates
            </Link>
            <Link
              href="/admin/tasks/recurring"
              className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
            >
              Recurring
            </Link>
            <Link
              href="/admin/tasks/bulk"
              className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
            >
              Bulk Import
            </Link>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setServerError(null);
                setCreateOpen(true);
              }}
            >
              <Plus className="size-3.5" />
              Allocate Task
            </Button>
          </>
        }
      />

      {/* Saved Filter Presets */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Task filter presets">
        {PRESETS.map((p) => {
          const active = preset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {p.id === "overdue" ? <Sparkles className="size-3 opacity-80" /> : null}
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 ? (
        <div className="wf-fade-up flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/60 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-medium">
            <span>{selectedIds.length} selected</span>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={bulkPriority}
              onChange={(e) => setBulkPriority(e.target.value)}
              className="h-8 w-36 text-xs"
              aria-label="Bulk priority"
            >
              <option value="">Set Priority…</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
            <Select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
              className="h-8 w-40 text-xs"
              aria-label="Bulk status"
            >
              <option value="">Set Status…</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="approved">Approved</option>
              <option value="cancelled">Cancelled</option>
            </Select>
            <Button
              type="button"
              size="xs"
              disabled={!bulkPriority && !bulkStatus}
              onClick={() => setBulkConfirmOpen(true)}
            >
              Apply to {selectedIds.length}
            </Button>
          </div>
        </div>
      ) : null}

      <DataTable
        columns={columns}
        data={filtered}
        initialPageSize={25}
        searchPlaceholder="Search task title, project, or worker..."
        toolbarExtra={
          <>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-40"
              aria-label="Filter by task status"
            >
              <option value="all">All Statuses</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="submitted">Pending Review</option>
              <option value="changes_requested">Changes Requested</option>
              <option value="approved">Approved</option>
              <option value="draft">Draft</option>
              <option value="cancelled">Cancelled</option>
            </Select>
            <Select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="h-9 w-36"
              aria-label="Filter by priority"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
          </>
        }
      />

      <Modal
        open={createOpen}
        onClose={() => {
          if (form.formState.isDirty && !isSubmitting) {
            setCreateOpen(false);
          } else {
            setCreateOpen(false);
          }
        }}
        title="Allocate New Task"
        description="Every task is an independent record assigned to one worker."
      >
        <form
          onSubmit={form.handleSubmit(onCreateSubmit)}
          className="space-y-3.5"
          noValidate
        >
          {serverError ? <Alert variant="destructive">{serverError}</Alert> : null}

          <div className="space-y-1">
            <Label htmlFor="title">Task Title</Label>
            <Input
              id="title"
              placeholder="e.g., Q4 Client Reconciliation Sheet"
              aria-invalid={Boolean(form.formState.errors.title)}
              {...form.register("title")}
            />
            {form.formState.errors.title ? (
              <p className="text-[11px] text-destructive" role="alert">
                {form.formState.errors.title.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <Label htmlFor="description">Instructions / Scope</Label>
            <Textarea
              id="description"
              rows={3}
              placeholder="Clear deliverables, naming conventions, and checklist..."
              {...form.register("description")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="assignedTo">Assign Worker</Label>
              <Select
                id="assignedTo"
                aria-invalid={Boolean(form.formState.errors.assignedTo)}
                {...form.register("assignedTo")}
              >
                <option value="">Select active member...</option>
                {workers
                  .filter((w) => w.user_id && w.status === "active")
                  .map((w) => {
                    const activeLoad =
                      activeWorkloadByWorker.get(w.user_id!) ?? 0;
                    return (
                      <option key={w.id} value={w.user_id!}>
                        {w.full_name} ({w.employee_code}) · {activeLoad} active
                      </option>
                    );
                  })}
              </Select>
              {selectedAssigneeLoad >= 5 ? (
                <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  Workload advisory: employee currently has{" "}
                  {selectedAssigneeLoad} active allocations.
                </p>
              ) : null}
              {form.formState.errors.assignedTo ? (
                <p className="text-[11px] text-destructive" role="alert">
                  {form.formState.errors.assignedTo.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-1">
              <Label htmlFor="projectId">Project</Label>
              <Select id="projectId" {...form.register("projectId")}>
                <option value="">General / No Project</option>
                {projects
                  .filter((p) => p.status !== "archived")
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="deadline">Deadline</Label>
              <Input
                id="deadline"
                type="datetime-local"
                aria-invalid={Boolean(form.formState.errors.deadline)}
                {...form.register("deadline")}
              />
              {form.formState.errors.deadline ? (
                <p className="text-[11px] text-destructive" role="alert">
                  {form.formState.errors.deadline.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-1">
              <Label htmlFor="priority">Priority</Label>
              <Select id="priority" {...form.register("priority")}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="status">Initial Status</Label>
              <Select id="status" {...form.register("status")}>
                <option value="assigned">Assigned</option>
                <option value="draft">Draft</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="customFields">
              Custom Fields (optional — one &quot;Key: Value&quot; per line)
            </Label>
            <Textarea
              id="customFields"
              rows={2}
              placeholder={"Client Region: South\nDeliverable Format: Google Sheet"}
              {...form.register("customFields")}
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              id="isRecurring"
              type="checkbox"
              className="size-4 rounded border-border"
              {...form.register("isRecurring")}
            />
            <Label htmlFor="isRecurring">Mark as recurring task template rule</Label>
          </div>

          {isRecurring ? (
            <div className="space-y-1">
              <Label htmlFor="recurrenceRule">Recurrence Frequency</Label>
              <Select id="recurrenceRule" {...form.register("recurrenceRule")}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </Select>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Close
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {isSubmitting ? "Assigning..." : "Create & Assign"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={bulkConfirmOpen}
        onClose={() => setBulkConfirmOpen(false)}
        onConfirm={handleBulkUpdateConfirm}
        loading={bulkPending}
        tone={bulkStatus === "cancelled" ? "destructive" : "default"}
        title={`Update ${selectedIds.length} selected task(s)?`}
        description={`This will apply ${bulkPriority ? `priority "${bulkPriority}"` : ""}${bulkPriority && bulkStatus ? " and " : ""}${bulkStatus ? `status "${bulkStatus.replace("_", " ")}"` : ""} across the selected allocations and record an audit event.`}
        confirmLabel="Confirm Batch Update"
      />

      <TaskQuickDrawer
        taskId={drawerTaskId}
        detailBasePath="/admin/tasks"
        timezone={timezone}
        onClose={() => setDrawerTaskId(null)}
      />
    </div>
  );
}
