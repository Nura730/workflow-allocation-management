import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/session";
import { isAdminRole } from "@/lib/permissions/roles";
import { buildSampleExcelBuffer } from "@/lib/bulk-import/excel-server";

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.member || !ctx.company || !ctx.role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.member.status !== "active" || !isAdminRole(ctx.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();
  const [{ data: members }, { data: projects }, { data: clients }] =
    await Promise.all([
      supabase
        .from("company_members")
        .select("employee_code, full_name, role")
        .eq("company_id", ctx.company.id)
        .eq("status", "active")
        .order("employee_code", { ascending: true }),
      supabase
        .from("projects")
        .select("name, client_id")
        .eq("company_id", ctx.company.id)
        .neq("status", "archived")
        .order("name", { ascending: true }),
      supabase
        .from("clients")
        .select("id, name")
        .eq("company_id", ctx.company.id)
        .order("name", { ascending: true }),
    ]);

  const clientMap = new Map((clients ?? []).map((c) => [c.id, c.name]));

  const bytes = await buildSampleExcelBuffer({
    employees: (members ?? []).map((m) => ({
      employeeCode: m.employee_code,
      fullName: m.full_name,
      role: m.role,
    })),
    projects: (projects ?? []).map((p) => ({
      name: p.name,
      clientName: p.client_id ? (clientMap.get(p.client_id) ?? null) : null,
    })),
    clients: (clients ?? []).map((c) => ({ name: c.name })),
  });

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="workflow-bulk-tasks-template.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
