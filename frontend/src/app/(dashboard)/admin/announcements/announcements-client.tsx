"use client";

import * as React from "react";
import { Archive, Megaphone, Pencil, Plus, RotateCcw, Search } from "lucide-react";
import {
  saveAnnouncementAction,
  setAnnouncementStatusAction,
} from "@/features/announcements/actions";
import type { ActionState } from "@/features/auth/actions";
import { formatDateTime } from "@/lib/format";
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
import type { Announcement, Department } from "@/types/database";

export interface AdminAnnouncementRow extends Announcement {
  readCount: number;
}

const initialState: ActionState = {};

export function AdminAnnouncementsClient({
  announcements,
  departments,
  timezone,
}: {
  announcements: AdminAnnouncementRow[];
  departments: Department[];
  timezone: string;
}) {
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<AdminAnnouncementRow | null>(null);

  const [targetScope, setTargetScope] = React.useState<"all" | "departments">("all");
  const [publishMode, setPublishMode] = React.useState<"now" | "schedule" | "draft">("now");

  const [state, formAction, isPending] = React.useActionState(
    saveAnnouncementAction,
    initialState
  );

  const deptMap = React.useMemo(
    () => new Map(departments.map((d) => [d.id, d.name])),
    [departments]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return announcements.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q)
      );
    });
  }, [announcements, search, statusFilter]);

  function openCreate() {
    setEditTarget(null);
    setTargetScope("all");
    setPublishMode("now");
    setCreateOpen(true);
  }

  function openEdit(a: AdminAnnouncementRow) {
    setCreateOpen(false);
    setEditTarget(a);
    setTargetScope(a.target_scope === "departments" ? "departments" : "all");
    setPublishMode(
      a.status === "draft"
        ? "draft"
        : a.status === "scheduled"
          ? "schedule"
          : "now"
    );
  }

  const modalOpen = createOpen || Boolean(editTarget);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Announcements</h1>
          <p className="text-xs text-muted-foreground">
            Publish or schedule company-wide or department-targeted notices and
            track employee acknowledgement.
          </p>
        </div>
        <Button type="button" size="sm" onClick={openCreate}>
          <Plus className="size-3.5" />
          New Announcement
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search announcements..."
            className="pl-8"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 w-44"
          aria-label="Filter announcements by status"
        >
          <option value="all">All Statuses</option>
          <option value="published">Published</option>
          <option value="scheduled">Scheduled</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center py-10 text-center text-xs text-muted-foreground">
            <Megaphone className="mb-2 size-5" />
            No announcements match the current filter.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((a) => (
            <Card key={a.id}>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{a.title}</CardTitle>
                    <Badge
                      className={
                        a.status === "published"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : a.status === "scheduled"
                            ? "border-blue-200 bg-blue-50 text-blue-700"
                            : "border-border bg-muted text-muted-foreground"
                      }
                    >
                      {a.status}
                    </Badge>
                  </div>
                  <CardDescription className="mt-1">
                    Audience:{" "}
                    {a.target_scope === "departments"
                      ? (a.target_department_ids ?? [])
                          .map((id) => deptMap.get(id) ?? "Dept")
                          .join(", ")
                      : "All Employees"}{" "}
                    · Published:{" "}
                    {formatDateTime(a.published_at ?? a.created_at, timezone)} ·{" "}
                    {a.readCount} read
                  </CardDescription>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => openEdit(a)}
                  >
                    <Pencil className="size-3" />
                    Edit
                  </Button>
                  <form action={setAnnouncementStatusAction}>
                    <input type="hidden" name="announcementId" value={a.id} />
                    <input
                      type="hidden"
                      name="status"
                      value={a.status === "archived" ? "published" : "archived"}
                    />
                    <Button type="submit" variant="ghost" size="xs">
                      {a.status === "archived" ? (
                        <>
                          <RotateCcw className="size-3" />
                          Restore
                        </>
                      ) : (
                        <>
                          <Archive className="size-3" />
                          Archive
                        </>
                      )}
                    </Button>
                  </form>
                </div>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                  {a.body}
                </p>
                {a.expires_at ? (
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Expires: {formatDateTime(a.expires_at, timezone)}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          setCreateOpen(false);
          setEditTarget(null);
        }}
        title={editTarget ? "Edit Announcement" : "Create Announcement"}
        description="Broadcast updates to all employees or selected departments."
      >
        <form
          key={editTarget?.id ?? "new-announcement"}
          action={formAction}
          className="space-y-3.5"
        >
          {editTarget ? (
            <input type="hidden" name="announcementId" value={editTarget.id} />
          ) : null}
          {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
          {state.success ? <Alert variant="success">{state.success}</Alert> : null}

          <div className="space-y-1">
            <Label htmlFor="ann-title">Title *</Label>
            <Input
              id="ann-title"
              name="title"
              defaultValue={editTarget?.title ?? ""}
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="ann-body">Message *</Label>
            <Textarea
              id="ann-body"
              name="body"
              defaultValue={editTarget?.body ?? ""}
              rows={4}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="ann-scope">Audience</Label>
              <Select
                id="ann-scope"
                name="targetScope"
                value={targetScope}
                onChange={(e) =>
                  setTargetScope(e.target.value as "all" | "departments")
                }
              >
                <option value="all">All Employees</option>
                <option value="departments">Selected Departments</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ann-pubmode">Publication</Label>
              <Select
                id="ann-pubmode"
                name="publishMode"
                value={publishMode}
                onChange={(e) =>
                  setPublishMode(
                    e.target.value as "now" | "schedule" | "draft"
                  )
                }
              >
                <option value="now">Publish Immediately</option>
                <option value="schedule">Schedule Publication</option>
                <option value="draft">Save as Draft</option>
              </Select>
            </div>
          </div>

          {targetScope === "departments" ? (
            <div className="space-y-1.5 rounded-lg border border-border p-3">
              <Label>Target Departments *</Label>
              {departments.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No departments created yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {departments.map((d) => (
                    <label
                      key={d.id}
                      className="flex items-center gap-1.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        name="targetDepartmentIds"
                        value={d.id}
                        defaultChecked={editTarget?.target_department_ids?.includes(
                          d.id
                        )}
                        className="size-4 rounded border-border"
                      />
                      {d.name}
                    </label>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            {publishMode === "schedule" ? (
              <div className="space-y-1">
                <Label htmlFor="ann-pubat">Publish At *</Label>
                <Input
                  id="ann-pubat"
                  name="publishedAt"
                  type="datetime-local"
                  defaultValue={
                    editTarget?.published_at
                      ? new Date(editTarget.published_at)
                          .toISOString()
                          .slice(0, 16)
                      : ""
                  }
                  required
                />
              </div>
            ) : null}
            <div className="space-y-1">
              <Label htmlFor="ann-exp">Expires At (optional)</Label>
              <Input
                id="ann-exp"
                name="expiresAt"
                type="datetime-local"
                defaultValue={
                  editTarget?.expires_at
                    ? new Date(editTarget.expires_at).toISOString().slice(0, 16)
                    : ""
                }
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setCreateOpen(false);
                setEditTarget(null);
              }}
            >
              Close
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Saving..."
                : editTarget
                  ? "Update Announcement"
                  : "Save Announcement"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
