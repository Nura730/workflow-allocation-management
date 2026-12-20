import { z } from "zod";
import { canManageMemberRole } from "@/lib/permissions/roles";
import type { ParsedSpreadsheet } from "@/lib/bulk-import/parser";
import type { UserRole } from "@/types/database";

const emailCheck = z.string().trim().toLowerCase().email();

const ROLE_ALIASES: Record<string, UserRole> = {
  worker: "worker",
  employee: "worker",
  staff: "worker",
  "team lead": "team_lead",
  team_lead: "team_lead",
  lead: "team_lead",
  manager: "manager",
  admin: "admin",
  administrator: "admin",
  owner: "owner",
  super_admin: "super_admin",
  "super admin": "super_admin",
};

export interface EmployeeImportInputRow {
  rowNumber: number;
  fullName: string;
  email: string;
  role: UserRole;
  departmentName: string;
  departmentId: string | null;
  designation: string;
  phone: string;
  joiningDate: string | null;
  valid: boolean;
  errors: string[];
}

export interface EmployeeImportValidationSummary {
  rows: EmployeeImportInputRow[];
  validCount: number;
  invalidCount: number;
}

function pickField(
  row: Record<string, string>,
  aliases: string[]
): string {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const match = entries.find(
      ([key]) => key.trim().toLowerCase().replace(/[_-]+/g, " ") === alias
    );
    if (match && match[1]?.trim()) {
      return match[1].trim();
    }
  }
  return "";
}

export function validateEmployeeImportRows(params: {
  spreadsheet: ParsedSpreadsheet;
  actorRole: UserRole;
  existingEmails: Set<string>;
  departmentNameToId: Map<string, string>;
}): EmployeeImportValidationSummary {
  const seenFileEmails = new Set<string>();
  const validated: EmployeeImportInputRow[] = [];

  params.spreadsheet.rows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const errors: string[] = [];

    const fullName = pickField(raw, ["full name", "name", "employee name"]);
    const rawEmail = pickField(raw, ["work email", "email", "email address"]);
    const rawRole =
      pickField(raw, ["role", "access role", "position role"]) || "worker";
    const departmentName = pickField(raw, ["department", "dept", "team"]);
    const designation = pickField(raw, ["designation", "title", "job title"]);
    const phone = pickField(raw, ["phone", "phone number", "mobile"]);
    const rawJoining = pickField(raw, ["joining date", "start date", "joined"]);

    if (fullName.length < 2 || fullName.length > 120) {
      errors.push("Full name must be 2–120 characters.");
    }

    const emailParse = emailCheck.safeParse(rawEmail);
    const email = emailParse.success ? emailParse.data : rawEmail.toLowerCase();
    if (!emailParse.success) {
      errors.push("Invalid work email address.");
    } else {
      if (params.existingEmails.has(email)) {
        errors.push("Email already exists in this organization.");
      }
      if (seenFileEmails.has(email)) {
        errors.push("Duplicate email inside uploaded spreadsheet.");
      }
      seenFileEmails.add(email);
    }

    const normalizedRoleKey = rawRole.trim().toLowerCase().replace(/[_-]+/g, " ");
    const resolvedRole = ROLE_ALIASES[normalizedRoleKey];
    if (!resolvedRole) {
      errors.push(`Unknown role "${rawRole}".`);
    } else if (!canManageMemberRole(params.actorRole, resolvedRole)) {
      errors.push(
        `Your role (${params.actorRole}) cannot provision "${resolvedRole}" accounts.`
      );
    }

    let departmentId: string | null = null;
    if (departmentName) {
      const matched = params.departmentNameToId.get(
        departmentName.trim().toLowerCase()
      );
      if (!matched) {
        errors.push(
          `Department "${departmentName}" does not exist in organization.`
        );
      } else {
        departmentId = matched;
      }
    }

    let joiningDate: string | null = null;
    if (rawJoining) {
      const parsedMs = Date.parse(rawJoining);
      if (Number.isNaN(parsedMs)) {
        errors.push(`Invalid joining date "${rawJoining}". Use YYYY-MM-DD.`);
      } else {
        joiningDate = new Date(parsedMs).toISOString().slice(0, 10);
      }
    }

    validated.push({
      rowNumber,
      fullName,
      email,
      role: resolvedRole ?? "worker",
      departmentName,
      departmentId,
      designation,
      phone,
      joiningDate,
      valid: errors.length === 0,
      errors,
    });
  });

  const validCount = validated.filter((r) => r.valid).length;
  return {
    rows: validated,
    validCount,
    invalidCount: validated.length - validCount,
  };
}

export const EMPLOYEE_IMPORT_TEMPLATE_CSV = [
  "Full Name,Work Email,Role,Department,Designation,Phone,Joining Date",
  "Anita Sharma,anita.sharma@company.com,worker,,Operations Analyst,+1-555-0142,2026-01-15",
  "Vikram Rao,vikram.rao@company.com,team_lead,,Team Coordinator,+1-555-0199,2026-01-20",
].join("\r\n");
