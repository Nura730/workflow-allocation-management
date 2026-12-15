import { createClient } from "@/lib/supabase/server";
import { requireAuthContext } from "@/lib/auth/session";
import { WorkerTasksClient, type WorkerTaskRow } from "./worker-tasks-client";
import type { Task } from "@/types/database";

export default async function WorkerTasksPage() {
  const ctx = await requireAuthContext("/worker/tasks");
  const supabase = await createClient();

  const [{ data: tasks }, { data: projects }] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("company_id", ctx.company.id)
      .eq("assigned_to", ctx.userId)
      .order("deadline", { ascending: true }),
    supabase
      .from("projects")
      .select("id, name")
      .eq("company_id", ctx.company.id),
  ]);

  const projectMap = new Map((projects ?? []).map((p) => [p.id, p.name]));
  const rows: WorkerTaskRow[] = ((tasks as Task[]) ?? []).map((t) => ({
    ...t,
    projectName: t.project_id
      ? (projectMap.get(t.project_id) ?? "Project")
      : "General",
  }));

  return <WorkerTasksClient tasks={rows} timezone={ctx.company.timezone} />;
}
