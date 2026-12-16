# WorkFlow — Performance Audit & Baseline Measurements

**Baseline Captured:** 2026-12-16 (on branch `develop` @ `e522838`)

---

## 1. Baseline Measurements (Before Optimization)

### Build, Typecheck, Lint & Unit Suite
| Check | Baseline Result |
| --- | --- |
| `npm run test` (Vitest) | 5 files, 42 tests passed (`643ms`) |
| `npm run typecheck` (`tsc --noEmit`) | Passed (0 errors) |
| `npm run lint` (ESLint) | 0 errors, 2 warnings (`data-table.tsx`, `recurring/actions.ts`) |
| `npx next build --webpack` | Compiled cleanly (`3.3s` compile, 45 routes built, 0 errors) |
| Playwright Public & Security Gates (`PORT=3099`) | 3 tests passed (`10.9s` total incl. server start; public/mobile `1.9s`; 18 protected redirects `810ms`; 4 API 401 checks `91ms`) |

### Client Bundle Chunks (`.next/static/chunks` Before)
- **Total static JS/CSS chunks directory size:** `1.8M`
- **Largest chunks:**
  - `3794-*.js`: `240K`
  - `framework-*.js`: `214K`
  - `5304-*.js`: `211K` (contains `@supabase/*`)
  - `4bd1b696-*.js`: `200K`
  - `main-*.js`: `135K`
  - `polyfills-*.js`: `110K`
- **Heavy export libraries (`exceljs`, `jspdf`):** Verified absent from client chunks (kept strictly server-side).

---

## 2. Root-Cause Performance Bottlenecks Found

### Critical
1. **Sequential Auth + Tenant + Notification Waterfall on Every Request**
   - `src/lib/supabase/proxy.ts` called `supabase.auth.getUser()` (remote Auth API network roundtrip) on every single request and prefetch.
   - `src/lib/auth/session.ts` (`getAuthContext`) called `supabase.auth.getUser()` again, then `Promise.all([profiles, company_members, aal])`, then awaited `companies` sequentially, and finally `(dashboard)/layout.tsx` (`DashboardShellGate`) awaited `notifications` count sequentially before `{children}` could render.
2. **Missing Route-Level Streaming (`loading.tsx`)**
   - With `cacheComponents: true` and `partialPrefetching: true` enabled in `next.config.ts`, `(dashboard)/layout.tsx` wrapped the entire shell + `{children}` in one coarse `<Suspense>`, with zero route `loading.tsx` boundaries inside `(dashboard)`.
3. **Unbounded Table Scans & Client Over-Fetching**
   - `admin/tasks/page.tsx`: `select("*")` across entire `tasks`, `company_members`, and `projects` tables without limits or column trimming.
   - `admin/projects/page.tsx`: fetches all company `tasks` rows just to count completed/total per project via `$O(P \times T)$` array filtering.
   - `admin/submissions/page.tsx`: fetches all company `tasks` and all `company_members` alongside the latest 100 submissions instead of scoping `.in("id", taskIds)` / `.in("user_id", submitterIds)`.
   - `admin/page.tsx`: fetches all company members, projects, and tasks into memory and runs `$O(M \times T)$` nested filtering for worker performance.
   - `admin/announcements/page.tsx`: fetches all `announcement_views` rows for the company instead of scoping cleanly to visible announcement IDs.

### High
4. **Missing Composite PostgreSQL Indexes**
   - Queries on `tasks` by `(company_id, assigned_to)` sorted by `deadline` (worker dashboard/tasks, employee detail) lack `(company_id, assigned_to, deadline)`.
   - Queries on `tasks` by `(company_id, project_id, status)` lack a composite index.
   - `worker/page.tsx` queries `task_activity` ordered by `created_at desc` for `company_id` without `(company_id, created_at desc)`.
   - `announcement_views` counts lack `(company_id, announcement_id)`.
5. **Unpaginated Report DOM Tables**
   - `ReportsClient` renders full arrays of `employeePerformance`, `projectProgress`, `taskRows`, `overdueRows`, and `submissionRows` into the DOM without pagination, degrading INP/paint on large datasets.

---

## 3. Optimizations Implemented & After Measurements

| Area | Optimization Implemented | Status |
| --- | --- | --- |
| Proxy & Session Auth | Switched `src/lib/supabase/proxy.ts` to cookie fast-path + `getClaims()`; joined `company:companies(*)` inside `company_members` in `src/lib/auth/session.ts` to eliminate sequential tenant query; skipped MFA AAL RPC unless MFA policy applies to admins | Done |
| Shell & Streaming | Decoupled notifications badge/popover into concurrent `<Suspense>` slot (`NotificationBellServer`) in `(dashboard)/layout.tsx`; added route `loading.tsx` skeletons and error boundaries (`error.tsx`, `global-error.tsx`, `not-found.tsx`) | Done |
| Database Queries | Converted $O(P \times T)$ & $O(M \times T)$ nested filters in `admin/page.tsx` and `admin/projects/page.tsx` to single-pass Maps; trimmed `select(...)` payloads & bounded limits across tasks/employees/announcements; scoped `.in(...)` lookups in `admin/submissions/page.tsx`, `worker/tasks/page.tsx`, and `admin/calendar/page.tsx` | Done |
| Composite Indexes | Added `supabase/migrations/20261216093000_performance_indexes.sql` covering `(company_id, assigned_to, deadline)`, `(company_id, project_id, status)`, `(company_id, deadline) where status <> 'cancelled'`, `(company_id, created_at desc)`, `(company_id, announcement_id)`, `(company_id, task_id, version desc)` | Done (push via Supabase CLI) |
| Client Rendering | Added `useDeferredValue` table search, column visibility, page size control (`DataTable`), paginated `ReportsClient` sub-tables (`15` rows/page), and on-demand `/api/tasks/[id]` loading for the Quick-View Drawer | Done |

---

## 4. Verified After-Optimization Measurements

| Check | Baseline (`develop`) | After (`feature/product-experience-upgrade`) |
| --- | --- | --- |
| `npm run test` (Vitest) | 5 files, 42 tests passed (`643ms`) | 6 files, 49 tests passed (`891ms`) |
| `npm run typecheck` (`tsc --noEmit`) | 0 errors | 0 errors |
| `npm run lint` (ESLint) | 0 errors, 2 warnings | 0 errors, 1 warning (`useReactTable` compatibility notice) |
| `npx next build --webpack` | Compiled cleanly (`3.3s`), 45 routes | Compiled cleanly (`4.3s`), 46 routes |
| Client Chunks (`.next/static/chunks`) | `1.8M` total (`exceljs`/`jspdf` server-only) | `2.1M` total (includes RHF + Zod form validation, Command Palette, Calendar & Quick Drawer; `exceljs`/`jspdf` remain server-only) |
| Playwright Public & Security Gates (`PORT=3099`) | 3 passed (`10.9s` total, 1 mobile viewport) | 3 passed, 1 skipped (`5.1s` total across 6 viewports `360px`–`1920px` + 6 API/cron auth checks; authenticated suite skipped without staging creds) |

**Remaining External Action:** Apply `supabase/migrations/20261216093000_performance_indexes.sql` against the target Supabase instance (`supabase db push`) and configure staging `E2E_*` test credentials to execute authenticated end-to-end tests.

