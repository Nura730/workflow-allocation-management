"use client";

import * as React from "react";
import Link from "next/link";
import {
  CalendarClock,
  Info,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  XCircle,
} from "lucide-react";
import {
  runDueSchedulesManualAction,
  saveRecurringScheduleAction,
  updateScheduleStatusAction,
} from "@/features/recurring/actions";
import type { ActionState } from "@/features/auth/actions";
import { previewUpcomingOccurrences } from "@/lib/recurring/engine";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type {
  CompanyMember,
  Project,
  RecurrenceType,
  RecurringGenerationLog,
  RecurringTaskSchedule,
  ScheduleStatus,
  TaskTemplate,
} from "@/types/database";

const WEEKDAY_LABELS = [
  { value: 0, label: "Sun" },
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
];

const SCHEDULE_STATUS_BADGE: Record<ScheduleStatus, string> = {
  active: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300",
  paused: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
  cancelled: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300",
  completed: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300",
};

const initialState: ActionState = {};

export function RecurringTasksClient({
  schedules,
  logs,
  templates,
  workers,
  projects,
  companyTimezone,
  todayYmd,
  nowIso,
}: {
  schedules: RecurringTaskSchedule[];
  logs: RecurringGenerationLog[];
  templates: TaskTemplate[];
  workers: CompanyMember[];
  projects: Project[];
  companyTimezone: string;
  todayYmd: string;
  nowIso: string;
}) {
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<RecurringTaskSchedule | null>(null);
  const [upcomingTarget, setUpcomingTarget] = React.useState<RecurringTaskSchedule | null>(null);

  const [recurrenceType, setRecurrenceType] = React.useState<RecurrenceType>("weekly");
  const [selectedTemplateId, setSelectedTemplateId] = React.useState("");
  const [titleInput, setTitleInput] = React.useState("");
  const [descInput, setDescInput] = React.useState("");
  const [priorityInput, setPriorityInput] = React.useState("medium");
  const [projectInput, setProjectInput] = React.useState("");
  const [offsetInput, setOffsetInput] = React.useState(48);
  const [customFieldsInput, setCustomFieldsInput] = React.useState("");

  const [saveState, saveAction, savePending] = React.useActionState(
    saveRecurringScheduleAction,
    initialState
  );
  const [runState, runAction, runPending] = React.useActionState(
    runDueSchedulesManualAction,
    initialState
  );

  const workerMap = React.useMemo(
    () =>
      new Map(
        workers
          .filter((w) => w.user_id)
          .map((w) => [w.user_id as string, w])
      ),
    [workers]
  );
  const projectMap = React.useMemo(
    () => new Map(projects.map((p) => [p.id, p.name])),
    [projects]
  );
  const scheduleMap = React.useMemo(
    () => new Map(schedules.map((s) => [s.id, s])),
    [schedules]
  );

  function openCreateModal() {
    setEditTarget(null);
    setSelectedTemplateId("");
    setTitleInput("");
    setDescInput("");
    setPriorityInput("medium");
    setProjectInput("");
    setOffsetInput(48);
    setCustomFieldsInput("");
    setRecurrenceType("weekly");
    setCreateOpen(true);
  }

  function openEditModal(schedule: RecurringTaskSchedule) {
    setCreateOpen(false);
    setEditTarget(schedule);
    setSelectedTemplateId(schedule.template_id ?? "");
    setTitleInput(schedule.title);
    setDescInput(schedule.description ?? "");
    setPriorityInput(schedule.priority);
    setProjectInput(schedule.project_id ?? "");
    setOffsetInput(schedule.deadline_offset_hours);
    setCustomFieldsInput(
      Object.entries(schedule.custom_fields ?? {})
        .map(([k, v]) => `${k}: ${String(v)}`)
        .join("\n")
    );
    setRecurrenceType(schedule.recurrence_type);
  }

  function applyTemplate(tplId: string) {
    setSelectedTemplateId(tplId);
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    setTitleInput(tpl.title);
    setDescInput(tpl.description ?? "");
    setPriorityInput(tpl.default_priority);
    setProjectInput(tpl.default_project_id ?? "");
    setOffsetInput(tpl.deadline_offset_hours);
    setCustomFieldsInput(
      Object.entries(tpl.custom_fields ?? {})
        .map(([k, v]) => `${k}: ${String(v)}`)
        .join("\n")
    );
  }

  const upcomingItems = React.useMemo(() => {
    if (!upcomingTarget) return [];
    return previewUpcomingOccurrences(
      {
        recurrenceType: upcomingTarget.recurrence_type,
        intervalValue: upcomingTarget.interval_value,
        weekdays: upcomingTarget.weekdays ?? [],
        monthlyDay: upcomingTarget.monthly_day,
        timezone: upcomingTarget.timezone,
        runTimeHhmm: upcomingTarget.run_time_hhmm,
        startDate: upcomingTarget.start_date,
        endDate: upcomingTarget.end_date,
        maxOccurrences: upcomingTarget.max_occurrences,
        generatedCount: upcomingTarget.generated_count,
        deadlineOffsetHours: upcomingTarget.deadline_offset_hours,
        status: upcomingTarget.status,
      },
      6,
      new Date(nowIso)
    );
  }, [upcomingTarget, nowIso]);

  const modalOpen = createOpen || Boolean(editTarget);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Recurring Task Schedules
          </h1>
          <p className="text-xs text-muted-foreground">
            Automate daily, weekly, monthly, or custom-interval task allocations
            in {companyTimezone}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form action={runAction}>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={runPending}
            >
              <RefreshCw className="size-3.5" />
              {runPending ? "Running..." : "Run Due Schedules Now"}
            </Button>
          </form>
          <Button type="button" size="sm" onClick={openCreateModal}>
            <Plus className="size-3.5" />
            New Schedule
          </Button>
        </div>
      </div>

      <Alert>
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 size-4 shrink-0" />
          <div>
            <strong>Future vs. Already Generated Tasks:</strong> Editing,
            pausing, or cancelling a schedule only governs{" "}
            <em>future occurrences</em>. Tasks already generated remain
            independent records in{" "}
            <Link href="/admin/tasks" className="font-medium underline">
              Task Allocations
            </Link>{" "}
            and must be edited individually there.
          </div>
        </div>
      </Alert>

      {runState.error ? <Alert variant="destructive">{runState.error}</Alert> : null}
      {runState.success ? <Alert variant="success">{runState.success}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle>Active &amp; Historical Schedules ({schedules.length})</CardTitle>
          <CardDescription>
            Background Vercel Cron runs `/api/cron/recurring-tasks` on schedule;
            each occurrence is guarded by database-level idempotency.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Schedule / Task</TableHead>
                <TableHead>Assignee</TableHead>
                <TableHead>Rule</TableHead>
                <TableHead>Next Run</TableHead>
                <TableHead>Generated</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schedules.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="h-20 text-center text-xs text-muted-foreground"
                  >
                    No recurring schedules configured yet.
                  </TableCell>
                </TableRow>
              ) : (
                schedules.map((sch) => {
                  const worker = workerMap.get(sch.assigned_to);
                  const projName = sch.project_id
                    ? projectMap.get(sch.project_id)
                    : null;
                  return (
                    <TableRow key={sch.id}>
                      <TableCell>
                        <div className="font-medium">{sch.title}</div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                          <TaskPriorityBadge priority={sch.priority} />
                          <span>{projName ?? "General"}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">
                          {worker?.full_name ?? "Worker"}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {worker?.employee_code ?? "—"}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <div className="capitalize">
                          {sch.recurrence_type.replace("_", " ")} (every{" "}
                          {sch.interval_value})
                        </div>
                        <div>
                          {sch.run_time_hhmm} {sch.timezone} · +{sch.deadline_offset_hours}h
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {sch.next_run_at
                          ? formatDateTime(sch.next_run_at, sch.timezone)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {sch.generated_count}
                        {sch.max_occurrences ? ` / ${sch.max_occurrences}` : ""}
                      </TableCell>
                      <TableCell>
                        <Badge className={SCHEDULE_STATUS_BADGE[sch.status]}>
                          {sch.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => setUpcomingTarget(sch)}
                            title="Preview upcoming occurrences"
                          >
                            <CalendarClock className="size-3" />
                            Upcoming
                          </Button>

                          {sch.status !== "cancelled" && sch.status !== "completed" ? (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => openEditModal(sch)}
                              >
                                <Pencil className="size-3" />
                                Edit
                              </Button>

                              <form action={updateScheduleStatusAction}>
                                <input
                                  type="hidden"
                                  name="scheduleId"
                                  value={sch.id}
                                />
                                <input
                                  type="hidden"
                                  name="status"
                                  value={sch.status === "active" ? "paused" : "active"}
                                />
                                <Button type="submit" variant="outline" size="xs">
                                  {sch.status === "active" ? (
                                    <>
                                      <Pause className="size-3" />
                                      Pause
                                    </>
                                  ) : (
                                    <>
                                      <Play className="size-3" />
                                      Resume
                                    </>
                                  )}
                                </Button>
                              </form>

                              <form action={updateScheduleStatusAction}>
                                <input
                                  type="hidden"
                                  name="scheduleId"
                                  value={sch.id}
                                />
                                <input
                                  type="hidden"
                                  name="status"
                                  value="cancelled"
                                />
                                <Button
                                  type="submit"
                                  variant="destructive"
                                  size="xs"
                                >
                                  <XCircle className="size-3" />
                                  Cancel
                                </Button>
                              </form>
                            </>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Generation History</CardTitle>
          <CardDescription>
            Latest 50 scheduled and manual task generation attempts.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>Schedule</TableHead>
                <TableHead>Occurrence</TableHead>
                <TableHead>Trigger</TableHead>
                <TableHead>Attempts</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Result / Task</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="h-16 text-center text-xs text-muted-foreground"
                  >
                    No recurring generation attempts recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((log) => {
                  const sch = scheduleMap.get(log.schedule_id);
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateTime(log.created_at, companyTimezone)}
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {sch?.title ?? "Schedule"}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {log.occurrence_key}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {log.triggered_by}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {log.attempt_count}
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={
                            log.status === "generated"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : log.status === "failed"
                                ? "border-rose-200 bg-rose-50 text-rose-700"
                                : "border-amber-200 bg-amber-50 text-amber-700"
                          }
                        >
                          {log.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {log.task_id ? (
                          <Link
                            href={`/admin/tasks/${log.task_id}`}
                            className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                          >
                            View Task
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">
                            {log.error_message || "—"}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create / Edit Recurring Schedule Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setCreateOpen(false);
          setEditTarget(null);
        }}
        title={
          editTarget
            ? `Edit Future Occurrences: ${editTarget.title}`
            : "New Recurring Task Schedule"
        }
        description="Changes apply strictly to future occurrences; previously generated tasks stay independent."
        className="max-w-2xl"
      >
        <form
          key={editTarget?.id ?? "new-schedule"}
          action={saveAction}
          className="space-y-4"
        >
          {editTarget ? (
            <input type="hidden" name="scheduleId" value={editTarget.id} />
          ) : null}

          {saveState.error ? (
            <Alert variant="destructive">{saveState.error}</Alert>
          ) : null}
          {saveState.success ? (
            <Alert variant="success">{saveState.success}</Alert>
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="sch-tpl">Prefill from Template (optional)</Label>
            <Select
              id="sch-tpl"
              name="templateId"
              value={selectedTemplateId}
              onChange={(e) => applyTemplate(e.target.value)}
            >
              <option value="">None (Custom Schedule)</option>
              {templates
                .filter((t) => t.status === "active")
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="sch-title">Generated Task Title *</Label>
              <Input
                id="sch-title"
                name="title"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sch-worker">Assign Employee *</Label>
              <Select
                id="sch-worker"
                name="assignedTo"
                defaultValue={editTarget?.assigned_to ?? ""}
                required
              >
                <option value="" disabled>
                  Select active worker...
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
          </div>

          <div className="space-y-1">
            <Label htmlFor="sch-desc">Task Instructions</Label>
            <Textarea
              id="sch-desc"
              name="description"
              value={descInput}
              onChange={(e) => setDescInput(e.target.value)}
              rows={2}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="sch-project">Project</Label>
              <Select
                id="sch-project"
                name="projectId"
                value={projectInput}
                onChange={(e) => setProjectInput(e.target.value)}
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
              <Label htmlFor="sch-priority">Priority</Label>
              <Select
                id="sch-priority"
                name="priority"
                value={priorityInput}
                onChange={(e) => setPriorityInput(e.target.value)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="sch-offset">Deadline Offset (Hours)</Label>
              <Input
                id="sch-offset"
                name="deadlineOffsetHours"
                type="number"
                min={1}
                max={8760}
                value={offsetInput}
                onChange={(e) => setOffsetInput(Number(e.target.value) || 48)}
                required
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="sch-type">Recurrence Pattern</Label>
              <Select
                id="sch-type"
                name="recurrenceType"
                value={recurrenceType}
                onChange={(e) =>
                  setRecurrenceType(e.target.value as RecurrenceType)
                }
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="custom_interval">Custom Interval (Days)</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="sch-interval">
                {recurrenceType === "weekly"
                  ? "Every N Weeks"
                  : recurrenceType === "monthly"
                    ? "Every N Months"
                    : "Every N Days"}
              </Label>
              <Input
                id="sch-interval"
                name="intervalValue"
                type="number"
                min={1}
                max={365}
                defaultValue={editTarget?.interval_value ?? 1}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sch-time">Run Time ({companyTimezone})</Label>
              <Input
                id="sch-time"
                name="runTimeHhmm"
                type="time"
                defaultValue={editTarget?.run_time_hhmm ?? "09:00"}
                required
              />
            </div>
          </div>

          {recurrenceType === "weekly" ? (
            <div className="space-y-1.5">
              <Label>Weekdays *</Label>
              <div className="flex flex-wrap gap-3">
                {WEEKDAY_LABELS.map((wd) => (
                  <label
                    key={wd.value}
                    className="flex items-center gap-1.5 text-xs"
                  >
                    <input
                      type="checkbox"
                      name="weekdays"
                      value={wd.value}
                      defaultChecked={
                        editTarget
                          ? editTarget.weekdays?.includes(wd.value)
                          : wd.value === 1
                      }
                      className="size-4 rounded border-border"
                    />
                    {wd.label}
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          {recurrenceType === "monthly" ? (
            <div className="space-y-1">
              <Label htmlFor="sch-mday">Day of Month (1–31)</Label>
              <Input
                id="sch-mday"
                name="monthlyDay"
                type="number"
                min={1}
                max={31}
                defaultValue={editTarget?.monthly_day ?? 1}
              />
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="sch-start">Start Date *</Label>
              <Input
                id="sch-start"
                name="startDate"
                type="date"
                defaultValue={editTarget?.start_date ?? todayYmd}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sch-end">End Date (optional)</Label>
              <Input
                id="sch-end"
                name="endDate"
                type="date"
                defaultValue={editTarget?.end_date ?? ""}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sch-max">Max Occurrences</Label>
              <Input
                id="sch-max"
                name="maxOccurrences"
                type="number"
                min={1}
                max={1000}
                defaultValue={editTarget?.max_occurrences ?? ""}
                placeholder="Unlimited"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sch-tz">Timezone</Label>
              <Input
                id="sch-tz"
                name="timezone"
                defaultValue={editTarget?.timezone ?? companyTimezone}
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="sch-cf">Custom Fields (Key: Value)</Label>
            <Textarea
              id="sch-cf"
              name="customFields"
              value={customFieldsInput}
              onChange={(e) => setCustomFieldsInput(e.target.value)}
              rows={2}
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
                  ? "Update Future Schedule"
                  : "Create Schedule"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Upcoming Occurrences Preview Modal */}
      <Modal
        open={Boolean(upcomingTarget)}
        onClose={() => setUpcomingTarget(null)}
        title={`Upcoming Runs: ${upcomingTarget?.title ?? ""}`}
        description={`Timezone: ${upcomingTarget?.timezone ?? companyTimezone}`}
      >
        {upcomingTarget ? (
          <div className="space-y-3">
            {upcomingItems.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No upcoming occurrences (schedule is {upcomingTarget.status} or
                has reached its end date / occurrence limit).
              </p>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {upcomingItems.map((occ) => (
                  <div
                    key={occ.occurrenceKey}
                    className="flex items-center justify-between p-3 text-xs"
                  >
                    <div>
                      <div className="font-mono font-medium">
                        {occ.occurrenceKey}
                      </div>
                      <div className="text-muted-foreground">
                        Generates:{" "}
                        {formatDateTime(
                          occ.scheduledForUtc.toISOString(),
                          upcomingTarget.timezone
                        )}
                      </div>
                    </div>
                    <div className="text-right text-muted-foreground">
                      Deadline:{" "}
                      {formatDateTime(
                        occ.deadlineUtc.toISOString(),
                        upcomingTarget.timezone
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setUpcomingTarget(null)}
              >
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
