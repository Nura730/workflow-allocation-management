import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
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

export default async function AdminCalendarPage() {
  const ctx = await requireRole(["super_admin", "admin"], "/admin/calendar");
  const supabase = await createClient();

  const [{ data: tasks }, { data: members }] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, assigned_to, priority, status, deadline")
      .eq("company_id", ctx.company.id)
      .neq("status", "cancelled")
      .order("deadline", { ascending: true }),
    supabase
      .from("company_members")
      .select("user_id, full_name, employee_code")
      .eq("company_id", ctx.company.id),
  ]);

  const memberMap = new Map(
    (members ?? [])
      .filter((m) => m.user_id)
      .map((m) => [m.user_id as string, m])
  );

  // Group tasks by YYYY-MM-DD deadline date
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
        <h1 className="text-xl font-semibold tracking-tight">
          Company Allocation Calendar
        </h1>
        <p className="text-xs text-muted-foreground">
          Chronological schedule of all task deadlines across {ctx.company.name}.
        </p>
      </div>

      {grouped.size === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-xs text-muted-foreground">
            No scheduled task deadlines found.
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
                {(items ?? []).map((t) => {
                  const worker = memberMap.get(t.assigned_to);
                  return (
                    <div
                      key={t.id}
                      className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <Link
                          href={`/admin/tasks/${t.id}`}
                          className="text-sm font-medium hover:underline"
                        >
                          {t.title}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {worker
                            ? `${worker.full_name} (${worker.employee_code})`
                            : "Worker"}{" "}
                          · {formatDateTime(t.deadline, ctx.company.timezone)}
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
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
