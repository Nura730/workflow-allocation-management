import { createClient } from "@/lib/supabase/server";
import { requireAuthContext } from "@/lib/auth/session";
import { WorkerSupportClient } from "./worker-support-client";
import type { SupportTicket } from "@/types/database";

export default async function WorkerSupportPage() {
  const ctx = await requireAuthContext("/worker/support");
  const supabase = await createClient();

  const { data: tickets } = await supabase
    .from("support_tickets")
    .select("*")
    .eq("company_id", ctx.company.id)
    .eq("created_by", ctx.userId)
    .order("updated_at", { ascending: false });

  return (
    <WorkerSupportClient
      tickets={(tickets as SupportTicket[]) ?? []}
      timezone={ctx.company.timezone}
    />
  );
}
