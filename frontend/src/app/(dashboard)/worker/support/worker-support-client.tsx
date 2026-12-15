"use client";

import * as React from "react";
import Link from "next/link";
import { LifeBuoy, Plus, Search } from "lucide-react";
import { createSupportTicketAction } from "@/features/support/actions";
import type { ActionState } from "@/features/auth/actions";
import { formatDateTime } from "@/lib/format";
import { TaskPriorityBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { SupportTicket } from "@/types/database";

const initialState: ActionState = {};

export function WorkerSupportClient({
  tickets,
  timezone,
}: {
  tickets: SupportTicket[];
  timezone: string;
}) {
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [createOpen, setCreateOpen] = React.useState(false);

  const [state, formAction, isPending] = React.useActionState(
    createSupportTicketAction,
    initialState
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [tickets, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Support Tickets
          </h1>
          <p className="text-xs text-muted-foreground">
            Submit help requests to administrators and track replies.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="size-3.5" />
          New Support Ticket
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search my tickets..."
            className="pl-8"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 w-44"
          aria-label="Filter my tickets by status"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="waiting_for_response">Waiting for Response</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </Select>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>My Tickets ({filtered.length})</CardTitle>
          <CardDescription>Click any ticket to reply or upload files.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center py-8 text-center text-xs text-muted-foreground">
              <LifeBuoy className="mb-2 size-5" />
              No support tickets found.
            </div>
          ) : (
            filtered.map((t) => (
              <Link
                key={t.id}
                href={`/worker/support/${t.id}`}
                className="flex flex-col gap-2 py-3 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{t.subject}</div>
                  <p className="text-xs text-muted-foreground">
                    {t.category.replace(/_/g, " ")} · Updated{" "}
                    {formatDateTime(t.updated_at, timezone)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <TaskPriorityBadge priority={t.priority} />
                  <Badge className="capitalize">
                    {t.status.replace(/_/g, " ")}
                  </Badge>
                </div>
              </Link>
            ))
          )}
        </CardContent>
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Support Ticket"
        description="Describe your issue clearly. You can attach files after opening the ticket."
      >
        <form action={formAction} className="space-y-3.5">
          {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
          {state.success ? <Alert variant="success">{state.success}</Alert> : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="t-cat">Category</Label>
              <Select id="t-cat" name="category" defaultValue="general">
                <option value="task_access">Task Access</option>
                <option value="deadline_issue">Deadline Issue</option>
                <option value="submission_help">Submission Help</option>
                <option value="account_access">Account Access</option>
                <option value="technical">Technical</option>
                <option value="general">General</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="t-prio">Priority</Label>
              <Select id="t-prio" name="priority" defaultValue="medium">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="t-subj">Subject *</Label>
            <Input
              id="t-subj"
              name="subject"
              required
              placeholder="Brief summary of the issue"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="t-desc">Description *</Label>
            <Textarea
              id="t-desc"
              name="description"
              rows={4}
              required
              placeholder="Provide details, task name, or steps to reproduce..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Close
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Submitting..." : "Submit Ticket"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
