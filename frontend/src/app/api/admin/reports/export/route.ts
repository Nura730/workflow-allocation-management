import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/session";
import { isAdminRole } from "@/lib/permissions/roles";
import {
  loadCompanyReportData,
  recordReportExportAudit,
} from "@/features/reports/service";
import { buildReportCsv } from "@/lib/reports/csv-export";
import { buildReportExcelBuffer } from "@/lib/reports/excel-export";
import { buildReportPdfBuffer } from "@/lib/reports/pdf-export";
import type { ReportFilters, ReportType } from "@/lib/reports/analytics";

const exportQuerySchema = z.object({
  format: z.enum(["excel", "pdf", "csv"]),
  reportType: z.enum([
    "employee_performance",
    "project_progress",
    "task_allocation",
    "task_completion",
    "overdue_tasks",
    "submission_approval",
  ]),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  employeeUserId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  clientId: z.string().uuid().optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  status: z
    .enum([
      "draft",
      "assigned",
      "in_progress",
      "submitted",
      "changes_requested",
      "approved",
      "cancelled",
    ])
    .optional(),
});

export async function GET(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.member || !ctx.company || !ctx.role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.member.status !== "active" || !isAdminRole(ctx.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const rawParams: Record<string, string | undefined> = {
    format: searchParams.get("format") ?? undefined,
    reportType: searchParams.get("reportType") ?? undefined,
    dateFrom: searchParams.get("dateFrom") || undefined,
    dateTo: searchParams.get("dateTo") || undefined,
    employeeUserId: searchParams.get("employeeUserId") || undefined,
    departmentId: searchParams.get("departmentId") || undefined,
    projectId: searchParams.get("projectId") || undefined,
    clientId: searchParams.get("clientId") || undefined,
    priority: searchParams.get("priority") || undefined,
    status: searchParams.get("status") || undefined,
  };

  const parsed = exportQuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid export parameters." },
      { status: 400 }
    );
  }

  const filters: ReportFilters = {
    dateFrom: parsed.data.dateFrom,
    dateTo: parsed.data.dateTo,
    employeeUserId: parsed.data.employeeUserId,
    departmentId: parsed.data.departmentId,
    projectId: parsed.data.projectId,
    clientId: parsed.data.clientId,
    priority: parsed.data.priority,
    status: parsed.data.status,
  };

  const supabase = await createClient();
  const actor = {
    userId: ctx.userId,
    companyId: ctx.company.id,
    companyName: ctx.company.name,
    timezone: ctx.company.timezone,
    role: ctx.role,
    status: ctx.member.status,
  };

  const loaded = await loadCompanyReportData(supabase, actor, filters);
  if (!loaded.ok || !loaded.data) {
    return NextResponse.json(
      { error: loaded.error ?? "Could not generate report." },
      { status: loaded.statusCode }
    );
  }

  const reportType: ReportType = parsed.data.reportType;
  const dateStamp = new Date().toISOString().slice(0, 10);

  await recordReportExportAudit(
    supabase,
    actor,
    parsed.data.format,
    reportType,
    filters
  );

  if (parsed.data.format === "excel") {
    const bytes = await buildReportExcelBuffer(loaded.data, reportType);
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="workflow-${reportType}-${dateStamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (parsed.data.format === "csv") {
    const csv = buildReportCsv(reportType, loaded.data);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="workflow-${reportType}-${dateStamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const pdfBytes = buildReportPdfBuffer(loaded.data, reportType);
  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="workflow-${reportType}-${dateStamp}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
