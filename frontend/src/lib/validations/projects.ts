import { z } from "zod";

export const createClientSchema = z.object({
  name: z.string().trim().min(2, "Client name is required").max(120),
  contactName: z.string().trim().max(120).optional().default(""),
  contactEmail: z
    .string()
    .trim()
    .email("Enter a valid contact email")
    .optional()
    .or(z.literal("")),
  notes: z.string().trim().max(1000).optional().default(""),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, "Project name is required").max(140),
  description: z.string().trim().max(2000).optional().default(""),
  clientId: z.string().uuid().nullable().optional(),
  managerId: z.string().uuid().nullable().optional(),
  deadline: z
    .string()
    .optional()
    .nullable()
    .refine(
      (val) => !val || !Number.isNaN(Date.parse(val)),
      "Invalid deadline date"
    ),
});

export const updateProjectStatusSchema = z.object({
  projectId: z.string().uuid(),
  status: z.enum(["active", "completed", "archived"]),
});
