import { isAdminRole } from "@/lib/permissions/roles";
import {
  computeInitialNextRunUtc,
  findNextOccurrenceYmd,
  getZonedParts,
  zonedWallTimeToUtc,
  type RecurrenceRuleInput,
} from "@/lib/recurring/engine";
import type {
  RecurrenceType,
  RecurringTaskSchedule,
  ScheduleStatus,
  TaskPriority,
  UserRole,
} from "@/types/database";

export interface RecurringActor {
  userId: string;
  companyId: string;
  role: UserRole;
  status: "active" | "suspended" | "invited";
}

export interface SaveScheduleInput {
  scheduleId?: string;
  templateId: string | null;
  title: string;
  description: string;
  assignedTo: string;
  projectId: string | null;
  priority: TaskPriority;
  customFields: Record<string, string | number | boolean>;
  recurrenceType: RecurrenceType;
  intervalValue: number;
  weekdays: number[];
  monthlyDay: number | null;
  timezone: string;
  runTimeHhmm: string;
  startDate: string;
  endDate: string | null;
  maxOccurrences: number | null;
  deadlineOffsetHours: number;
}

export interface RecurringSupabaseLike {
  from: (table: string) => unknown;
}

interface QRes<T = unknown> {
  data: T | null;
  error?: { message: string; code?: string } | null;
}

interface QB {
  select: (cols: string) => QB;
  eq: (col: string, val: unknown) => QB;
  lte: (col: string, val: unknown) => QB;
  order: (col: string, opts?: { ascending: boolean }) => QB;
  limit: (n: number) => QB;
  insert: (payload: Record<string, unknown>) => QB;
  update: (payload: Record<string, unknown>) => QB;
  maybeSingle: () => PromiseLike<QRes<unknown>>;
  single: () => PromiseLike<QRes<unknown>>;
  then: PromiseLike<QRes<unknown[]>>["then"];
}

export async function saveRecurringSchedule(
  supabase: RecurringSupabaseLike,
  actor: RecurringActor,
  input: SaveScheduleInput,
  nowUtc: Date = new Date()
): Promise<{ ok: boolean; error?: string; scheduleId?: string }> {
  if (!isAdminRole(actor.role) || actor.status !== "active") {
    return {
      ok: false,
      error: "Only active administrators can manage recurring schedules.",
    };
  }

  const from = (table: string) => supabase.from(table) as QB;

  const { data: assignee } = (await from("company_members")
    .select("user_id, full_name, status")
    .eq("company_id", actor.companyId)
    .eq("user_id", input.assignedTo)
    .eq("status", "active")
    .maybeSingle()) as QRes<{ user_id: string | null; full_name: string }>;

  if (!assignee || !assignee.user_id) {
    return {
      ok: false,
      error: "Assigned worker must be an active verified member of your company.",
    };
  }

  if (input.projectId) {
    const { data: project } = (await from("projects")
      .select("id, status")
      .eq("id", input.projectId)
      .eq("company_id", actor.companyId)
      .maybeSingle()) as QRes<{ id: string; status: string }>;

    if (!project) {
      return { ok: false, error: "Selected project does not belong to your company." };
    }
    if (project.status === "archived") {
      return { ok: false, error: "Cannot link an archived project." };
    }
  }

  if (input.templateId) {
    const { data: tpl } = (await from("task_templates")
      .select("id")
      .eq("id", input.templateId)
      .eq("company_id", actor.companyId)
      .maybeSingle()) as QRes<{ id: string }>;
    if (!tpl) {
      return { ok: false, error: "Template not found in your company." };
    }
  }

  if (input.scheduleId) {
    const { data: existing } = (await from("recurring_task_schedules")
      .select("*")
      .eq("id", input.scheduleId)
      .eq("company_id", actor.companyId)
      .maybeSingle()) as unknown as QRes<RecurringTaskSchedule>;

    if (!existing) {
      return { ok: false, error: "Recurring schedule not found." };
    }
    if (existing.status === "cancelled") {
      return { ok: false, error: "Cancelled schedules cannot be edited." };
    }

    const rule: RecurrenceRuleInput = {
      recurrenceType: input.recurrenceType,
      intervalValue: input.intervalValue,
      weekdays: input.weekdays,
      monthlyDay: input.monthlyDay,
      timezone: input.timezone,
      runTimeHhmm: input.runTimeHhmm,
      startDate: input.startDate,
      endDate: input.endDate,
      maxOccurrences: input.maxOccurrences,
      generatedCount: existing.generated_count,
      deadlineOffsetHours: input.deadlineOffsetHours,
      status: existing.status,
    };

    const nextRun =
      existing.status === "active"
        ? computeInitialNextRunUtc(rule, nowUtc)
        : null;

    const { error } = await from("recurring_task_schedules")
      .update({
        template_id: input.templateId,
        title: input.title,
        description: input.description || null,
        assigned_to: assignee.user_id,
        project_id: input.projectId,
        priority: input.priority,
        custom_fields: input.customFields,
        recurrence_type: input.recurrenceType,
        interval_value: input.intervalValue,
        weekdays: input.weekdays,
        monthly_day: input.monthlyDay,
        timezone: input.timezone,
        run_time_hhmm: input.runTimeHhmm,
        start_date: input.startDate,
        end_date: input.endDate,
        max_occurrences: input.maxOccurrences,
        deadline_offset_hours: input.deadlineOffsetHours,
        next_run_at: nextRun ? nextRun.scheduledForUtc.toISOString() : null,
      })
      .eq("id", existing.id)
      .eq("company_id", actor.companyId)
      .select("id")
      .single();

    if (error) return { ok: false, error: error.message };

    await from("audit_events").insert({
      company_id: actor.companyId,
      actor_id: actor.userId,
      action: "recurring_schedule.updated",
      target_type: "recurring_task_schedule",
      target_id: existing.id,
      after_data: {
        title: input.title,
        recurrence_type: input.recurrenceType,
        next_run_at: nextRun?.scheduledForUtc.toISOString() ?? null,
      },
    });

    return { ok: true, scheduleId: existing.id };
  }

  const initialRule: RecurrenceRuleInput = {
    recurrenceType: input.recurrenceType,
    intervalValue: input.intervalValue,
    weekdays: input.weekdays,
    monthlyDay: input.monthlyDay,
    timezone: input.timezone,
    runTimeHhmm: input.runTimeHhmm,
    startDate: input.startDate,
    endDate: input.endDate,
    maxOccurrences: input.maxOccurrences,
    generatedCount: 0,
    deadlineOffsetHours: input.deadlineOffsetHours,
    status: "active",
  };

  const initialRun = computeInitialNextRunUtc(initialRule, nowUtc);

  const { data: created, error } = (await from("recurring_task_schedules")
    .insert({
      company_id: actor.companyId,
      template_id: input.templateId,
      title: input.title,
      description: input.description || null,
      assigned_to: assignee.user_id,
      project_id: input.projectId,
      priority: input.priority,
      custom_fields: input.customFields,
      recurrence_type: input.recurrenceType,
      interval_value: input.intervalValue,
      weekdays: input.weekdays,
      monthly_day: input.monthlyDay,
      timezone: input.timezone,
      run_time_hhmm: input.runTimeHhmm,
      start_date: input.startDate,
      end_date: input.endDate,
      max_occurrences: input.maxOccurrences,
      generated_count: 0,
      deadline_offset_hours: input.deadlineOffsetHours,
      status: initialRun ? "active" : "completed",
      next_run_at: initialRun ? initialRun.scheduledForUtc.toISOString() : null,
      created_by: actor.userId,
    })
    .select("id")
    .single()) as QRes<{ id: string }>;

  if (error || !created) {
    return {
      ok: false,
      error: error?.message ?? "Failed to create recurring schedule.",
    };
  }

  await from("audit_events").insert({
    company_id: actor.companyId,
    actor_id: actor.userId,
    action: "recurring_schedule.created",
    target_type: "recurring_task_schedule",
    target_id: created.id,
    after_data: {
      title: input.title,
      recurrence_type: input.recurrenceType,
      assigned_to: assignee.user_id,
      next_run_at: initialRun?.scheduledForUtc.toISOString() ?? null,
    },
  });

  return { ok: true, scheduleId: created.id };
}

export async function changeScheduleStatus(
  supabase: RecurringSupabaseLike,
  actor: RecurringActor,
  scheduleId: string,
  nextStatus: Extract<ScheduleStatus, "active" | "paused" | "cancelled">,
  nowUtc: Date = new Date()
): Promise<{ ok: boolean; error?: string }> {
  if (!isAdminRole(actor.role) || actor.status !== "active") {
    return { ok: false, error: "Only active administrators can modify schedules." };
  }

  const from = (table: string) => supabase.from(table) as QB;
  const { data: schedule } = (await from("recurring_task_schedules")
    .select("*")
    .eq("id", scheduleId)
    .eq("company_id", actor.companyId)
    .maybeSingle()) as unknown as QRes<RecurringTaskSchedule>;

  if (!schedule) {
    return { ok: false, error: "Schedule not found." };
  }

  if (schedule.status === "cancelled" || schedule.status === "completed") {
    return {
      ok: false,
      error: `A ${schedule.status} schedule cannot change status.`,
    };
  }

  let nextRunAt: string | null = null;
  if (nextStatus === "active") {
    const nextRun = computeInitialNextRunUtc(
      {
        recurrenceType: schedule.recurrence_type,
        intervalValue: schedule.interval_value,
        weekdays: schedule.weekdays ?? [],
        monthlyDay: schedule.monthly_day,
        timezone: schedule.timezone,
        runTimeHhmm: schedule.run_time_hhmm,
        startDate: schedule.start_date,
        endDate: schedule.end_date,
        maxOccurrences: schedule.max_occurrences,
        generatedCount: schedule.generated_count,
        deadlineOffsetHours: schedule.deadline_offset_hours,
        status: "active",
      },
      nowUtc
    );
    nextRunAt = nextRun ? nextRun.scheduledForUtc.toISOString() : null;
  }

  const { error } = await from("recurring_task_schedules")
    .update({
      status: nextStatus === "active" && !nextRunAt ? "completed" : nextStatus,
      next_run_at: nextRunAt,
    })
    .eq("id", schedule.id)
    .eq("company_id", actor.companyId)
    .select("id")
    .single();

  if (error) return { ok: false, error: error.message };

  await from("audit_events").insert({
    company_id: actor.companyId,
    actor_id: actor.userId,
    action: `recurring_schedule.${nextStatus === "active" ? "resumed" : nextStatus}`,
    target_type: "recurring_task_schedule",
    target_id: schedule.id,
    before_data: { status: schedule.status },
    after_data: { status: nextStatus, next_run_at: nextRunAt },
  });

  return { ok: true };
}

export interface RunDueSummary {
  processed: number;
  generated: number;
  skippedDuplicate: number;
  skippedInactive: number;
  failed: number;
  details: { scheduleId: string; status: string; taskId?: string; error?: string }[];
}

export async function runDueRecurringSchedules(
  supabase: RecurringSupabaseLike,
  options: {
    companyId?: string;
    triggeredBy: "cron" | "manual" | "api";
    nowUtc?: Date;
    limit?: number;
  }
): Promise<RunDueSummary> {
  const nowUtc = options.nowUtc ?? new Date();
  const nowIso = nowUtc.toISOString();
  const from = (table: string) => supabase.from(table) as QB;

  let query = from("recurring_task_schedules")
    .select("*")
    .eq("status", "active")
    .lte("next_run_at", nowIso);

  if (options.companyId) {
    query = query.eq("company_id", options.companyId);
  }

  const { data: dueSchedules } = (await query
    .order("next_run_at", { ascending: true })
    .limit(options.limit ?? 100)) as unknown as QRes<RecurringTaskSchedule[]>;

  const summary: RunDueSummary = {
    processed: 0,
    generated: 0,
    skippedDuplicate: 0,
    skippedInactive: 0,
    failed: 0,
    details: [],
  };

  for (const schedule of dueSchedules ?? []) {
    summary.processed += 1;

    if (schedule.status !== "active" || !schedule.next_run_at) {
      summary.skippedInactive += 1;
      summary.details.push({
        scheduleId: schedule.id,
        status: "skipped_inactive",
      });
      continue;
    }

    const scheduledFor = new Date(schedule.next_run_at);
    const occurrenceKey = getZonedParts(scheduledFor, schedule.timezone).ymd;

    // Check max_occurrences or end_date expiration
    const isExhausted =
      (schedule.max_occurrences !== null &&
        schedule.generated_count >= schedule.max_occurrences) ||
      (schedule.end_date !== null && occurrenceKey > schedule.end_date);

    if (isExhausted) {
      await from("recurring_task_schedules")
        .update({ status: "completed", next_run_at: null })
        .eq("id", schedule.id)
        .eq("company_id", schedule.company_id)
        .select("id")
        .single();

      await from("recurring_task_generation_logs").insert({
        company_id: schedule.company_id,
        schedule_id: schedule.id,
        occurrence_key: occurrenceKey,
        scheduled_for: schedule.next_run_at,
        status: "skipped_inactive",
        triggered_by: options.triggeredBy,
      });

      summary.skippedInactive += 1;
      summary.details.push({
        scheduleId: schedule.id,
        status: "skipped_inactive",
      });
      continue;
    }

    // Count prior failed attempts for retry tracking
    const { data: priorLogs } = (await from("recurring_task_generation_logs")
      .select("id")
      .eq("schedule_id", schedule.id)
      .eq("occurrence_key", occurrenceKey)) as QRes<{ id: string }[]>;
    const attemptCount = (priorLogs?.length ?? 0) + 1;

    // Verify assignee is still an active member of this company
    const { data: assignee } = (await from("company_members")
      .select("user_id, full_name, status")
      .eq("company_id", schedule.company_id)
      .eq("user_id", schedule.assigned_to)
      .eq("status", "active")
      .maybeSingle()) as QRes<{ user_id: string | null; full_name: string }>;

    if (!assignee || !assignee.user_id) {
      const msg = "Assigned worker is no longer active in this company.";
      await from("recurring_task_generation_logs").insert({
        company_id: schedule.company_id,
        schedule_id: schedule.id,
        occurrence_key: occurrenceKey,
        scheduled_for: schedule.next_run_at,
        status: "failed",
        attempt_count: attemptCount,
        error_message: msg,
        triggered_by: options.triggeredBy,
      });
      summary.failed += 1;
      summary.details.push({
        scheduleId: schedule.id,
        status: "failed",
        error: msg,
      });
      continue;
    }

    // Check database-level idempotency before inserting
    const { data: existingTask } = (await from("tasks")
      .select("id")
      .eq("recurring_schedule_id", schedule.id)
      .eq("occurrence_key", occurrenceKey)
      .maybeSingle()) as QRes<{ id: string }>;

    if (existingTask) {
      const nextAfterExistingYmd = findNextOccurrenceYmd(
        {
          recurrenceType: schedule.recurrence_type,
          intervalValue: schedule.interval_value,
          weekdays: schedule.weekdays ?? [],
          monthlyDay: schedule.monthly_day,
          timezone: schedule.timezone,
          runTimeHhmm: schedule.run_time_hhmm,
          startDate: schedule.start_date,
          endDate: schedule.end_date,
          maxOccurrences: schedule.max_occurrences,
          generatedCount: schedule.generated_count,
          deadlineOffsetHours: schedule.deadline_offset_hours,
          status: "active",
        },
        { afterOccurrenceKey: occurrenceKey }
      );
      const nextAfterExistingIso = nextAfterExistingYmd
        ? zonedWallTimeToUtc(
            nextAfterExistingYmd,
            schedule.run_time_hhmm,
            schedule.timezone
          ).toISOString()
        : null;

      await from("recurring_task_generation_logs").insert({
        company_id: schedule.company_id,
        schedule_id: schedule.id,
        occurrence_key: occurrenceKey,
        scheduled_for: schedule.next_run_at,
        task_id: existingTask.id,
        status: "skipped_duplicate",
        attempt_count: attemptCount,
        triggered_by: options.triggeredBy,
      });

      await from("recurring_task_schedules")
        .update({
          next_run_at: nextAfterExistingIso,
          status: nextAfterExistingIso ? "active" : "completed",
        })
        .eq("id", schedule.id)
        .eq("company_id", schedule.company_id)
        .select("id")
        .single();

      summary.skippedDuplicate += 1;
      summary.details.push({
        scheduleId: schedule.id,
        status: "skipped_duplicate",
        taskId: existingTask.id,
      });
      continue;
    }

    const nextOccurrenceYmd = findNextOccurrenceYmd(
      {
        recurrenceType: schedule.recurrence_type,
        intervalValue: schedule.interval_value,
        weekdays: schedule.weekdays ?? [],
        monthlyDay: schedule.monthly_day,
        timezone: schedule.timezone,
        runTimeHhmm: schedule.run_time_hhmm,
        startDate: schedule.start_date,
        endDate: schedule.end_date,
        maxOccurrences: schedule.max_occurrences,
        generatedCount: schedule.generated_count + 1,
        deadlineOffsetHours: schedule.deadline_offset_hours,
        status: "active",
      },
      { afterOccurrenceKey: occurrenceKey }
    );

    const nextRunIso = nextOccurrenceYmd
      ? zonedWallTimeToUtc(
          nextOccurrenceYmd,
          schedule.run_time_hhmm,
          schedule.timezone
        ).toISOString()
      : null;

    const deadlineIso = new Date(
      scheduledFor.getTime() + schedule.deadline_offset_hours * 3_600_000
    ).toISOString();

    const { data: createdTask, error: taskErr } = (await from("tasks")
      .insert({
        company_id: schedule.company_id,
        project_id: schedule.project_id,
        assigned_to: schedule.assigned_to,
        created_by: schedule.created_by,
        template_id: schedule.template_id,
        recurring_schedule_id: schedule.id,
        occurrence_key: occurrenceKey,
        title: schedule.title,
        description: schedule.description,
        priority: schedule.priority,
        status: "assigned",
        start_date: schedule.next_run_at,
        deadline: deadlineIso,
        custom_fields: schedule.custom_fields ?? {},
        is_recurring: true,
        recurrence_rule: schedule.recurrence_type,
      })
      .select("id")
      .single()) as QRes<{ id: string }>;

    if (taskErr || !createdTask) {
      const isUniqueViolation =
        taskErr?.code === "23505" ||
        (taskErr?.message ?? "").toLowerCase().includes("duplicate");

      if (isUniqueViolation) {
        await from("recurring_task_generation_logs").insert({
          company_id: schedule.company_id,
          schedule_id: schedule.id,
          occurrence_key: occurrenceKey,
          scheduled_for: schedule.next_run_at,
          status: "skipped_duplicate",
          attempt_count: attemptCount,
          triggered_by: options.triggeredBy,
        });
        summary.skippedDuplicate += 1;
        summary.details.push({
          scheduleId: schedule.id,
          status: "skipped_duplicate",
        });
      } else {
        const msg = taskErr?.message ?? "Failed to insert recurring task.";
        await from("recurring_task_generation_logs").insert({
          company_id: schedule.company_id,
          schedule_id: schedule.id,
          occurrence_key: occurrenceKey,
          scheduled_for: schedule.next_run_at,
          status: "failed",
          attempt_count: attemptCount,
          error_message: msg,
          triggered_by: options.triggeredBy,
        });
        summary.failed += 1;
        summary.details.push({
          scheduleId: schedule.id,
          status: "failed",
          error: msg,
        });
      }
      continue;
    }

    await Promise.all([
      from("task_activity").insert({
        company_id: schedule.company_id,
        task_id: createdTask.id,
        actor_id: schedule.created_by,
        event_type: "task.recurring_generated",
        summary: `Generated recurring occurrence (${occurrenceKey}) for "${schedule.title}"`,
        metadata: {
          schedule_id: schedule.id,
          occurrence_key: occurrenceKey,
          triggered_by: options.triggeredBy,
        },
      }),
      from("notifications").insert({
        company_id: schedule.company_id,
        user_id: schedule.assigned_to,
        type: "task_assigned",
        title: "Recurring task assigned",
        message: `New recurring task "${schedule.title}" (${occurrenceKey}) assigned to you.`,
        link: `/worker/tasks/${createdTask.id}`,
      }),
      from("recurring_task_generation_logs").insert({
        company_id: schedule.company_id,
        schedule_id: schedule.id,
        occurrence_key: occurrenceKey,
        scheduled_for: schedule.next_run_at,
        task_id: createdTask.id,
        status: "generated",
        attempt_count: attemptCount,
        triggered_by: options.triggeredBy,
      }),
      from("recurring_task_schedules")
        .update({
          generated_count: schedule.generated_count + 1,
          last_run_at: nowIso,
          next_run_at: nextRunIso,
          status: nextRunIso ? "active" : "completed",
        })
        .eq("id", schedule.id)
        .eq("company_id", schedule.company_id)
        .select("id")
        .single(),
    ]);

    summary.generated += 1;
    summary.details.push({
      scheduleId: schedule.id,
      status: "generated",
      taskId: createdTask.id,
    });
  }

  return summary;
}
