"use client";

import * as React from "react";
import {
  updateCompanySettingsAction,
} from "@/features/admin/actions";
import type { ActionState } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import type { Company } from "@/types/database";

const initialState: ActionState = {};

export function CompanySettingsForm({ company }: { company: Company }) {
  const [state, formAction, isPending] = React.useActionState(
    updateCompanySettingsAction,
    initialState
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      {state.success ? <Alert variant="success">{state.success}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="name">Company Name</Label>
          <Input id="name" name="name" defaultValue={company.name} required />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="employeeCodePrefix">Employee ID Prefix</Label>
          <Input
            id="employeeCodePrefix"
            name="employeeCodePrefix"
            defaultValue={company.employee_code_prefix}
            required
            maxLength={10}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="defaultLanguage">Default Language</Label>
          <Select
            id="defaultLanguage"
            name="defaultLanguage"
            defaultValue={company.default_language}
          >
            <option value="en">English (EN)</option>
            <option value="ta">Tamil (தமிழ்)</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="timezone">Default Timezone</Label>
          <Input
            id="timezone"
            name="timezone"
            defaultValue={company.timezone}
            required
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="requireAdminMfa">
          Mandatory MFA for Super Admin &amp; Admin
        </Label>
        <Select
          id="requireAdminMfa"
          name="requireAdminMfa"
          defaultValue={company.require_admin_mfa ? "true" : "false"}
        >
          <option value="false">Optional (Recommended to enable once enrolled)</option>
          <option value="true">Enforced (Require Authenticator MFA for all Admins)</option>
        </Select>
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving..." : "Save Company Settings"}
      </Button>
    </form>
  );
}
