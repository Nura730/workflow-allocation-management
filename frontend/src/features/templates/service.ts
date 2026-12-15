import { isAdminRole } from "@/lib/permissions/roles";
import type { TaskPriority, UserRole } from "@/types/database";

export interface TemplateActor {
  userId: string;
  companyId: string;
  role: UserRole;
  status: "active" | "suspended" | "invited";
}

export interface SaveTemplateInput {
  templateId?: string;
  name: string;
  title: string;
  description: string;
  defaultPriority: TaskPriority;
  deadlineOffsetHours: number;
  defaultProjectId: string | null;
  defaultClientId: string | null;
  customFields: Record<string, string | number | boolean>;
}

export interface CreateFromTemplateInput {
  templateId: string;
  assignedTo: string;
  title: string;
  description: string;
  projectId: string | null;
  priority: TaskPriority;
  deadlineIso: string;
}

export interface TemplateSupabaseLike {
  from: (table: string) => unknown;
}

interface QueryRes<T = unknown> {
  data: T | null;
  error?: { message: string } | null;
}

interface BuilderLike {
  select: (cols: string) => BuilderLike;
  eq: (col: string, val: unknown) => BuilderLike;
  insert: (payload: Record<string, unknown>) => BuilderLike;
  update: (payload: Record<string, unknown>) => BuilderLike;
  maybeSingle: () => PromiseLike<QueryRes<Record<string, unknown>>>;
  single: () => PromiseLike<QueryRes<Record<string, unknown>>>;
}

export async function saveTaskTemplate(
  supabase: TemplateSupabaseLike,
  actor: TemplateActor,
  input: SaveTemplateInput
): Promise<{ ok: boolean; error?: string; templateId?: string }> {
  if (!isAdminRole(actor.role) || actor.status !== "active") {
    return { ok: false, error: "Only active administrators can manage task templates." };
  }

  const from = (table: string) => supabase.from(table) as BuilderLike;

  // Validate project belongs to this company if provided
  if (input.defaultProjectId) {
    const { data: project } = (await from("projects")
      .select("id, client_id, status")
      .eq("id", input.defaultProjectId)
      .eq("company_id", actor.companyId)
      .maybeSingle()) as QueryRes<{ id: string; client_id: string | null; status: string }>;

    if (!project) {
      return { ok: false, error: "Selected project does not belong to your company." };
    }
    if (project.status === "archived") {
      return { ok: false, error: "Cannot link an archived project to a template." };
    }
  }

  if (input.defaultClientId) {
    const { data: client } = (await from("clients")
      .select("id")
      .eq("id", input.defaultClientId)
      .eq("company_id", actor.companyId)
      .maybeSingle()) as QueryRes<{ id: string }>;

    if (!client) {
      return { ok: false, error: "Selected client does not belong to your company." };
    }
  }

  if (input.templateId) {
    const { data: existing } = (await from("task_templates")
      .select("id, name")
      .eq("id", input.templateId)
      .eq("company_id", actor.companyId)
      .maybeSingle()) as QueryRes<{ id: string; name: string }>;

    if (!existing) {
      return { ok: false, error: "Template not found in your company." };
    }

    const { error } = await from("task_templates")
      .update({
        name: input.name,
        title: input.title,
        description: input.description || null,
        default_priority: input.defaultPriority,
        deadline_offset_hours: input.deadlineOffsetHours,
        default_project_id: input.defaultProjectId || null,
        default_client_id: input.defaultClientId || null,
        custom_fields: input.customFields,
      })
      .eq("id", existing.id)
      .eq("company_id", actor.companyId)
      .select("id")
      .single();

    if (error) return { ok: false, error: error.message };

    await from("audit_events").insert({
      company_id: actor.companyId,
      actor_id: actor.userId,
      action: "task_template.updated",
      target_type: "task_template",
      target_id: existing.id,
      after_data: { name: input.name, title: input.title },
    });

    return { ok: true, templateId: existing.id };
  }

  const { data: created, error } = (await from("task_templates")
    .insert({
      company_id: actor.companyId,
      name: input.name,
      title: input.title,
      description: input.description || null,
      default_priority: input.defaultPriority,
      deadline_offset_hours: input.deadlineOffsetHours,
      default_project_id: input.defaultProjectId || null,
      default_client_id: input.defaultClientId || null,
      custom_fields: input.customFields,
      status: "active",
      created_by: actor.userId,
    })
    .select("id")
    .single()) as QueryRes<{ id: string }>;

  if (error || !created) {
    return { ok: false, error: error?.message ?? "Failed to create template." };
  }

  await from("audit_events").insert({
    company_id: actor.companyId,
    actor_id: actor.userId,
    action: "task_template.created",
    target_type: "task_template",
    target_id: created.id,
    after_data: { name: input.name, title: input.title },
  });

  return { ok: true, templateId: created.id };
}

export async function createTaskFromTemplate(
  supabase: TemplateSupabaseLike,
  actor: TemplateActor,
  input: CreateFromTemplateInput
): Promise<{ ok: boolean; error?: string; taskId?: string }> {
  if (!isAdminRole(actor.role) || actor.status !== "active") {
    return { ok: false, error: "Only active administrators can allocate tasks from templates." };
  }

  const from = (table: string) => supabase.from(table) as BuilderLike;

  const { data: template } = (await from("task_templates")
    .select("id, name, status, custom_fields")
    .eq("id", input.templateId)
    .eq("company_id", actor.companyId)
    .maybeSingle()) as QueryRes<{
    id: string;
    name: string;
    status: string;
    custom_fields: Record<string, string | number | boolean>;
  }>;

  if (!template) {
    return { ok: false, error: "Template not found in your company." };
  }
  if (template.status === "archived") {
    return { ok: false, error: "Archived templates cannot be used until restored." };
  }

  const { data: assignee } = (await from("company_members")
    .select("user_id, full_name, status")
    .eq("company_id", actor.companyId)
    .eq("user_id", input.assignedTo)
    .eq("status", "active")
    .maybeSingle()) as QueryRes<{ user_id: string | null; full_name: string; status: string }>;

  if (!assignee || !assignee.user_id) {
    return {
      ok: false,
      error: "Assigned employee must be an active verified member of this company.",
    };
  }

  if (input.projectId) {
    const { data: project } = (await from("projects")
      .select("id, status")
      .eq("id", input.projectId)
      .eq("company_id", actor.companyId)
      .maybeSingle()) as QueryRes<{ id: string; status: string }>;

    if (!project) {
      return { ok: false, error: "Selected project does not belong to your company." };
    }
    if (project.status === "archived") {
      return { ok: false, error: "Cannot assign tasks to an archived project." };
    }
  }

  const { data: createdTask, error } = (await from("tasks")
    .insert({
      company_id: actor.companyId,
      project_id: input.projectId || null,
      assigned_to: assignee.user_id,
      created_by: actor.userId,
      template_id: template.id,
      title: input.title,
      description: input.description || null,
      priority: input.priority,
      status: "assigned",
      deadline: input.deadlineIso,
      custom_fields: template.custom_fields ?? {},
    })
    .select("id")
    .single()) as QueryRes<{ id: string }>;

  if (error || !createdTask) {
    return { ok: false, error: error?.message ?? "Failed to create task from template." };
  }

  await Promise.all([
    from("task_activity").insert({
      company_id: actor.companyId,
      task_id: createdTask.id,
      actor_id: actor.userId,
      event_type: "task.created_from_template",
      summary: `Created "${input.title}" from template "${template.name}"`,
      metadata: { template_id: template.id },
    }),
    from("notifications").insert({
      company_id: actor.companyId,
      user_id: assignee.user_id,
      type: "task_assigned",
      title: "New task assigned",
      message: `You have been assigned "${input.title}".`,
      link: `/worker/tasks/${createdTask.id}`,
    }),
    from("audit_events").insert({
      company_id: actor.companyId,
      actor_id: actor.userId,
      action: "task.created_from_template",
      target_type: "task",
      target_id: createdTask.id,
      after_data: { template_id: template.id, assigned_to: assignee.user_id },
    }),
  ]);

  return { ok: true, taskId: createdTask.id };
}
