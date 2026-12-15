import { SignupForm } from "./signup-form";

export default function SignupPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">
          Create your WorkFlow account
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Register a new company workspace or accept an administrator invite
          with your invited email.
        </p>
      </div>
      <SignupForm />
    </div>
  );
}
