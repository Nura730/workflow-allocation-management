import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { TaskTemplatesClient } from "./task-templates-client";
import type {
  Client,
  CompanyMember,
  Project,
  TaskTemplate,
} from "@/types/database";

export default async function AdminTaskTemplatesPage() {
  const ctx = await requireRole(ADMIN_PANEL_ROLES, "/admin/task-templates");
  const supabase = await createClient();

  const [{ data: templates }, { data: projects }, { data: clients }, { data: members }] =
    await Promise.all([
      supabase
        .from("task_templates")
        .select("*")
        .eq("company_id", ctx.company.id)
        .order("updated_at", { ascending: false }),
      supabase
        .from("projects")
        .select("*")
        .eq("company_id", ctx.company.id)
        .order("name", { ascending: true }),
      supabase
        .from("clients")
        .select("*")
        .eq("company_id", ctx.company.id)
        .order("name", { ascending: true }),
      supabase
        .from("company_members")
        .select("*")
        .eq("company_id", ctx.company.id)
        .order("full_name", { ascending: true }),
    ]);

  const nowIso = new Date().toISOString();

  return (
    <TaskTemplatesClient
      templates={(templates as TaskTemplate[]) ?? []}
      projects={(projects as Project[]) ?? []}
      clients={(clients as Client[]) ?? []}
      workers={(members as CompanyMember[]) ?? []}
      nowIso={nowIso}
    />
  );
}
