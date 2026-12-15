import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAuthContext } from "@/lib/auth/session";
import { SupportTicketDetailClient } from "@/components/shared/support-ticket-detail";
import type {
  SupportTicket,
  SupportTicketAttachment,
  SupportTicketComment,
} from "@/types/database";

export default async function WorkerSupportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireAuthContext("/worker/support");
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: ticket }, { data: comments }, { data: attachments }] =
    await Promise.all([
      supabase
        .from("support_tickets")
        .select("*")
        .eq("id", id)
        .eq("company_id", ctx.company.id)
        .eq("created_by", ctx.userId)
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
    ]);

  if (!ticket) notFound();

  const authorNames: Record<string, string> = {
    [ctx.userId]: `${ctx.member.full_name} (You)`,
  };

  return (
    <div className="space-y-4">
      <Link
        href="/worker/support"
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        Back to Support Tickets
      </Link>
      <SupportTicketDetailClient
        ticket={ticket as SupportTicket}
        comments={(comments as SupportTicketComment[]) ?? []}
        attachments={(attachments as SupportTicketAttachment[]) ?? []}
        admins={[]}
        authorNames={authorNames}
        isAdminView={false}
        currentUserId={ctx.userId}
        timezone={ctx.company.timezone}
      />
    </div>
  );
}
