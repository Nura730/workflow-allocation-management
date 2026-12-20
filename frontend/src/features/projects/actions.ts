"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import {
  createClientSchema,
  createProjectSchema,
  updateProjectStatusSchema,
} from "@/lib/validations/projects";
import { checkCompanyQuota } from "@/features/billing/service";
import type { ActionState } from "@/features/auth/actions";

export async function createClientAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);

  const parsed = createClientSchema.safeParse({
    name: formData.get("name"),
    contactName: formData.get("contactName") ?? "",
    contactEmail: formData.get("contactEmail") ?? "",
    notes: formData.get("notes") ?? "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid client details" };
  }

  const supabase = await createClient();

  const { data: created, error } = await supabase
    .from("clients")
    .insert({
      company_id: ctx.company.id,
      name: parsed.data.name,
      contact_name: parsed.data.contactName || null,
      contact_email: parsed.data.contactEmail || null,
      notes: parsed.data.notes || null,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error) {
    return { error: error.message };
  }

  await supabase.from("audit_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    action: "client.created",
    target_type: "client",
    target_id: created.id,
    after_data: { name: parsed.data.name },
  });

  revalidatePath("/admin/projects");
  return { success: `Client "${parsed.data.name}" added.` };
}

export async function createProjectAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);

  const parsed = createProjectSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    clientId: formData.get("clientId") || null,
    managerId: formData.get("managerId") || null,
    deadline: formData.get("deadline") || null,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid project data" };
  }

  const supabase = await createClient();

  const quota = await checkCompanyQuota(supabase, ctx.company.id, "projects", 1);
  if (!quota.allowed) {
    return { error: quota.reason ?? "Project quota reached." };
  }

  if (parsed.data.clientId) {
    const { data: client } = await supabase
      .from("clients")
      .select("id")
      .eq("id", parsed.data.clientId)
      .eq("company_id", ctx.company.id)
      .maybeSingle();

    if (!client) {
      return { error: "Selected client does not belong to your organization." };
    }
  }

  if (parsed.data.managerId) {
    const { data: manager } = await supabase
      .from("company_members")
      .select("user_id")
      .eq("company_id", ctx.company.id)
      .eq("user_id", parsed.data.managerId)
      .eq("status", "active")
      .maybeSingle();

    if (!manager) {
      return {
        error: "Selected project manager must be an active member of your organization.",
      };
    }
  }

  const { data: created, error } = await supabase
    .from("projects")
    .insert({
      company_id: ctx.company.id,
      name: parsed.data.name,
      description: parsed.data.description || null,
      client_id: parsed.data.clientId || null,
      manager_id: parsed.data.managerId || null,
      deadline: parsed.data.deadline
        ? new Date(parsed.data.deadline).toISOString()
        : null,
      status: "active",
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error) {
    return { error: error.message };
  }

  await supabase.from("audit_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    action: "project.created",
    target_type: "project",
    target_id: created.id,
    after_data: { name: parsed.data.name },
  });

  revalidatePath("/admin/projects");
  revalidatePath("/admin");
  return { success: `Project "${parsed.data.name}" created.` };
}

export async function updateProjectStatusAction(formData: FormData) {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);
  const parsed = updateProjectStatusSchema.safeParse({
    projectId: formData.get("projectId"),
    status: formData.get("status"),
  });

  if (!parsed.success) return;

  const supabase = await createClient();
  await supabase
    .from("projects")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.projectId)
    .eq("company_id", ctx.company.id);

  await supabase.from("audit_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    action: "project.status_changed",
    target_type: "project",
    target_id: parsed.data.projectId,
    after_data: { status: parsed.data.status },
  });

  revalidatePath("/admin/projects");
  revalidatePath("/admin");
}
