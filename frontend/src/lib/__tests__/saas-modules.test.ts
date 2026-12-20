import { describe, expect, it } from "vitest";
import {
  MANAGEMENT_ROLES,
  canAccessRoutePrefix,
  canManageMemberRole,
  getAssignableRoles,
  getDefaultDashboardPath,
  isAdminRole,
  isGovernanceAdmin,
  isOrganizationOwner,
} from "@/lib/permissions/roles";
import { getPaymentProviderStatus } from "@/lib/billing/stripe-adapter";
import { selectActiveMembership } from "@/lib/auth/membership-selector";
import {
  DEFAULT_SUBSCRIPTION_PLANS,
  evaluateResourceQuota,
} from "@/lib/billing/plans";
import { validateEmployeeImportRows } from "@/lib/bulk-import/employees";
import { detectCalendarConflicts } from "@/components/shared/calendar-view";
import { buildReportCsv } from "@/lib/reports/csv-export";
import type { Company, CompanyMember } from "@/types/database";
import type { ComputedReportData } from "@/lib/reports/analytics";

function makeCompany(id: string, name: string): Company {
  return {
    id,
    name,
    slug: name.toLowerCase(),
    employee_code_prefix: "EMP",
    next_employee_seq: 2,
    default_language: "en",
    timezone: "UTC",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  };
}

function makeMember(
  id: string,
  companyId: string,
  role: CompanyMember["role"],
  status: CompanyMember["status"] = "active"
) {
  return {
    id,
    company_id: companyId,
    user_id: "user-1",
    email: "user@acme.com",
    full_name: "Test User",
    role,
    employee_code: "EMP-0001",
    department_id: null,
    designation: null,
    phone: null,
    joining_date: null,
    status,
    internal_remarks: null,
    created_by: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    company: makeCompany(companyId, `Org ${companyId}`),
  };
}

describe("6-tier SaaS RBAC & route permissions", () => {
  it("enforces role hierarchy and assignable roles strictly", () => {
    expect(canManageMemberRole("super_admin", "owner")).toBe(true);
    expect(canManageMemberRole("owner", "super_admin")).toBe(false);
    expect(canManageMemberRole("owner", "admin")).toBe(true);
    expect(canManageMemberRole("admin", "manager")).toBe(true);
    expect(canManageMemberRole("admin", "owner")).toBe(false);
    expect(canManageMemberRole("manager", "team_lead")).toBe(true);
    expect(canManageMemberRole("manager", "admin")).toBe(false);
    expect(canManageMemberRole("team_lead", "worker")).toBe(false);
    expect(canManageMemberRole("worker", "worker")).toBe(false);

    expect(getAssignableRoles("manager")).toEqual(["team_lead", "worker"]);
    expect(getAssignableRoles("team_lead")).toEqual([]);
    expect(MANAGEMENT_ROLES).toEqual(["super_admin", "owner", "admin", "manager"]);
    expect(MANAGEMENT_ROLES.includes("team_lead")).toBe(false);
    expect(isAdminRole("team_lead")).toBe(true);
    expect(isGovernanceAdmin("team_lead")).toBe(false);
    expect(isOrganizationOwner("owner")).toBe(true);
  });

  it("reports Stripe unconfigured cleanly when secret env keys are absent", () => {
    const status = getPaymentProviderStatus();
    expect(status.provider).toBe("stripe");
    expect(status.configured).toBe(false);
    expect(status.missingVariables).toContain("STRIPE_SECRET_KEY");
  });

  it("gates billing and platform admin routes correctly", () => {
    expect(canAccessRoutePrefix("owner", "/admin/billing")).toBe(true);
    expect(canAccessRoutePrefix("manager", "/admin/billing")).toBe(false);
    expect(canAccessRoutePrefix("team_lead", "/admin/tasks")).toBe(true);
    expect(canAccessRoutePrefix("owner", "/super-admin/platform")).toBe(false);
    expect(canAccessRoutePrefix("super_admin", "/super-admin/platform")).toBe(
      true
    );
    expect(getDefaultDashboardPath("owner")).toBe("/admin");
    expect(getDefaultDashboardPath("manager")).toBe("/admin");
    expect(getDefaultDashboardPath("team_lead")).toBe("/admin");
    expect(getDefaultDashboardPath("worker")).toBe("/worker");
  });
});

describe("Multi-organization active membership selection", () => {
  it("selects requested org when authorized and ignores cross-tenant UUID spoofing", () => {
    const m1 = makeMember("m1", "comp-1", "owner", "active");
    const m2 = makeMember("m2", "comp-2", "manager", "active");
    const m3Suspended = makeMember("m3", "comp-3", "worker", "suspended");

    expect(selectActiveMembership([m1, m2, m3Suspended], "comp-2")?.id).toBe(
      "m2"
    );
    // Attempted cookie tampering to unauthorized company falls back safely
    expect(
      selectActiveMembership([m1, m2, m3Suspended], "unauthorized-company-id")
        ?.id
    ).toBe("m1");
    // Suspended org cannot be explicitly activated
    expect(selectActiveMembership([m1, m2, m3Suspended], "comp-3")?.id).toBe(
      "m1"
    );
  });
});

describe("Subscription plan quotas & trial evaluation", () => {
  const trialPlan = DEFAULT_SUBSCRIPTION_PLANS[0];

  it("allows creation within active limits and rejects exceeding quota", () => {
    const ok = evaluateResourceQuota({
      resource: "members",
      currentCount: 14,
      increment: 1,
      plan: trialPlan,
      subscription: {
        status: "trialing",
        trial_ends_at: "2026-12-31T00:00:00.000Z",
      },
      now: new Date("2026-06-01T00:00:00.000Z"),
    });
    expect(ok.allowed).toBe(true);

    const over = evaluateResourceQuota({
      resource: "members",
      currentCount: 15,
      increment: 1,
      plan: trialPlan,
      subscription: {
        status: "trialing",
        trial_ends_at: "2026-12-31T00:00:00.000Z",
      },
      now: new Date("2026-06-01T00:00:00.000Z"),
    });
    expect(over.allowed).toBe(false);
    expect(over.reason).toContain("Plan quota reached");
  });

  it("blocks creation when trial is expired or subscription is canceled", () => {
    const expired = evaluateResourceQuota({
      resource: "projects",
      currentCount: 1,
      plan: trialPlan,
      subscription: {
        status: "trialing",
        trial_ends_at: "2026-01-01T00:00:00.000Z",
      },
      now: new Date("2026-06-01T00:00:00.000Z"),
    });
    expect(expired.allowed).toBe(false);
    expect(expired.reason).toContain("Free Trial has ended");

    const canceled = evaluateResourceQuota({
      resource: "tasks",
      currentCount: 0,
      plan: trialPlan,
      subscription: {
        status: "canceled",
        trial_ends_at: null,
      },
    });
    expect(canceled.allowed).toBe(false);
  });
});

describe("Bulk employee import validation", () => {
  it("validates fields, duplicates, existing org emails, and role escalation", () => {
    const result = validateEmployeeImportRows({
      spreadsheet: {
        headers: [
          "Full Name",
          "Work Email",
          "Role",
          "Department",
          "Joining Date",
        ],
        rows: [
          {
            "Full Name": "Valid Worker",
            "Work Email": "new.worker@acme.com",
            Role: "worker",
            Department: "Ops",
            "Joining Date": "2026-02-01",
          },
          {
            "Full Name": "Valid Worker Dup",
            "Work Email": "new.worker@acme.com",
            Role: "worker",
            Department: "Ops",
            "Joining Date": "2026-02-01",
          },
          {
            "Full Name": "Existing Staff",
            "Work Email": "existing@acme.com",
            Role: "worker",
            Department: "",
            "Joining Date": "",
          },
          {
            "Full Name": "Escalation Attempt",
            "Work Email": "escalate@acme.com",
            Role: "owner",
            Department: "MissingDept",
            "Joining Date": "not-a-date",
          },
        ],
      },
      actorRole: "admin",
      existingEmails: new Set(["existing@acme.com"]),
      departmentNameToId: new Map([["ops", "dept-ops-1"]]),
    });

    expect(result.validCount).toBe(1);
    expect(result.invalidCount).toBe(3);
    expect(result.rows[0].departmentId).toBe("dept-ops-1");
    expect(result.rows[1].errors[0]).toContain("Duplicate email");
    expect(result.rows[2].errors[0]).toContain("already exists");
    expect(result.rows[3].errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe("Calendar deadline conflicts & CSV report generation", () => {
  it("detects when the same assignee has multiple non-closed deadlines on one day", () => {
    const conflicts = detectCalendarConflicts(
      [
        {
          id: "t1",
          title: "One",
          priority: "high",
          status: "assigned",
          deadline: "2026-07-10T10:00:00.000Z",
          assigneeLabel: "Anita (EMP-0002)",
        },
        {
          id: "t2",
          title: "Two",
          priority: "urgent",
          status: "in_progress",
          deadline: "2026-07-10T16:00:00.000Z",
          assigneeLabel: "Anita (EMP-0002)",
        },
        {
          id: "t3",
          title: "Closed",
          priority: "low",
          status: "approved",
          deadline: "2026-07-11T10:00:00.000Z",
          assigneeLabel: "Anita (EMP-0002)",
        },
      ],
      "UTC"
    );

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toEqual({
      dateKey: "2026-07-10",
      assigneeLabel: "Anita (EMP-0002)",
      count: 2,
    });
  });

  it("produces RFC-4180 escaped CSV exports", () => {
    const mockData = {
      companyName: "Acme, Inc.",
      generatedAtIso: "2026-07-01T00:00:00.000Z",
      timezone: "UTC",
      filters: {},
      summary: {
        totalTasks: 1,
        completedTasks: 1,
        pendingTasks: 0,
        inProgressTasks: 0,
        awaitingApprovalTasks: 0,
        overdueTasks: 0,
        cancelledTasks: 0,
        completionPercentage: 100,
        totalSubmissions: 1,
        rejectedSubmissions: 0,
        approvedSubmissions: 1,
        pendingReviewSubmissions: 0,
      },
      employeePerformance: [
        {
          userId: "u1",
          fullName: 'Doe, "Jane"',
          employeeCode: "EMP-0002",
          departmentName: "Ops",
          designation: "Analyst",
          totalTasks: 1,
          completedTasks: 1,
          pendingTasks: 0,
          inProgressTasks: 0,
          awaitingApprovalTasks: 0,
          overdueTasks: 0,
          rejectedSubmissions: 0,
          completionRate: 100,
        },
      ],
      projectProgress: [],
      taskRows: [],
      completedTaskRows: [],
      overdueTaskRows: [],
      submissionRows: [],
      completionTrends: [],
    } satisfies ComputedReportData;

    const csv = buildReportCsv("employee_performance", mockData);
    expect(csv).toContain("Employee ID,Name,Department");
    expect(csv).toContain('"Doe, ""Jane"""');
  });
});
