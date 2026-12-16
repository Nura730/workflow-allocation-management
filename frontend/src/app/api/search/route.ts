import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/session";
import { isAdminRole } from "@/lib/permissions/roles";

export interface GlobalSearchItem {
  id: string;
  kind: "task" | "employee" | "project" | "announcement";
  title: string;
  subtitle: string;
  href: string;
}

function sanitizeLikeQuery(raw: string): string {
  return raw.replace(/[%_,()]/g, " ").trim().slice(0, 64);
}

export async function GET(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.member || !ctx.company || !ctx.role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.member.status !== "active") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const rawQuery = searchParams.get("q") ?? "";
  const cleaned = sanitizeLikeQuery(rawQuery);
  if (cleaned.length < 2) {
    return NextResponse.json({ items: [] });
  }

  const pattern = `%${cleaned}%`;
  const supabase = await createClient();
  const isAdmin = isAdminRole(ctx.role);
  const items: GlobalSearchItem[] = [];

  if (isAdmin) {
    const [{ data: tasks }, { data: members }, { data: projects }] =
      await Promise.all([
        supabase
          .from("tasks")
          .select("id, title, status, priority")
          .eq("company_id", ctx.company.id)
          .ilike("title", pattern)
          .order("deadline", { ascending: true })
          .limit(6),
        supabase
          .from("company_members")
          .select("id, full_name, employee_code, designation")
          .eq("company_id", ctx.company.id)
          .or(`full_name.ilike.${pattern},employee_code.ilike.${pattern}`)
          .order("full_name", { ascending: true })
          .limit(5),
        supabase
          .from("projects")
          .select("id, name, status")
          .eq("company_id", ctx.company.id)
          .ilike("name", pattern)
          .order("name", { ascending: true })
          .limit(4),
      ]);

    for (const t of tasks ?? []) {
      items.push({
        id: `task-${t.id}`,
        kind: "task",
        title: t.title,
        subtitle: `Task · ${t.status.replace("_", " ")} · ${t.priority}`,
        href: `/admin/tasks/${t.id}`,
      });
    }

    for (const m of members ?? []) {
      items.push({
        id: `emp-${m.id}`,
        kind: "employee",
        title: `${m.full_name} (${m.employee_code})`,
        subtitle: m.designation || "Company Member",
        href: `/admin/employees/${m.id}`,
      });
    }

    for (const p of projects ?? []) {
      items.push({
        id: `proj-${p.id}`,
        kind: "project",
        title: p.name,
        subtitle: `Project · ${p.status}`,
        href: "/admin/projects",
      });
    }
  } else {
    // Workers can ONLY search their own assigned tasks and announcements
    const [{ data: tasks }, { data: announcements }] = await Promise.all([
      supabase
        .from("tasks")
        .select("id, title, status, priority")
        .eq("company_id", ctx.company.id)
        .eq("assigned_to", ctx.userId)
        .ilike("title", pattern)
        .order("deadline", { ascending: true })
        .limit(6),
      supabase
        .from("announcements")
        .select("id, title, status")
        .eq("company_id", ctx.company.id)
        .in("status", ["published", "scheduled"])
        .ilike("title", pattern)
        .order("published_at", { ascending: false })
        .limit(4),
    ]);

    for (const t of tasks ?? []) {
      items.push({
        id: `task-${t.id}`,
        kind: "task",
        title: t.title,
        subtitle: `My Task · ${t.status.replace("_", " ")} · ${t.priority}`,
        href: `/worker/tasks/${t.id}`,
      });
    }

    for (const a of announcements ?? []) {
      items.push({
        id: `ann-${a.id}`,
        kind: "announcement",
        title: a.title,
        subtitle: "Announcement",
        href: "/worker/announcements",
      });
    }
  }

  return NextResponse.json({ items });
}
