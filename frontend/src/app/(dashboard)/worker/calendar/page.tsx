import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireAuthContext } from "@/lib/auth/session";
import { isTaskOverdue } from "@/lib/permissions/roles";
import { formatDateTime } from "@/lib/format";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from "@/components/shared/status-badge";
import type { TaskStatus } from "@/types/database";

export default async function WorkerCalendarPage() {
  const ctx = await requireAuthContext("/worker/calendar");
  const supabase = await createClient();

  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, title, priority, status, deadline")
    .eq("company_id", ctx.company.id)
    .eq("assigned_to", ctx.userId)
    .neq("status", "cancelled")
    .order("deadline", { ascending: true });

  const grouped = new Map<string, typeof tasks>();
  for (const t of tasks ?? []) {
    const key = new Date(t.deadline).toISOString().slice(0, 10);
    const list = grouped.get(key) ?? [];
    list.push(t);
    grouped.set(key, list);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">My Calendar</h1>
        <p className="text-xs text-muted-foreground">
          Personal task deadlines and submission schedule.
        </p>
      </div>

      {grouped.size === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-xs text-muted-foreground">
            No scheduled deadlines on your calendar.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {Array.from(grouped.entries()).map(([dateKey, items]) => (
            <Card key={dateKey}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">{dateKey}</CardTitle>
                <CardDescription>{items?.length ?? 0} task(s) due</CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-border">
                {(items ?? []).map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <Link
                        href={`/worker/tasks/${t.id}`}
                        className="text-sm font-medium hover:underline"
                      >
                        {t.title}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(t.deadline, ctx.company.timezone)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <TaskPriorityBadge priority={t.priority} />
                      <TaskStatusBadge
                        status={t.status as TaskStatus}
                        isOverdue={isTaskOverdue(
                          t.deadline,
                          t.status as TaskStatus
                        )}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
