import { isAdminRole } from "@/lib/permissions/roles";
import {
  computeReportDataset,
  type ComputedReportData,
  type ReportClientInput,
  type ReportDepartmentInput,
  type ReportFilters,
  type ReportMemberInput,
  type ReportProjectInput,
  type ReportSubmissionInput,
  type ReportTaskInput,
  type ReportType,
} from "@/lib/reports/analytics";
import type { UserRole } from "@/types/database";

export interface ReportActor {
  userId: string;
  companyId: string;
  companyName: string;
  timezone: string;
  role: UserRole;
  status: "active" | "suspended" | "invited";
}

export interface ReportSupabaseLike {
  from: (table: string) => unknown;
}

interface QRes<T = unknown> {
  data: T | null;
  error?: { message: string } | null;
}

interface QB {
  select: (cols: string) => QB;
  eq: (col: string, val: unknown) => QB;
  order: (col: string, opts?: { ascending: boolean }) => QB;
  limit: (n: number) => QB;
  insert: (payload: Record<string, unknown>) => QB;
  then: PromiseLike<QRes<unknown[]>>["then"];
}

export async function loadCompanyReportData(
  supabase: ReportSupabaseLike,
  actor: ReportActor,
  filters: ReportFilters = {},
  now: Date = new Date()
): Promise<{
  ok: boolean;
  statusCode: number;
  error?: string;
  data?: ComputedReportData;
  filterOptions?: {
    members: ReportMemberInput[];
    departments: ReportDepartmentInput[];
    projects: ReportProjectInput[];
    clients: ReportClientInput[];
  };
}> {
  if (!isAdminRole(actor.role) || actor.status !== "active") {
    return {
      ok: false,
      statusCode: 403,
      error: "Only active administrators can access company reports.",
    };
  }

  const from = (table: string) => supabase.from(table) as QB;

  // Select strictly non-sensitive operational fields (omit internal_remarks & phone)
  const [membersRes, deptsRes, projectsRes, clientsRes, tasksRes, subsRes] =
    (await Promise.all([
      from("company_members")
        .select(
          "id, user_id, full_name, employee_code, role, department_id, designation, status"
        )
        .eq("company_id", actor.companyId)
        .order("employee_code", { ascending: true }),
      from("departments")
        .select("id, name")
        .eq("company_id", actor.companyId)
        .order("name", { ascending: true }),
      from("projects")
        .select("id, name, client_id, status, deadline")
        .eq("company_id", actor.companyId)
        .order("name", { ascending: true }),
      from("clients")
        .select("id, name")
        .eq("company_id", actor.companyId)
        .order("name", { ascending: true }),
      from("tasks")
        .select(
          "id, project_id, assigned_to, title, priority, status, start_date, deadline, submitted_at, approved_at, created_at"
        )
        .eq("company_id", actor.companyId)
        .order("deadline", { ascending: true })
        .limit(5000),
      from("task_submissions")
        .select(
          "id, task_id, submitted_by, version, drive_url, review_status, submitted_at, reviewed_at, review_feedback"
        )
        .eq("company_id", actor.companyId)
        .order("submitted_at", { ascending: false })
        .limit(5000),
    ])) as unknown as [
      QRes<ReportMemberInput[]>,
      QRes<ReportDepartmentInput[]>,
      QRes<ReportProjectInput[]>,
      QRes<ReportClientInput[]>,
      QRes<ReportTaskInput[]>,
      QRes<ReportSubmissionInput[]>,
    ];

  const members = membersRes.data ?? [];
  const departments = deptsRes.data ?? [];
  const projects = projectsRes.data ?? [];
  const clients = clientsRes.data ?? [];
  const tasks = tasksRes.data ?? [];
  const submissions = subsRes.data ?? [];

  const computed = computeReportDataset(
    {
      companyName: actor.companyName,
      timezone: actor.timezone,
      members,
      departments,
      projects,
      clients,
      tasks,
      submissions,
    },
    filters,
    now
  );

  return {
    ok: true,
    statusCode: 200,
    data: computed,
    filterOptions: {
      members,
      departments,
      projects,
      clients,
    },
  };
}

export async function recordReportExportAudit(
  supabase: ReportSupabaseLike,
  actor: ReportActor,
  format: "excel" | "pdf" | "csv",
  reportType: ReportType,
  filters: ReportFilters
): Promise<void> {
  try {
    const from = (table: string) => supabase.from(table) as QB;
    await from("audit_events").insert({
      company_id: actor.companyId,
      actor_id: actor.userId,
      action: `report.exported_${format}`,
      target_type: "report",
      target_id: reportType,
      after_data: {
        format,
        report_type: reportType,
        filters,
      },
    });
  } catch {
    // Non-blocking audit log
  }
}
