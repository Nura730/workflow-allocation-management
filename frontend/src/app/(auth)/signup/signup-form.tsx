"use client";

import * as React from "react";
import Link from "next/link";
import { signupAction, type ActionState } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";

const initialState: ActionState = {};

export function SignupForm() {
  const [state, formAction, isPending] = React.useActionState(
    signupAction,
    initialState
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      {state.success ? <Alert variant="success">{state.success}</Alert> : null}

      <div className="space-y-1.5">
        <Label htmlFor="fullName">Full Name</Label>
        <Input
          id="fullName"
          name="fullName"
          required
          placeholder="Priya Ramanathan"
        />
      </div>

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

      <div className="space-y-1.5">
        <Label htmlFor="companyName">
          Company Name{" "}
          <span className="font-normal text-muted-foreground">
            (leave blank if joining via admin invite)
          </span>
        </Label>
        <Input
          id="companyName"
          name="companyName"
          placeholder="Acme Operations Pvt Ltd"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          required
          placeholder="Min 10 chars, upper, lower, number, symbol"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="confirmPassword">Confirm Password</Label>
        <Input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          required
          placeholder="Re-enter password"
        />
      </div>

      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "Creating account..." : "Create account"}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
