"use client";

import * as React from "react";
import Link from "next/link";
import { type ColumnDef } from "@tanstack/react-table";
import { Building, UserPlus } from "lucide-react";
import {
  createDepartmentAction,
  createEmployeeAction,
  toggleEmployeeStatusAction,
} from "@/features/employees/actions";
import type { ActionState } from "@/features/auth/actions";
import { DataTable } from "@/components/shared/data-table";
import { MemberStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import type { CompanyMember, Department, UserRole } from "@/types/database";

const initialState: ActionState = {};

export function EmployeesClient({
  members,
  departments,
  actorRole,
  currentUserId,
  hasServiceKey,
}: {
  members: CompanyMember[];
  departments: Department[];
  actorRole: UserRole;
  currentUserId: string;
  hasServiceKey: boolean;
}) {
  const [createOpen, setCreateOpen] = React.useState(false);
  const [deptOpen, setDeptOpen] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [roleFilter, setRoleFilter] = React.useState<string>("all");

  const [empState, empAction, empPending] = React.useActionState(
    createEmployeeAction,
    initialState
  );
  const [deptState, deptAction, deptPending] = React.useActionState(
    createDepartmentAction,
    initialState
  );

  const filtered = React.useMemo(() => {
    return members.filter((m) => {
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (roleFilter !== "all" && m.role !== roleFilter) return false;
      return true;
    });
  }, [members, statusFilter, roleFilter]);

  const columns: ColumnDef<CompanyMember>[] = React.useMemo(
    () => [
      {
        accessorKey: "employee_code",
        header: "Employee ID",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium">
            {row.original.employee_code}
          </span>
        ),
      },
      {
        accessorKey: "full_name",
        header: "Employee",
        cell: ({ row }) => (
          <div>
            <Link
              href={`/admin/employees/${row.original.id}`}
              className="font-medium hover:underline"
            >
              {row.original.full_name}
            </Link>
            <div className="text-xs text-muted-foreground">
              {row.original.email}
            </div>
          </div>
        ),
      },
      {
        id: "department",
        header: "Department & Designation",
        accessorFn: (row) =>
          `${row.department?.name ?? ""} ${row.designation ?? ""}`,
        cell: ({ row }) => (
          <div className="text-xs">
            <div>{row.original.department?.name ?? "Unassigned"}</div>
            <div className="text-muted-foreground">
              {row.original.designation || "—"}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "role",
        header: "Role",
        cell: ({ row }) => (
          <span className="text-xs capitalize text-muted-foreground">
            {row.original.role.replace("_", " ")}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <MemberStatusBadge status={row.original.status} />,
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const m = row.original;
          const canManage =
            actorRole === "super_admin" ||
            (actorRole === "admin" && m.role === "worker");
          const isSelf = m.user_id === currentUserId;
          return (
            <div className="flex items-center gap-2">
              <Link
                href={`/admin/employees/${m.id}`}
                className="rounded-md border border-border px-2 py-1 text-xs font-medium hover:bg-muted"
              >
                Manage
              </Link>
              {canManage && !isSelf && m.status !== "invited" ? (
                <form action={toggleEmployeeStatusAction}>
                  <input type="hidden" name="memberId" value={m.id} />
                  <input
                    type="hidden"
                    name="nextStatus"
                    value={m.status === "active" ? "suspended" : "active"}
                  />
                  <Button
                    type="submit"
                    variant={m.status === "active" ? "destructive" : "outline"}
                    size="xs"
                  >
                    {m.status === "active" ? "Suspend" : "Activate"}
                  </Button>
                </form>
              ) : null}
            </div>
          );
        },
      },
    ],
    [actorRole, currentUserId]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Employee Management
          </h1>
          <p className="text-xs text-muted-foreground">
            Manage worker accounts, unique employee IDs, departments, and
            account activation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setDeptOpen(true)}
          >
            <Building className="size-3.5" />
            Add Department
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setCreateOpen(true)}
          >
            <UserPlus className="size-3.5" />
            Add Employee
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search by name, email, or EMP ID..."
        toolbarExtra={
          <>
            <Select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-9 w-36"
              aria-label="Filter by role"
            >
              <option value="all">All Roles</option>
              <option value="worker">Worker</option>
              <option value="admin">Admin</option>
              <option value="super_admin">Super Admin</option>
            </Select>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-36"
              aria-label="Filter by status"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="invited">Invited</option>
              <option value="suspended">Suspended</option>
            </Select>
          </>
        }
      />

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Employee"
        description="A unique Employee ID will be generated automatically."
      >
        <form action={empAction} className="space-y-3.5">
          {empState.error ? (
            <Alert variant="destructive">{empState.error}</Alert>
          ) : null}
          {empState.success ? (
            <Alert variant="success">{empState.success}</Alert>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="fullName">Full Name</Label>
              <Input id="fullName" name="fullName" required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="email">Work Email</Label>
              <Input id="email" name="email" type="email" required />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="role">Role</Label>
              <Select id="role" name="role" defaultValue="worker">
                <option value="worker">Worker</option>
                {actorRole === "super_admin" ? (
                  <>
                    <option value="admin">Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </>
                ) : null}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="departmentId">Department</Label>
              <Select id="departmentId" name="departmentId" defaultValue="">
                <option value="">Unassigned</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="designation">Designation</Label>
              <Input
                id="designation"
                name="designation"
                placeholder="e.g., Data Analyst"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="joiningDate">Joining Date</Label>
              <Input id="joiningDate" name="joiningDate" type="date" />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" name="phone" placeholder="+91 ..." />
          </div>

          {hasServiceKey ? (
            <div className="space-y-1">
              <Label htmlFor="initialPassword">
                Initial Password (optional — leave blank to invite via signup)
              </Label>
              <Input
                id="initialPassword"
                name="initialPassword"
                type="password"
                placeholder="Min 10 chars with upper, lower, number, symbol"
              />
            </div>
          ) : (
            <p className="rounded-lg border border-border bg-muted/40 p-2.5 text-[11px] text-muted-foreground">
              Employee will be provisioned as <strong>Invited</strong> and
              automatically activated when they sign up with their work email.
            </p>
          )}

          <div className="space-y-1">
            <Label htmlFor="internalRemarks">
              Internal Remarks (Admin-only)
            </Label>
            <Textarea id="internalRemarks" name="internalRemarks" rows={2} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Close
            </Button>
            <Button type="submit" disabled={empPending}>
              {empPending ? "Creating..." : "Create Employee"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={deptOpen}
        onClose={() => setDeptOpen(false)}
        title="Add Department"
        description="Group employees by operational department."
      >
        <form action={deptAction} className="space-y-3.5">
          {deptState.error ? (
            <Alert variant="destructive">{deptState.error}</Alert>
          ) : null}
          {deptState.success ? (
            <Alert variant="success">{deptState.success}</Alert>
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="dept-name">Department Name</Label>
            <Input
              id="dept-name"
              name="name"
              required
              placeholder="e.g., Content Operations"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="dept-desc">Description</Label>
            <Textarea id="dept-desc" name="description" rows={2} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeptOpen(false)}
            >
              Close
            </Button>
            <Button type="submit" disabled={deptPending}>
              {deptPending ? "Saving..." : "Create Department"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
