import { describe, expect, it } from "vitest";
import {
  ALLOWED_SUPPORT_MIME_TYPES,
  MAX_SUPPORT_ATTACHMENT_BYTES,
  announcementSchema,
  sanitizeFileName,
  supportTicketCommentSchema,
  supportTicketSchema,
  supportTicketUpdateSchema,
} from "@/lib/validations/communication";

describe("Announcements validation", () => {
  it("validates announcement audience and scheduled publication rules", () => {
    expect(
      announcementSchema.safeParse({
        title: "System Maintenance",
        body: "Scheduled window on Sunday at 02:00 IST.",
        targetScope: "all",
        publishMode: "now",
      }).success
    ).toBe(true);

    // Department target without department IDs must fail
    expect(
      announcementSchema.safeParse({
        title: "Dept Notice",
        body: "Please review updated checklist.",
        targetScope: "departments",
        targetDepartmentIds: [],
        publishMode: "now",
      }).success
    ).toBe(false);

    // Scheduled mode without publishedAt must fail
    expect(
      announcementSchema.safeParse({
        title: "Scheduled Notice",
        body: "Upcoming policy update.",
        targetScope: "all",
        publishMode: "schedule",
        publishedAt: null,
      }).success
    ).toBe(false);
  });
});

describe("Support tickets & attachment security validation", () => {
  it("validates support ticket creation, updates, and comments", () => {
    expect(
      supportTicketSchema.safeParse({
        category: "submission_help",
        priority: "high",
        subject: "Cannot access folder",
        description: "Drive permission error when opening project folder.",
      }).success
    ).toBe(true);

    expect(
      supportTicketUpdateSchema.safeParse({
        ticketId: "11111111-1111-4111-8111-111111111111",
        status: "waiting_for_response",
        assignedTo: null,
        resolutionNotes: "Asked worker for screenshot.",
      }).success
    ).toBe(true);

    expect(
      supportTicketCommentSchema.safeParse({
        ticketId: "11111111-1111-4111-8111-111111111111",
        body: "",
      }).success
    ).toBe(false);
  });

  it("sanitizes filenames against path traversal and restricts MIME types & size", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("_.._etc_passwd");
    expect(sanitizeFileName("...hidden.png")).toBe("hidden.png");
    expect(sanitizeFileName("report (final) #1.pdf")).toBe("report_final_1.pdf");

    expect(ALLOWED_SUPPORT_MIME_TYPES.has("application/pdf")).toBe(true);
    expect(ALLOWED_SUPPORT_MIME_TYPES.has("image/png")).toBe(true);
    expect(ALLOWED_SUPPORT_MIME_TYPES.has("application/x-msdownload")).toBe(false);
    expect(ALLOWED_SUPPORT_MIME_TYPES.has("text/html")).toBe(false);
    expect(MAX_SUPPORT_ATTACHMENT_BYTES).toBe(5 * 1024 * 1024);
  });
});
