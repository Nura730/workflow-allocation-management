"use client";

import * as React from "react";
import Link from "next/link";
import { type ColumnDef } from "@tanstack/react-table";
import { isTaskOverdue } from "@/lib/permissions/roles";
import { formatDateTime } from "@/lib/format";
import { DataTable } from "@/components/shared/data-table";
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from "@/components/shared/status-badge";
import { Select } from "@/components/ui/select";
import type { Task, TaskStatus } from "@/types/database";

export interface WorkerTaskRow extends Task {
  projectName: string;
}

export function WorkerTasksClient({
  tasks,
  timezone,
}: {
  tasks: WorkerTaskRow[];
  timezone: string;
}) {
  const [statusFilter, setStatusFilter] = React.useState("all");

  const filtered = React.useMemo(
    () =>
      tasks.filter((t) =>
        statusFilter === "all" ? true : t.status === statusFilter
      ),
    [tasks, statusFilter]
  );

  const columns: ColumnDef<WorkerTaskRow>[] = React.useMemo(
    () => [
      {
        accessorKey: "title",
        header: "Task",
        cell: ({ row }) => (
          <div>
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
        id: "open",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <Link
            href={`/worker/tasks/${row.original.id}`}
            className="rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
          >
            Open Task
          </Link>
        ),
      },
    ],
    [timezone]
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">My Tasks</h1>
        <p className="text-xs text-muted-foreground">
          Tasks assigned specifically to you. Assignments and deadlines are
          managed by your administrator.
        </p>
      </div>

      <DataTable
        columns={columns}
        data={filtered}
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
    </div>
  );
}
