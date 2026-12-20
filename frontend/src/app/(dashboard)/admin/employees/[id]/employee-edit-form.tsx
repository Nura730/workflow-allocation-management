"use client";

import * as React from "react";
import { updateEmployeeAction } from "@/features/employees/actions";
import type { ActionState } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { getDictionary } from "@/lib/i18n/dictionary";
import {
  ALL_USER_ROLES,
  getAssignableRoles,
} from "@/lib/permissions/roles";
import type { CompanyMember, Department, UserRole } from "@/types/database";

const initialState: ActionState = {};

export function EmployeeEditForm({
  member,
  departments,
  actorRole,
  canEdit,
}: {
  member: CompanyMember;
  departments: Department[];
  actorRole: UserRole;
  canEdit: boolean;
}) {
  const [state, formAction, isPending] = React.useActionState(
    updateEmployeeAction,
    initialState
  );

  const rolesDict = getDictionary("en").roles;
  const assignableRoles = getAssignableRoles(actorRole);
  const canEditRole = canEdit && assignableRoles.includes(member.role);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="memberId" value={member.id} />

      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      {state.success ? <Alert variant="success">{state.success}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="fullName">Full Name</Label>
          <Input
            id="fullName"
            name="fullName"
            defaultValue={member.full_name}
            disabled={!canEdit}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="employeeCode">Employee ID (Immutable)</Label>
          <Input
            id="employeeCode"
            value={member.employee_code}
            disabled
            className="font-mono"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="role">Role</Label>
          <Select
            id="role"
            name="role"
            defaultValue={member.role}
            disabled={!canEditRole}
          >
            {ALL_USER_ROLES.filter(
              (r) => r === member.role || assignableRoles.includes(r)
            ).map((r) => (
              <option key={r} value={r}>
                {rolesDict[r]}
              </option>
            ))}
          </Select>
          {!canEditRole ? (
            <input type="hidden" name="role" value={member.role} />
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="status">Account Status</Label>
          <Select
            id="status"
            name="status"
            defaultValue={member.status}
            disabled={!canEdit}
          >
            <option value="active">Active</option>
            <option value="invited">Invited</option>
            <option value="suspended">Suspended</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="departmentId">Department</Label>
          <Select
            id="departmentId"
            name="departmentId"
            defaultValue={member.department_id ?? ""}
            disabled={!canEdit}
          >
            <option value="">Unassigned</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="designation">Designation</Label>
          <Input
            id="designation"
            name="designation"
            defaultValue={member.designation ?? ""}
            disabled={!canEdit}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="phone">Phone</Label>
          <Input
            id="phone"
            name="phone"
            defaultValue={member.phone ?? ""}
            disabled={!canEdit}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="joiningDate">Joining Date</Label>
          <Input
            id="joiningDate"
            name="joiningDate"
            type="date"
            defaultValue={member.joining_date ?? ""}
            disabled={!canEdit}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="internalRemarks">Internal Remarks (Admin-only)</Label>
        <Textarea
          id="internalRemarks"
          name="internalRemarks"
          defaultValue={member.internal_remarks ?? ""}
          disabled={!canEdit}
          rows={3}
        />
      </div>

      {canEdit ? (
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving..." : "Save Profile"}
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">
          Only Super Admins can edit Admin or Super Admin profiles.
        </p>
      )}
    </form>
  );
}
