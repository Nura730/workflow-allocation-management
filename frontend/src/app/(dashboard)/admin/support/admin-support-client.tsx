"use client";

import * as React from "react";
import Link from "next/link";
import { LifeBuoy, Search } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { TaskPriorityBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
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
import type { SupportTicket } from "@/types/database";

export interface AdminTicketRow extends SupportTicket {
  requesterName: string;
  assigneeName: string;
}

export function AdminSupportClient({
  tickets,
  timezone,
}: {
  tickets: AdminTicketRow[];
  timezone: string;
}) {
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [categoryFilter, setCategoryFilter] = React.useState("all");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (categoryFilter !== "all" && t.category !== categoryFilter)
        return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.requesterName.toLowerCase().includes(q)
      );
    });
  }, [tickets, search, statusFilter, categoryFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Support Tickets
        </h1>
        <p className="text-xs text-muted-foreground">
          Manage worker support requests, assign administrators, and track
          resolutions.
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subject or requester..."
            className="pl-8"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 w-44"
            aria-label="Filter tickets by status"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="waiting_for_response">Waiting for Response</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </Select>
          <Select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 w-40"
            aria-label="Filter tickets by category"
          >
            <option value="all">All Categories</option>
            <option value="task_access">Task Access</option>
            <option value="deadline_issue">Deadline Issue</option>
            <option value="submission_help">Submission Help</option>
            <option value="account_access">Account Access</option>
            <option value="technical">Technical</option>
            <option value="general">General</option>
          </Select>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Company Tickets ({filtered.length})</CardTitle>
          <CardDescription>Click a ticket to reply or update status.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Subject</TableHead>
                <TableHead>Requester</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Assigned</TableHead>
                <TableHead>Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="h-24 text-center text-xs text-muted-foreground"
                  >
                    <div className="inline-flex items-center gap-2">
                      <LifeBuoy className="size-4" />
                      No matching support tickets.
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">
                      <Link
                        href={`/admin/support/${t.id}`}
                        className="hover:underline"
                      >
                        {t.subject}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {t.requesterName}
                    </TableCell>
                    <TableCell className="text-xs capitalize text-muted-foreground">
                      {t.category.replace(/_/g, " ")}
                    </TableCell>
                    <TableCell>
                      <TaskPriorityBadge priority={t.priority} />
                    </TableCell>
                    <TableCell>
                      <Badge className="capitalize">
                        {t.status.replace(/_/g, " ")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {t.assigneeName}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateTime(t.updated_at, timezone)}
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
