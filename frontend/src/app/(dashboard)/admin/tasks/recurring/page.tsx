import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { getZonedParts } from "@/lib/recurring/engine";
import { RecurringTasksClient } from "./recurring-tasks-client";
import type {
  CompanyMember,
  Project,
  RecurringGenerationLog,
  RecurringTaskSchedule,
  TaskTemplate,
} from "@/types/database";

export default async function AdminRecurringTasksPage() {
  const ctx = await requireRole(ADMIN_PANEL_ROLES, "/admin/tasks/recurring");
  const supabase = await createClient();

  const [
    { data: schedules },
    { data: logs },
    { data: templates },
    { data: members },
    { data: projects },
  ] = await Promise.all([
    supabase
      .from("recurring_task_schedules")
      .select("*")
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("recurring_task_generation_logs")
      .select("*")
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("task_templates")
      .select("*")
      .eq("company_id", ctx.company.id)
      .order("name", { ascending: true }),
    supabase
      .from("company_members")
      .select("*")
      .eq("company_id", ctx.company.id)
      .order("full_name", { ascending: true }),
    supabase
      .from("projects")
      .select("*")
      .eq("company_id", ctx.company.id)
      .order("name", { ascending: true }),
  ]);

  const now = new Date();
  const todayYmd = getZonedParts(now, ctx.company.timezone).ymd;

  return (
    <RecurringTasksClient
      schedules={(schedules as RecurringTaskSchedule[]) ?? []}
      logs={(logs as RecurringGenerationLog[]) ?? []}
      templates={(templates as TaskTemplate[]) ?? []}
      workers={(members as CompanyMember[]) ?? []}
      projects={(projects as Project[]) ?? []}
      companyTimezone={ctx.company.timezone}
      todayYmd={todayYmd}
      nowIso={now.toISOString()}
    />
  );
}
