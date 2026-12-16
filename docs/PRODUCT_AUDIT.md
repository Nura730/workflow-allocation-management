# WorkFlow — Complete Product Audit

**Date:** 2026-12-16  
**Branch Baseline:** `develop` @ `e522838`  
**Audit Target Branch:** `feature/product-experience-upgrade`  
**Stack:** Next.js 16.5.1, React 19.3.1, TypeScript 5, Tailwind CSS 4.3.3, Supabase Auth & PostgreSQL (RLS + Storage), Vitest, Playwright

---

## Executive Summary

WorkFlow already has strong core domain coverage (Phase 1 RBAC/Allocations/Submissions, Phase 2.1 Bulk Import, Phase 2.2 Templates & Recurring Schedules, Phase 2.3 Analytics/Reports, Final Announcements/Support Tickets/Audit). Security fundamentals—PostgreSQL RLS, company isolation triggers (`enforce_task_update_permissions`), `review_task_submission` / `submit_task_work` RPCs, private support attachment storage, and server-side authorization—are sound.

However, daily product responsiveness, architectural efficiency, visual consistency, navigation speed, and workflow ergonomics exhibit critical bottlenecks and UX rough edges that make the app feel sluggish and early-stage.

---

## Ranked Findings

### Critical

1. **Multi-step Auth & Shell Waterfall Blocks Every Dashboard Route**
   - **Location:** `src/lib/supabase/proxy.ts`, `src/lib/auth/session.ts`, `src/app/(dashboard)/layout.tsx`
   - **Finding:** Every route transition triggers `supabase.auth.getUser()` inside `proxy.ts`, then a second `supabase.auth.getUser()` inside `getAuthContext()`, then 3 parallel queries, then a sequential `companies` query, and finally `DashboardShellGate` waits for a `notifications` count query before rendering `{children}`. There are also zero route-level `loading.tsx` skeletons, so transitions either wait cleanly on the old UI or suspend the entire shell.
2. **Unbounded Full-Table Queries & $O(N \times M)$ In-Memory Aggregations**
   - **Location:** `src/app/(dashboard)/admin/page.tsx`, `admin/tasks/page.tsx`, `admin/projects/page.tsx`, `admin/submissions/page.tsx`, `admin/employees/[id]/page.tsx`, `admin/announcements/page.tsx`
   - **Finding:** Pages routinely execute `select("*")` without row limits or narrow column projections (e.g., downloading full task descriptions and `custom_fields` JSONB for list tables, downloading all company tasks to count project progress in JS, downloading all `company_members` + `tasks` on the Submissions Queue instead of filtering by the 100 displayed submissions).
3. **Zero Application Error Recovery (`error.tsx`, `global-error.tsx`, `not-found.tsx`)**
   - **Location:** `src/app/`
   - **Finding:** None of the app routes define error boundaries or custom 404 recovery screens. Any transient Supabase failure surfaces raw Next.js error fallbacks with no actionable retry flow.

### High

4. **Calendar & Worker "Due Today" Use UTC Date Slicing Instead of Company Timezone**
   - **Location:** `src/app/(dashboard)/admin/calendar/page.tsx`, `worker/calendar/page.tsx`, `worker/page.tsx`
   - **Finding:** `new Date(t.deadline).toISOString().slice(0, 10)` groups deadlines by UTC date while displaying formatted times in `ctx.company.timezone` (e.g., `Asia/Kolkata`), causing tasks due between `00:00` and `05:29 IST` to land on the previous day. Also both Calendar routes are static text lists rather than interactive calendars.
5. **Dark Mode Flash of Unstyled Content (FOUC)**
   - **Location:** `src/app/layout.tsx`, `src/components/layouts/app-shell.tsx`
   - **Finding:** `.dark` is toggled inside `useEffect` after client hydration instead of via an inline pre-paint script in `<head>`, causing a bright flash on every reload in dark mode.
6. **Navigation Friction & Lack of Global Search / Command Palette**
   - **Location:** `src/components/layouts/app-shell.tsx`
   - **Finding:** 14 flat ungrouped sidebar items for Super Admin / 13 for Admin, non-collapsible desktop sidebar (`w-64`), no breadcrumbs, and no global search or `Cmd+K` quick action switcher.
7. **Silent Mutations & Missing Confirmation Safeguards**
   - **Location:** `admin/employees/employees-client.tsx`, `admin/projects/projects-client.tsx`, `components/shared/notifications-list.tsx`
   - **Finding:** Suspending an employee or archiving a project fires immediately on button click without a confirmation modal, and gives no toast feedback or optimistic loading indicator.
8. **Cramped / Unpaginated Tables & Client Render Weight**
   - **Location:** `admin/reports/reports-client.tsx`, `admin/projects/projects-client.tsx`, `admin/support/admin-support-client.tsx`, `components/shared/data-table.tsx`
   - **Finding:** Report sub-tables render all rows unbounded into DOM; `DataTable` lacks column visibility, page size selector, saved filter presets, mobile card views, and emits an ESLint React Compiler warning.

### Medium

9. **Tamil Translation Collision & Partial Localization**
   - **Location:** `src/lib/i18n/dictionary.ts`
   - **Finding:** `ta.nav.announcements` and `ta.nav.notifications` are both `"அறிவிப்புகள்"`, making two sidebar links indistinguishable in Tamil. Core shell/header/command actions need complete EN/TA coverage.
10. **Task Modal Ergonomics & Standardized Form Validation**
    - **Location:** `admin/tasks/tasks-client.tsx`, `admin/employees/employees-client.tsx`, `admin/projects/projects-client.tsx`
    - **Finding:** Native HTML validation only (despite `react-hook-form` + `@hookform/resolvers` + `zod` being installed), modals stay open awkwardly after create success instead of auto-closing with a toast, and quick task creation lacks start-date/detail-drawer ergonomics.
11. **Leftover Duplicate Files in Source Tree**
    - **Location:** `frontend/src/app/* 2.*`
    - **Finding:** 4 untracked Finder copy files (`favicon 2.ico`, `globals 2.css`, `layout 2.tsx`, `page 2.tsx`).
12. **7-Column Stat Grid Cramping at `1280px` (`xl`)**
    - **Location:** `src/app/(dashboard)/admin/page.tsx`
    - **Finding:** `xl:grid-cols-7` squishes KPI card labels and numbers on laptop viewports (`1280px–1366px`).

### Low

13. **Minor Lint Warning & Unused Package Entries**
    - **Location:** `src/features/recurring/actions.ts` (`_prev` unused), `package.json` (`cn`, `shadcn` in runtime dependencies though never imported in app code).
14. **Report Export Download Feedback**
    - **Location:** `admin/reports/reports-client.tsx`
    - **Finding:** Clicking Excel/PDF download links gives no spinner/in-progress toast state while server generates files.

---

## Remediation Roadmap

1. **Stage B:** Eliminate redundant proxy network RTT via `getClaims()`, eliminate `companies` sequential waterfall via relational join in `getAuthContext()`, decouple notification count via `<Suspense>`, add route `loading.tsx` skeletons, optimize all dashboard/list queries, add composite PostgreSQL index migration, fix UTC calendar timezone bug, paginate report tables.
2. **Stage C:** Formalize semantic design tokens + `prefers-reduced-motion` + no-FOUC theme script, add Toast system, `ConfirmDialog`, `PageHeader`, `ErrorBoundary`/`error.tsx`/`not-found.tsx`, `Button` loading spinner.
3. **Stage D & E:** Collapsible grouped sidebar + breadcrumbs + `Cmd+K` Command Palette with role-scoped `/api/search`, redesigned Super Admin / Admin / Worker dashboards, upgraded `DataTable` (column visibility, page size, mobile cards, bulk task actions), Task quick-view drawer, Interactive Month/List Calendar, standardized RHF+Zod forms.
4. **Stage F, G, H:** Responsive `360px`–`1920px` verification, WCAG 2.2 AA focus/ARIA polish, Realtime Notification Bell popover, comprehensive Vitest + Playwright verification, before/after benchmark comparison.
