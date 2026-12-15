import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { getDefaultDeadlineInput } from "@/lib/format";
import { TasksClient, type AdminTaskRow } from "./tasks-client";
import type { CompanyMember, Project, Task } from "@/types/database";

export default async function AdminTasksPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const ctx = await requireRole(["super_admin", "admin"], "/admin/tasks");
  const sp = await searchParams;
  const supabase = await createClient();

  const [{ data: tasks }, { data: members }, { data: projects }] =
    await Promise.all([
      supabase
        .from("tasks")
        .select("*")
        .eq("company_id", ctx.company.id)
        .order("deadline", { ascending: true }),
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

  const memberList = (members as CompanyMember[]) ?? [];
  const projectList = (projects as Project[]) ?? [];

  const memberMap = new Map(
    memberList
      .filter((m) => m.user_id)
      .map((m) => [m.user_id as string, m])
  );
  const projectMap = new Map(projectList.map((p) => [p.id, p.name]));

  const rows: AdminTaskRow[] = ((tasks as Task[]) ?? []).map((t) => {
    const assignee = memberMap.get(t.assigned_to);
    return {
      ...t,
      assigneeName: assignee?.full_name ?? "Unknown",
      assigneeCode: assignee?.employee_code ?? "—",
      projectName: t.project_id
        ? (projectMap.get(t.project_id) ?? "General")
        : "General",
    };
  });

  return (
    <TasksClient
      tasks={rows}
      workers={memberList}
      projects={projectList}
      timezone={ctx.company.timezone}
      defaultOpenCreate={sp.new === "1"}
      defaultDeadline={getDefaultDeadlineInput(48)}
    />
  );
}
