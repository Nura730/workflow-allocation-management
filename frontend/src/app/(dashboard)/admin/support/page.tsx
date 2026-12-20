import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { AdminSupportClient, type AdminTicketRow } from "./admin-support-client";
import type { SupportTicket } from "@/types/database";

export default async function AdminSupportPage() {
  const ctx = await requireRole(ADMIN_PANEL_ROLES, "/admin/support");
  const supabase = await createClient();

  const [{ data: tickets }, { data: members }] = await Promise.all([
    supabase
      .from("support_tickets")
      .select("*")
      .eq("company_id", ctx.company.id)
      .order("updated_at", { ascending: false }),
    supabase
      .from("company_members")
      .select("user_id, full_name, employee_code")
      .eq("company_id", ctx.company.id),
  ]);

  const memberMap = new Map(
    (members ?? [])
      .filter((m) => m.user_id)
      .map((m) => [m.user_id as string, `${m.full_name} (${m.employee_code})`])
  );

  const rows: AdminTicketRow[] = ((tickets as SupportTicket[]) ?? []).map((t) => ({
    ...t,
    requesterName: memberMap.get(t.created_by) ?? "Member",
    assigneeName: t.assigned_to
      ? (memberMap.get(t.assigned_to) ?? "Admin")
      : "Unassigned",
  }));

  return (
    <AdminSupportClient tickets={rows} timezone={ctx.company.timezone} />
  );
}
