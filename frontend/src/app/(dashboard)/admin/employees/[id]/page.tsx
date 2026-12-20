import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import {canManageMemberRole, isTaskOverdue, ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import { formatDateTime } from "@/lib/format";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  MemberStatusBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
} from "@/components/shared/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmployeeEditForm } from "./employee-edit-form";
import type {
  CompanyMember,
  Department,
  Task,
  TaskStatus,
  UserRole,
} from "@/types/database";

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireRole(ADMIN_PANEL_ROLES);
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: member }, { data: departments }] = await Promise.all([
    supabase
      .from("company_members")
      .select("*, department:departments(*)")
      .eq("id", id)
      .eq("company_id", ctx.company.id)
      .maybeSingle(),
    supabase
      .from("departments")
      .select("*")
      .eq("company_id", ctx.company.id)
      .order("name", { ascending: true }),
  ]);

  if (!member) {
    notFound();
  }

  const typedMember = member as CompanyMember;
  const { data: tasks } = typedMember.user_id
    ? await supabase
        .from("tasks")
        .select("id, title, priority, status, deadline")
        .eq("company_id", ctx.company.id)
        .eq("assigned_to", typedMember.user_id)
        .order("deadline", { ascending: false })
        .limit(100)
    : {
        data: [] as Pick<
          Task,
          "id" | "title" | "priority" | "status" | "deadline"
        >[],
      };

  const taskList =
    (tasks as Pick<
      Task,
      "id" | "title" | "priority" | "status" | "deadline"
    >[]) ?? [];
  const canEdit = canManageMemberRole(ctx.role, typedMember.role as UserRole);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin/employees"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Back to Employees
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight">
              {typedMember.full_name}
            </h1>
            <MemberStatusBadge status={typedMember.status} />
          </div>
          <p className="text-xs text-muted-foreground">
            {typedMember.email} · {typedMember.employee_code}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Employee Profile &amp; Permissions</CardTitle>
          <CardDescription>
            Update designation, department, status, or internal remarks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EmployeeEditForm
            member={typedMember}
            departments={(departments as Department[]) ?? []}
            actorRole={ctx.role}
            canEdit={canEdit}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Work Allocation History ({taskList.length})</CardTitle>
          <CardDescription>
            Every task assigned to {typedMember.full_name}.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Task</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Deadline</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {taskList.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="h-20 text-center text-xs text-muted-foreground"
                  >
                    No tasks assigned to this employee yet.
                  </TableCell>
                </TableRow>
              ) : (
                taskList.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">
                      <Link
                        href={`/admin/tasks/${t.id}`}
                        className="hover:underline"
                      >
                        {t.title}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <TaskPriorityBadge priority={t.priority} />
                    </TableCell>
                    <TableCell>
                      <TaskStatusBadge
                        status={t.status as TaskStatus}
                        isOverdue={isTaskOverdue(
                          t.deadline,
                          t.status as TaskStatus
                        )}
                      />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateTime(t.deadline, ctx.company.timezone)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
