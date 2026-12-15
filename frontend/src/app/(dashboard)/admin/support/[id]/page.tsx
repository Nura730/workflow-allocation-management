import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { SupportTicketDetailClient } from "@/components/shared/support-ticket-detail";
import type {
  CompanyMember,
  SupportTicket,
  SupportTicketAttachment,
  SupportTicketComment,
} from "@/types/database";

export default async function AdminSupportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireRole(["super_admin", "admin"], "/admin/support");
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: ticket }, { data: comments }, { data: attachments }, { data: members }] =
    await Promise.all([
      supabase
        .from("support_tickets")
        .select("*")
        .eq("id", id)
        .eq("company_id", ctx.company.id)
        .maybeSingle(),
      supabase
        .from("support_ticket_comments")
        .select("*")
        .eq("ticket_id", id)
        .eq("company_id", ctx.company.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("support_ticket_attachments")
        .select("*")
        .eq("ticket_id", id)
        .eq("company_id", ctx.company.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("company_members")
        .select("*")
        .eq("company_id", ctx.company.id)
        .eq("status", "active"),
    ]);

  if (!ticket) notFound();

  const memberList = (members as CompanyMember[]) ?? [];
  const admins = memberList.filter(
    (m) => m.role === "super_admin" || m.role === "admin"
  );
  const authorNames: Record<string, string> = {};
  for (const m of memberList) {
    if (m.user_id) {
      authorNames[m.user_id] = `${m.full_name} (${m.employee_code})`;
    }
  }

  return (
    <div className="space-y-4">
      <Link
        href="/admin/support"
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        Back to Support Tickets
      </Link>
      <SupportTicketDetailClient
        ticket={ticket as SupportTicket}
        comments={(comments as SupportTicketComment[]) ?? []}
        attachments={(attachments as SupportTicketAttachment[]) ?? []}
        admins={admins}
        authorNames={authorNames}
        isAdminView
        currentUserId={ctx.userId}
        timezone={ctx.company.timezone}
      />
    </div>
  );
}
