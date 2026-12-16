import { describe, expect, it } from "vitest";
import { formatDateTime, getZonedDateKey } from "@/lib/format";
import { getDictionary } from "@/lib/i18n/dictionary";
import { isTaskOverdue } from "@/lib/permissions/roles";
import { bulkUpdateTasksSchema } from "@/lib/validations/tasks";

describe("Timezone-aware calendar & date helpers", () => {
  it("resolves local date keys in company timezone instead of UTC", () => {
    // 2026-12-15T20:00:00Z is Dec 16 01:30 AM in Asia/Kolkata (+05:30)
    const utcEvening = "2026-12-15T20:00:00.000Z";
    expect(getZonedDateKey(utcEvening, "UTC")).toBe("2026-12-15");
    expect(getZonedDateKey(utcEvening, "Asia/Kolkata")).toBe("2026-12-16");
    expect(getZonedDateKey(utcEvening, "America/New_York")).toBe("2026-12-15");
  });

  it("handles invalid date strings gracefully", () => {
    expect(getZonedDateKey("not-a-date", "Asia/Kolkata")).toBe("");
    expect(formatDateTime("not-a-date", "Asia/Kolkata")).toBe("—");
  });

  it("never flags approved or cancelled tasks as overdue", () => {
    const past = "2025-01-01T10:00:00.000Z";
    const now = new Date("2026-12-16T10:00:00.000Z");
    expect(isTaskOverdue(past, "assigned", now)).toBe(true);
    expect(isTaskOverdue(past, "in_progress", now)).toBe(true);
    expect(isTaskOverdue(past, "approved", now)).toBe(false);
    expect(isTaskOverdue(past, "cancelled", now)).toBe(false);
  });
});

describe("Bulk task update schema validation", () => {
  const validId = "11111111-1111-4111-8111-111111111111";

  it("accepts valid batch priority or status updates", () => {
    expect(
      bulkUpdateTasksSchema.safeParse({
        taskIds: [validId],
        priority: "urgent",
      }).success
    ).toBe(true);

    expect(
      bulkUpdateTasksSchema.safeParse({
        taskIds: [validId],
        status: "in_progress",
      }).success
    ).toBe(true);
  });

  it("rejects empty task lists or empty update patches", () => {
    expect(
      bulkUpdateTasksSchema.safeParse({
        taskIds: [],
        priority: "high",
      }).success
    ).toBe(false);

    expect(
      bulkUpdateTasksSchema.safeParse({
        taskIds: [validId],
      }).success
    ).toBe(false);
  });

  it("rejects non-UUID task identifiers", () => {
    expect(
      bulkUpdateTasksSchema.safeParse({
        taskIds: ["not-a-uuid"],
        priority: "high",
      }).success
    ).toBe(false);
  });
});

describe("Bilingual i18n dictionary integrity (EN / TA)", () => {
  it("provides distinct Tamil labels for announcements and notifications", () => {
    const en = getDictionary("en");
    const ta = getDictionary("ta");

    expect(ta.nav.announcements).not.toBe(ta.nav.notifications);
    expect(Object.keys(ta.nav).sort()).toEqual(Object.keys(en.nav).sort());
    expect(Object.keys(ta.navGroups).sort()).toEqual(
      Object.keys(en.navGroups).sort()
    );
  });
});
