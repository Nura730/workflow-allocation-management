import { z } from "zod";

export const userRoleSchema = z.enum([
  "super_admin",
  "owner",
  "admin",
  "manager",
  "team_lead",
  "worker",
]);

export const createEmployeeSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid work email"),
  role: userRoleSchema.default("worker"),
  departmentId: z.string().uuid().nullable().optional(),
  designation: z.string().trim().max(100).optional().default(""),
  phone: z.string().trim().max(32).optional().default(""),
  joiningDate: z.string().optional().nullable(),
  internalRemarks: z.string().trim().max(1000).optional().default(""),
  initialPassword: z.string().optional(),
});

export const updateEmployeeSchema = z.object({
  memberId: z.string().uuid(),
  fullName: z.string().trim().min(2).max(120),
  role: userRoleSchema,
  departmentId: z.string().uuid().nullable().optional(),
  designation: z.string().trim().max(100).optional().default(""),
  phone: z.string().trim().max(32).optional().default(""),
  joiningDate: z.string().optional().nullable(),
  status: z.enum(["active", "suspended", "invited"]),
  internalRemarks: z.string().trim().max(1000).optional().default(""),
});

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2, "Department name required").max(80),
  description: z.string().trim().max(300).optional().default(""),
});
