"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Download, Paperclip, Send, Upload } from "lucide-react";
import {
  addSupportTicketCommentAction,
  updateSupportTicketAction,
} from "@/features/support/actions";
import type { ActionState } from "@/features/auth/actions";
import { formatDateTime } from "@/lib/format";
import { TaskPriorityBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  CompanyMember,
  SupportTicket,
  SupportTicketAttachment,
  SupportTicketComment,
  SupportTicketStatus,
} from "@/types/database";

const TICKET_STATUS_META: Record<
  SupportTicketStatus,
  { label: string; className: string }
> = {
  open: {
    label: "Open",
    className: "border-blue-200 bg-blue-50 text-blue-700",
  },
  in_progress: {
    label: "In Progress",
    className: "border-amber-200 bg-amber-50 text-amber-700",
  },
  waiting_for_response: {
    label: "Waiting for Response",
    className: "border-violet-200 bg-violet-50 text-violet-700",
  },
  resolved: {
    label: "Resolved",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  closed: {
    label: "Closed",
    className: "border-border bg-muted text-muted-foreground",
  },
};

const initialState: ActionState = {};

export function SupportTicketDetailClient({
  ticket,
  comments,
  attachments,
  admins,
  authorNames,
  isAdminView,
  currentUserId,
  timezone,
}: {
  ticket: SupportTicket;
  comments: SupportTicketComment[];
  attachments: SupportTicketAttachment[];
  admins: CompanyMember[];
  authorNames: Record<string, string>;
  isAdminView: boolean;
  currentUserId: string;
  timezone: string;
}) {
  const router = useRouter();
  const [updateState, updateAction, updatePending] = React.useActionState(
    updateSupportTicketAction,
    initialState
  );
  const [replyState, replyAction, replyPending] = React.useActionState(
    addSupportTicketCommentAction,
    initialState
  );
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = React.useState<string | null>(null);
  const replyFormRef = React.useRef<HTMLFormElement>(null);

  React.useEffect(() => {
    if (replyState.success) {
      replyFormRef.current?.reset();
    }
  }, [replyState.success]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadError(null);
    setUploadSuccess(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/support/tickets/${ticket.id}/attachments`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setUploadError(json.error ?? "Upload failed.");
        return;
      }
      setUploadSuccess(`Uploaded ${file.name}.`);
      router.refresh();
    } catch {
      setUploadError("Network error while uploading attachment.");
    } finally {
      setUploading(false);
    }
  }

  const statusMeta = TICKET_STATUS_META[ticket.status];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-semibold tracking-tight">
            {ticket.subject}
          </h1>
          <TaskPriorityBadge priority={ticket.priority} />
          <Badge className={statusMeta.className}>{statusMeta.label}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          Category: {ticket.category.replace(/_/g, " ")} · Created by{" "}
          {authorNames[ticket.created_by] ?? "Member"} ·{" "}
          {formatDateTime(ticket.created_at, timezone)}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardHeader>
              <CardTitle>Issue Description</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="whitespace-pre-wrap leading-relaxed">
                {ticket.description}
              </p>
              {ticket.resolution_notes ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-xs dark:border-emerald-900 dark:bg-emerald-950/40">
                  <strong>Resolution Notes:</strong> {ticket.resolution_notes}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Conversation ({comments.length})</CardTitle>
              <CardDescription>
                Replies between the requester and support administrators.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2.5">
                {comments.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No replies yet.
                  </p>
                ) : (
                  comments.map((c) => (
                    <div
                      key={c.id}
                      className={`rounded-lg border p-3 text-xs ${
                        c.author_id === currentUserId
                          ? "border-foreground/20 bg-muted/40"
                          : "border-border bg-card"
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          {authorNames[c.author_id] ?? "Member"}
                        </span>
                        <span>{formatDateTime(c.created_at, timezone)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
                    </div>
                  ))
                )}
              </div>

              <form ref={replyFormRef} action={replyAction} className="space-y-2.5 border-t border-border pt-3">
                <input type="hidden" name="ticketId" value={ticket.id} />
                {replyState.error ? (
                  <Alert variant="destructive">{replyState.error}</Alert>
                ) : null}
                {replyState.success ? (
                  <Alert variant="success">{replyState.success}</Alert>
                ) : null}
                <Label htmlFor="ticket-reply">Add Reply</Label>
                <Textarea
                  id="ticket-reply"
                  name="body"
                  rows={3}
                  required
                  placeholder="Write a reply..."
                />
                <Button type="submit" size="sm" disabled={replyPending}>
                  <Send className="size-3.5" />
                  {replyPending ? "Sending..." : "Send Reply"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          {isAdminView ? (
            <Card>
              <CardHeader>
                <CardTitle>Admin Ticket Management</CardTitle>
                <CardDescription>
                  Update status, assign an admin, or record resolution notes.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={updateAction} className="space-y-3.5">
                  <input type="hidden" name="ticketId" value={ticket.id} />
                  {updateState.error ? (
                    <Alert variant="destructive">{updateState.error}</Alert>
                  ) : null}
                  {updateState.success ? (
                    <Alert variant="success">{updateState.success}</Alert>
                  ) : null}

                  <div className="space-y-1">
                    <Label htmlFor="ticket-status">Status</Label>
                    <Select
                      id="ticket-status"
                      name="status"
                      defaultValue={ticket.status}
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="waiting_for_response">
                        Waiting for Response
                      </option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="ticket-assignee">Assigned Administrator</Label>
                    <Select
                      id="ticket-assignee"
                      name="assignedTo"
                      defaultValue={ticket.assigned_to ?? ""}
                    >
                      <option value="">Unassigned</option>
                      {admins
                        .filter((a) => a.user_id)
                        .map((a) => (
                          <option key={a.id} value={a.user_id!}>
                            {a.full_name} ({a.employee_code})
                          </option>
                        ))}
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="ticket-res">Resolution Notes</Label>
                    <Textarea
                      id="ticket-res"
                      name="resolutionNotes"
                      defaultValue={ticket.resolution_notes ?? ""}
                      rows={3}
                    />
                  </div>

                  <Button type="submit" size="sm" disabled={updatePending}>
                    {updatePending ? "Updating..." : "Save Ticket Update"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Ticket Status</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status:</span>
                  <Badge className={statusMeta.className}>
                    {statusMeta.label}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Assigned To:</span>
                  <span>
                    {ticket.assigned_to
                      ? (authorNames[ticket.assigned_to] ?? "Administrator")
                      : "Unassigned"}
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Attachments ({attachments.length})</CardTitle>
              <CardDescription>
                Stored privately in Supabase Storage (PNG, JPEG, WEBP, PDF, TXT,
                CSV up to 5 MB).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {uploadError ? (
                <Alert variant="destructive">{uploadError}</Alert>
              ) : null}
              {uploadSuccess ? (
                <Alert variant="success">{uploadSuccess}</Alert>
              ) : null}

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted">
                <Upload className="size-3.5" />
                {uploading ? "Uploading..." : "Upload Attachment"}
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.csv"
                  disabled={uploading}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              {attachments.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No attachments uploaded.
                </p>
              ) : (
                <div className="space-y-2">
                  {attachments.map((att) => (
                    <a
                      key={att.id}
                      href={`/api/support/tickets/${ticket.id}/attachments?attachmentId=${att.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-lg border border-border p-2.5 text-xs hover:bg-muted/40"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Paperclip className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate font-medium">
                          {att.file_name}
                        </span>
                      </span>
                      <Download className="size-3.5 shrink-0 text-muted-foreground" />
                    </a>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
