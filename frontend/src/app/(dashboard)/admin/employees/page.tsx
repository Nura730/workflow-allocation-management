import { createClient } from "@/lib/supabase/server";
import { hasServiceRoleKey } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { EmployeesClient } from "./employees-client";
import type { CompanyMember, Department } from "@/types/database";

export default async function AdminEmployeesPage() {
  const ctx = await requireRole(ADMIN_PANEL_ROLES, "/admin/employees");
  const supabase = await createClient();

  const [{ data: members }, { data: departments }] = await Promise.all([
    supabase
      .from("company_members")
      .select("*, department:departments(*)")
      .eq("company_id", ctx.company.id)
      .order("employee_code", { ascending: true }),
    supabase
      .from("departments")
      .select("*")
      .eq("company_id", ctx.company.id)
      .order("name", { ascending: true }),
  ]);

  return (
    <EmployeesClient
      members={(members as CompanyMember[]) ?? []}
      departments={(departments as Department[]) ?? []}
      actorRole={ctx.role}
      currentUserId={ctx.userId}
      hasServiceKey={hasServiceRoleKey()}
    />
  );
}
