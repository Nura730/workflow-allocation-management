import ExcelJS from "exceljs";
import type { ParsedSpreadsheet } from "./parser";

function extractCellString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    // Format YYYY-MM-DD (or include HH:mm if non-midnight UTC)
    const iso = value.toISOString();
    return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso.slice(0, 16).replace("T", " ");
  }
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") {
      return value.text.trim();
    }
    if ("result" in value && value.result !== undefined && value.result !== null) {
      if (value.result instanceof Date) {
        return value.result.toISOString().slice(0, 10);
      }
      return String(value.result).trim();
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join("").trim();
    }
  }
  return String(value).trim();
}

export async function parseExcelBuffer(
  data: ArrayBuffer | Uint8Array
): Promise<ParsedSpreadsheet> {
  const workbook = new ExcelJS.Workbook();
  const nodeBuffer =
    data instanceof Uint8Array
      ? Buffer.from(data)
      : Buffer.from(new Uint8Array(data));

  await workbook.xlsx.load(nodeBuffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    return { headers: [], rows: [] };
  }

  const matrix: string[][] = [];
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const values: string[] = [];
    const maxCol = Math.max(row.cellCount, worksheet.columnCount);
    for (let col = 1; col <= maxCol; col += 1) {
      values.push(extractCellString(row.getCell(col).value));
    }
    if (values.some((v) => v.length > 0)) {
      matrix.push(values);
    }
  });

  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers: string[] = [];
  const seen = new Map<string, number>();
  matrix[0].forEach((rawHeader, idx) => {
    const base = rawHeader.trim() || `Column ${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    headers.push(count === 0 ? base : `${base} (${count + 1})`);
  });

  const rows = matrix.slice(1).map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = (cells[idx] ?? "").trim();
    });
    return record;
  });

  return { headers, rows };
}

export async function buildSampleExcelBuffer(params: {
  employees: { employeeCode: string; fullName: string; role: string }[];
  projects: { name: string; clientName: string | null }[];
  clients: { name: string }[];
}): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "WorkFlow";
  workbook.created = new Date();

  const tasksSheet = workbook.addWorksheet("Tasks");
  tasksSheet.columns = [
    { header: "Task Title", key: "title", width: 32 },
    { header: "Description", key: "description", width: 40 },
    { header: "Employee ID", key: "employeeCode", width: 16 },
    { header: "Project", key: "project", width: 24 },
    { header: "Client", key: "client", width: 22 },
    { header: "Priority", key: "priority", width: 14 },
    { header: "Start Date", key: "startDate", width: 16 },
    { header: "Deadline", key: "deadline", width: 16 },
    { header: "Custom Fields", key: "customFields", width: 28 },
  ];

  tasksSheet.getRow(1).font = { bold: true };

  const sampleEmp1 = params.employees[0]?.employeeCode ?? "EMP-0001";
  const sampleEmp2 = params.employees[1]?.employeeCode ?? sampleEmp1;
  const sampleProject = params.projects[0]?.name ?? "";
  const sampleClient = params.projects[0]?.clientName ?? params.clients[0]?.name ?? "";

  const startStr = new Date().toISOString().slice(0, 10);
  const deadline1 = new Date(Date.now() + 3 * 86400 * 1000).toISOString().slice(0, 10);
  const deadline2 = new Date(Date.now() + 5 * 86400 * 1000).toISOString().slice(0, 10);

  tasksSheet.addRow({
    title: "Weekly Operations Audit Checklist",
    description: "Compile audit items and share Drive link.",
    employeeCode: sampleEmp1,
    project: sampleProject,
    client: sampleClient,
    priority: "high",
    startDate: startStr,
    deadline: deadline1,
    customFields: "Region: South; Format: Google Sheet",
  });

  tasksSheet.addRow({
    title: "Monthly Client Deliverable Verification",
    description: "Review metrics and upload signed summary.",
    employeeCode: sampleEmp2,
    project: sampleProject,
    client: sampleClient,
    priority: "medium",
    startDate: startStr,
    deadline: deadline2,
    customFields: "Region: North",
  });

  const refSheet = workbook.addWorksheet("Reference Data");
  refSheet.columns = [
    { header: "Active Employee ID", key: "empCode", width: 20 },
    { header: "Employee Name", key: "empName", width: 26 },
    { header: "Role", key: "empRole", width: 16 },
    { header: "Project Name", key: "projName", width: 28 },
    { header: "Project Client", key: "projClient", width: 24 },
    { header: "Allowed Priorities", key: "priorities", width: 20 },
  ];
  refSheet.getRow(1).font = { bold: true };

  const priorities = ["low", "medium", "high", "urgent"];
  const maxRows = Math.max(
    params.employees.length,
    params.projects.length,
    priorities.length,
    1
  );

  for (let i = 0; i < maxRows; i += 1) {
    refSheet.addRow({
      empCode: params.employees[i]?.employeeCode ?? "",
      empName: params.employees[i]?.fullName ?? "",
      empRole: params.employees[i]?.role ?? "",
      projName: params.projects[i]?.name ?? "",
      projClient: params.projects[i]?.clientName ?? "",
      priorities: priorities[i] ?? "",
    });
  }

  const out = await workbook.xlsx.writeBuffer();
  return new Uint8Array(out);
}
