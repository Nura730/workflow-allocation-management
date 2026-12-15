"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import type { ActionState } from "@/features/auth/actions";

const updateCompanySchema = z.object({
  name: z.string().trim().min(2).max(120),
  employeeCodePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,10}$/, "Prefix must be 2-10 alphanumeric chars"),
  requireAdminMfa: z.boolean(),
  defaultLanguage: z.enum(["en", "ta"]),
  timezone: z.string().trim().min(2).max(64),
});

export async function updateCompanySettingsAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ctx = await requireRole(["super_admin"]);

  const parsed = updateCompanySchema.safeParse({
    name: formData.get("name"),
    employeeCodePrefix: formData.get("employeeCodePrefix"),
    requireAdminMfa: formData.get("requireAdminMfa") === "true",
    defaultLanguage: formData.get("defaultLanguage") || "en",
    timezone: formData.get("timezone") || "Asia/Kolkata",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid settings" };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("companies")
    .update({
      name: parsed.data.name,
      employee_code_prefix: parsed.data.employeeCodePrefix,
      require_admin_mfa: parsed.data.requireAdminMfa,
      default_language: parsed.data.defaultLanguage,
      timezone: parsed.data.timezone,
    })
    .eq("id", ctx.company.id);

  if (error) {
    return { error: error.message };
  }

  await supabase.from("audit_events").insert({
    company_id: ctx.company.id,
    actor_id: ctx.userId,
    action: "company.settings_updated",
    target_type: "company",
    target_id: ctx.company.id,
    after_data: parsed.data,
  });

  revalidatePath("/super-admin");
  revalidatePath("/super-admin/audit");
  return { success: "Company and security settings saved." };
}
