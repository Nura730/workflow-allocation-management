"use client";

import * as React from "react";
import {
  Archive,
  Copy,
  Eye,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import {
  createTaskFromTemplateAction,
  duplicateTaskTemplateAction,
  saveTaskTemplateAction,
  setTemplateStatusAction,
} from "@/features/templates/actions";
import type { ActionState } from "@/features/auth/actions";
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
import type {
  Client,
  CompanyMember,
  Project,
  TaskTemplate,
} from "@/types/database";

const initialState: ActionState = {};

function formatCustomFields(cf: Record<string, string | number | boolean>): string {
  return Object.entries(cf ?? {})
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join("\n");
}

function computeDeadlineLocalInput(offsetHours: number, baseIso: string): string {
  const baseMs = Date.parse(baseIso);
  const dt = new Date(baseMs + offsetHours * 3_600_000);
  return dt.toISOString().slice(0, 16);
}

export function TaskTemplatesClient({
  templates,
  projects,
  clients,
  workers,
  nowIso,
}: {
  templates: TaskTemplate[];
  projects: Project[];
  clients: Client[];
  workers: CompanyMember[];
  nowIso: string;
}) {
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<"active" | "archived" | "all">("active");
  const [editTarget, setEditTarget] = React.useState<TaskTemplate | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [previewTarget, setPreviewTarget] = React.useState<TaskTemplate | null>(null);
  const [useTarget, setUseTarget] = React.useState<TaskTemplate | null>(null);

  const [saveState, saveAction, savePending] = React.useActionState(
    saveTaskTemplateAction,
    initialState
  );
  const [createTaskState, createTaskAction, createTaskPending] =
    React.useActionState(createTaskFromTemplateAction, initialState);

  const projectMap = React.useMemo(
    () => new Map(projects.map((p) => [p.id, p.name])),
    [projects]
  );
  const clientMap = React.useMemo(
    () => new Map(clients.map((c) => [c.id, c.name])),
    [clients]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        (t.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [templates, search, statusFilter]);

  const modalOpen = createOpen || Boolean(editTarget);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Task Templates
          </h1>
          <p className="text-xs text-muted-foreground">
            Standardize recurring deliverables. Tasks created from templates
            remain fully independent records.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => {
            setEditTarget(null);
            setCreateOpen(true);
          }}
        >
          <Plus className="size-3.5" />
          New Template
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates..."
            className="pl-8"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "active" | "archived" | "all")
          }
          className="h-9 w-40"
          aria-label="Filter templates by status"
        >
          <option value="active">Active Templates</option>
          <option value="archived">Archived</option>
          <option value="all">All Templates</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-xs text-muted-foreground">
            No matching templates found. Create a reusable task template to
            accelerate allocation.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tpl) => (
            <Card key={tpl.id} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle>{tpl.name}</CardTitle>
                    <CardDescription className="mt-0.5">
                      Default task: {tpl.title}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <TaskPriorityBadge priority={tpl.default_priority} />
                    {tpl.status === "archived" ? (
                      <Badge className="border-border bg-muted text-muted-foreground">
                        Archived
                      </Badge>
                    ) : null}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {tpl.description || "No default instructions."}
                </p>

                <div className="space-y-1 text-[11px] text-muted-foreground">
                  <div>
                    Deadline offset:{" "}
                    <span className="font-medium text-foreground">
                      +{tpl.deadline_offset_hours}h
                    </span>
                  </div>
                  <div>
                    Project:{" "}
                    <span className="font-medium text-foreground">
                      {tpl.default_project_id
                        ? (projectMap.get(tpl.default_project_id) ?? "—")
                        : "None"}
                    </span>
                  </div>
                  {tpl.default_client_id ? (
                    <div>
                      Client:{" "}
                      <span className="font-medium text-foreground">
                        {clientMap.get(tpl.default_client_id) ?? "—"}
                      </span>
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
                  {tpl.status === "active" ? (
                    <Button
                      type="button"
                      size="xs"
                      onClick={() => setUseTarget(tpl)}
                    >
                      <Play className="size-3" />
                      Use Template
                    </Button>
                  ) : null}

                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setPreviewTarget(tpl)}
                  >
                    <Eye className="size-3" />
                    Preview
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      setCreateOpen(false);
                      setEditTarget(tpl);
                    }}
                  >
                    <Pencil className="size-3" />
                    Edit
                  </Button>

                  <form action={duplicateTaskTemplateAction}>
                    <input type="hidden" name="templateId" value={tpl.id} />
                    <Button type="submit" variant="ghost" size="xs">
                      <Copy className="size-3" />
                      Duplicate
                    </Button>
                  </form>

                  <form action={setTemplateStatusAction}>
                    <input type="hidden" name="templateId" value={tpl.id} />
                    <input
                      type="hidden"
                      name="status"
                      value={tpl.status === "active" ? "archived" : "active"}
                    />
                    <Button type="submit" variant="ghost" size="xs">
                      {tpl.status === "active" ? (
                        <>
                          <Archive className="size-3" />
                          Archive
                        </>
                      ) : (
                        <>
                          <RotateCcw className="size-3" />
                          Restore
                        </>
                      )}
                    </Button>
                  </form>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Template Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setCreateOpen(false);
          setEditTarget(null);
        }}
        title={editTarget ? `Edit Template: ${editTarget.name}` : "New Task Template"}
        description="Save reusable defaults for title, priority, deadline offset, project, and custom fields."
      >
        <form
          key={editTarget?.id ?? "new-template"}
          action={saveAction}
          className="space-y-3.5"
        >
          {editTarget ? (
            <input type="hidden" name="templateId" value={editTarget.id} />
          ) : null}

          {saveState.error ? (
            <Alert variant="destructive">{saveState.error}</Alert>
          ) : null}
          {saveState.success ? (
            <Alert variant="success">{saveState.success}</Alert>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="tpl-name">Template Name</Label>
              <Input
                id="tpl-name"
                name="name"
                defaultValue={editTarget?.name ?? ""}
                required
                placeholder="e.g., Weekly Reconciliation"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpl-title">Default Task Title</Label>
              <Input
                id="tpl-title"
                name="title"
                defaultValue={editTarget?.title ?? ""}
                required
                placeholder="e.g., Weekly Ledger Reconciliation"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="tpl-desc">Instructions / Description</Label>
            <Textarea
              id="tpl-desc"
              name="description"
              defaultValue={editTarget?.description ?? ""}
              rows={3}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="tpl-priority">Default Priority</Label>
              <Select
                id="tpl-priority"
                name="defaultPriority"
                defaultValue={editTarget?.default_priority ?? "medium"}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpl-offset">Deadline Offset (Hours)</Label>
              <Input
                id="tpl-offset"
                name="deadlineOffsetHours"
                type="number"
                min={1}
                max={8760}
                defaultValue={editTarget?.deadline_offset_hours ?? 48}
                required
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="tpl-project">Default Project</Label>
              <Select
                id="tpl-project"
                name="defaultProjectId"
                defaultValue={editTarget?.default_project_id ?? ""}
              >
                <option value="">None</option>
                {projects
                  .filter((p) => p.status !== "archived")
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpl-client">Optional Client</Label>
              <Select
                id="tpl-client"
                name="defaultClientId"
                defaultValue={editTarget?.default_client_id ?? ""}
              >
                <option value="">None</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="tpl-cf">Custom Fields (Key: Value per line)</Label>
            <Textarea
              id="tpl-cf"
              name="customFields"
              defaultValue={
                editTarget ? formatCustomFields(editTarget.custom_fields) : ""
              }
              rows={2}
              placeholder={"Format: Google Sheet\nChecklist: Mandatory"}
            />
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
            <Button type="submit" disabled={savePending}>
              {savePending
                ? "Saving..."
                : editTarget
                  ? "Save Template"
                  : "Create Template"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Preview Template Modal */}
      <Modal
        open={Boolean(previewTarget)}
        onClose={() => setPreviewTarget(null)}
        title={previewTarget?.name ?? "Template Preview"}
        description="Preview template configuration before creating an allocation."
      >
        {previewTarget ? (
          <div className="space-y-3 text-xs">
            <div>
              <span className="text-muted-foreground">Task Title: </span>
              <span className="font-semibold">{previewTarget.title}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Default Priority: </span>
              <TaskPriorityBadge priority={previewTarget.default_priority} />
            </div>
            <div>
              <span className="text-muted-foreground">Deadline Offset: </span>
              <span className="font-medium">
                +{previewTarget.deadline_offset_hours} hours from creation
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Project: </span>
              <span>
                {previewTarget.default_project_id
                  ? (projectMap.get(previewTarget.default_project_id) ?? "—")
                  : "None"}
              </span>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <div className="mb-1 font-medium">Instructions</div>
              <p className="whitespace-pre-wrap text-muted-foreground">
                {previewTarget.description || "No description."}
              </p>
            </div>
            {Object.keys(previewTarget.custom_fields ?? {}).length > 0 ? (
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <div className="mb-1 font-medium">Custom Fields</div>
                {Object.entries(previewTarget.custom_fields).map(([k, v]) => (
                  <div key={k}>
                    <span className="text-muted-foreground">{k}: </span>
                    <span>{String(v)}</span>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPreviewTarget(null)}
              >
                Close
              </Button>
              {previewTarget.status === "active" ? (
                <Button
                  type="button"
                  onClick={() => {
                    const tpl = previewTarget;
                    setPreviewTarget(null);
                    setUseTarget(tpl);
                  }}
                >
                  Create Task from Template
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Allocate Task From Template Modal */}
      <Modal
        open={Boolean(useTarget)}
        onClose={() => setUseTarget(null)}
        title={`Allocate from "${useTarget?.name ?? ""}"`}
        description="Creates an independent task record with pre-filled template defaults."
      >
        {useTarget ? (
          <form
            key={useTarget.id}
            action={createTaskAction}
            className="space-y-3.5"
          >
            <input type="hidden" name="templateId" value={useTarget.id} />

            {createTaskState.error ? (
              <Alert variant="destructive">{createTaskState.error}</Alert>
            ) : null}
            {createTaskState.success ? (
              <Alert variant="success">{createTaskState.success}</Alert>
            ) : null}

            <div className="space-y-1">
              <Label htmlFor="use-worker">Assign Employee *</Label>
              <Select id="use-worker" name="assignedTo" required defaultValue="">
                <option value="" disabled>
                  Select active employee...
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
              <Label htmlFor="use-title">Task Title</Label>
              <Input
                id="use-title"
                name="title"
                defaultValue={useTarget.title}
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="use-desc">Instructions</Label>
              <Textarea
                id="use-desc"
                name="description"
                defaultValue={useTarget.description ?? ""}
                rows={3}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="use-project">Project</Label>
                <Select
                  id="use-project"
                  name="projectId"
                  defaultValue={useTarget.default_project_id ?? ""}
                >
                  <option value="">General</option>
                  {projects
                    .filter((p) => p.status !== "archived")
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="use-priority">Priority</Label>
                <Select
                  id="use-priority"
                  name="priority"
                  defaultValue={useTarget.default_priority}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="use-deadline">Deadline</Label>
                <Input
                  id="use-deadline"
                  name="deadline"
                  type="datetime-local"
                  defaultValue={computeDeadlineLocalInput(
                    useTarget.deadline_offset_hours,
                    nowIso
                  )}
                  required
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setUseTarget(null)}
              >
                Close
              </Button>
              <Button type="submit" disabled={createTaskPending}>
                {createTaskPending ? "Allocating..." : "Allocate Task"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
