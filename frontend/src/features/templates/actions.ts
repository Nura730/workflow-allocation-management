"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import {
  createTaskFromTemplateSchema,
  taskTemplateSchema,
} from "@/lib/validations/templates-and-recurring";
import { parseCustomFieldsValue } from "@/lib/bulk-import/validator";
import {
  createTaskFromTemplate,
  saveTaskTemplate,
} from "@/features/templates/service";
import type { ActionState } from "@/features/auth/actions";
import type { TemplateStatus } from "@/types/database";

export async function saveTaskTemplateAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);

  const parsed = taskTemplateSchema.safeParse({
    name: formData.get("name"),
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    defaultPriority: formData.get("defaultPriority") || "medium",
    deadlineOffsetHours: formData.get("deadlineOffsetHours") || 48,
    defaultProjectId: formData.get("defaultProjectId") || null,
    defaultClientId: formData.get("defaultClientId") || null,
    customFields: parseCustomFieldsValue(
      String(formData.get("customFields") ?? "")
    ),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid template input." };
  }

  const templateId = String(formData.get("templateId") ?? "").trim() || undefined;
  const supabase = await createClient();
  const res = await saveTaskTemplate(
    supabase,
    {
      userId: ctx.userId,
      companyId: ctx.company.id,
      role: ctx.role,
      status: ctx.member.status,
    },
    {
      templateId,
      ...parsed.data,
      defaultProjectId: parsed.data.defaultProjectId ?? null,
      defaultClientId: parsed.data.defaultClientId ?? null,
    }
  );

  if (!res.ok) return { error: res.error };

  revalidatePath("/admin/task-templates");
  revalidatePath("/admin/tasks/recurring");
  return {
    success: templateId
      ? `Template "${parsed.data.name}" updated.`
      : `Template "${parsed.data.name}" created.`,
  };
}

export async function duplicateTaskTemplateAction(formData: FormData) {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);
  const templateId = String(formData.get("templateId") ?? "");
  if (!templateId) return;

  const supabase = await createClient();
  const { data: source } = await supabase
    .from("task_templates")
    .select("*")
    .eq("id", templateId)
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (!source) return;

  await saveTaskTemplate(
    supabase,
    {
      userId: ctx.userId,
      companyId: ctx.company.id,
      role: ctx.role,
      status: ctx.member.status,
    },
    {
      name: `${source.name} (Copy)`,
      title: source.title,
      description: source.description ?? "",
      defaultPriority: source.default_priority,
      deadlineOffsetHours: source.deadline_offset_hours,
      defaultProjectId: source.default_project_id,
      defaultClientId: source.default_client_id,
      customFields: source.custom_fields ?? {},
    }
  );

  revalidatePath("/admin/task-templates");
}

export async function setTemplateStatusAction(formData: FormData) {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);
  const templateId = String(formData.get("templateId") ?? "");
  const nextStatus = String(formData.get("status") ?? "") as TemplateStatus;
  if (!templateId || (nextStatus !== "active" && nextStatus !== "archived")) {
    return;
  }

  const supabase = await createClient();
  await supabase
    .from("task_templates")
    .update({ status: nextStatus })
    .eq("id", templateId)
    .eq("company_id", ctx.company.id);

  await supabase.from("audit_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    action:
      nextStatus === "archived"
        ? "task_template.archived"
        : "task_template.restored",
    target_type: "task_template",
    target_id: templateId,
    after_data: { status: nextStatus },
  });

  revalidatePath("/admin/task-templates");
}

export async function createTaskFromTemplateAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);

  const parsed = createTaskFromTemplateSchema.safeParse({
    templateId: formData.get("templateId"),
    assignedTo: formData.get("assignedTo"),
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    projectId: formData.get("projectId") || null,
    priority: formData.get("priority") || "medium",
    deadline: formData.get("deadline"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid task details." };
  }

  const supabase = await createClient();
  const res = await createTaskFromTemplate(
    supabase,
    {
      userId: ctx.userId,
      companyId: ctx.company.id,
      role: ctx.role,
      status: ctx.member.status,
    },
    {
      templateId: parsed.data.templateId,
      assignedTo: parsed.data.assignedTo,
      title: parsed.data.title,
      description: parsed.data.description,
      projectId: parsed.data.projectId ?? null,
      priority: parsed.data.priority,
      deadlineIso: new Date(parsed.data.deadline).toISOString(),
    }
  );

  if (!res.ok) return { error: res.error };

  revalidatePath("/admin");
  revalidatePath("/admin/tasks");
  revalidatePath("/worker");
  revalidatePath("/worker/tasks");
  return { success: `Independent task "${parsed.data.title}" allocated.` };
}
