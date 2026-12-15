"use client";

import * as React from "react";
import {
  bootstrapWorkspaceAction,
  signOutAction,
  type ActionState,
} from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";

const initialState: ActionState = {};

export function OnboardingForm({
  defaultName,
  email,
}: {
  defaultName: string;
  email: string;
}) {
  const [state, formAction, isPending] = React.useActionState(
    bootstrapWorkspaceAction,
    initialState
  );

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        Signed in as <span className="font-medium text-foreground">{email}</span>.
        If your administrator already added you, verify that your account uses
        the exact invited email address. Otherwise, initialize a new company
        workspace below as Super Admin.
      </div>

      <form action={formAction} className="space-y-4">
        {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}

        <div className="space-y-1.5">
          <Label htmlFor="companyName">Company Name</Label>
          <Input
            id="companyName"
            name="companyName"
            required
            placeholder="Acme Operations Pvt Ltd"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="fullName">Your Full Name</Label>
          <Input
            id="fullName"
            name="fullName"
            defaultValue={defaultName}
            required
            placeholder="Full Name"
          />
        </div>

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? "Initializing workspace..." : "Create Company Workspace"}
        </Button>
      </form>

      <form action={signOutAction}>
        <Button type="submit" variant="ghost" className="w-full">
          Sign out and use a different email
        </Button>
      </form>
    </div>
  );
}
