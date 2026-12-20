"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/auth/session";
import { canManageMemberRole, MANAGEMENT_ROLES } from "@/lib/permissions/roles";
import {
  createDepartmentSchema,
  createEmployeeSchema,
  updateEmployeeSchema,
} from "@/lib/validations/employees";
import { strongPasswordSchema } from "@/lib/validations/auth";
import { checkCompanyQuota } from "@/features/billing/service";
import type { ActionState } from "@/features/auth/actions";
import type { MemberStatus, UserRole } from "@/types/database";

export async function createDepartmentAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(MANAGEMENT_ROLES);
  const parsed = createDepartmentSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid department" };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("departments").insert({
    company_id: ctx.company.id,
    name: parsed.data.name,
    description: parsed.data.description || null,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/admin/employees");
  return { success: `Department "${parsed.data.name}" created.` };
}

export async function createEmployeeAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(MANAGEMENT_ROLES);

  const parsed = createEmployeeSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    role: formData.get("role") || "worker",
    departmentId: formData.get("departmentId") || null,
    designation: formData.get("designation") ?? "",
    phone: formData.get("phone") ?? "",
    joiningDate: formData.get("joiningDate") || null,
    internalRemarks: formData.get("internalRemarks") ?? "",
    initialPassword: formData.get("initialPassword") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid employee data" };
  }

  if (!canManageMemberRole(ctx.role, parsed.data.role)) {
    return {
      error: "Your current role does not have permission to assign that role.",
    };
  }

  const supabase = await createClient();

  const quota = await checkCompanyQuota(supabase, ctx.company.id, "members", 1);
  if (!quota.allowed) {
    return { error: quota.reason ?? "Member seat limit reached." };
  }

  if (parsed.data.departmentId) {
    const { data: dept } = await supabase
      .from("departments")
      .select("id")
      .eq("id", parsed.data.departmentId)
      .eq("company_id", ctx.company.id)
      .maybeSingle();
    if (!dept) {
      return { error: "Selected department does not belong to your company." };
    }
  }

  // Check duplicate email in this company
  const { data: existing } = await supabase
    .from("company_members")
    .select("id")
    .eq("company_id", ctx.company.id)
    .eq("email", parsed.data.email)
    .maybeSingle();

  if (existing) {
    return { error: "An employee with this email already exists in your company." };
  }

  const { data: employeeCode, error: codeErr } = await supabase.rpc(
    "generate_next_employee_code",
    { p_company_id: ctx.company.id }
  );

  if (codeErr || !employeeCode) {
    return { error: codeErr?.message ?? "Could not generate Employee ID." };
  }

  let provisionedUserId: string | null = null;
  let initialStatus: MemberStatus = "invited";

  if (parsed.data.initialPassword && parsed.data.initialPassword.trim().length > 0) {
    const pwCheck = strongPasswordSchema.safeParse(parsed.data.initialPassword);
    if (!pwCheck.success) {
      return {
        error:
          pwCheck.error.issues[0]?.message ??
          "Initial password does not meet strength requirements.",
      };
    }

    if (!hasServiceRoleKey()) {
      return {
        error:
          "Direct password provisioning requires SUPABASE_SERVICE_ROLE_KEY in server environment. Leave Initial Password blank to invite via email signup instead.",
      };
    }

    const adminClient = createAdminClient();
    const { data: createdUser, error: authErr } =
      await adminClient.auth.admin.createUser({
        email: parsed.data.email,
        password: parsed.data.initialPassword,
        email_confirm: true,
        user_metadata: {
          full_name: parsed.data.fullName,
        },
      });

    if (authErr || !createdUser.user) {
      return {
        error: authErr?.message ?? "Failed to create Auth account.",
      };
    }

    provisionedUserId = createdUser.user.id;
    initialStatus = "active";
  }

  const { data: insertedMember, error: insertErr } = await supabase
    .from("company_members")
    .insert({
      company_id: ctx.company.id,
      user_id: provisionedUserId,
      email: parsed.data.email,
      full_name: parsed.data.fullName,
      role: parsed.data.role,
      employee_code: employeeCode as string,
      department_id: parsed.data.departmentId || null,
      designation: parsed.data.designation || null,
      phone: parsed.data.phone || null,
      joining_date: parsed.data.joiningDate || null,
      status: initialStatus,
      internal_remarks: parsed.data.internalRemarks || null,
      created_by: ctx.userId,
    })
    .select("*")
    .single();

  if (insertErr) {
    return { error: insertErr.message };
  }

  await supabase.from("audit_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    action: "employee.created",
    target_type: "company_member",
    target_id: insertedMember.id,
    after_data: {
      employee_code: employeeCode,
      email: parsed.data.email,
      role: parsed.data.role,
      status: initialStatus,
    },
  });

  revalidatePath("/admin/employees");
  revalidatePath("/admin");
  revalidatePath("/super-admin");

  return {
    success:
      initialStatus === "active"
        ? `Employee ${employeeCode} (${parsed.data.fullName}) created and activated.`
        : `Employee ${employeeCode} (${parsed.data.fullName}) added as Invited. They will activate automatically when they sign up with ${parsed.data.email}.`,
  };
}

export async function updateEmployeeAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(MANAGEMENT_ROLES);

  const parsed = updateEmployeeSchema.safeParse({
    memberId: formData.get("memberId"),
    fullName: formData.get("fullName"),
    role: formData.get("role"),
    departmentId: formData.get("departmentId") || null,
    designation: formData.get("designation") ?? "",
    phone: formData.get("phone") ?? "",
    joiningDate: formData.get("joiningDate") || null,
    status: formData.get("status"),
    internalRemarks: formData.get("internalRemarks") ?? "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid employee update" };
  }

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("company_members")
    .select("*")
    .eq("id", parsed.data.memberId)
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (!target) {
    return { error: "Employee record not found." };
  }

  if (parsed.data.departmentId) {
    const { data: dept } = await supabase
      .from("departments")
      .select("id")
      .eq("id", parsed.data.departmentId)
      .eq("company_id", ctx.company.id)
      .maybeSingle();
    if (!dept) {
      return { error: "Selected department does not belong to your company." };
    }
  }

  if (
    !canManageMemberRole(ctx.role, target.role as UserRole) ||
    !canManageMemberRole(ctx.role, parsed.data.role)
  ) {
    return { error: "You do not have permission to modify this role." };
  }

  if (target.user_id === ctx.userId && parsed.data.status === "suspended") {
    return { error: "You cannot suspend your own account." };
  }

  if (target.status === "suspended" && parsed.data.status !== "suspended") {
    const quota = await checkCompanyQuota(supabase, ctx.company.id, "members", 1);
    if (!quota.allowed) {
      return { error: quota.reason ?? "Member seat limit reached." };
    }
  }

  const { error: updateErr } = await supabase
    .from("company_members")
    .update({
      full_name: parsed.data.fullName,
      role: parsed.data.role,
      department_id: parsed.data.departmentId || null,
      designation: parsed.data.designation || null,
      phone: parsed.data.phone || null,
      joining_date: parsed.data.joiningDate || null,
      status: parsed.data.status,
      internal_remarks: parsed.data.internalRemarks || null,
    })
    .eq("id", target.id)
    .eq("company_id", ctx.company.id);

  if (updateErr) {
    return { error: updateErr.message };
  }

  await supabase.from("audit_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    action: "employee.updated",
    target_type: "company_member",
    target_id: target.id,
    before_data: {
      role: target.role,
      status: target.status,
      designation: target.designation,
    },
    after_data: {
      role: parsed.data.role,
      status: parsed.data.status,
      designation: parsed.data.designation,
    },
  });

  revalidatePath("/admin/employees");
  revalidatePath(`/admin/employees/${target.id}`);
  revalidatePath("/super-admin");

  return { success: "Employee profile updated." };
}

export async function toggleEmployeeStatusAction(formData: FormData) {
  const ctx = await requireRole(MANAGEMENT_ROLES);
  const memberId = String(formData.get("memberId") ?? "");
  const nextStatus = String(formData.get("nextStatus") ?? "") as MemberStatus;

  if (!memberId || (nextStatus !== "active" && nextStatus !== "suspended")) {
    return;
  }

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("company_members")
    .select("*")
    .eq("id", memberId)
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (!target || !canManageMemberRole(ctx.role, target.role as UserRole)) {
    return;
  }

  if (target.user_id === ctx.userId && nextStatus === "suspended") {
    return;
  }

  if (target.status === "suspended" && nextStatus === "active") {
    const quota = await checkCompanyQuota(supabase, ctx.company.id, "members", 1);
    if (!quota.allowed) {
      return;
    }
  }

  await supabase
    .from("company_members")
    .update({ status: nextStatus })
    .eq("id", target.id)
    .eq("company_id", ctx.company.id);

  await supabase.from("audit_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    action:
      nextStatus === "suspended"
        ? "employee.suspended"
        : "employee.activated",
    target_type: "company_member",
    target_id: target.id,
    before_data: { status: target.status },
    after_data: { status: nextStatus },
  });

  revalidatePath("/admin/employees");
  revalidatePath(`/admin/employees/${target.id}`);
  revalidatePath("/super-admin");
}
