import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { getZonedDateKey } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import {
  CalendarView,
  type CalendarTaskItem,
} from "@/components/shared/calendar-view";
import type { TaskPriority, TaskStatus } from "@/types/database";

export default async function AdminCalendarPage() {
  const ctx = await requireRole(ADMIN_PANEL_ROLES, "/admin/calendar");
  const supabase = await createClient();

  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, title, assigned_to, priority, status, deadline")
    .eq("company_id", ctx.company.id)
    .neq("status", "cancelled")
    .order("deadline", { ascending: true })
    .limit(500);

  const taskList = tasks ?? [];
  const assigneeIds = Array.from(new Set(taskList.map((t) => t.assigned_to)));

  const { data: members } =
    assigneeIds.length > 0
      ? await supabase
          .from("company_members")
          .select("user_id, full_name, employee_code")
          .eq("company_id", ctx.company.id)
          .in("user_id", assigneeIds)
      : {
          data: [] as {
            user_id: string | null;
            full_name: string;
            employee_code: string;
          }[],
        };

  const memberMap = new Map(
    (members ?? [])
      .filter((m) => m.user_id)
      .map((m) => [m.user_id as string, `${m.full_name} (${m.employee_code})`])
  );

  const calendarItems: CalendarTaskItem[] = taskList.map((t) => ({
    id: t.id,
    title: t.title,
    priority: t.priority as TaskPriority,
    status: t.status as TaskStatus,
    deadline: t.deadline,
    assigneeLabel: memberMap.get(t.assigned_to) ?? "Member",
  }));

  const todayKey = getZonedDateKey(new Date(), ctx.company.timezone);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Company Allocation Calendar"
        description={`Schedule of task deadlines in ${ctx.company.timezone} across ${ctx.company.name}.`}
        breadcrumbs={[
          { label: "Operations", href: "/admin" },
          { label: "Calendar" },
        ]}
      />

      <CalendarView
        tasks={calendarItems}
        timezone={ctx.company.timezone}
        todayKey={todayKey}
        detailBasePath="/admin/tasks"
      />
    </div>
  );
}
