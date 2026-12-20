"use client";

import * as React from "react";
import Link from "next/link";
import { type ColumnDef } from "@tanstack/react-table";
import { Building, FileSpreadsheet, Upload, UserPlus } from "lucide-react";
import {
  createDepartmentAction,
  createEmployeeAction,
  toggleEmployeeStatusAction,
} from "@/features/employees/actions";
import type { ActionState } from "@/features/auth/actions";
import { DataTable } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { MemberStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { getDictionary } from "@/lib/i18n/dictionary";
import {
  ALL_USER_ROLES,
  canManageMemberRole,
  getAssignableRoles,
} from "@/lib/permissions/roles";
import type { CompanyMember, Department, UserRole } from "@/types/database";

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
  const toast = useToast();
  const rolesDict = getDictionary("en").roles;
  const assignableRoles = React.useMemo(
    () => getAssignableRoles(actorRole),
    [actorRole]
  );
  const [createOpen, setCreateOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [importFile, setImportFile] = React.useState<File | null>(null);
  const [importPreview, setImportPreview] = React.useState<{
    rows: Array<{
      rowNumber: number;
      fullName: string;
      email: string;
      role: string;
      valid: boolean;
      errors: string[];
    }>;
    validCount: number;
    invalidCount: number;
  } | null>(null);
  const [importPending, setImportPending] = React.useState(false);
  const [deptOpen, setDeptOpen] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [roleFilter, setRoleFilter] = React.useState<string>("all");
  const [confirmToggle, setConfirmToggle] = React.useState<{
    memberId: string;
    fullName: string;
    nextStatus: "active" | "suspended";
  } | null>(null);
  const [togglePending, setTogglePending] = React.useState(false);
  const [empState, setEmpState] = React.useState<ActionState>({});
  const [empPending, setEmpPending] = React.useState(false);
  const [deptState, setDeptState] = React.useState<ActionState>({});
  const [deptPending, setDeptPending] = React.useState(false);

  async function handleCreateEmployee(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const fd = new FormData(formEl);
    setEmpPending(true);
    try {
      const res = await createEmployeeAction({}, fd);
      setEmpState(res);
      if (res.success) {
        toast.success("Employee saved", res.success);
        formEl.reset();
        setCreateOpen(false);
      } else if (res.error) {
        toast.error("Could not create employee", res.error);
      }
    } finally {
      setEmpPending(false);
    }
  }

  async function handleCreateDepartment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const fd = new FormData(formEl);
    setDeptPending(true);
    try {
      const res = await createDepartmentAction({}, fd);
      setDeptState(res);
      if (res.success) {
        toast.success("Department added", res.success);
        formEl.reset();
        setDeptOpen(false);
      } else if (res.error) {
        toast.error("Could not create department", res.error);
      }
    } finally {
      setDeptPending(false);
    }
  }

  async function handleConfirmStatusToggle() {
    if (!confirmToggle) return;
    setTogglePending(true);
    try {
      const fd = new FormData();
      fd.set("memberId", confirmToggle.memberId);
      fd.set("nextStatus", confirmToggle.nextStatus);
      await toggleEmployeeStatusAction(fd);
      toast.success(
        confirmToggle.nextStatus === "suspended"
          ? "Employee suspended"
          : "Employee activated",
        `${confirmToggle.fullName} is now ${confirmToggle.nextStatus}.`
      );
      setConfirmToggle(null);
    } finally {
      setTogglePending(false);
    }
  }

  async function handleEmployeeImportPreview(file: File | null) {
    setImportFile(file);
    setImportPreview(null);
    if (!file) return;
    setImportPending(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("mode", "preview");
      const res = await fetch("/api/admin/employees/import", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error("Import preview failed", json.error ?? "Invalid file");
        return;
      }
      setImportPreview(json);
    } finally {
      setImportPending(false);
    }
  }

  async function handleEmployeeImportConfirm() {
    if (!importFile) return;
    setImportPending(true);
    try {
      const fd = new FormData();
      fd.set("file", importFile);
      fd.set("mode", "import");
      const res = await fetch("/api/admin/employees/import", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error("Employee import failed", json.error ?? "Could not import");
        return;
      }
      toast.success(
        "Employees imported",
        `${json.importedCount} invited account(s) added.`
      );
      setImportOpen(false);
      setImportFile(null);
      setImportPreview(null);
      window.location.reload();
    } finally {
      setImportPending(false);
    }
  }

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
          const canManage = canManageMemberRole(actorRole, m.role);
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
                <Button
                  type="button"
                  variant={m.status === "active" ? "destructive" : "outline"}
                  size="xs"
                  onClick={() =>
                    setConfirmToggle({
                      memberId: m.id,
                      fullName: m.full_name,
                      nextStatus: m.status === "active" ? "suspended" : "active",
                    })
                  }
                >
                  {m.status === "active" ? "Suspend" : "Activate"}
                </Button>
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
      <PageHeader
        title="Employee Management"
        description="Manage worker accounts, unique employee IDs, departments, and account activation."
        breadcrumbs={[
          { label: "Operations", href: "/admin" },
          { label: "Employees" },
        ]}
        actions={
          assignableRoles.length > 0 ? (
            <>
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
                variant="outline"
                size="sm"
                onClick={() => setImportOpen(true)}
              >
                <Upload className="size-3.5" />
                Import CSV / Excel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setCreateOpen(true)}
              >
                <UserPlus className="size-3.5" />
                Add Employee
              </Button>
            </>
          ) : null
        }
      />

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
              {ALL_USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {rolesDict[r]}
                </option>
              ))}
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
        <form onSubmit={handleCreateEmployee} className="space-y-3.5">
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
                {assignableRoles.map((r) => (
                  <option key={r} value={r}>
                    {rolesDict[r]}
                  </option>
                ))}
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
            <Button type="submit" loading={empPending}>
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
        <form onSubmit={handleCreateDepartment} className="space-y-3.5">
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
            <Button type="submit" loading={deptPending}>
              {deptPending ? "Saving..." : "Create Department"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => {
          setImportOpen(false);
          setImportFile(null);
          setImportPreview(null);
        }}
        title="Bulk Employee Import (CSV / Excel)"
        description="Upload a spreadsheet of employees to generate Employee IDs and invited accounts in bulk."
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs">
            <span className="text-muted-foreground">
              Need the expected columns? Download the sample CSV first.
            </span>
            <a
              href="/api/admin/employees/import"
              className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
            >
              <FileSpreadsheet className="size-3.5" />
              Download CSV Template
            </a>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="employeeImportFile">Select .csv or .xlsx file</Label>
            <Input
              id="employeeImportFile"
              type="file"
              accept=".csv,.xlsx"
              disabled={importPending}
              onChange={(e) =>
                void handleEmployeeImportPreview(e.target.files?.[0] ?? null)
              }
            />
          </div>

          {importPreview ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-emerald-700 dark:text-emerald-300">
                  Valid rows: {importPreview.validCount}
                </span>
                <span className="font-medium text-rose-700 dark:text-rose-300">
                  Invalid rows: {importPreview.invalidCount}
                </span>
              </div>
              <div className="max-h-56 overflow-auto rounded-lg border border-border text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-border bg-muted/50 text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="px-2.5 py-1.5">Row</th>
                      <th className="px-2.5 py-1.5">Name</th>
                      <th className="px-2.5 py-1.5">Email</th>
                      <th className="px-2.5 py-1.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {importPreview.rows.slice(0, 50).map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="px-2.5 py-1.5 tabular-nums">{r.rowNumber}</td>
                        <td className="px-2.5 py-1.5 font-medium">{r.fullName || "—"}</td>
                        <td className="px-2.5 py-1.5">{r.email || "—"}</td>
                        <td className="px-2.5 py-1.5">
                          {r.valid ? (
                            <span className="text-emerald-700 dark:text-emerald-300">
                              Ready ({r.role})
                            </span>
                          ) : (
                            <span className="text-rose-700 dark:text-rose-300">
                              {r.errors.join(" ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setImportOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              loading={importPending}
              disabled={!importPreview || importPreview.validCount === 0}
              onClick={() => void handleEmployeeImportConfirm()}
            >
              Import {importPreview?.validCount ?? 0} Valid Employees
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        onClose={() => setConfirmToggle(null)}
        onConfirm={handleConfirmStatusToggle}
        loading={togglePending}
        tone={confirmToggle?.nextStatus === "suspended" ? "destructive" : "default"}
        title={
          confirmToggle?.nextStatus === "suspended"
            ? `Suspend ${confirmToggle.fullName}?`
            : `Activate ${confirmToggle?.fullName ?? "employee"}?`
        }
        description={
          confirmToggle?.nextStatus === "suspended"
            ? "Suspended employees lose access to the workspace and cannot submit or update tasks until reactivated."
            : "Activating this account restores normal WorkFlow sign-in and task access."
        }
        confirmLabel={
          confirmToggle?.nextStatus === "suspended" ? "Suspend Account" : "Activate Account"
        }
      />
    </div>
  );
}
