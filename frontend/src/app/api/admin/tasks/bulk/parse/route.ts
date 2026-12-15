import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/session";
import { isAdminRole } from "@/lib/permissions/roles";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  autoDetectColumnMapping,
  parseCsvText,
} from "@/lib/bulk-import/parser";
import { parseExcelBuffer } from "@/lib/bulk-import/excel-server";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 2000;

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.member || !ctx.company || !ctx.role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.member.status !== "active" || !isAdminRole(ctx.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rate = checkRateLimit(`bulk-parse:${ctx.userId}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many file parse requests. Please wait a moment." },
      { status: 429 }
    );
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Please attach a CSV or Excel (.xlsx) file." },
      { status: 400 }
    );
  }

  if (file.size === 0) {
    return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
  }

  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: "File exceeds the 5 MB limit." },
      { status: 400 }
    );
  }

  const lowerName = file.name.toLowerCase();
  const isCsv = lowerName.endsWith(".csv");
  const isXlsx = lowerName.endsWith(".xlsx");

  if (!isCsv && !isXlsx) {
    return NextResponse.json(
      { error: "Unsupported file format. Upload a .csv or .xlsx file." },
      { status: 400 }
    );
  }

  try {
    const parsed = isCsv
      ? parseCsvText(await file.text())
      : await parseExcelBuffer(await file.arrayBuffer());

    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      return NextResponse.json(
        { error: "No data rows found in the uploaded file." },
        { status: 400 }
      );
    }

    if (parsed.rows.length > MAX_ROWS) {
      return NextResponse.json(
        { error: `File contains ${parsed.rows.length} rows; max ${MAX_ROWS} rows per import.` },
        { status: 400 }
      );
    }

    const suggestedMapping = autoDetectColumnMapping(parsed.headers);

    return NextResponse.json({
      fileName: file.name,
      fileType: isCsv ? "csv" : "xlsx",
      headers: parsed.headers,
      rows: parsed.rows,
      suggestedMapping,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Failed to parse spreadsheet: ${err.message}`
            : "Failed to parse spreadsheet.",
      },
      { status: 400 }
    );
  }
}
