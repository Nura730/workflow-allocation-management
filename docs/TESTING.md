# Testing Guide — WorkFlow

## 1. Unit, Validation & Security Tests (Vitest)

Located in `frontend/src/lib/__tests__/`:
- `security-and-validations.test.ts`: Role permissions, route prefix guards, task transition state machine, overdue calculation, Google Drive URL validation, password strength policy, rate limiter.
- `bulk-import.test.ts`: CSV & ExcelJS parsing, auto column mapping, missing/invalid fields, invalid/suspended/invited Employee IDs, in-file & DB duplicate detection, worker `403` denial, cross-company isolation, idempotency `409`, partial failure handling.
- `templates-and-recurring.test.ts`: Task template validation & allocation, archived/worker/cross-company denial, daily/weekly/monthly (day-31 clamping) recurrence, `America/New_York` DST wall-clock preservation, pause/resume/cancel lifecycle, duplicate occurrence prevention.
- `reports.test.ts`: KPI calculation & double-counting prevention, empty datasets, date/employee/department/project/client/priority filters, ExcelJS & jsPDF export verification, worker `403` denial, cross-company & private-column isolation.
- `announcements-and-support.test.ts`: Announcement audience/schedule validation, support ticket validation, filename sanitization against path traversal, MIME/size limits.

Run:
```bash
cd frontend
npm run test
```

## 2. Static Checks & Production Build

```bash
cd frontend
npm run typecheck
npm run lint
npx next build --webpack
```

## 3. End-to-End Browser Tests (Playwright)

Playwright config: `frontend/playwright.config.ts`  
Test suite: `frontend/e2e/workflows.spec.ts`

### Anonymous & Security Gate Tests (run anywhere without credentials)
```bash
cd frontend
npm run test:e2e
```
Verifies landing/auth UI rendering, mobile viewport overflow, redirect of all 18 protected routes to `/login`, and `401` responses on unauthenticated API/cron endpoints.

### Full 10-Workflow Staging Suite (Admin + Worker accounts)
Set staging test credentials (never production real-employee credentials) and run:
```bash
cd frontend
E2E_ADMIN_EMAIL="admin.test@example.com" \
E2E_ADMIN_PASSWORD="StrongTestPassword!1" \
E2E_WORKER_EMAIL="worker.test@example.com" \
E2E_WORKER_PASSWORD="StrongTestPassword!2" \
npm run test:e2e
```
Covers onboarding/employees, project & task allocation, submission & approval, rejection & resubmission, Excel template/import, recurring schedule, filtered Excel/PDF reports, announcements read/unread, support ticket lifecycle, and worker-to-admin authorization denial.
