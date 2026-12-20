import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/session";
import { MANAGEMENT_ROLES } from "@/lib/permissions/roles";
import { parseCsvText, type ParsedSpreadsheet } from "@/lib/bulk-import/parser";
import { parseExcelBuffer } from "@/lib/bulk-import/excel-server";
import {
  EMPLOYEE_IMPORT_TEMPLATE_CSV,
  validateEmployeeImportRows,
} from "@/lib/bulk-import/employees";
import { checkCompanyQuota } from "@/features/billing/service";

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_ROWS = 500;

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.member || !ctx.company || !ctx.role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.member.status !== "active" || !MANAGEMENT_ROLES.includes(ctx.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return new NextResponse(EMPLOYEE_IMPORT_TEMPLATE_CSV, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="workflow-employee-import-template.csv"',
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.member || !ctx.company || !ctx.role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.member.status !== "active" || !MANAGEMENT_ROLES.includes(ctx.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  const mode = String(formData.get("mode") ?? "preview");

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Upload a CSV or Excel (.xlsx) file." },
      { status: 400 }
    );
  }

  if (file.size === 0 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: "File must be between 1 byte and 4 MB." },
      { status: 400 }
    );
  }

  const lowerName = file.name.toLowerCase();
  let spreadsheet: ParsedSpreadsheet;

  try {
    if (lowerName.endsWith(".csv")) {
      const text = await file.text();
      spreadsheet = parseCsvText(text);
    } else if (lowerName.endsWith(".xlsx")) {
      const buffer = await file.arrayBuffer();
      spreadsheet = await parseExcelBuffer(buffer);
    } else {
      return NextResponse.json(
        { error: "Only .csv and .xlsx files are supported." },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Could not parse the uploaded spreadsheet." },
      { status: 400 }
    );
  }

  if (spreadsheet.rows.length === 0) {
    return NextResponse.json(
      { error: "Spreadsheet contains no data rows." },
      { status: 400 }
    );
  }

  if (spreadsheet.rows.length > MAX_ROWS) {
    return NextResponse.json(
      { error: `Maximum ${MAX_ROWS} employees allowed per import batch.` },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const [{ data: existingMembers }, { data: departments }] = await Promise.all([
    supabase
      .from("company_members")
      .select("email")
      .eq("company_id", ctx.company.id),
    supabase
      .from("departments")
      .select("id, name")
      .eq("company_id", ctx.company.id),
  ]);

  const existingEmails = new Set(
    (existingMembers ?? []).map((m) => String(m.email).toLowerCase())
  );
  const departmentNameToId = new Map(
    (departments ?? []).map((d) => [String(d.name).trim().toLowerCase(), d.id])
  );

  const validation = validateEmployeeImportRows({
    spreadsheet,
    actorRole: ctx.role,
    existingEmails,
    departmentNameToId,
  });

  if (mode === "preview") {
    return NextResponse.json({
      rows: validation.rows,
      validCount: validation.validCount,
      invalidCount: validation.invalidCount,
    });
  }

  const validRows = validation.rows.filter((r) => r.valid);
  if (validRows.length === 0) {
    return NextResponse.json(
      { error: "No valid employee rows found to import." },
      { status: 400 }
    );
  }

  const quota = await checkCompanyQuota(
    supabase,
    ctx.company.id,
    "members",
    validRows.length
  );
  if (!quota.allowed) {
    return NextResponse.json(
      { error: quota.reason ?? "Organization seat limit exceeded." },
      { status: 403 }
    );
  }

  let importedCount = 0;
  const importErrors: string[] = [];

  for (const row of validRows) {
    const { data: employeeCode, error: codeErr } = await supabase.rpc(
      "generate_next_employee_code",
      { p_company_id: ctx.company.id }
    );

    if (codeErr || !employeeCode) {
      importErrors.push(
        `Row ${row.rowNumber} (${row.email}): could not generate Employee ID.`
      );
      continue;
    }

    const { error: insertErr } = await supabase.from("company_members").insert({
      company_id: ctx.company.id,
      user_id: null,
      email: row.email,
      full_name: row.fullName,
      role: row.role,
      employee_code: employeeCode,
      department_id: row.departmentId,
      designation: row.designation || null,
      phone: row.phone || null,
      joining_date: row.joiningDate,
      status: "invited",
      internal_remarks: "Imported via CSV/XLSX bulk employee import",
      created_by: ctx.userId,
    });

    if (insertErr) {
      importErrors.push(`Row ${row.rowNumber} (${row.email}): ${insertErr.message}`);
    } else {
      importedCount += 1;
    }
  }

  if (importedCount > 0) {
    await supabase.from("audit_events").insert({
      company_id: ctx.company.id,
      actor_id: ctx.userId,
      action: "employees.bulk_imported",
      target_type: "company_member",
      target_id: ctx.company.id,
      after_data: {
        imported_count: importedCount,
        invalid_count: validation.invalidCount,
      },
    });
  }

  return NextResponse.json({
    importedCount,
    invalidCount: validation.invalidCount,
    errors: importErrors,
  });
}
