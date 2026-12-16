import { describe, expect, it } from "vitest";
import {
  canAccessRoutePrefix,
  canManageMemberRole,
  canWorkerTransitionTask,
  getDefaultDashboardPath,
  isTaskOverdue,
  resolveSessionRedirect,
} from "@/lib/permissions/roles";
import {
  isValidGoogleDriveUrl,
  reviewSubmissionSchema,
  submitWorkSchema,
} from "@/lib/validations/tasks";
import { strongPasswordSchema } from "@/lib/validations/auth";
import { checkRateLimit } from "@/lib/rate-limit";

describe("Role & route authorization helpers", () => {
  it("restricts admin role management to workers only", () => {
    expect(canManageMemberRole("super_admin", "super_admin")).toBe(true);
    expect(canManageMemberRole("super_admin", "admin")).toBe(true);
    expect(canManageMemberRole("super_admin", "worker")).toBe(true);

    expect(canManageMemberRole("admin", "worker")).toBe(true);
    expect(canManageMemberRole("admin", "admin")).toBe(false);
    expect(canManageMemberRole("admin", "super_admin")).toBe(false);

    expect(canManageMemberRole("worker", "worker")).toBe(false);
  });

  it("enforces route prefix access boundaries", () => {
    expect(canAccessRoutePrefix("worker", "/worker/tasks")).toBe(true);
    expect(canAccessRoutePrefix("worker", "/admin")).toBe(false);
    expect(canAccessRoutePrefix("worker", "/super-admin")).toBe(false);

    expect(canAccessRoutePrefix("admin", "/admin/tasks")).toBe(true);
    expect(canAccessRoutePrefix("admin", "/super-admin")).toBe(false);

    expect(canAccessRoutePrefix("super_admin", "/super-admin/audit")).toBe(true);
    expect(canAccessRoutePrefix("super_admin", "/admin")).toBe(true);
  });

  it("resolves default dashboards per role", () => {
    expect(getDefaultDashboardPath("super_admin")).toBe("/super-admin");
    expect(getDefaultDashboardPath("admin")).toBe("/admin");
    expect(getDefaultDashboardPath("worker")).toBe("/worker");
  });

  it("allows Super Admin, Admin, and Worker access after email/password sign-in without any MFA redirect", () => {
    expect(
      resolveSessionRedirect({
        hasUser: true,
        hasMember: true,
        hasCompany: true,
        role: "super_admin",
        status: "active",
        currentPath: "/super-admin",
      })
    ).toBeNull();

    expect(
      resolveSessionRedirect({
        hasUser: true,
        hasMember: true,
        hasCompany: true,
        role: "admin",
        status: "active",
        currentPath: "/admin/tasks",
      })
    ).toBeNull();

    expect(
      resolveSessionRedirect({
        hasUser: true,
        hasMember: true,
        hasCompany: true,
        role: "worker",
        status: "active",
        currentPath: "/worker/tasks",
      })
    ).toBeNull();
  });

  it("blocks unauthenticated, suspended, invited, and unauthorized role transitions without MFA gates", () => {
    expect(
      resolveSessionRedirect({
        hasUser: false,
        hasMember: false,
        hasCompany: false,
        role: null,
        status: null,
        currentPath: "/admin",
      })
    ).toBe("/login");

    expect(
      resolveSessionRedirect({
        hasUser: true,
        hasMember: true,
        hasCompany: true,
        role: "admin",
        status: "suspended",
        currentPath: "/admin",
      })
    ).toBe("/suspended");

    expect(
      resolveSessionRedirect({
        hasUser: true,
        hasMember: true,
        hasCompany: true,
        role: "worker",
        status: "invited",
        currentPath: "/worker",
      })
    ).toBe("/onboarding");

    // Worker attempting to navigate to Admin or Super Admin routes is redirected
    expect(
      resolveSessionRedirect({
        hasUser: true,
        hasMember: true,
        hasCompany: true,
        role: "worker",
        status: "active",
        currentPath: "/admin/employees",
      })
    ).toBe("/worker");

    expect(
      resolveSessionRedirect({
        hasUser: true,
        hasMember: true,
        hasCompany: true,
        role: "admin",
        status: "active",
        currentPath: "/super-admin",
      })
    ).toBe("/admin");
  });
});

describe("Worker task transition state machine", () => {
  it("allows valid worker transitions only", () => {
    expect(canWorkerTransitionTask("assigned", "in_progress")).toBe(true);
    expect(canWorkerTransitionTask("assigned", "submitted")).toBe(true);
    expect(canWorkerTransitionTask("changes_requested", "in_progress")).toBe(true);
    expect(canWorkerTransitionTask("in_progress", "submitted")).toBe(true);

    expect(canWorkerTransitionTask("assigned", "approved")).toBe(false);
    expect(canWorkerTransitionTask("in_progress", "cancelled")).toBe(false);
    expect(canWorkerTransitionTask("approved", "in_progress")).toBe(false);
    expect(canWorkerTransitionTask("cancelled", "in_progress")).toBe(false);
  });

  it("flags overdue tasks only when not approved or cancelled", () => {
    const past = "2020-01-01T00:00:00Z";
    const future = "2099-01-01T00:00:00Z";
    const now = new Date("2026-12-15T12:00:00Z");

    expect(isTaskOverdue(past, "assigned", now)).toBe(true);
    expect(isTaskOverdue(past, "submitted", now)).toBe(true);
    expect(isTaskOverdue(past, "approved", now)).toBe(false);
    expect(isTaskOverdue(past, "cancelled", now)).toBe(false);
    expect(isTaskOverdue(future, "assigned", now)).toBe(false);
  });
});

describe("Google Drive submission & review validations", () => {
  it("accepts valid HTTPS Google Drive / Workspace URLs", () => {
    expect(
      isValidGoogleDriveUrl("https://drive.google.com/file/d/1AbC_xyz/view")
    ).toBe(true);
    expect(
      isValidGoogleDriveUrl("https://docs.google.com/document/d/12345/edit")
    ).toBe(true);
    expect(
      isValidGoogleDriveUrl("https://sheets.google.com/spreadsheets/d/abc/edit")
    ).toBe(true);
  });

  it("rejects non-HTTPS, spoofed hostnames, and arbitrary URLs", () => {
    expect(
      isValidGoogleDriveUrl("http://drive.google.com/file/d/1AbC_xyz/view")
    ).toBe(false);
    expect(
      isValidGoogleDriveUrl("https://drive.google.com.attacker.com/file/d/123")
    ).toBe(false);
    expect(isValidGoogleDriveUrl("https://evil.com/payload")).toBe(false);
    expect(isValidGoogleDriveUrl("javascript:alert(1)")).toBe(false);
    expect(isValidGoogleDriveUrl("https://drive.google.com/")).toBe(false);
  });

  it("validates submitWorkSchema and reviewSubmissionSchema", () => {
    const validSubmit = submitWorkSchema.safeParse({
      taskId: "00000000-0000-4000-8000-000000000001",
      driveUrl: "https://drive.google.com/drive/folders/abc123",
      comments: "Completed report",
    });
    expect(validSubmit.success).toBe(true);

    const rejectedWithoutFeedback = reviewSubmissionSchema.safeParse({
      submissionId: "00000000-0000-4000-8000-000000000001",
      decision: "rejected",
      feedback: "",
    });
    expect(rejectedWithoutFeedback.success).toBe(false);

    const approvedWithoutFeedback = reviewSubmissionSchema.safeParse({
      submissionId: "00000000-0000-4000-8000-000000000001",
      decision: "approved",
      feedback: "",
    });
    expect(approvedWithoutFeedback.success).toBe(true);
  });
});

describe("Password policy & rate limiter", () => {
  it("enforces strong password rules", () => {
    expect(strongPasswordSchema.safeParse("short1!").success).toBe(false);
    expect(strongPasswordSchema.safeParse("Password123!").success).toBe(false);
    expect(strongPasswordSchema.safeParse("nouppercase1!").success).toBe(false);
    expect(strongPasswordSchema.safeParse("WkF#92xL!qPz").success).toBe(true);
  });

  it("blocks requests exceeding the rate limit window", () => {
    const key = `test-bucket-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    const third = checkRateLimit(key, 2, 60_000);
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
  });
});
