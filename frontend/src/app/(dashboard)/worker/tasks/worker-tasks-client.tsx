"use client";

import * as React from "react";
import Link from "next/link";
import { type ColumnDef } from "@tanstack/react-table";
import { Eye } from "lucide-react";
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
import { Select } from "@/components/ui/select";
import type { TaskPriority, TaskStatus } from "@/types/database";

export interface WorkerTaskRow {
  id: string;
  project_id: string | null;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  deadline: string;
  is_recurring: boolean;
  submitted_at: string | null;
  approved_at: string | null;
  projectName: string;
}

type WorkerPresetId = "all" | "action" | "overdue" | "submitted" | "approved";

const WORKER_PRESETS: { id: WorkerPresetId; label: string }[] = [
  { id: "all", label: "All Tasks" },
  { id: "action", label: "Action Needed" },
  { id: "overdue", label: "Overdue" },
  { id: "submitted", label: "Pending Review" },
  { id: "approved", label: "Completed" },
];

export function WorkerTasksClient({
  tasks,
  timezone,
  defaultPreset,
}: {
  tasks: WorkerTaskRow[];
  timezone: string;
  defaultPreset?: string;
}) {
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [preset, setPreset] = React.useState<WorkerPresetId>(
    WORKER_PRESETS.some((p) => p.id === defaultPreset)
      ? (defaultPreset as WorkerPresetId)
      : "all"
  );
  const [drawerTaskId, setDrawerTaskId] = React.useState<string | null>(null);

  const filtered = React.useMemo(
    () =>
      tasks.filter((t) => {
        if (
          preset === "action" &&
          !["assigned", "in_progress", "changes_requested"].includes(t.status)
        ) {
          return false;
        }
        if (preset === "overdue" && !isTaskOverdue(t.deadline, t.status)) {
          return false;
        }
        if (preset === "submitted" && t.status !== "submitted") return false;
        if (preset === "approved" && t.status !== "approved") return false;
        if (statusFilter !== "all" && t.status !== statusFilter) return false;
        return true;
      }),
    [tasks, preset, statusFilter]
  );

  const columns: ColumnDef<WorkerTaskRow>[] = React.useMemo(
    () => [
      {
        accessorKey: "title",
        header: "Task",
        cell: ({ row }) => (
          <div className="min-w-[180px]">
            <Link
              href={`/worker/tasks/${row.original.id}`}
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
        accessorKey: "priority",
        header: "Priority",
        cell: ({ row }) => (
          <TaskPriorityBadge priority={row.original.priority} />
        ),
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
        id: "open",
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
              href={`/worker/tasks/${row.original.id}`}
              className="rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
            >
              Open Task
            </Link>
          </div>
        ),
      },
    ],
    [timezone]
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="My Tasks"
        description="Tasks assigned specifically to you. Assignments and deadlines are controlled by your administrator."
        breadcrumbs={[
          { label: "Workspace", href: "/worker" },
          { label: "My Tasks" },
        ]}
      />

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Task presets">
        {WORKER_PRESETS.map((p) => {
          const active = preset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={cn(
                "inline-flex h-7 items-center rounded-full border px-3 text-xs font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        initialPageSize={25}
        searchPlaceholder="Search my tasks or project..."
        toolbarExtra={
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 w-44"
            aria-label="Filter by status"
          >
            <option value="all">All Statuses</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="submitted">Pending Review</option>
            <option value="changes_requested">Changes Requested</option>
            <option value="approved">Approved</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        }
      />

      <TaskQuickDrawer
        taskId={drawerTaskId}
        detailBasePath="/worker/tasks"
        timezone={timezone}
        onClose={() => setDrawerTaskId(null)}
      />
    </div>
  );
}
