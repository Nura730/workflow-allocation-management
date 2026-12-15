import { describe, expect, it } from "vitest";
import {
  computeInitialNextRunUtc,
  findNextOccurrenceYmd,
  getZonedParts,
  previewUpcomingOccurrences,
  zonedWallTimeToUtc,
} from "@/lib/recurring/engine";
import {
  recurringScheduleSchema,
  taskTemplateSchema,
} from "@/lib/validations/templates-and-recurring";
import {
  createTaskFromTemplate,
  saveTaskTemplate,
  type TemplateSupabaseLike,
} from "@/features/templates/service";
import {
  changeScheduleStatus,
  runDueRecurringSchedules,
  saveRecurringSchedule,
  type RecurringSupabaseLike,
} from "@/features/recurring/service";
import type { RecurringTaskSchedule } from "@/types/database";

const COMPANY_A = "11111111-1111-4111-8111-111111111111";
const COMPANY_B = "22222222-2222-4222-8222-222222222222";
const ADMIN_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const WORKER_A = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const WORKER_B = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PROJ_A = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PROJ_B = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const TPL_A = "12121212-1212-4121-8121-121212121212";
const TPL_ARCHIVED = "13131313-1313-4131-8131-131313131313";
const TPL_B = "14141414-1414-4141-8141-141414141414";

type Row = Record<string, unknown>;

function createFakeDb() {
  const templates: Row[] = [
    {
      id: TPL_A,
      company_id: COMPANY_A,
      name: "Daily Ops Check",
      title: "Daily Operations Checklist",
      description: "Verify daily metrics",
      default_priority: "high",
      deadline_offset_hours: 24,
      default_project_id: PROJ_A,
      default_client_id: null,
      custom_fields: { Sheet: "Daily" },
      status: "active",
    },
    {
      id: TPL_ARCHIVED,
      company_id: COMPANY_A,
      name: "Old Template",
      title: "Old Task",
      status: "archived",
      custom_fields: {},
    },
    {
      id: TPL_B,
      company_id: COMPANY_B,
      name: "Company B Template",
      title: "Secret Task",
      status: "active",
      custom_fields: {},
    },
  ];

  const schedules: RecurringTaskSchedule[] = [];
  const tasks: Row[] = [];
  const logs: Row[] = [];
  const activities: Row[] = [];
  const notifications: Row[] = [];
  const audits: Row[] = [];

  const members: Row[] = [
    {
      company_id: COMPANY_A,
      user_id: WORKER_A,
      full_name: "Priya Worker",
      status: "active",
    },
    {
      company_id: COMPANY_B,
      user_id: WORKER_B,
      full_name: "Other Company Worker",
      status: "active",
    },
  ];

  const projects: Row[] = [
    { id: PROJ_A, company_id: COMPANY_A, status: "active" },
    { id: PROJ_B, company_id: COMPANY_B, status: "active" },
  ];

  function getCollection(table: string): Row[] {
    switch (table) {
      case "task_templates":
        return templates;
      case "recurring_task_schedules":
        return schedules as unknown as Row[];
      case "tasks":
        return tasks;
      case "recurring_task_generation_logs":
        return logs;
      case "company_members":
        return members;
      case "projects":
        return projects;
      case "clients":
        return [];
      case "task_activity":
        return activities;
      case "notifications":
        return notifications;
      case "audit_events":
        return audits;
      default:
        return [];
    }
  }

  const supabase: TemplateSupabaseLike & RecurringSupabaseLike = {
    from(table: string) {
      const eqFilters: Record<string, unknown> = {};
      const lteFilters: Record<string, string> = {};
      let mode: "select" | "insert" | "update" = "select";
      let updatePatch: Row = {};
      let insertPayload: Row[] = [];

      function applyFilters(rows: Row[]): Row[] {
        return rows.filter((row) => {
          for (const [k, v] of Object.entries(eqFilters)) {
            if (row[k] !== v) return false;
          }
          for (const [k, v] of Object.entries(lteFilters)) {
            const cell = row[k];
            if (typeof cell !== "string" || cell > v) return false;
          }
          return true;
        });
      }

      const builder: Record<string, unknown> = {
        select() {
          return builder;
        },
        eq(col: string, val: unknown) {
          eqFilters[col] = val;
          return builder;
        },
        lte(col: string, val: string) {
          lteFilters[col] = val;
          return builder;
        },
        order() {
          return builder;
        },
        limit() {
          return builder;
        },
        insert(payload: Row | Row[]) {
          mode = "insert";
          insertPayload = Array.isArray(payload) ? payload : [payload];
          return builder;
        },
        update(patch: Row) {
          mode = "update";
          updatePatch = patch;
          return builder;
        },
        async maybeSingle() {
          const matched = applyFilters(getCollection(table));
          return { data: matched[0] ?? null, error: null };
        },
        async single() {
          const collection = getCollection(table);
          if (mode === "insert") {
            const raw = insertPayload[0];
            if (
              table === "tasks" &&
              raw.recurring_schedule_id &&
              raw.occurrence_key &&
              tasks.some(
                (t) =>
                  t.recurring_schedule_id === raw.recurring_schedule_id &&
                  t.occurrence_key === raw.occurrence_key
              )
            ) {
              return {
                data: null,
                error: { code: "23505", message: "duplicate key value violates unique constraint" },
              };
            }
            const created: Row = {
              id: `${table}-${collection.length + 1}`,
              ...raw,
            };
            collection.push(created);
            return { data: created, error: null };
          }
          if (mode === "update") {
            const matched = applyFilters(collection);
            if (!matched[0]) return { data: null, error: { message: "Not found" } };
            Object.assign(matched[0], updatePatch);
            return { data: matched[0], error: null };
          }
          const matched = applyFilters(collection);
          return { data: matched[0] ?? null, error: null };
        },
        then(onfulfilled?: (val: { data: Row[]; error: null }) => unknown) {
          const collection = getCollection(table);
          if (mode === "insert") {
            const saved = insertPayload.map((r, idx) => ({
              id: `${table}-${collection.length + idx + 1}`,
              ...r,
            }));
            collection.push(...saved);
            return Promise.resolve(
              onfulfilled ? onfulfilled({ data: saved, error: null }) : { data: saved, error: null }
            );
          }
          const matched = applyFilters(collection);
          return Promise.resolve(
            onfulfilled ? onfulfilled({ data: matched, error: null }) : { data: matched, error: null }
          );
        },
      };

      return builder;
    },
  };

  return {
    supabase,
    templates,
    schedules,
    tasks,
    logs,
    activities,
    notifications,
    audits,
  };
}

describe("Task Templates validation & creation", () => {
  it("validates template schema constraints", () => {
    expect(
      taskTemplateSchema.safeParse({
        name: "A",
        title: "Valid Title",
        deadlineOffsetHours: 24,
      }).success
    ).toBe(false);

    expect(
      taskTemplateSchema.safeParse({
        name: "Weekly Report",
        title: "Prepare Weekly KPI Report",
        defaultPriority: "high",
        deadlineOffsetHours: 48,
      }).success
    ).toBe(true);
  });

  it("creates templates and allocates independent tasks from active templates", async () => {
    const db = createFakeDb();
    const adminActor = {
      userId: ADMIN_A,
      companyId: COMPANY_A,
      role: "admin" as const,
      status: "active" as const,
    };

    const saveRes = await saveTaskTemplate(db.supabase, adminActor, {
      name: "Client Onboarding",
      title: "Onboard New Client Folder",
      description: "Create Drive workspace",
      defaultPriority: "medium",
      deadlineOffsetHours: 72,
      defaultProjectId: PROJ_A,
      defaultClientId: null,
      customFields: { Stage: "Initial" },
    });

    expect(saveRes.ok).toBe(true);
    expect(db.templates).toHaveLength(4);

    const taskRes = await createTaskFromTemplate(db.supabase, adminActor, {
      templateId: TPL_A,
      assignedTo: WORKER_A,
      title: "Daily Operations Checklist",
      description: "Verify daily metrics",
      projectId: PROJ_A,
      priority: "high",
      deadlineIso: "2026-12-20T12:00:00Z",
    });

    expect(taskRes.ok).toBe(true);
    expect(db.tasks).toHaveLength(1);
    expect(db.tasks[0].template_id).toBe(TPL_A);
    expect(db.activities).toHaveLength(1);
    expect(db.notifications).toHaveLength(1);
    expect(db.audits.length).toBeGreaterThanOrEqual(2);
  });

  it("blocks archived templates, unauthorized workers, and cross-company references", async () => {
    const db = createFakeDb();

    // Archived template
    const archivedRes = await createTaskFromTemplate(
      db.supabase,
      { userId: ADMIN_A, companyId: COMPANY_A, role: "admin", status: "active" },
      {
        templateId: TPL_ARCHIVED,
        assignedTo: WORKER_A,
        title: "Try Archived",
        description: "",
        projectId: null,
        priority: "medium",
        deadlineIso: "2026-12-20T12:00:00Z",
      }
    );
    expect(archivedRes.ok).toBe(false);
    expect(archivedRes.error).toContain("Archived");

    // Unauthorized worker
    const workerRes = await saveTaskTemplate(
      db.supabase,
      { userId: WORKER_A, companyId: COMPANY_A, role: "worker", status: "active" },
      {
        name: "Illegal Template",
        title: "Illegal",
        description: "",
        defaultPriority: "low",
        deadlineOffsetHours: 24,
        defaultProjectId: null,
        defaultClientId: null,
        customFields: {},
      }
    );
    expect(workerRes.ok).toBe(false);

    // Cross-company template & project isolation
    const crossRes = await createTaskFromTemplate(
      db.supabase,
      { userId: ADMIN_A, companyId: COMPANY_A, role: "admin", status: "active" },
      {
        templateId: TPL_B,
        assignedTo: WORKER_A,
        title: "Cross Tenant",
        description: "",
        projectId: PROJ_B,
        priority: "medium",
        deadlineIso: "2026-12-20T12:00:00Z",
      }
    );
    expect(crossRes.ok).toBe(false);
    expect(db.tasks).toHaveLength(0);
  });
});

describe("Recurrence pattern engine & timezone/DST handling", () => {
  it("computes daily recurrence correctly", () => {
    const upcoming = previewUpcomingOccurrences(
      {
        recurrenceType: "daily",
        intervalValue: 2,
        weekdays: [],
        monthlyDay: null,
        timezone: "Asia/Kolkata",
        runTimeHhmm: "09:00",
        startDate: "2026-12-16",
        endDate: null,
        maxOccurrences: 4,
        generatedCount: 0,
        deadlineOffsetHours: 24,
        status: "active",
      },
      4,
      new Date("2026-12-15T10:00:00Z")
    );

    expect(upcoming.map((u) => u.occurrenceKey)).toEqual([
      "2026-12-16",
      "2026-12-18",
      "2026-12-20",
      "2026-12-22",
    ]);
  });

  it("computes weekly recurrence with selected weekdays", () => {
    // 2026-12-14 is Monday (1). Mon (1) & Thu (4)
    const upcoming = previewUpcomingOccurrences(
      {
        recurrenceType: "weekly",
        intervalValue: 1,
        weekdays: [1, 4],
        monthlyDay: null,
        timezone: "Asia/Kolkata",
        runTimeHhmm: "09:00",
        startDate: "2026-12-14",
        endDate: null,
        maxOccurrences: null,
        generatedCount: 0,
        deadlineOffsetHours: 48,
        status: "active",
      },
      4,
      new Date("2026-12-14T00:00:00Z")
    );

    expect(upcoming.map((u) => u.occurrenceKey)).toEqual([
      "2026-12-14",
      "2026-12-17",
      "2026-12-21",
      "2026-12-24",
    ]);
  });

  it("computes monthly recurrence and clamps day 31 in shorter months", () => {
    const jan31 = findNextOccurrenceYmd(
      {
        recurrenceType: "monthly",
        intervalValue: 1,
        weekdays: [],
        monthlyDay: 31,
        timezone: "UTC",
        runTimeHhmm: "09:00",
        startDate: "2026-01-31",
        endDate: null,
        maxOccurrences: null,
        generatedCount: 0,
        deadlineOffsetHours: 24,
        status: "active",
      },
      { afterOccurrenceKey: "2026-01-31" }
    );
    expect(jan31).toBe("2026-02-28");

    const mar31 = findNextOccurrenceYmd(
      {
        recurrenceType: "monthly",
        intervalValue: 1,
        weekdays: [],
        monthlyDay: 31,
        timezone: "UTC",
        runTimeHhmm: "09:00",
        startDate: "2026-01-31",
        endDate: null,
        maxOccurrences: null,
        generatedCount: 1,
        deadlineOffsetHours: 24,
        status: "active",
      },
      { afterOccurrenceKey: "2026-02-28" }
    );
    expect(mar31).toBe("2026-03-31");
  });

  it("preserves wall-clock run time across America/New_York DST transitions", () => {
    // Before spring-forward (2026-03-07 is EST UTC-5) -> 09:00 EST = 14:00 UTC
    const beforeDst = zonedWallTimeToUtc("2026-03-07", "09:00", "America/New_York");
    expect(getZonedParts(beforeDst, "America/New_York").hhmm).toBe("09:00");
    expect(beforeDst.toISOString()).toBe("2026-03-07T14:00:00.000Z");

    // After spring-forward (2026-03-09 is EDT UTC-4) -> 09:00 EDT = 13:00 UTC
    const afterDst = zonedWallTimeToUtc("2026-03-09", "09:00", "America/New_York");
    expect(getZonedParts(afterDst, "America/New_York").hhmm).toBe("09:00");
    expect(afterDst.toISOString()).toBe("2026-03-09T13:00:00.000Z");
  });

  it("validates recurringScheduleSchema rules", () => {
    expect(
      recurringScheduleSchema.safeParse({
        title: "Weekly Sync",
        assignedTo: WORKER_A,
        recurrenceType: "weekly",
        weekdays: [],
        timezone: "Asia/Kolkata",
        runTimeHhmm: "09:00",
        startDate: "2026-12-16",
      }).success
    ).toBe(false);

    expect(
      recurringScheduleSchema.safeParse({
        title: "Daily Backup Check",
        assignedTo: WORKER_A,
        recurrenceType: "daily",
        intervalValue: 1,
        timezone: "Invalid/Zone",
        runTimeHhmm: "09:00",
        startDate: "2026-12-16",
      }).success
    ).toBe(false);
  });
});

describe("Recurring schedule lifecycle, duplicate prevention & security", () => {
  it("supports pause, resume, cancellation, and blocks worker modifications", async () => {
    const db = createFakeDb();
    const adminActor = {
      userId: ADMIN_A,
      companyId: COMPANY_A,
      role: "admin" as const,
      status: "active" as const,
    };

    const created = await saveRecurringSchedule(
      db.supabase,
      adminActor,
      {
        templateId: TPL_A,
        title: "Daily Checklist",
        description: "Check systems",
        assignedTo: WORKER_A,
        projectId: PROJ_A,
        priority: "high",
        customFields: {},
        recurrenceType: "daily",
        intervalValue: 1,
        weekdays: [],
        monthlyDay: null,
        timezone: "Asia/Kolkata",
        runTimeHhmm: "09:00",
        startDate: "2026-12-15",
        endDate: null,
        maxOccurrences: 5,
        deadlineOffsetHours: 24,
      },
      new Date("2026-12-15T00:00:00Z")
    );

    expect(created.ok).toBe(true);
    const scheduleId = created.scheduleId!;

    // Worker cannot pause
    const workerAttempt = await changeScheduleStatus(
      db.supabase,
      { userId: WORKER_A, companyId: COMPANY_A, role: "worker", status: "active" },
      scheduleId,
      "paused"
    );
    expect(workerAttempt.ok).toBe(false);

    // Pause clears next_run_at and prevents generation
    const paused = await changeScheduleStatus(
      db.supabase,
      adminActor,
      scheduleId,
      "paused"
    );
    expect(paused.ok).toBe(true);
    expect(db.schedules[0].status).toBe("paused");
    expect(db.schedules[0].next_run_at).toBeNull();

    const pausedRun = await runDueRecurringSchedules(db.supabase, {
      companyId: COMPANY_A,
      triggeredBy: "cron",
      nowUtc: new Date("2026-12-15T10:00:00Z"),
    });
    expect(pausedRun.generated).toBe(0);

    // Resume recomputes next_run_at and allows generation
    const resumed = await changeScheduleStatus(
      db.supabase,
      adminActor,
      scheduleId,
      "active",
      new Date("2026-12-15T01:00:00Z")
    );
    expect(resumed.ok).toBe(true);
    expect(db.schedules[0].status).toBe("active");
    expect(db.schedules[0].next_run_at).not.toBeNull();

    // Cancel locks schedule permanently
    const cancelled = await changeScheduleStatus(
      db.supabase,
      adminActor,
      scheduleId,
      "cancelled"
    );
    expect(cancelled.ok).toBe(true);
    expect(db.schedules[0].status).toBe("cancelled");

    const editAfterCancel = await saveRecurringSchedule(db.supabase, adminActor, {
      scheduleId,
      templateId: null,
      title: "Should Fail",
      description: "",
      assignedTo: WORKER_A,
      projectId: PROJ_A,
      priority: "medium",
      customFields: {},
      recurrenceType: "daily",
      intervalValue: 1,
      weekdays: [],
      monthlyDay: null,
      timezone: "Asia/Kolkata",
      runTimeHhmm: "09:00",
      startDate: "2026-12-15",
      endDate: null,
      maxOccurrences: null,
      deadlineOffsetHours: 24,
    });
    expect(editAfterCancel.ok).toBe(false);
  });

  it("generates due tasks idempotently and prevents duplicate occurrence generation", async () => {
    const db = createFakeDb();
    const adminActor = {
      userId: ADMIN_A,
      companyId: COMPANY_A,
      role: "admin" as const,
      status: "active" as const,
    };

    const created = await saveRecurringSchedule(
      db.supabase,
      adminActor,
      {
        templateId: TPL_A,
        title: "Daily Sync Task",
        description: "Run check",
        assignedTo: WORKER_A,
        projectId: PROJ_A,
        priority: "medium",
        customFields: {},
        recurrenceType: "daily",
        intervalValue: 1,
        weekdays: [],
        monthlyDay: null,
        timezone: "UTC",
        runTimeHhmm: "09:00",
        startDate: "2026-12-15",
        endDate: null,
        maxOccurrences: 2,
        deadlineOffsetHours: 24,
      },
      new Date("2026-12-15T00:00:00Z")
    );
    expect(created.ok).toBe(true);

    // First run at 10:00 UTC generates 2026-12-15 and advances next_run_at to 2026-12-16
    const run1 = await runDueRecurringSchedules(db.supabase, {
      companyId: COMPANY_A,
      triggeredBy: "cron",
      nowUtc: new Date("2026-12-15T10:00:00Z"),
    });
    expect(run1.generated).toBe(1);
    expect(db.tasks).toHaveLength(1);
    expect(db.tasks[0].occurrence_key).toBe("2026-12-15");
    expect(db.schedules[0].generated_count).toBe(1);

    // Rewinding next_run_at manually to simulate a race/retry on the same occurrence
    db.schedules[0].next_run_at = "2026-12-15T09:00:00.000Z";
    const dupRun = await runDueRecurringSchedules(db.supabase, {
      companyId: COMPANY_A,
      triggeredBy: "cron",
      nowUtc: new Date("2026-12-15T10:05:00Z"),
    });
    expect(dupRun.generated).toBe(0);
    expect(dupRun.skippedDuplicate).toBe(1);
    expect(db.tasks).toHaveLength(1);

    // Second occurrence at 2026-12-16 completes maxOccurrences=2
    const run2 = await runDueRecurringSchedules(db.supabase, {
      companyId: COMPANY_A,
      triggeredBy: "cron",
      nowUtc: new Date("2026-12-16T10:00:00Z"),
    });
    expect(run2.generated).toBe(1);
    expect(db.tasks).toHaveLength(2);
    expect(db.schedules[0].status).toBe("completed");
    expect(db.schedules[0].next_run_at).toBeNull();
  });

  it("blocks cross-company schedule creation", async () => {
    const db = createFakeDb();
    const res = await saveRecurringSchedule(
      db.supabase,
      { userId: ADMIN_A, companyId: COMPANY_A, role: "admin", status: "active" },
      {
        templateId: null,
        title: "Cross-company leak",
        description: "",
        assignedTo: WORKER_B, // belongs to Company B
        projectId: PROJ_A,
        priority: "medium",
        customFields: {},
        recurrenceType: "daily",
        intervalValue: 1,
        weekdays: [],
        monthlyDay: null,
        timezone: "UTC",
        runTimeHhmm: "09:00",
        startDate: "2026-12-15",
        endDate: null,
        maxOccurrences: null,
        deadlineOffsetHours: 24,
      }
    );

    expect(res.ok).toBe(false);
    expect(db.schedules).toHaveLength(0);
    expect(computeInitialNextRunUtc({
      recurrenceType: "daily",
      intervalValue: 1,
      weekdays: [],
      monthlyDay: null,
      timezone: "UTC",
      runTimeHhmm: "09:00",
      startDate: "2026-12-15",
      endDate: null,
      maxOccurrences: null,
      generatedCount: 0,
      deadlineOffsetHours: 24,
      status: "paused",
    })).toBeNull();
  });
});
