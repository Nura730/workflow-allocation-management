# Testing Guide — WorkFlow

## Test Stack

- **Vitest (`npm run test`)**: Fast deterministic unit tests covering security helpers, multi-tenant role guards, membership selection, subscription quotas, bulk spreadsheet validators, recurring date math, calendar conflicts, CSV/Excel/PDF exports, and report analytics.
- **TypeScript & ESLint (`npm run typecheck`, `npm run lint`)**: Full static type safety and React Compiler lint enforcement.
- **Next.js Production Build (`npx next build --webpack`)**: Verifies App Router server/client split, `cacheComponents` prerendering guarantees, and zero server-only secret leakage.
- **Playwright E2E (`PORT=3099 npx playwright test`)**: End-to-end browser & API verification.

## Test Scope Breakdown

### Mocked / Pure Deterministic Tests (Always Executed)
- `src/lib/__tests__/security-and-validations.test.ts` (12 tests)
- `src/lib/__tests__/saas-modules.test.ts` (8 tests: 6-tier RBAC, multi-org cookie selection against tampering, subscription quotas, employee bulk import validation, calendar deadline conflicts, RFC-4180 CSV escaping)
- `src/lib/__tests__/bulk-import.test.ts` (10 tests)
- `src/lib/__tests__/templates-and-recurring.test.ts` (11 tests)
- `src/lib/__tests__/reports.test.ts` (8 tests)
- `src/lib/__tests__/announcements-and-support.test.ts` (3 tests)
- `src/lib/__tests__/product-experience.test.ts` (7 tests)

### Browser & Live API Security Tests (`frontend/e2e/workflows.spec.ts`)
- Public & auth UI rendering (`/` `/login` `/signup` `/forgot-password`, custom 404, desktop/tablet/mobile zero-overflow check across 360px–1920px viewports).
- Anonymous route redirect verification across `/admin`, `/admin/billing`, `/super-admin`, `/super-admin/platform`, and `/worker` routes.
- Unauthenticated API `401`/`503`/`500` security boundary checks (CSV/Excel report export, bulk task & employee imports, search, task details, cron, and Stripe webhook).
- **Authenticated Business Workflows**: Gated by `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, `E2E_WORKER_EMAIL`, and `E2E_WORKER_PASSWORD` (skipped cleanly when synthetic staging test accounts are not supplied).
