"use client";

import * as React from "react";
import {
  addTaskCommentAction,
  requestCancellationAction,
  requestExtensionAction,
  submitWorkAction,
} from "@/features/tasks/actions";
import type { ActionState } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";

const initialState: ActionState = {};

export function WorkerSubmissionForm({
  taskId,
  isResubmit,
}: {
  taskId: string;
  isResubmit: boolean;
}) {
  const [state, formAction, isPending] = React.useActionState(
    submitWorkAction,
    initialState
  );

  return (
    <form action={formAction} className="space-y-3.5">
      <input type="hidden" name="taskId" value={taskId} />

      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      {state.success ? <Alert variant="success">{state.success}</Alert> : null}

      <div className="space-y-1.5">
        <Label htmlFor="driveUrl">Google Drive URL</Label>
        <Input
          id="driveUrl"
          name="driveUrl"
          type="url"
          required
          placeholder="https://drive.google.com/file/d/..."
        />
        <p className="text-[11px] text-muted-foreground">
          Must be an HTTPS link on drive.google.com, docs.google.com,
          sheets.google.com, or slides.google.com.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="comments">Submission Notes (optional)</Label>
        <Textarea
          id="comments"
          name="comments"
          rows={3}
          placeholder="Summarize completed items or share notes for the reviewer..."
        />
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending
          ? "Submitting..."
          : isResubmit
            ? "Resubmit Work for Review"
            : "Submit Work for Review"}
      </Button>
    </form>
  );
}

export function WorkerExtensionForm({
  taskId,
  currentDeadline,
}: {
  taskId: string;
  currentDeadline: string;
}) {
  const [state, formAction, isPending] = React.useActionState(
    requestExtensionAction,
    initialState
  );

  const defaultRequested = React.useMemo(() => {
    const base = new Date(currentDeadline).getTime() + 24 * 3600 * 1000;
    return new Date(base).toISOString().slice(0, 16);
  }, [currentDeadline]);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="taskId" value={taskId} />
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      {state.success ? <Alert variant="success">{state.success}</Alert> : null}

      <div className="space-y-1">
        <Label htmlFor="requestedDeadline">Proposed New Deadline</Label>
        <Input
          id="requestedDeadline"
          name="requestedDeadline"
          type="datetime-local"
          defaultValue={defaultRequested}
          required
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="ext-reason">Reason for Extension</Label>
        <Textarea
          id="ext-reason"
          name="reason"
          rows={2}
          required
          placeholder="Explain blockers or dependencies..."
        />
      </div>

      <Button type="submit" variant="outline" size="sm" disabled={isPending}>
        {isPending ? "Sending..." : "Request Deadline Extension"}
      </Button>
    </form>
  );
}

export function WorkerCancellationForm({ taskId }: { taskId: string }) {
  const [state, formAction, isPending] = React.useActionState(
    requestCancellationAction,
    initialState
  );

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="taskId" value={taskId} />
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      {state.success ? <Alert variant="success">{state.success}</Alert> : null}

      <div className="space-y-1">
        <Label htmlFor="cancel-reason">Cancellation Reason</Label>
        <Textarea
          id="cancel-reason"
          name="reason"
          rows={2}
          required
          placeholder="Explain why this task should be cancelled by an administrator..."
        />
      </div>

      <Button type="submit" variant="destructive" size="sm" disabled={isPending}>
        {isPending ? "Submitting..." : "Request Cancellation"}
      </Button>
    </form>
  );
}

export function WorkerCommentForm({ taskId }: { taskId: string }) {
  const [state, formAction, isPending] = React.useActionState(
    addTaskCommentAction,
    initialState
  );
  const formRef = React.useRef<HTMLFormElement>(null);

  React.useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state.success]);

  return (
    <form ref={formRef} action={formAction} className="space-y-2">
      <input type="hidden" name="taskId" value={taskId} />
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      <Textarea
        name="body"
        rows={2}
        required
        placeholder="Ask a question or clarify task requirements..."
      />
      <Button type="submit" size="sm" disabled={isPending}>
        {isPending ? "Posting..." : "Post Message"}
      </Button>
    </form>
  );
}
