"use client";

import * as React from "react";
import Link from "next/link";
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
  isAdditionalOrganization = false,
}: {
  defaultName: string;
  email: string;
  isAdditionalOrganization?: boolean;
}) {
  const [state, formAction, isPending] = React.useActionState(
    bootstrapWorkspaceAction,
    initialState
  );

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        Signed in as <span className="font-medium text-foreground">{email}</span>.{" "}
        {isAdditionalOrganization
          ? "Create an additional isolated organization workspace. You will be enrolled as its Organization Owner with a 14-day Free Trial."
          : "If your administrator already added you, verify that your account uses the exact invited email address. Otherwise, initialize a new organization workspace below."}
      </div>

      <form action={formAction} className="space-y-4">
        <input
          type="hidden"
          name="mode"
          value={isAdditionalOrganization ? "new" : "initial"}
        />
        {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}

        <div className="space-y-1.5">
          <Label htmlFor="companyName">Organization Name</Label>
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
          {isPending
            ? "Initializing organization..."
            : isAdditionalOrganization
              ? "Create New Organization"
              : "Create Company Workspace"}
        </Button>
      </form>

      {isAdditionalOrganization ? (
        <Link href="/dashboard" className="block">
          <Button type="button" variant="outline" className="w-full">
            Return to Current Workspace
          </Button>
        </Link>
      ) : (
        <form action={signOutAction}>
          <Button type="submit" variant="ghost" className="w-full">
            Sign out and use a different email
          </Button>
        </form>
      )}
    </div>
  );
}
