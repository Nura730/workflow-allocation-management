import { z } from "zod";
import { taskPrioritySchema } from "./tasks";
import { isValidIanaTimezone } from "@/lib/recurring/engine";

export const taskTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Template name must be at least 2 characters")
    .max(140),
  title: z
    .string()
    .trim()
    .min(2, "Task title must be at least 2 characters")
    .max(200),
  description: z.string().trim().max(4000).optional().default(""),
  defaultPriority: taskPrioritySchema.default("medium"),
  deadlineOffsetHours: z.coerce
    .number()
    .int()
    .min(1, "Deadline offset must be at least 1 hour")
    .max(8760, "Deadline offset cannot exceed 365 days (8760 hours)"),
  defaultProjectId: z.string().uuid().nullable().optional(),
  defaultClientId: z.string().uuid().nullable().optional(),
  customFields: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .optional()
    .default({}),
});

export const createTaskFromTemplateSchema = z.object({
  templateId: z.string().uuid(),
  assignedTo: z.string().uuid("Select an active employee"),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(4000).optional().default(""),
  projectId: z.string().uuid().nullable().optional(),
  priority: taskPrioritySchema,
  deadline: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid deadline"),
});

export const recurringScheduleSchema = z
  .object({
    templateId: z.string().uuid().nullable().optional(),
    title: z
      .string()
      .trim()
      .min(2, "Task title must be at least 2 characters")
      .max(200),
    description: z.string().trim().max(4000).optional().default(""),
    assignedTo: z.string().uuid("Select an assigned employee"),
    projectId: z.string().uuid().nullable().optional(),
    priority: taskPrioritySchema.default("medium"),
    customFields: z
      .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
      .optional()
      .default({}),
    recurrenceType: z.enum(["daily", "weekly", "monthly", "custom_interval"]),
    intervalValue: z.coerce.number().int().min(1).max(365).default(1),
    weekdays: z.array(z.number().int().min(0).max(6)).default([]),
    monthlyDay: z.coerce.number().int().min(1).max(31).nullable().optional(),
    timezone: z
      .string()
      .trim()
      .refine(isValidIanaTimezone, "Invalid IANA timezone"),
    runTimeHhmm: z
      .string()
      .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, "Use 24h HH:MM format"),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Start date must be YYYY-MM-DD"),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "End date must be YYYY-MM-DD")
      .nullable()
      .optional(),
    maxOccurrences: z.coerce.number().int().min(1).max(1000).nullable().optional(),
    deadlineOffsetHours: z.coerce.number().int().min(1).max(8760).default(48),
  })
  .refine((d) => !d.endDate || d.endDate >= d.startDate, {
    path: ["endDate"],
    message: "End date cannot be earlier than start date",
  })
  .refine(
    (d) => d.recurrenceType !== "weekly" || d.weekdays.length > 0,
    {
      path: ["weekdays"],
      message: "Select at least one weekday for weekly recurrence",
    }
  );
