"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAuthContext, requireRole } from "@/lib/auth/session";
import {canWorkerTransitionTask, isAdminRole, ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import {
  bulkUpdateTasksSchema,
  cancellationRequestSchema,
  createTaskSchema,
  extensionRequestSchema,
  reviewSubmissionSchema,
  submitWorkSchema,
  updateTaskSchema,
} from "@/lib/validations/tasks";
import type { ActionState } from "@/features/auth/actions";
import { checkCompanyQuota } from "@/features/billing/service";
import { dispatchTransactionalEmail } from "@/lib/notifications/dispatch";
import type { TaskStatus } from "@/types/database";

function parseCustomFieldsInput(
  raw: FormDataEntryValue | null
): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== "string" || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, string | number | boolean>;
    }
  } catch {
    // Fallback: parse "key: value" lines
    const result: Record<string, string> = {};
    for (const line of raw.split("\n")) {
      const idx = line.indexOf(":");
      if (idx > 0) {
        const key = line.slice(0, idx).trim();
        const val = line.slice(idx + 1).trim();
        if (key && val) result[key] = val;
      }
    }
    return result;
  }
  return {};
}

export async function createTaskAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);

  const parsed = createTaskSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    projectId: formData.get("projectId") || null,
    assignedTo: formData.get("assignedTo"),
    priority: formData.get("priority") || "medium",
    status: formData.get("status") === "draft" ? "draft" : "assigned",
    deadline: formData.get("deadline"),
    customFields: parseCustomFieldsInput(formData.get("customFields")),
    isRecurring: formData.get("isRecurring") === "true",
    recurrenceRule: (formData.get("recurrenceRule") as string) || null,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid task details" };
  }

  const supabase = await createClient();

  // Verify assignee is an active member of the same company
  const { data: assignee } = await supabase
    .from("company_members")
    .select("user_id, full_name, status")
    .eq("company_id", ctx.company.id)
    .eq("user_id", parsed.data.assignedTo)
    .eq("status", "active")
    .maybeSingle();

  if (!assignee || !assignee.user_id) {
    return {
      error:
        "Assigned worker must be an active company member who has verified their account.",
    };
  }

  if (parsed.data.projectId) {
    const { data: proj } = await supabase
      .from("projects")
      .select("id, status")
      .eq("id", parsed.data.projectId)
      .eq("company_id", ctx.company.id)
      .maybeSingle();

    if (!proj) {
      return { error: "Selected project does not belong to your company." };
    }
    if (proj.status === "archived") {
      return { error: "Cannot assign tasks to an archived project." };
    }
  }

  const quota = await checkCompanyQuota(supabase, ctx.company.id, "tasks", 1);
  if (!quota.allowed) {
    return { error: quota.reason ?? "Task quota reached for your active plan." };
  }

  const deadlineIso = new Date(parsed.data.deadline).toISOString();

  const { data: created, error } = await supabase
    .from("tasks")
    .insert({
      company_id: ctx.company.id,
      project_id: parsed.data.projectId || null,
      assigned_to: assignee.user_id,
      created_by: ctx.userId,
      title: parsed.data.title,
      description: parsed.data.description || null,
      priority: parsed.data.priority,
      status: parsed.data.status,
      deadline: deadlineIso,
      custom_fields: parsed.data.customFields,
      is_recurring: parsed.data.isRecurring,
      recurrence_rule: parsed.data.recurrenceRule || null,
    })
    .select("id")
    .single();

  if (error || !created) {
    return { error: error?.message ?? "Failed to create task" };
  }

  await Promise.all([
    supabase.from("task_activity").insert({
      company_id: ctx.company.id,
      task_id: created.id,
      actor_id: ctx.userId,
      event_type: "task.created",
      summary: `Assigned "${parsed.data.title}" to ${assignee.full_name}`,
      metadata: {
        priority: parsed.data.priority,
        deadline: deadlineIso,
      },
    }),
    supabase.from("notifications").insert({
      company_id: ctx.company.id,
      user_id: assignee.user_id,
      type: "task_assigned",
      title: "New task assigned",
      message: `You have been assigned "${parsed.data.title}".`,
      link: `/worker/tasks/${created.id}`,
    }),
    supabase.from("audit_events").insert({
      company_id: ctx.company.id,
      actor_id: ctx.userId,
      action: "task.created",
      target_type: "task",
      target_id: created.id,
      after_data: {
        title: parsed.data.title,
        assigned_to: assignee.user_id,
        deadline: deadlineIso,
      },
    }),
  ]);

  revalidatePath("/admin/tasks");
  revalidatePath("/admin");
  revalidatePath("/worker");
  revalidatePath("/worker/tasks");

  return { success: `Task "${parsed.data.title}" assigned to ${assignee.full_name}.` };
}

export async function updateTaskAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);

  const parsed = updateTaskSchema.safeParse({
    taskId: formData.get("taskId"),
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    projectId: formData.get("projectId") || null,
    assignedTo: formData.get("assignedTo"),
    priority: formData.get("priority"),
    status: formData.get("status"),
    deadline: formData.get("deadline"),
    customFields: parseCustomFieldsInput(formData.get("customFields")),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid task update" };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", parsed.data.taskId)
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (!existing) {
    return { error: "Task not found." };
  }

  // Validate assignee & project stay strictly inside the admin's company
  const { data: assignee } = await supabase
    .from("company_members")
    .select("user_id, status")
    .eq("company_id", ctx.company.id)
    .eq("user_id", parsed.data.assignedTo)
    .eq("status", "active")
    .maybeSingle();

  if (!assignee) {
    return {
      error: "Assigned worker must be an active member of your company.",
    };
  }

  if (parsed.data.projectId) {
    const { data: proj } = await supabase
      .from("projects")
      .select("id")
      .eq("id", parsed.data.projectId)
      .eq("company_id", ctx.company.id)
      .maybeSingle();

    if (!proj) {
      return { error: "Selected project does not belong to your company." };
    }
  }

  const quota = await checkCompanyQuota(supabase, ctx.company.id, "tasks", 1);
  if (!quota.allowed) {
    return { error: quota.reason ?? "Task quota reached for your active plan." };
  }

  const deadlineIso = new Date(parsed.data.deadline).toISOString();

  const { error } = await supabase
    .from("tasks")
    .update({
      title: parsed.data.title,
      description: parsed.data.description || null,
      project_id: parsed.data.projectId || null,
      assigned_to: parsed.data.assignedTo,
      priority: parsed.data.priority,
      status: parsed.data.status,
      deadline: deadlineIso,
      custom_fields: parsed.data.customFields,
      cancelled_at:
        parsed.data.status === "cancelled"
          ? existing.cancelled_at ?? new Date().toISOString()
          : existing.cancelled_at,
    })
    .eq("id", existing.id)
    .eq("company_id", ctx.company.id);

  if (error) {
    return { error: error.message };
  }

  await supabase.from("task_activity").insert({
    company_id: ctx.company.id,
    task_id: existing.id,
    actor_id: ctx.userId,
    event_type: "task.updated",
    summary: `Updated task details (${parsed.data.status})`,
    metadata: {
      previous_status: existing.status,
      next_status: parsed.data.status,
      previous_assignee: existing.assigned_to,
      next_assignee: parsed.data.assignedTo,
    },
  });

  if (existing.assigned_to !== parsed.data.assignedTo) {
    await supabase.from("notifications").insert({
      company_id: ctx.company.id,
      user_id: parsed.data.assignedTo,
      type: "task_reassigned",
      title: "Task assigned to you",
      message: `You have been assigned "${parsed.data.title}".`,
      link: `/worker/tasks/${existing.id}`,
    });
    const { data: targetMember } = await supabase
      .from("company_members")
      .select("email, full_name")
      .eq("company_id", ctx.company.id)
      .eq("user_id", parsed.data.assignedTo)
      .maybeSingle();
    if (targetMember?.email) {
      await dispatchTransactionalEmail({
        to: targetMember.email,
        subject: `[WorkFlow] Task assigned: ${parsed.data.title}`,
        text: `Hi ${targetMember.full_name},\n\nYou have been assigned "${parsed.data.title}" (due ${parsed.data.deadline}).\nSign in to WorkFlow to review details and submit your work.`,
      });
    }
  }

  revalidatePath("/admin/tasks");
  revalidatePath(`/admin/tasks/${existing.id}`);
  revalidatePath("/worker/tasks");
  revalidatePath(`/worker/tasks/${existing.id}`);

  return { success: "Task updated successfully." };
}

export async function startTaskWorkAction(formData: FormData) {
  const ctx = await requireAuthContext();
  const taskId = String(formData.get("taskId") ?? "");
  if (!taskId) return;

  const supabase = await createClient();
  const { data: task } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .eq("company_id", ctx.company.id)
    .eq("assigned_to", ctx.userId)
    .maybeSingle();

  if (!task) return;

  if (!canWorkerTransitionTask(task.status as TaskStatus, "in_progress")) {
    return;
  }

  const { error } = await supabase
    .from("tasks")
    .update({ status: "in_progress" })
    .eq("id", task.id)
    .eq("assigned_to", ctx.userId);

  if (!error) {
    await supabase.from("task_activity").insert({
      company_id: ctx.company.id,
      task_id: task.id,
      actor_id: ctx.userId,
      event_type: "task.started",
      summary: "Started working on task",
    });
  }

  revalidatePath("/worker");
  revalidatePath("/worker/tasks");
  revalidatePath(`/worker/tasks/${task.id}`);
  revalidatePath(`/admin/tasks/${task.id}`);
}

export async function submitWorkAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireAuthContext();

  const parsed = submitWorkSchema.safeParse({
    taskId: formData.get("taskId"),
    driveUrl: formData.get("driveUrl"),
    comments: formData.get("comments") ?? "",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid submission input",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_task_work", {
    p_task_id: parsed.data.taskId,
    p_drive_url: parsed.data.driveUrl,
    p_comments: parsed.data.comments || null,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/worker");
  revalidatePath("/worker/tasks");
  revalidatePath(`/worker/tasks/${parsed.data.taskId}`);
  revalidatePath("/admin");
  revalidatePath("/admin/submissions");
  revalidatePath(`/admin/tasks/${parsed.data.taskId}`);

  return { success: "Work submitted for administrator review." };
}

export async function reviewSubmissionAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  await requireRole(ADMIN_PANEL_ROLES);

  const parsed = reviewSubmissionSchema.safeParse({
    submissionId: formData.get("submissionId"),
    decision: formData.get("decision"),
    feedback: formData.get("feedback") ?? "",
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid review decision",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_task_submission", {
    p_submission_id: parsed.data.submissionId,
    p_decision: parsed.data.decision,
    p_feedback: parsed.data.feedback || null,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/submissions");
  revalidatePath("/admin/tasks");
  revalidatePath("/worker");
  revalidatePath("/worker/tasks");

  return {
    success:
      parsed.data.decision === "approved"
        ? "Submission approved."
        : "Changes requested and feedback sent to worker.",
  };
}

export async function requestExtensionAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireAuthContext();
  const parsed = extensionRequestSchema.safeParse({
    taskId: formData.get("taskId"),
    requestedDeadline: formData.get("requestedDeadline"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid request" };
  }

  const supabase = await createClient();
  const { data: task } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", parsed.data.taskId)
    .eq("company_id", ctx.company.id)
    .eq("assigned_to", ctx.userId)
    .maybeSingle();

  if (!task) {
    return { error: "Task not found or not assigned to you." };
  }

  const requestedIso = new Date(parsed.data.requestedDeadline).toISOString();
  const { error } = await supabase.from("extension_requests").insert({
    company_id: ctx.company.id,
    task_id: task.id,
    requested_by: ctx.userId,
    current_deadline: task.deadline,
    requested_deadline: requestedIso,
    reason: parsed.data.reason,
  });

  if (error) return { error: error.message };

  await supabase.from("task_activity").insert({
    company_id: ctx.company.id,
    task_id: task.id,
    actor_id: ctx.userId,
    event_type: "extension.requested",
    summary: `Requested deadline extension to ${new Date(requestedIso).toISOString().slice(0, 10)}`,
    metadata: { reason: parsed.data.reason },
  });

  revalidatePath(`/worker/tasks/${task.id}`);
  revalidatePath(`/admin/tasks/${task.id}`);
  revalidatePath("/admin");
  return { success: "Extension request submitted to administrators." };
}

export async function decideExtensionAction(formData: FormData) {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);
  const requestId = String(formData.get("requestId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const reviewNotes = String(formData.get("reviewNotes") ?? "").trim();

  if (!requestId || (decision !== "approved" && decision !== "rejected")) {
    return;
  }

  const supabase = await createClient();
  const { data: reqRow } = await supabase
    .from("extension_requests")
    .select("*, task:tasks(id, title, assigned_to)")
    .eq("id", requestId)
    .eq("company_id", ctx.company.id)
    .eq("status", "pending")
    .maybeSingle();

  if (!reqRow) return;

  await supabase
    .from("extension_requests")
    .update({
      status: decision,
      reviewed_by: ctx.userId,
      reviewed_at: new Date().toISOString(),
      review_notes: reviewNotes || null,
    })
    .eq("id", reqRow.id)
    .eq("company_id", ctx.company.id);

  if (decision === "approved") {
    await supabase
      .from("tasks")
      .update({ deadline: reqRow.requested_deadline })
      .eq("id", reqRow.task_id)
      .eq("company_id", ctx.company.id);
  }

  await Promise.all([
    supabase.from("task_activity").insert({
      company_id: ctx.company.id,
      task_id: reqRow.task_id,
      actor_id: ctx.userId,
      event_type: `extension.${decision}`,
      summary:
        decision === "approved"
          ? "Approved deadline extension"
          : "Rejected deadline extension",
      metadata: { notes: reviewNotes || null },
    }),
    supabase.from("notifications").insert({
      company_id: ctx.company.id,
      user_id: reqRow.requested_by,
      type: `extension_${decision}`,
      title:
        decision === "approved"
          ? "Deadline extension approved"
          : "Deadline extension rejected",
      message:
        decision === "approved"
          ? `Your extension request was approved.`
          : `Your extension request was rejected.${reviewNotes ? ` Note: ${reviewNotes}` : ""}`,
      link: `/worker/tasks/${reqRow.task_id}`,
    }),
  ]);

  revalidatePath(`/admin/tasks/${reqRow.task_id}`);
  revalidatePath(`/worker/tasks/${reqRow.task_id}`);
  revalidatePath("/admin");
}

export async function requestCancellationAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireAuthContext();
  const parsed = cancellationRequestSchema.safeParse({
    taskId: formData.get("taskId"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid request" };
  }

  const supabase = await createClient();
  const { data: task } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", parsed.data.taskId)
    .eq("company_id", ctx.company.id)
    .eq("assigned_to", ctx.userId)
    .maybeSingle();

  if (!task) {
    return { error: "Task not found or not assigned to you." };
  }

  const { error } = await supabase.from("cancellation_requests").insert({
    company_id: ctx.company.id,
    task_id: task.id,
    requested_by: ctx.userId,
    reason: parsed.data.reason,
  });

  if (error) return { error: error.message };

  await supabase.from("task_activity").insert({
    company_id: ctx.company.id,
    task_id: task.id,
    actor_id: ctx.userId,
    event_type: "cancellation.requested",
    summary: "Requested task cancellation",
    metadata: { reason: parsed.data.reason },
  });

  revalidatePath(`/worker/tasks/${task.id}`);
  revalidatePath(`/admin/tasks/${task.id}`);
  revalidatePath("/admin");
  return { success: "Cancellation request sent for administrator review." };
}

export async function decideCancellationAction(formData: FormData) {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);
  const requestId = String(formData.get("requestId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const reviewNotes = String(formData.get("reviewNotes") ?? "").trim();

  if (!requestId || (decision !== "approved" && decision !== "rejected")) {
    return;
  }

  const supabase = await createClient();
  const { data: reqRow } = await supabase
    .from("cancellation_requests")
    .select("*")
    .eq("id", requestId)
    .eq("company_id", ctx.company.id)
    .eq("status", "pending")
    .maybeSingle();

  if (!reqRow) return;

  await supabase
    .from("cancellation_requests")
    .update({
      status: decision,
      reviewed_by: ctx.userId,
      reviewed_at: new Date().toISOString(),
      review_notes: reviewNotes || null,
    })
    .eq("id", reqRow.id)
    .eq("company_id", ctx.company.id);

  if (decision === "approved") {
    await supabase
      .from("tasks")
      .update({
        status: "cancelled",
        cancelled_at: new Date().toISOString(),
      })
      .eq("id", reqRow.task_id)
      .eq("company_id", ctx.company.id);
  }

  await Promise.all([
    supabase.from("task_activity").insert({
      company_id: ctx.company.id,
      task_id: reqRow.task_id,
      actor_id: ctx.userId,
      event_type: `cancellation.${decision}`,
      summary:
        decision === "approved"
          ? "Approved task cancellation"
          : "Rejected task cancellation",
    }),
    supabase.from("notifications").insert({
      company_id: ctx.company.id,
      user_id: reqRow.requested_by,
      type: `cancellation_${decision}`,
      title:
        decision === "approved"
          ? "Task cancellation approved"
          : "Task cancellation rejected",
      message:
        decision === "approved"
          ? "Your cancellation request was approved."
          : "Your cancellation request was declined. Please proceed with the task.",
      link: `/worker/tasks/${reqRow.task_id}`,
    }),
  ]);

  revalidatePath(`/admin/tasks/${reqRow.task_id}`);
  revalidatePath(`/worker/tasks/${reqRow.task_id}`);
  revalidatePath("/admin");
}

export async function addTaskCommentAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireAuthContext();
  const taskId = String(formData.get("taskId") ?? "");
  const body = String(formData.get("body") ?? "").trim();

  if (!taskId || body.length < 1) {
    return { error: "Comment cannot be empty." };
  }

  const supabase = await createClient();
  const { data: task } = await supabase
    .from("tasks")
    .select("id, assigned_to, title")
    .eq("id", taskId)
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (!task) {
    return { error: "Task not found." };
  }

  if (!isAdminRole(ctx.role) && task.assigned_to !== ctx.userId) {
    return { error: "Not authorized to comment on this task." };
  }

  const { error } = await supabase.from("task_comments").insert({
    company_id: ctx.company.id,
    task_id: task.id,
    author_id: ctx.userId,
    body,
  });

  if (error) return { error: error.message };

  await supabase.from("task_activity").insert({
    company_id: ctx.company.id,
    task_id: task.id,
    actor_id: ctx.userId,
    event_type: "comment.added",
    summary: "Posted a comment",
  });

  revalidatePath(`/admin/tasks/${task.id}`);
  revalidatePath(`/worker/tasks/${task.id}`);
  return { success: "Comment posted." };
}

export async function markNotificationReadAction(formData: FormData) {
  const ctx = await requireAuthContext();
  const id = String(formData.get("notificationId") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", id)
    .eq("user_id", ctx.userId);
  revalidatePath("/admin/notifications");
  revalidatePath("/worker/notifications");
}

export async function markAllNotificationsReadAction() {
  const ctx = await requireAuthContext();
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("user_id", ctx.userId)
    .eq("is_read", false);
  revalidatePath("/admin/notifications");
  revalidatePath("/worker/notifications");
}

export async function bulkUpdateTasksAction(input: {
  taskIds: string[];
  priority?: string;
  status?: string;
}): Promise<ActionState> {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);

  const parsed = bulkUpdateTasksSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid bulk update." };
  }

  const patch: Record<string, unknown> = {};
  if (parsed.data.priority) patch.priority = parsed.data.priority;
  if (parsed.data.status) {
    patch.status = parsed.data.status;
    if (parsed.data.status === "cancelled") {
      patch.cancelled_at = new Date().toISOString();
    } else if (parsed.data.status === "approved") {
      patch.approved_at = new Date().toISOString();
    }
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("tasks")
    .update(patch)
    .in("id", parsed.data.taskIds)
    .eq("company_id", ctx.company.id)
    .select("id");

  if (error) {
    return { error: error.message };
  }

  const updatedCount = updated?.length ?? 0;

  await supabase.from("audit_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    action: "task.bulk_updated",
    target_type: "task",
    after_data: {
      count: updatedCount,
      task_ids: parsed.data.taskIds,
      patch,
    },
  });

  revalidatePath("/admin/tasks");
  revalidatePath("/admin");
  revalidatePath("/worker");
  revalidatePath("/worker/tasks");

  return {
    success: `Updated ${updatedCount} task${updatedCount === 1 ? "" : "s"}.`,
  };
}
