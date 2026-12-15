"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAuthContext, requireRole } from "@/lib/auth/session";
import { isAdminRole } from "@/lib/permissions/roles";
import {
  supportTicketCommentSchema,
  supportTicketSchema,
  supportTicketUpdateSchema,
} from "@/lib/validations/communication";
import type { ActionState } from "@/features/auth/actions";

export async function createSupportTicketAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireAuthContext();

  const parsed = supportTicketSchema.safeParse({
    category: formData.get("category") || "general",
    priority: formData.get("priority") || "medium",
    subject: formData.get("subject"),
    description: formData.get("description"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid support ticket input.",
    };
  }

  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from("support_tickets")
    .insert({
      company_id: ctx.company.id,
      created_by: ctx.userId,
      category: parsed.data.category,
      priority: parsed.data.priority,
      subject: parsed.data.subject,
      description: parsed.data.description,
      status: "open",
    })
    .select("id")
    .single();

  if (error || !created) {
    return { error: error?.message ?? "Failed to create support ticket." };
  }

  // Notify company admins
  const { data: admins } = await supabase
    .from("company_members")
    .select("user_id")
    .eq("company_id", ctx.company.id)
    .eq("status", "active")
    .in("role", ["super_admin", "admin"])
    .not("user_id", "is", null);

  const adminIds = (admins ?? [])
    .map((a) => a.user_id)
    .filter((id): id is string => Boolean(id && id !== ctx.userId));

  if (adminIds.length > 0) {
    await supabase.from("notifications").insert(
      adminIds.map((uid) => ({
        company_id: ctx.company.id,
        user_id: uid,
        type: "support_ticket_created",
        title: "New support ticket",
        message: `${ctx.member.full_name}: ${parsed.data.subject}`,
        link: `/admin/support/${created.id}`,
      }))
    );
  }

  revalidatePath("/worker/support");
  revalidatePath("/admin/support");
  return { success: "Support ticket submitted. An administrator will respond shortly." };
}

export async function updateSupportTicketAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(["super_admin", "admin"]);

  const parsed = supportTicketUpdateSchema.safeParse({
    ticketId: formData.get("ticketId"),
    status: formData.get("status"),
    assignedTo: formData.get("assignedTo") || null,
    resolutionNotes: formData.get("resolutionNotes") ?? "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid ticket update." };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("support_tickets")
    .select("*")
    .eq("id", parsed.data.ticketId)
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (!existing) {
    return { error: "Support ticket not found." };
  }

  if (parsed.data.assignedTo) {
    const { data: assignee } = await supabase
      .from("company_members")
      .select("user_id")
      .eq("company_id", ctx.company.id)
      .eq("user_id", parsed.data.assignedTo)
      .eq("status", "active")
      .in("role", ["super_admin", "admin"])
      .maybeSingle();

    if (!assignee) {
      return {
        error: "Ticket assignee must be an active administrator in your company.",
      };
    }
  }

  const { error } = await supabase
    .from("support_tickets")
    .update({
      status: parsed.data.status,
      assigned_to: parsed.data.assignedTo || null,
      resolution_notes: parsed.data.resolutionNotes || null,
    })
    .eq("id", existing.id)
    .eq("company_id", ctx.company.id);

  if (error) return { error: error.message };

  await Promise.all([
    supabase.from("notifications").insert({
      company_id: ctx.company.id,
      user_id: existing.created_by,
      type: "support_ticket_updated",
      title: `Ticket updated: ${existing.subject}`,
      message: `Status changed to "${parsed.data.status.replace(/_/g, " ")}".`,
      link: `/worker/support/${existing.id}`,
    }),
    supabase.from("audit_events").insert({
      company_id: ctx.company.id,
      actor_id: ctx.userId,
      action: "support_ticket.updated",
      target_type: "support_ticket",
      target_id: existing.id,
      before_data: { status: existing.status, assigned_to: existing.assigned_to },
      after_data: {
        status: parsed.data.status,
        assigned_to: parsed.data.assignedTo || null,
      },
    }),
  ]);

  revalidatePath("/admin/support");
  revalidatePath(`/admin/support/${existing.id}`);
  revalidatePath("/worker/support");
  revalidatePath(`/worker/support/${existing.id}`);
  return { success: "Support ticket updated." };
}

export async function addSupportTicketCommentAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireAuthContext();

  const parsed = supportTicketCommentSchema.safeParse({
    ticketId: formData.get("ticketId"),
    body: formData.get("body"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid reply." };
  }

  const supabase = await createClient();
  const { data: ticket } = await supabase
    .from("support_tickets")
    .select("*")
    .eq("id", parsed.data.ticketId)
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (!ticket) {
    return { error: "Support ticket not found." };
  }

  const isAdmin = isAdminRole(ctx.role);
  if (!isAdmin && ticket.created_by !== ctx.userId) {
    return { error: "You are not authorized to reply to this ticket." };
  }

  const { error } = await supabase.from("support_ticket_comments").insert({
    company_id: ctx.company.id,
    ticket_id: ticket.id,
    author_id: ctx.userId,
    body: parsed.data.body,
  });

  if (error) return { error: error.message };

  if (isAdmin && ticket.created_by !== ctx.userId) {
    await supabase.from("notifications").insert({
      company_id: ctx.company.id,
      user_id: ticket.created_by,
      type: "support_ticket_reply",
      title: `New reply on "${ticket.subject}"`,
      message: parsed.data.body.slice(0, 140),
      link: `/worker/support/${ticket.id}`,
    });
  } else if (!isAdmin) {
    const targetAdminIds: string[] = [];
    if (ticket.assigned_to) {
      targetAdminIds.push(ticket.assigned_to);
    } else {
      const { data: admins } = await supabase
        .from("company_members")
        .select("user_id")
        .eq("company_id", ctx.company.id)
        .eq("status", "active")
        .in("role", ["super_admin", "admin"])
        .not("user_id", "is", null);
      for (const a of admins ?? []) {
        if (a.user_id) targetAdminIds.push(a.user_id);
      }
    }

    if (targetAdminIds.length > 0) {
      await supabase.from("notifications").insert(
        targetAdminIds.map((uid) => ({
          company_id: ctx.company.id,
          user_id: uid,
          type: "support_ticket_reply",
          title: `Worker reply on "${ticket.subject}"`,
          message: parsed.data.body.slice(0, 140),
          link: `/admin/support/${ticket.id}`,
        }))
      );
    }
  }

  revalidatePath(`/admin/support/${ticket.id}`);
  revalidatePath(`/worker/support/${ticket.id}`);
  return { success: "Reply posted." };
}
