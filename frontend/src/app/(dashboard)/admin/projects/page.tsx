import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ProjectsClient, type ProjectSummaryRow } from "./projects-client";
import type { Client, CompanyMember, Project, Task } from "@/types/database";

export default async function AdminProjectsPage() {
  const ctx = await requireRole(["super_admin", "admin"], "/admin/projects");
  const supabase = await createClient();

  const [
    { data: projects },
    { data: clients },
    { data: members },
    { data: tasks },
  ] = await Promise.all([
    supabase
      .from("projects")
      .select("*")
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("clients")
      .select("*")
      .eq("company_id", ctx.company.id)
      .order("name", { ascending: true }),
    supabase
      .from("company_members")
      .select("*")
      .eq("company_id", ctx.company.id)
      .eq("status", "active")
      .order("full_name", { ascending: true }),
    supabase
      .from("tasks")
      .select("id, project_id, status")
      .eq("company_id", ctx.company.id),
  ]);

  const clientList = (clients as Client[]) ?? [];
  const memberList = (members as CompanyMember[]) ?? [];
  const taskList = (tasks as Pick<Task, "id" | "project_id" | "status">[]) ?? [];

  const clientMap = new Map(clientList.map((c) => [c.id, c.name]));
  const managerMap = new Map(
    memberList
      .filter((m) => m.user_id)
      .map((m) => [m.user_id as string, m.full_name])
  );

  const projectRows: ProjectSummaryRow[] = ((projects as Project[]) ?? []).map(
    (p) => {
      const pTasks = taskList.filter((t) => t.project_id === p.id);
      return {
        ...p,
        clientName: p.client_id ? (clientMap.get(p.client_id) ?? "—") : "Internal",
        managerName: p.manager_id
          ? (managerMap.get(p.manager_id) ?? "Unassigned")
          : "Unassigned",
        totalTasks: pTasks.length,
        approvedTasks: pTasks.filter((t) => t.status === "approved").length,
      };
    }
  );

  return (
    <ProjectsClient
      projects={projectRows}
      clients={clientList}
      managers={memberList}
      timezone={ctx.company.timezone}
    />
  );
}
