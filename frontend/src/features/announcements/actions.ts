"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAuthContext, requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { announcementSchema } from "@/lib/validations/communication";
import type { ActionState } from "@/features/auth/actions";
import type { AnnouncementStatus } from "@/types/database";

export async function saveAnnouncementAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);

  const deptIds = formData
    .getAll("targetDepartmentIds")
    .map((v) => String(v).trim())
    .filter(Boolean);

  const parsed = announcementSchema.safeParse({
    title: formData.get("title"),
    body: formData.get("body"),
    targetScope: formData.get("targetScope") || "all",
    targetDepartmentIds: deptIds,
    publishMode: formData.get("publishMode") || "now",
    publishedAt: formData.get("publishedAt") || null,
    expiresAt: formData.get("expiresAt") || null,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid announcement input.",
    };
  }

  const supabase = await createClient();

  // Verify department IDs belong to this company
  if (parsed.data.targetScope === "departments") {
    const { data: validDepts } = await supabase
      .from("departments")
      .select("id")
      .eq("company_id", ctx.company.id)
      .in("id", parsed.data.targetDepartmentIds);

    if ((validDepts ?? []).length !== parsed.data.targetDepartmentIds.length) {
      return {
        error: "One or more selected departments do not belong to your company.",
      };
    }
  }

  const nowIso = new Date().toISOString();
  let status: AnnouncementStatus = "published";
  let publishedAt: string | null = nowIso;

  if (parsed.data.publishMode === "draft") {
    status = "draft";
    publishedAt = null;
  } else if (parsed.data.publishMode === "schedule") {
    status = "scheduled";
    publishedAt = new Date(parsed.data.publishedAt!).toISOString();
  }

  const expiresAt = parsed.data.expiresAt
    ? new Date(parsed.data.expiresAt).toISOString()
    : null;

  if (expiresAt && publishedAt && expiresAt <= publishedAt) {
    return { error: "Expiry time must be later than the publication time." };
  }

  const announcementId = String(formData.get("announcementId") ?? "").trim();

  if (announcementId) {
    const { data: existing } = await supabase
      .from("announcements")
      .select("id, status")
      .eq("id", announcementId)
      .eq("company_id", ctx.company.id)
      .maybeSingle();

    if (!existing) {
      return { error: "Announcement not found." };
    }

    const { error } = await supabase
      .from("announcements")
      .update({
        title: parsed.data.title,
        body: parsed.data.body,
        target_scope: parsed.data.targetScope,
        target_department_ids:
          parsed.data.targetScope === "departments"
            ? parsed.data.targetDepartmentIds
            : [],
        status,
        published_at: publishedAt,
        expires_at: expiresAt,
      })
      .eq("id", existing.id)
      .eq("company_id", ctx.company.id);

    if (error) return { error: error.message };

    await supabase.from("audit_events").insert({
      company_id: ctx.company.id,
      actor_id: ctx.userId,
      action: "announcement.updated",
      target_type: "announcement",
      target_id: existing.id,
      after_data: { title: parsed.data.title, status },
    });

    revalidatePath("/admin/announcements");
    revalidatePath("/worker/announcements");
    return { success: `Announcement "${parsed.data.title}" updated.` };
  }

  const { data: created, error } = await supabase
    .from("announcements")
    .insert({
      company_id: ctx.company.id,
      title: parsed.data.title,
      body: parsed.data.body,
      target_scope: parsed.data.targetScope,
      target_department_ids:
        parsed.data.targetScope === "departments"
          ? parsed.data.targetDepartmentIds
          : [],
      status,
      published_at: publishedAt,
      expires_at: expiresAt,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error || !created) {
    return { error: error?.message ?? "Failed to create announcement." };
  }

  // Notify targeted active members if published immediately
  if (status === "published") {
    let membersQuery = supabase
      .from("company_members")
      .select("user_id")
      .eq("company_id", ctx.company.id)
      .eq("status", "active")
      .not("user_id", "is", null);

    if (parsed.data.targetScope === "departments") {
      membersQuery = membersQuery.in(
        "department_id",
        parsed.data.targetDepartmentIds
      );
    }

    const { data: recipients } = await membersQuery;
    const recipientIds = Array.from(
      new Set(
        (recipients ?? [])
          .map((r) => r.user_id)
          .filter((uid): uid is string => Boolean(uid && uid !== ctx.userId))
      )
    );

    if (recipientIds.length > 0) {
      await supabase.from("notifications").insert(
        recipientIds.map((uid) => ({
          company_id: ctx.company.id,
          user_id: uid,
          type: "announcement_published",
          title: `Announcement: ${parsed.data.title}`,
          message: parsed.data.body.slice(0, 140),
          link: "/worker/announcements",
        }))
      );
    }
  }

  await supabase.from("audit_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    action: "announcement.created",
    target_type: "announcement",
    target_id: created.id,
    after_data: {
      title: parsed.data.title,
      status,
      target_scope: parsed.data.targetScope,
    },
  });

  revalidatePath("/admin/announcements");
  revalidatePath("/worker/announcements");
  return {
    success:
      status === "published"
        ? `Announcement "${parsed.data.title}" published.`
        : status === "scheduled"
          ? `Announcement "${parsed.data.title}" scheduled.`
          : `Announcement "${parsed.data.title}" saved as draft.`,
  };
}

export async function setAnnouncementStatusAction(formData: FormData) {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);
  const id = String(formData.get("announcementId") ?? "");
  const nextStatus = String(formData.get("status") ?? "") as AnnouncementStatus;

  if (!id || (nextStatus !== "published" && nextStatus !== "archived")) {
    return;
  }

  const supabase = await createClient();
  const patch: Record<string, unknown> = { status: nextStatus };
  if (nextStatus === "published") {
    patch.published_at = new Date().toISOString();
  }

  await supabase
    .from("announcements")
    .update(patch)
    .eq("id", id)
    .eq("company_id", ctx.company.id);

  await supabase.from("audit_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    action:
      nextStatus === "archived"
        ? "announcement.archived"
        : "announcement.published",
    target_type: "announcement",
    target_id: id,
    after_data: { status: nextStatus },
  });

  revalidatePath("/admin/announcements");
  revalidatePath("/worker/announcements");
}

export async function markAnnouncementReadAction(formData: FormData) {
  const ctx = await requireAuthContext();
  const announcementId = String(formData.get("announcementId") ?? "");
  if (!announcementId) return;

  const supabase = await createClient();
  // Verify the announcement is visible in this company before marking read
  const { data: ann } = await supabase
    .from("announcements")
    .select("id")
    .eq("id", announcementId)
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (!ann) return;

  await supabase.from("announcement_views").upsert(
    {
      company_id: ctx.company.id,
      announcement_id: ann.id,
      user_id: ctx.userId,
      read_at: new Date().toISOString(),
    },
    { onConflict: "announcement_id,user_id" }
  );

  revalidatePath("/worker/announcements");
  revalidatePath("/admin/announcements");
}
