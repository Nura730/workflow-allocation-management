"use client";

import * as React from "react";
import Link from "next/link";
import { type ColumnDef } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { createTaskAction } from "@/features/tasks/actions";
import type { ActionState } from "@/features/auth/actions";
import { isTaskOverdue } from "@/lib/permissions/roles";
import { formatDateTime } from "@/lib/format";
import { DataTable } from "@/components/shared/data-table";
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
import type { CompanyMember, Project, Task, TaskStatus } from "@/types/database";

export interface AdminTaskRow extends Task {
  assigneeName: string;
  assigneeCode: string;
  projectName: string;
}

const initialState: ActionState = {};

export function TasksClient({
  tasks,
  workers,
  projects,
  timezone,
  defaultOpenCreate = false,
  defaultDeadline,
}: {
  tasks: AdminTaskRow[];
  workers: CompanyMember[];
  projects: Project[];
  timezone: string;
  defaultOpenCreate?: boolean;
  defaultDeadline: string;
}) {
  const [createOpen, setCreateOpen] = React.useState(defaultOpenCreate);
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [priorityFilter, setPriorityFilter] = React.useState("all");
  const [isRecurring, setIsRecurring] = React.useState(false);

  const [state, formAction, isPending] = React.useActionState(
    createTaskAction,
    initialState
  );

  const filtered = React.useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      return true;
    });
  }, [tasks, statusFilter, priorityFilter]);

  const columns: ColumnDef<AdminTaskRow>[] = React.useMemo(
    () => [
      {
        accessorKey: "title",
        header: "Task",
        cell: ({ row }) => (
          <div>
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
            status={row.original.status as TaskStatus}
            isOverdue={isTaskOverdue(
              row.original.deadline,
              row.original.status as TaskStatus
            )}
          />
        ),
      },
      {
        accessorKey: "deadline",
        header: "Deadline",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatDateTime(row.original.deadline, timezone)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <Link
            href={`/admin/tasks/${row.original.id}`}
            className="rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
          >
            Open
          </Link>
        ),
      },
    ],
    [timezone]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Task Allocations
          </h1>
          <p className="text-xs text-muted-foreground">
            Create independent tasks, assign one worker per task, set
            deadlines, and track delivery.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            Bulk Import / Entry
          </Link>
          <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="size-3.5" />
            Allocate Task
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filtered}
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
        onClose={() => setCreateOpen(false)}
        title="Allocate New Task"
        description="Every task is an independent record assigned to one worker."
      >
        <form action={formAction} className="space-y-3.5">
          {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
          {state.success ? <Alert variant="success">{state.success}</Alert> : null}

          <div className="space-y-1">
            <Label htmlFor="title">Task Title</Label>
            <Input
              id="title"
              name="title"
              required
              placeholder="e.g., Q4 Client Reconciliation Sheet"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="description">Instructions / Scope</Label>
            <Textarea
              id="description"
              name="description"
              rows={3}
              placeholder="Clear deliverables, naming conventions, and checklist..."
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="assignedTo">Assign Worker</Label>
              <Select id="assignedTo" name="assignedTo" required defaultValue="">
                <option value="" disabled>
                  Select active member...
                </option>
                {workers
                  .filter((w) => w.user_id && w.status === "active")
                  .map((w) => (
                    <option key={w.id} value={w.user_id!}>
                      {w.full_name} ({w.employee_code})
                    </option>
                  ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="projectId">Project</Label>
              <Select id="projectId" name="projectId" defaultValue="">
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
                name="deadline"
                type="datetime-local"
                defaultValue={defaultDeadline}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="priority">Priority</Label>
              <Select id="priority" name="priority" defaultValue="medium">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="status">Initial Status</Label>
              <Select id="status" name="status" defaultValue="assigned">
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
              name="customFields"
              rows={2}
              placeholder={"Client Region: South\nDeliverable Format: Google Sheet"}
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              id="isRecurring"
              type="checkbox"
              checked={isRecurring}
              onChange={(e) => setIsRecurring(e.target.checked)}
              className="size-4 rounded border-border"
            />
            <input
              type="hidden"
              name="isRecurring"
              value={isRecurring ? "true" : "false"}
            />
            <Label htmlFor="isRecurring">Mark as recurring task template rule</Label>
          </div>

          {isRecurring ? (
            <div className="space-y-1">
              <Label htmlFor="recurrenceRule">Recurrence Frequency</Label>
              <Select id="recurrenceRule" name="recurrenceRule" defaultValue="weekly">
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
            <Button type="submit" disabled={isPending}>
              {isPending ? "Assigning..." : "Create & Assign"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
