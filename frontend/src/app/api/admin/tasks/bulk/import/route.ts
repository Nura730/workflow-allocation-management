import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/session";
import { checkCompanyQuota } from "@/features/billing/service";
import { checkRateLimit } from "@/lib/rate-limit";
import { executeBulkTaskImport } from "@/features/tasks/bulk-import";

const bulkRowPayloadSchema = z.object({
  rowNumber: z.number().int().positive(),
  title: z.string(),
  description: z.string().default(""),
  employeeCode: z.string(),
  projectName: z.string().default(""),
  clientName: z.string().default(""),
  priority: z.string().default("medium"),
  startDate: z.string().default(""),
  deadline: z.string(),
  customFieldsRaw: z.string().optional(),
  customFields: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .optional(),
});

const bulkImportBodySchema = z.object({
  sourceType: z.enum(["csv", "xlsx", "manual_bulk"]),
  fileName: z.string().max(260).nullable().optional(),
  idempotencyKey: z.string().min(6).max(120),
  allowPartial: z.boolean().optional().default(false),
  rows: z.array(bulkRowPayloadSchema).min(1).max(2000),
});

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.member || !ctx.company || !ctx.role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rate = checkRateLimit(`bulk-import:${ctx.userId}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = bulkImportBodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid import payload." },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const quota = await checkCompanyQuota(
    supabase,
    ctx.company.id,
    "tasks",
    parsed.data.rows.length
  );
  if (!quota.allowed) {
    return NextResponse.json(
      { error: quota.reason ?? "Task quota reached for your active plan." },
      { status: 403 }
    );
  }

  const result = await executeBulkTaskImport(
    supabase,
    {
      userId: ctx.userId,
      companyId: ctx.company.id,
      role: ctx.role,
      status: ctx.member.status,
    },
    parsed.data
  );

  if (result.importedCount > 0) {
    revalidatePath("/admin");
    revalidatePath("/admin/tasks");
    revalidatePath("/admin/tasks/bulk");
    revalidatePath("/worker");
    revalidatePath("/worker/tasks");
  }

  return NextResponse.json(result, { status: result.statusCode });
}
