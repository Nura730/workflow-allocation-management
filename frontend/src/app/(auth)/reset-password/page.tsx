"use client";

import * as React from "react";
import { resetPasswordAction, type ActionState } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";

const initialState: ActionState = {};

export default function ResetPasswordPage() {
  const [state, formAction, isPending] = React.useActionState(
    resetPasswordAction,
    initialState
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">
          Set a new password
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Choose a strong password (at least 10 characters with mixed case,
          numbers, and symbols).
        </p>
      </div>

      <form action={formAction} className="space-y-4">
        {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}

        <div className="space-y-1.5">
          <Label htmlFor="password">New Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            required
            placeholder="Strong password"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm New Password</Label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            required
            placeholder="Re-enter password"
          />
        </div>

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? "Updating..." : "Update password"}
        </Button>
      </form>
    </div>
  );
}
