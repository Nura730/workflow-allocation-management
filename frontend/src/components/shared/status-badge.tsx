import { Badge } from "@/components/ui/badge";
import {
  MEMBER_STATUS_META,
  PROJECT_STATUS_META,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
} from "@/lib/format";
import type {
  MemberStatus,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
} from "@/types/database";

export function TaskStatusBadge({
  status,
  isOverdue = false,
}: {
  status: TaskStatus;
  isOverdue?: boolean;
}) {
  const meta = TASK_STATUS_META[status];
  return (
    <div className="inline-flex items-center gap-1.5">
      <Badge className={meta.className}>{meta.label}</Badge>
      {isOverdue ? (
        <Badge className="border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
          Overdue
        </Badge>
      ) : null}
    </div>
  );
}

export function TaskPriorityBadge({ priority }: { priority: TaskPriority }) {
  const meta = TASK_PRIORITY_META[priority];
  return <Badge className={meta.className}>{meta.label}</Badge>;
}

export function MemberStatusBadge({ status }: { status: MemberStatus }) {
  const meta = MEMBER_STATUS_META[status];
  return <Badge className={meta.className}>{meta.label}</Badge>;
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const meta = PROJECT_STATUS_META[status];
  return <Badge className={meta.className}>{meta.label}</Badge>;
}
