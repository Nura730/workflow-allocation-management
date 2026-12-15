"use client";

import * as React from "react";
import Link from "next/link";
import { forgotPasswordAction, type ActionState } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";

const initialState: ActionState = {};

export default function ForgotPasswordPage() {
  const [state, formAction, isPending] = React.useActionState(
    forgotPasswordAction,
    initialState
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">Reset password</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Enter your work email and we will send you a password recovery link.
        </p>
      </div>

      <form action={formAction} className="space-y-4">
        {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
        {state.success ? <Alert variant="success">{state.success}</Alert> : null}

        <div className="space-y-1.5">
          <Label htmlFor="email">Work Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            required
            placeholder="name@company.com"
          />
        </div>

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? "Sending link..." : "Send reset link"}
        </Button>

        <p className="text-center text-xs text-muted-foreground">
          <Link href="/login" className="font-medium text-foreground hover:underline">
            Back to sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
