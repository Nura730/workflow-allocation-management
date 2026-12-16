import { z } from "zod";

const ALLOWED_DRIVE_HOSTS = new Set([
  "drive.google.com",
  "docs.google.com",
  "sheets.google.com",
  "slides.google.com",
]);

export function isValidGoogleDriveUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") {
      return false;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (!ALLOWED_DRIVE_HOSTS.has(hostname)) {
      return false;
    }
    return parsed.pathname.length > 1;
  } catch {
    return false;
  }
}

export const googleDriveUrlSchema = z
  .string()
  .trim()
  .url("Enter a valid HTTPS URL")
  .refine(
    isValidGoogleDriveUrl,
    "URL must be an HTTPS Google Drive, Docs, Sheets, or Slides link (e.g., https://drive.google.com/file/d/...)"
  );

export const taskPrioritySchema = z.enum(["low", "medium", "high", "urgent"]);
export const taskStatusSchema = z.enum([
  "draft",
  "assigned",
  "in_progress",
  "submitted",
  "changes_requested",
  "approved",
  "cancelled",
]);

export const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Task title must be at least 2 characters")
    .max(200),
  description: z.string().trim().max(4000).optional().default(""),
  projectId: z.string().uuid("Select a valid project").nullable().optional(),
  assignedTo: z.string().uuid("Select an assigned worker"),
  priority: taskPrioritySchema.default("medium"),
  status: z.enum(["draft", "assigned"]).default("assigned"),
  deadline: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid deadline date"),
  customFields: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .optional()
    .default({}),
  isRecurring: z.boolean().optional().default(false),
  recurrenceRule: z.string().trim().max(120).nullable().optional(),
});

export const updateTaskSchema = z.object({
  taskId: z.string().uuid(),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(4000).optional().default(""),
  projectId: z.string().uuid().nullable().optional(),
  assignedTo: z.string().uuid(),
  priority: taskPrioritySchema,
  status: taskStatusSchema,
  deadline: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid deadline date"),
  customFields: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .optional()
    .default({}),
});

export const submitWorkSchema = z.object({
  taskId: z.string().uuid(),
  driveUrl: googleDriveUrlSchema,
  comments: z.string().trim().max(2000).optional().default(""),
});

export const reviewSubmissionSchema = z
  .object({
    submissionId: z.string().uuid(),
    decision: z.enum(["approved", "rejected"]),
    feedback: z.string().trim().max(2000).optional().default(""),
  })
  .refine(
    (data) => data.decision === "approved" || data.feedback.trim().length >= 3,
    {
      path: ["feedback"],
      message: "Rejection feedback is required (at least 3 characters)",
    }
  );

export const extensionRequestSchema = z.object({
  taskId: z.string().uuid(),
  requestedDeadline: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid date"),
  reason: z
    .string()
    .trim()
    .min(5, "Please explain why an extension is needed")
    .max(1000),
});

export const cancellationRequestSchema = z.object({
  taskId: z.string().uuid(),
  reason: z
    .string()
    .trim()
    .min(5, "Please provide a clear cancellation reason")
    .max(1000),
});

export const bulkUpdateTasksSchema = z
  .object({
    taskIds: z.array(z.string().uuid()).min(1).max(100),
    priority: taskPrioritySchema.optional(),
    status: taskStatusSchema.optional(),
  })
  .refine((v) => Boolean(v.priority || v.status), {
    message: "Choose a priority or status to apply.",
  });
