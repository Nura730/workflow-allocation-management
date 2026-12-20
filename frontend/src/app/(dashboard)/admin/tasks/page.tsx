import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { getDefaultDeadlineInput } from "@/lib/format";
import { TasksClient, type AdminTaskRow } from "./tasks-client";
import type {
  TaskPriority,
  TaskStatus,
} from "@/types/database";

export interface TaskAssigneeOption {
  id: string;
  user_id: string | null;
  full_name: string;
  employee_code: string;
  status: "active" | "suspended" | "invited";
}

export interface TaskProjectOption {
  id: string;
  name: string;
  status: "active" | "completed" | "archived";
}

export default async function AdminTasksPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; filter?: string }>;
}) {
  const ctx = await requireRole(ADMIN_PANEL_ROLES, "/admin/tasks");
  const sp = await searchParams;
  const supabase = await createClient();

  const [
    { data: tasks, count: totalCount },
    { data: members },
    { data: projects },
  ] = await Promise.all([
    supabase
      .from("tasks")
      .select(
        "id, project_id, assigned_to, title, priority, status, start_date, deadline, is_recurring, submitted_at, approved_at, created_at",
        { count: "exact" }
      )
      .eq("company_id", ctx.company.id)
      .order("deadline", { ascending: true })
      .limit(1000),
    supabase
      .from("company_members")
      .select("id, user_id, full_name, employee_code, status")
      .eq("company_id", ctx.company.id)
      .order("full_name", { ascending: true }),
    supabase
      .from("projects")
      .select("id, name, status")
      .eq("company_id", ctx.company.id)
      .order("name", { ascending: true }),
  ]);

  const memberList = (members as TaskAssigneeOption[]) ?? [];
  const projectList = (projects as TaskProjectOption[]) ?? [];

  const memberMap = new Map(
    memberList
      .filter((m) => m.user_id)
      .map((m) => [m.user_id as string, m])
  );
  const projectMap = new Map(projectList.map((p) => [p.id, p.name]));

  const rows: AdminTaskRow[] = (tasks ?? []).map((t) => {
    const assignee = memberMap.get(t.assigned_to);
    return {
      id: t.id,
      project_id: t.project_id,
      assigned_to: t.assigned_to,
      title: t.title,
      priority: t.priority as TaskPriority,
      status: t.status as TaskStatus,
      start_date: t.start_date,
      deadline: t.deadline,
      is_recurring: t.is_recurring,
      submitted_at: t.submitted_at,
      approved_at: t.approved_at,
      created_at: t.created_at,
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
      totalCount={totalCount ?? rows.length}
      workers={memberList}
      projects={projectList}
      timezone={ctx.company.timezone}
      defaultOpenCreate={sp.new === "1"}
      defaultPreset={sp.filter}
      defaultDeadline={getDefaultDeadlineInput(48)}
    />
  );
}
