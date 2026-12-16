import { createClient } from "@/lib/supabase/server";
import { requireAuthContext } from "@/lib/auth/session";
import { WorkerTasksClient, type WorkerTaskRow } from "./worker-tasks-client";
import type { TaskPriority, TaskStatus } from "@/types/database";

export default async function WorkerTasksPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const ctx = await requireAuthContext("/worker/tasks");
  const sp = await searchParams;
  const supabase = await createClient();

  const { data: tasks } = await supabase
    .from("tasks")
    .select(
      "id, project_id, title, priority, status, deadline, is_recurring, submitted_at, approved_at"
    )
    .eq("company_id", ctx.company.id)
    .eq("assigned_to", ctx.userId)
    .order("deadline", { ascending: true })
    .limit(500);

  const taskList = tasks ?? [];
  const projectIds = Array.from(
    new Set(
      taskList.map((t) => t.project_id).filter((id): id is string => Boolean(id))
    )
  );

  const { data: projects } =
    projectIds.length > 0
      ? await supabase
          .from("projects")
          .select("id, name")
          .eq("company_id", ctx.company.id)
          .in("id", projectIds)
      : { data: [] as { id: string; name: string }[] };

  const projectMap = new Map((projects ?? []).map((p) => [p.id, p.name]));
  const rows: WorkerTaskRow[] = taskList.map((t) => ({
    id: t.id,
    project_id: t.project_id,
    title: t.title,
    priority: t.priority as TaskPriority,
    status: t.status as TaskStatus,
    deadline: t.deadline,
    is_recurring: t.is_recurring,
    submitted_at: t.submitted_at,
    approved_at: t.approved_at,
    projectName: t.project_id
      ? (projectMap.get(t.project_id) ?? "Project")
      : "General",
  }));

  return (
    <WorkerTasksClient
      tasks={rows}
      timezone={ctx.company.timezone}
      defaultPreset={sp.filter}
    />
  );
}
