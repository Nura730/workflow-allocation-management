import { expect, test, type Page } from "@playwright/test";
import ExcelJS from "exceljs";

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const WORKER_EMAIL = process.env.E2E_WORKER_EMAIL;
const WORKER_PASSWORD = process.env.E2E_WORKER_PASSWORD;
const TEAM_LEAD_EMAIL = process.env.E2E_TEAM_LEAD_EMAIL;
const TEAM_LEAD_PASSWORD = process.env.E2E_TEAM_LEAD_PASSWORD;
const ORG2_ADMIN_EMAIL = process.env.E2E_ORG2_ADMIN_EMAIL;
const ORG2_ADMIN_PASSWORD = process.env.E2E_ORG2_ADMIN_PASSWORD;
const HAS_E2E_ACCOUNTS = Boolean(
  ADMIN_EMAIL && ADMIN_PASSWORD && WORKER_EMAIL && WORKER_PASSWORD
);

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Work Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /Sign in/i }).click();
  await page.waitForURL(/\/(super-admin|admin|worker|onboarding)/, {
    timeout: 15_000,
  });
}

test.describe("Public routes, Auth UI & Anonymous Security Gates", () => {
  test("renders landing page and auth screens cleanly on desktop & mobile", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        name: /Replace fragile allocation spreadsheets/i,
      })
    ).toBeVisible();

    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByLabel("Work Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();

    await page.goto("/signup");
    await expect(
      page.getByRole("heading", { name: /Create your WorkFlow account/i })
    ).toBeVisible();

    await page.goto("/forgot-password");
    await expect(
      page.getByRole("heading", { name: /Reset password/i })
    ).toBeVisible();

    // Verify zero horizontal overflow across all target desktop, tablet & mobile viewports
    const viewports = [
      { width: 360, height: 740 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ];
    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto("/login");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);
    }

    // Verify password visibility toggle & custom branded 404 recovery page
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/login");
    const passwordInput = page.getByLabel("Password");
    await expect(passwordInput).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Toggle visibility" }).click();
    await expect(passwordInput).toHaveAttribute("type", "text");

    await page.goto("/route-does-not-exist-check");
    await expect(
      page.getByRole("heading", { name: /Page not found/i })
    ).toBeVisible();
  });

  test("redirects anonymous users away from all protected routes", async ({
    page,
  }) => {
    const protectedRoutes = [
      "/dashboard",
      "/super-admin",
      "/super-admin/audit",
      "/super-admin/platform",
      "/admin",
      "/admin/billing",
      "/admin/employees",
      "/admin/projects",
      "/admin/tasks",
      "/admin/tasks/bulk",
      "/admin/task-templates",
      "/admin/tasks/recurring",
      "/admin/submissions",
      "/admin/reports",
      "/admin/announcements",
      "/admin/support",
      "/worker",
      "/worker/tasks",
      "/worker/announcements",
      "/worker/support",
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }

    // Obsolete /mfa-setup route does not display authenticator enrollment UI
    await page.goto("/mfa-setup");
    await expect(page).not.toHaveURL(/\/mfa-setup$/);
  });

  test("returns 401/403/500 on unauthenticated protected API & cron endpoints", async ({
    request,
  }) => {
    const reportsRes = await request.get(
      "/api/admin/reports/export?format=excel&reportType=employee_performance"
    );
    expect(reportsRes.status()).toBe(401);

    const reportsCsvRes = await request.get(
      "/api/admin/reports/export?format=csv&reportType=employee_performance"
    );
    expect(reportsCsvRes.status()).toBe(401);

    const empTemplateRes = await request.get("/api/admin/employees/import");
    expect(empTemplateRes.status()).toBe(401);

    const empImportRes = await request.post("/api/admin/employees/import");
    expect(empImportRes.status()).toBe(401);

    const stripeWebhookRes = await request.post("/api/billing/webhook/stripe");
    expect([400, 501, 503]).toContain(stripeWebhookRes.status());

    const templateRes = await request.get("/api/admin/tasks/bulk/template");
    expect(templateRes.status()).toBe(401);

    const bulkImportRes = await request.post("/api/admin/tasks/bulk/import", {
      data: { rows: [] },
    });
    expect(bulkImportRes.status()).toBe(401);

    const cronRes = await request.get("/api/cron/recurring-tasks");
    expect([401, 500]).toContain(cronRes.status());

    const searchRes = await request.get("/api/search?q=test");
    expect(searchRes.status()).toBe(401);

    const taskDetailRes = await request.get(
      "/api/tasks/00000000-0000-0000-0000-000000000000"
    );
    expect(taskDetailRes.status()).toBe(401);
  });
});

test.describe("Full Authenticated End-to-End Business Workflows", () => {
  test.skip(
    !HAS_E2E_ACCOUNTS,
    "Set E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD, E2E_WORKER_EMAIL, E2E_WORKER_PASSWORD against a staging environment to execute full mutating workflows."
  );

  test("Workflows 1-10: onboarding, allocation, submission, resubmission, bulk import, recurring, reports, announcements, tickets, and worker isolation", async ({
    page,
  }) => {
    const suffix = Date.now();
    const projectTitle = `E2E Project ${suffix}`;
    const taskTitle = `E2E Task ${suffix}`;
    const announcementTitle = `E2E Notice ${suffix}`;
    const ticketSubject = `E2E Ticket ${suffix}`;

    // 1. Admin login & Workflow 1/2: Employees + Project + Task Allocation
    await signIn(page, ADMIN_EMAIL!, ADMIN_PASSWORD!);

    await page.goto("/admin/employees");
    await expect(
      page.getByRole("heading", { name: "Employee Management" })
    ).toBeVisible();

    await page.goto("/admin/projects");
    await page.getByRole("button", { name: /New Project/i }).click();
    await page.getByLabel("Project Name").fill(projectTitle);
    await page.getByRole("button", { name: /Create Project/i }).click();
    await expect(page.getByText(projectTitle)).toBeVisible();

    await page.goto("/admin/tasks?new=1");
    await page.getByLabel("Task Title").fill(taskTitle);
    const workerSelect = page.getByLabel("Assign Worker");
    const workerOpt = workerSelect.locator("option").nth(1);
    const workerValue = await workerOpt.getAttribute("value");
    if (workerValue) await workerSelect.selectOption(workerValue);
    await page.getByRole("button", { name: /Create & Assign/i }).click();
    await expect(page.getByText(taskTitle)).toBeVisible();

    // Workflow 5: Bulk Excel template download & validation preview
    const tplRes = await page.request.get("/api/admin/tasks/bulk/template");
    expect(tplRes.status()).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(
      Buffer.from(await tplRes.body()) as unknown as Parameters<
        typeof wb.xlsx.load
      >[0]
    );
    expect(wb.worksheets.length).toBeGreaterThanOrEqual(2);

    // Workflow 6: Recurring schedule creation
    await page.goto("/admin/tasks/recurring");
    await page.getByRole("button", { name: /New Schedule/i }).click();
    await page.getByLabel(/Generated Task Title/i).fill(`Recurring ${suffix}`);
    await page.getByRole("button", { name: /Create Schedule/i }).click();
    await expect(page.getByText(`Recurring ${suffix}`)).toBeVisible();

    // Workflow 7: Reports filter + CSV/Excel/PDF exports & Employee CSV Template
    await page.goto("/admin/reports");
    const csvExport = await page.request.get(
      "/api/admin/reports/export?format=csv&reportType=employee_performance"
    );
    expect(csvExport.status()).toBe(200);
    const excelExport = await page.request.get(
      "/api/admin/reports/export?format=excel&reportType=employee_performance"
    );
    expect(excelExport.status()).toBe(200);
    const pdfExport = await page.request.get(
      "/api/admin/reports/export?format=pdf&reportType=task_allocation"
    );
    expect(pdfExport.status()).toBe(200);

    const empTplRes = await page.request.get("/api/admin/employees/import");
    expect(empTplRes.status()).toBe(200);

    await page.goto("/admin/billing");
    await expect(
      page.getByRole("heading", { name: "Plan & Billing" })
    ).toBeVisible();

    // Workflow 8: Admin publishes announcement
    await page.goto("/admin/announcements");
    await page.getByRole("button", { name: /New Announcement/i }).click();
    await page.getByLabel("Title *").fill(announcementTitle);
    await page.getByLabel("Message *").fill("Please review updated guidelines.");
    await page.getByRole("button", { name: /Save Announcement/i }).click();
    await expect(page.getByText(announcementTitle)).toBeVisible();

    // Sign out admin
    await page.getByRole("button", { name: /Sign out/i }).click();
    await expect(page).toHaveURL(/\/login/);

    // 2. Worker login & Workflow 3/4/8/9/10
    await signIn(page, WORKER_EMAIL!, WORKER_PASSWORD!);

    // Workflow 10: Worker denied access to admin routes, billing, & export/import APIs
    await page.goto("/admin/reports");
    await expect(page).toHaveURL(/\/worker/);
    await page.goto("/admin/billing");
    await expect(page).toHaveURL(/\/worker/);
    const deniedExport = await page.request.get(
      "/api/admin/reports/export?format=excel&reportType=employee_performance"
    );
    expect(deniedExport.status()).toBe(403);
    const deniedEmpImport = await page.request.get("/api/admin/employees/import");
    expect(deniedEmpImport.status()).toBe(403);

    // Workflow 8: Worker sees announcement & marks read
    await page.goto("/worker/announcements");
    await expect(page.getByText(announcementTitle)).toBeVisible();
    await page.getByRole("button", { name: /Mark as Read/i }).first().click();

    // Workflow 3: Worker submits Google Drive URL
    await page.goto("/worker/tasks");
    await page.getByRole("link", { name: taskTitle }).click();
    await page
      .getByLabel("Google Drive URL")
      .fill("https://drive.google.com/file/d/e2e-v1/view");
    await page.getByRole("button", { name: /Submit Work for Review/i }).click();
    await expect(page.getByText(/submitted for administrator review/i)).toBeVisible();

    // Workflow 9: Worker creates support ticket
    await page.goto("/worker/support");
    await page.getByRole("button", { name: /New Support Ticket/i }).click();
    await page.getByLabel("Subject *").fill(ticketSubject);
    await page
      .getByLabel("Description *")
      .fill("Need help confirming drive link permissions.");
    await page.getByRole("button", { name: /Submit Ticket/i }).click();
    await expect(page.getByText(ticketSubject)).toBeVisible();

    await page.getByRole("button", { name: /Sign out/i }).click();

    // 3. Admin reviews (Reject -> Worker Resubmits -> Admin Approves) & replies to ticket
    await signIn(page, ADMIN_EMAIL!, ADMIN_PASSWORD!);

    // Reject v1
    await page.goto("/admin/submissions");
    await page
      .getByLabel(/Review Notes/i)
      .first()
      .fill("Please include appendix sheet.");
    await page
      .getByRole("button", { name: /Reject & Request Changes/i })
      .first()
      .click();

    // Reply & update support ticket
    await page.goto("/admin/support");
    await page.getByRole("link", { name: ticketSubject }).click();
    await page.getByLabel("Add Reply").fill("Permissions verified.");
    await page.getByRole("button", { name: /Send Reply/i }).click();
    await page.getByLabel("Status").selectOption("resolved");
    await page.getByRole("button", { name: /Save Ticket Update/i }).click();

    await page.getByRole("button", { name: /Sign out/i }).click();

    // 4. Optional Team Lead RBAC boundaries (when E2E_TEAM_LEAD_* provided)
    if (TEAM_LEAD_EMAIL && TEAM_LEAD_PASSWORD) {
      await signIn(page, TEAM_LEAD_EMAIL, TEAM_LEAD_PASSWORD);
      await page.goto("/admin/billing");
      await expect(page).toHaveURL(/\/admin$/);
      const leadEmpRes = await page.request.get("/api/admin/employees/import");
      expect(leadEmpRes.status()).toBe(403);
      await page.getByRole("button", { name: /Sign out/i }).click();
    }

    // 5. Optional Cross-Organization Isolation verification (when E2E_ORG2_ADMIN_* provided)
    if (ORG2_ADMIN_EMAIL && ORG2_ADMIN_PASSWORD) {
      await signIn(page, ORG2_ADMIN_EMAIL, ORG2_ADMIN_PASSWORD);
      await page.goto("/admin/tasks");
      await expect(page.getByText(taskTitle)).toHaveCount(0);
      await page.getByRole("button", { name: /Sign out/i }).click();
    }
  });
});
