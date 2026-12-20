"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { recurringScheduleSchema } from "@/lib/validations/templates-and-recurring";
import { parseCustomFieldsValue } from "@/lib/bulk-import/validator";
import {
  changeScheduleStatus,
  runDueRecurringSchedules,
  saveRecurringSchedule,
} from "@/features/recurring/service";
import type { ActionState } from "@/features/auth/actions";

export async function saveRecurringScheduleAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);

  const weekdaysRaw = formData.getAll("weekdays").map((v) => Number(v));
  const monthlyDayVal = String(formData.get("monthlyDay") ?? "").trim();
  const maxOccVal = String(formData.get("maxOccurrences") ?? "").trim();
  const endDateVal = String(formData.get("endDate") ?? "").trim();

  const parsed = recurringScheduleSchema.safeParse({
    templateId: formData.get("templateId") || null,
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    assignedTo: formData.get("assignedTo"),
    projectId: formData.get("projectId") || null,
    priority: formData.get("priority") || "medium",
    customFields: parseCustomFieldsValue(
      String(formData.get("customFields") ?? "")
    ),
    recurrenceType: formData.get("recurrenceType"),
    intervalValue: formData.get("intervalValue") || 1,
    weekdays: weekdaysRaw.filter((n) => !Number.isNaN(n)),
    monthlyDay: monthlyDayVal ? Number(monthlyDayVal) : null,
    timezone: String(formData.get("timezone") || ctx.company.timezone),
    runTimeHhmm: String(formData.get("runTimeHhmm") || "09:00"),
    startDate: String(formData.get("startDate") ?? ""),
    endDate: endDateVal || null,
    maxOccurrences: maxOccVal ? Number(maxOccVal) : null,
    deadlineOffsetHours: formData.get("deadlineOffsetHours") || 48,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid schedule input." };
  }

  const scheduleId = String(formData.get("scheduleId") ?? "").trim() || undefined;
  const supabase = await createClient();

  const res = await saveRecurringSchedule(
    supabase,
    {
      userId: ctx.userId,
      companyId: ctx.company.id,
      role: ctx.role,
      status: ctx.member.status,
    },
    {
      scheduleId,
      templateId: parsed.data.templateId ?? null,
      title: parsed.data.title,
      description: parsed.data.description,
      assignedTo: parsed.data.assignedTo,
      projectId: parsed.data.projectId ?? null,
      priority: parsed.data.priority,
      customFields: parsed.data.customFields,
      recurrenceType: parsed.data.recurrenceType,
      intervalValue: parsed.data.intervalValue,
      weekdays: parsed.data.weekdays,
      monthlyDay: parsed.data.monthlyDay ?? null,
      timezone: parsed.data.timezone,
      runTimeHhmm: parsed.data.runTimeHhmm,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate ?? null,
      maxOccurrences: parsed.data.maxOccurrences ?? null,
      deadlineOffsetHours: parsed.data.deadlineOffsetHours,
    }
  );

  if (!res.ok) return { error: res.error };

  revalidatePath("/admin/tasks/recurring");
  return {
    success: scheduleId
      ? `Schedule "${parsed.data.title}" updated (applies to future occurrences only).`
      : `Recurring schedule "${parsed.data.title}" created.`,
  };
}

export async function updateScheduleStatusAction(formData: FormData) {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);
  const scheduleId = String(formData.get("scheduleId") ?? "");
  const nextStatus = String(formData.get("status") ?? "");

  if (
    !scheduleId ||
    (nextStatus !== "active" &&
      nextStatus !== "paused" &&
      nextStatus !== "cancelled")
  ) {
    return;
  }

  const supabase = await createClient();
  await changeScheduleStatus(
    supabase,
    {
      userId: ctx.userId,
      companyId: ctx.company.id,
      role: ctx.role,
      status: ctx.member.status,
    },
    scheduleId,
    nextStatus
  );

  revalidatePath("/admin/tasks/recurring");
}

export async function runDueSchedulesManualAction(
  prevState: ActionState
): Promise<ActionState> {
  void prevState;
  const ctx = await requireRole(ADMIN_PANEL_ROLES);
  const supabase = await createClient();

  const summary = await runDueRecurringSchedules(supabase, {
    companyId: ctx.company.id,
    triggeredBy: "manual",
  });

  revalidatePath("/admin/tasks/recurring");
  revalidatePath("/admin/tasks");
  revalidatePath("/admin");
  revalidatePath("/worker");
  revalidatePath("/worker/tasks");

  if (summary.processed === 0) {
    return { success: "No recurring schedules are currently due." };
  }

  return {
    success: `Processed ${summary.processed} due schedule(s): ${summary.generated} task(s) generated, ${summary.skippedDuplicate} duplicate(s) skipped, ${summary.failed} failed.`,
  };
}
