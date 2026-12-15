import { z } from "zod";
import { taskPrioritySchema } from "./tasks";

export const MAX_SUPPORT_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const ALLOWED_SUPPORT_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  "text/plain",
  "text/csv",
]);

export function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^\.+/, "");
  return (cleaned || "attachment").slice(0, 120);
}

export const announcementSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Announcement title must be at least 2 characters")
      .max(160),
    body: z
      .string()
      .trim()
      .min(5, "Announcement message must be at least 5 characters")
      .max(5000),
    targetScope: z.enum(["all", "departments"]).default("all"),
    targetDepartmentIds: z.array(z.string().uuid()).default([]),
    publishMode: z.enum(["now", "schedule", "draft"]).default("now"),
    publishedAt: z.string().nullable().optional(),
    expiresAt: z.string().nullable().optional(),
  })
  .refine(
    (d) => d.targetScope !== "departments" || d.targetDepartmentIds.length > 0,
    {
      path: ["targetDepartmentIds"],
      message: "Select at least one department when targeting departments.",
    }
  )
  .refine(
    (d) =>
      d.publishMode !== "schedule" ||
      (Boolean(d.publishedAt) && !Number.isNaN(Date.parse(d.publishedAt ?? ""))),
    {
      path: ["publishedAt"],
      message: "Provide a valid scheduled publication date and time.",
    }
  );

export const supportTicketSchema = z.object({
  category: z.enum([
    "task_access",
    "deadline_issue",
    "submission_help",
    "account_access",
    "technical",
    "general",
  ]),
  priority: taskPrioritySchema.default("medium"),
  subject: z
    .string()
    .trim()
    .min(3, "Subject must be at least 3 characters")
    .max(160),
  description: z
    .string()
    .trim()
    .min(10, "Please describe your issue in at least 10 characters")
    .max(4000),
});

export const supportTicketUpdateSchema = z.object({
  ticketId: z.string().uuid(),
  status: z.enum([
    "open",
    "in_progress",
    "waiting_for_response",
    "resolved",
    "closed",
  ]),
  assignedTo: z.string().uuid().nullable().optional(),
  resolutionNotes: z.string().trim().max(2000).optional().default(""),
});

export const supportTicketCommentSchema = z.object({
  ticketId: z.string().uuid(),
  body: z.string().trim().min(1, "Reply cannot be empty").max(4000),
});
