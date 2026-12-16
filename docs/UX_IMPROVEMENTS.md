# WorkFlow — UI/UX & Product Experience Improvements

**Date:** 2026-12-16  
**Target Branch:** `feature/product-experience-upgrade`

---

## Key UX Problems Identified

### High Priority
1. **No Pre-Paint Theme Initialization (Dark Mode Flash)**
   - Reloading in dark mode flashes a light background until `AppShell`'s `useEffect` runs.
   - **Fix:** Add a blocking, minimal inline script in `app/layout.tsx` `<head>` before hydration to apply `.dark` immediately.
2. **Flat Uncollapsible Sidebar & Navigation Overload**
   - Admin/Super Admin sidebars list 13–14 flat links with no grouping, no collapse mode for wide tables/reports, no breadcrumbs, and no global quick search (`Cmd+K`).
   - **Fix:** Group navigation into clear sections (`Workspace`, `Operations`, `Planning`, `Insights`, `Administration`), support collapsible desktop sidebar (`w-64` <-> `w-[68px]`), add dynamic Breadcrumbs in the sticky header, and add a role-aware **`Cmd+K` Command Palette** with live debounced task/employee/project search.
3. **Destructive & Status Actions Without Confirmation or Toast Feedback**
   - Suspending an employee, archiving/completing a project, or marking notifications read provide no confirmation dialog or non-blocking toast notification.
   - **Fix:** Introduce a reusable `ToastProvider` + `ConfirmDialog` component across destructive/state-changing flows and add button loading spinners.
4. **Timezone Bug & Flat List UX in Calendars**
   - `admin/calendar` and `worker/calendar` group deadlines in UTC instead of `ctx.company.timezone` and display only a basic stacked list.
   - **Fix:** Group using `ctx.company.timezone` and build an interactive Month Grid + Agenda List toggle with priority/overdue color dots and quick navigation.
5. **No Branded Error or Not-Found Recovery**
   - Missing `error.tsx`, `global-error.tsx`, and `not-found.tsx`.
   - **Fix:** Add clean recovery pages with Retry and Return to Workspace buttons.

### Medium Priority
6. **Table Power & Mobile Ergonomics**
   - `DataTable` needs column visibility toggles, page-size controls (`10/25/50`), saved filter presets on Tasks, bulk selection for admins, and clean mobile responsive layout (`360px` / `390px`) without cramped cells.
7. **Dashboard Actionability & Visual Hierarchy**
   - Rebalance `admin/page.tsx` 7-column KPI grid into 4 primary operational KPIs + compact action-needed alerts, add visual employee workload bars and completion progress indicators, and highlight Worker "Due Today" and "Changes Requested" priorities upfront.
8. **Task Quick-View Drawer & Standardized Forms**
   - Add slide-over Task Detail Drawer from Task Allocations for rapid inspection without losing scroll/filter context; upgrade create modals with React Hook Form + Zod validation, unsaved-change protection, and auto-close on success.
9. **EN / Tamil Label Accuracy & Micro-Interactions**
   - Distinguish Tamil labels for Announcements (`அறிவிப்புகள்`) vs Notifications (`நிகழ்வு அறிவிப்புகள்`), expand shell/command translations, and apply restrained CSS transitions respecting `prefers-reduced-motion`.
