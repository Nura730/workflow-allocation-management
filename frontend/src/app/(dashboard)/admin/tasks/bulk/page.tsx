import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { getDefaultDeadlineInput } from "@/lib/format";
import { BulkTasksClient } from "./bulk-tasks-client";
import type { TaskImportBatch } from "@/types/database";

export default async function AdminBulkTasksPage() {
  const ctx = await requireRole(ADMIN_PANEL_ROLES, "/admin/tasks/bulk");
  const supabase = await createClient();

  const [
    { data: members },
    { data: projects },
    { data: clients },
    { data: existingTasks },
    { data: recentBatches },
  ] = await Promise.all([
    supabase
      .from("company_members")
      .select("user_id, employee_code, full_name, status")
      .eq("company_id", ctx.company.id)
      .order("employee_code", { ascending: true }),
    supabase
      .from("projects")
      .select("id, name, client_id, status, deadline")
      .eq("company_id", ctx.company.id)
      .order("name", { ascending: true }),
    supabase
      .from("clients")
      .select("id, name, status")
      .eq("company_id", ctx.company.id)
      .order("name", { ascending: true }),
    supabase
      .from("tasks")
      .select("id, title, assigned_to, project_id, deadline, status")
      .eq("company_id", ctx.company.id)
      .neq("status", "cancelled"),
    supabase
      .from("task_import_batches")
      .select("*")
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  const defaultStartDate = getDefaultDeadlineInput(0).slice(0, 10);
  const defaultDeadlineDate = getDefaultDeadlineInput(48).slice(0, 10);

  return (
    <BulkTasksClient
      employees={(members ?? []).map((m) => ({
        userId: m.user_id,
        employeeCode: m.employee_code,
        fullName: m.full_name,
        status: m.status,
      }))}
      projects={(projects ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        clientId: p.client_id,
        status: p.status,
        deadline: p.deadline,
      }))}
      clients={(clients ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        status: c.status,
      }))}
      existingTasks={(existingTasks ?? []).map((t) => ({
        id: t.id,
        title: t.title,
        assignedTo: t.assigned_to,
        projectId: t.project_id,
        deadline: t.deadline,
        status: t.status,
      }))}
      recentBatches={(recentBatches as TaskImportBatch[]) ?? []}
      timezone={ctx.company.timezone}
      defaultStartDate={defaultStartDate}
      defaultDeadlineDate={defaultDeadlineDate}
    />
  );
}
