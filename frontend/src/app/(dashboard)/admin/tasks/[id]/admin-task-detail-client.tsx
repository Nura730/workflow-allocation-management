"use client";

import * as React from "react";
import {
  addTaskCommentAction,
  reviewSubmissionAction,
  updateTaskAction,
} from "@/features/tasks/actions";
import type { ActionState } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import type { CompanyMember, Project, Task } from "@/types/database";

const initialState: ActionState = {};

export function AdminTaskEditForm({
  task,
  workers,
  projects,
}: {
  task: Task;
  workers: CompanyMember[];
  projects: Project[];
}) {
  const [state, formAction, isPending] = React.useActionState(
    updateTaskAction,
    initialState
  );

  const customFieldsDefault = Object.entries(task.custom_fields ?? {})
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join("\n");

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="taskId" value={task.id} />

      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      {state.success ? <Alert variant="success">{state.success}</Alert> : null}

      <div className="space-y-1.5">
        <Label htmlFor="title">Task Title</Label>
        <Input id="title" name="title" defaultValue={task.title} required />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">Instructions</Label>
        <Textarea
          id="description"
          name="description"
          defaultValue={task.description ?? ""}
          rows={3}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="assignedTo">Assigned Worker</Label>
          <Select
            id="assignedTo"
            name="assignedTo"
            defaultValue={task.assigned_to}
          >
            {workers
              .filter((w) => w.user_id)
              .map((w) => (
                <option key={w.id} value={w.user_id!}>
                  {w.full_name} ({w.employee_code})
                </option>
              ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="projectId">Project</Label>
          <Select
            id="projectId"
            name="projectId"
            defaultValue={task.project_id ?? ""}
          >
            <option value="">General</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="deadline">Deadline</Label>
          <Input
            id="deadline"
            name="deadline"
            type="datetime-local"
            defaultValue={new Date(task.deadline).toISOString().slice(0, 16)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="priority">Priority</Label>
          <Select id="priority" name="priority" defaultValue={task.priority}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="status">Status</Label>
          <Select id="status" name="status" defaultValue={task.status}>
            <option value="draft">Draft</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="submitted">Pending Review</option>
            <option value="changes_requested">Changes Requested</option>
            <option value="approved">Approved</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="customFields">Custom Fields (Key: Value)</Label>
        <Textarea
          id="customFields"
          name="customFields"
          defaultValue={customFieldsDefault}
          rows={2}
        />
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? "Saving..." : "Update Task Allocation"}
      </Button>
    </form>
  );
}

export function SubmissionReviewForm({
  submissionId,
}: {
  submissionId: string;
}) {
  const [state, formAction, isPending] = React.useActionState(
    reviewSubmissionAction,
    initialState
  );

  return (
    <form action={formAction} className="mt-3 space-y-2.5 border-t border-border pt-3">
      <input type="hidden" name="submissionId" value={submissionId} />
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      {state.success ? <Alert variant="success">{state.success}</Alert> : null}

      <div className="space-y-1">
        <Label htmlFor={`feedback-${submissionId}`}>
          Review Notes / Rejection Feedback
        </Label>
        <Textarea
          id={`feedback-${submissionId}`}
          name="feedback"
          rows={2}
          placeholder="Optional for approval, mandatory if requesting changes..."
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          name="decision"
          value="approved"
          size="sm"
          disabled={isPending}
        >
          Approve Work
        </Button>
        <Button
          type="submit"
          name="decision"
          value="rejected"
          variant="destructive"
          size="sm"
          disabled={isPending}
        >
          Reject &amp; Request Changes
        </Button>
      </div>
    </form>
  );
}

export function TaskCommentForm({ taskId }: { taskId: string }) {
  const [state, formAction, isPending] = React.useActionState(
    addTaskCommentAction,
    initialState
  );
  const formRef = React.useRef<HTMLFormElement>(null);

  React.useEffect(() => {
    if (state.success) {
      formRef.current?.reset();
    }
  }, [state.success]);

  return (
    <form ref={formRef} action={formAction} className="space-y-2">
      <input type="hidden" name="taskId" value={taskId} />
      {state.error ? <Alert variant="destructive">{state.error}</Alert> : null}
      <Textarea
        name="body"
        rows={2}
        required
        placeholder="Write a clarification or instruction..."
      />
      <Button type="submit" size="sm" disabled={isPending}>
        {isPending ? "Posting..." : "Post Comment"}
      </Button>
    </form>
  );
}
