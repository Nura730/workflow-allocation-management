import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { loadCompanyReportData } from "@/features/reports/service";
import type { ReportFilters } from "@/lib/reports/analytics";
import type { TaskPriority, TaskStatus } from "@/types/database";
import { ReportsClient } from "./reports-client";

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    dateFrom?: string;
    dateTo?: string;
    employeeUserId?: string;
    departmentId?: string;
    projectId?: string;
    clientId?: string;
    priority?: string;
    status?: string;
  }>;
}) {
  const ctx = await requireRole(ADMIN_PANEL_ROLES, "/admin/reports");
  const sp = await searchParams;
  const supabase = await createClient();

  const filters: ReportFilters = {
    dateFrom: sp.dateFrom || undefined,
    dateTo: sp.dateTo || undefined,
    employeeUserId: sp.employeeUserId || undefined,
    departmentId: sp.departmentId || undefined,
    projectId: sp.projectId || undefined,
    clientId: sp.clientId || undefined,
    priority: (sp.priority as TaskPriority) || undefined,
    status: (sp.status as TaskStatus) || undefined,
  };

  const loaded = await loadCompanyReportData(
    supabase,
    {
      userId: ctx.userId,
      companyId: ctx.company.id,
      companyName: ctx.company.name,
      timezone: ctx.company.timezone,
      role: ctx.role,
      status: ctx.member.status,
    },
    filters
  );

  if (!loaded.ok || !loaded.data || !loaded.filterOptions) {
    throw new Error(loaded.error ?? "Failed to load report data.");
  }

  return (
    <ReportsClient
      data={loaded.data}
      filters={filters}
      filterOptions={loaded.filterOptions}
    />
  );
}
