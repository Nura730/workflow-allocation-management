import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/session";
import { isAdminRole } from "@/lib/permissions/roles";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.member || !ctx.company || !ctx.role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.member.status !== "active") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const supabase = await createClient();

  const { data: task } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", id)
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (!task) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  if (!isAdminRole(ctx.role) && task.assigned_to !== ctx.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [{ data: submissions }, { data: activity }] = await Promise.all([
    supabase
      .from("task_submissions")
      .select("id, version, drive_url, review_status, review_feedback, submitted_at")
      .eq("task_id", task.id)
      .eq("company_id", ctx.company.id)
      .order("version", { ascending: false })
      .limit(5),
    supabase
      .from("task_activity")
      .select("id, summary, event_type, created_at")
      .eq("task_id", task.id)
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  return NextResponse.json({
    task,
    submissions: submissions ?? [],
    activity: activity ?? [],
  });
}
