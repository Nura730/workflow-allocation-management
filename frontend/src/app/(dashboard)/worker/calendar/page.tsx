import { createClient } from "@/lib/supabase/server";
import { requireAuthContext } from "@/lib/auth/session";
import { getZonedDateKey } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import {
  CalendarView,
  type CalendarTaskItem,
} from "@/components/shared/calendar-view";
import type { TaskPriority, TaskStatus } from "@/types/database";

export default async function WorkerCalendarPage() {
  const ctx = await requireAuthContext("/worker/calendar");
  const supabase = await createClient();

  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, title, priority, status, deadline")
    .eq("company_id", ctx.company.id)
    .eq("assigned_to", ctx.userId)
    .neq("status", "cancelled")
    .order("deadline", { ascending: true })
    .limit(500);

  const calendarItems: CalendarTaskItem[] = (tasks ?? []).map((t) => ({
    id: t.id,
    title: t.title,
    priority: t.priority as TaskPriority,
    status: t.status as TaskStatus,
    deadline: t.deadline,
  }));

  const todayKey = getZonedDateKey(new Date(), ctx.company.timezone);

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Calendar"
        description={`Personal task deadlines displayed in ${ctx.company.timezone}.`}
        breadcrumbs={[
          { label: "Workspace", href: "/worker" },
          { label: "Calendar" },
        ]}
      />

      <CalendarView
        tasks={calendarItems}
        timezone={ctx.company.timezone}
        todayKey={todayKey}
        detailBasePath="/worker/tasks"
      />
    </div>
  );
}
