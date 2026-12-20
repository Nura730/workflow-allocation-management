"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  FolderKanban,
  Globe,
  Languages,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Repeat,
  Search,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n/dictionary";
import {
  getDefaultDashboardPath,
  isAdminRole,
  isGovernanceAdmin,
} from "@/lib/permissions/roles";
import {
  CommandPalette,
  type PaletteNavOption,
} from "@/components/layouts/command-palette";
import type {
  LanguageCode,
  OrganizationMembershipSummary,
  UserRole,
} from "@/types/database";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

interface AppShellProps {
  companyId: string;
  companyName: string;
  memberships: OrganizationMembershipSummary[];
  userName: string;
  userEmail: string;
  employeeCode: string;
  role: UserRole;
  language: LanguageCode;
  notificationSlot: React.ReactNode;
  children: React.ReactNode;
  onSignOut: () => Promise<void>;
  onSwitchLanguage: (lang: LanguageCode) => Promise<void>;
  onSwitchOrganization: (companyId: string) => Promise<unknown>;
}

const emptySubscribe = () => () => {};

function useThemeState() {
  const isDark = React.useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("wf-theme-change", onStoreChange);
      return () => window.removeEventListener("wf-theme-change", onStoreChange);
    },
    () => document.documentElement.classList.contains("dark"),
    () => false
  );

  const toggleTheme = React.useCallback(() => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      window.localStorage.setItem("wf_theme", next ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new Event("wf-theme-change"));
  }, []);

  return { isDark, toggleTheme };
}

function useSidebarCollapsed() {
  const collapsed = React.useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("wf-sidebar-change", onStoreChange);
      return () =>
        window.removeEventListener("wf-sidebar-change", onStoreChange);
    },
    () => {
      try {
        return window.localStorage.getItem("wf_sidebar_collapsed") === "1";
      } catch {
        return false;
      }
    },
    () => false
  );

  const toggle = React.useCallback(() => {
    try {
      const next = window.localStorage.getItem("wf_sidebar_collapsed") !== "1";
      window.localStorage.setItem("wf_sidebar_collapsed", next ? "1" : "0");
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new Event("wf-sidebar-change"));
  }, []);

  return { collapsed, toggle };
}

export function AppShell({
  companyId,
  companyName,
  memberships,
  userName,
  userEmail,
  employeeCode,
  role,
  language,
  notificationSlot,
  children,
  onSignOut,
  onSwitchLanguage,
  onSwitchOrganization,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const dict = getDictionary(language);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [switchingOrg, setSwitchingOrg] = React.useState(false);
  const { isDark, toggleTheme } = useThemeState();
  const { collapsed, toggle: toggleSidebar } = useSidebarCollapsed();
  const isMac = React.useSyncExternalStore(
    emptySubscribe,
    () => /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent),
    () => true
  );

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const navGroups: NavGroup[] = React.useMemo(() => {
    if (role === "super_admin") {
      return [
        {
          label: dict.navGroups.governance,
          items: [
            {
              href: "/super-admin",
              label: dict.nav.overview,
              icon: <LayoutDashboard className="size-4 shrink-0" />,
            },
            {
              href: "/admin",
              label: dict.nav.operationsDesk,
              icon: <Building2 className="size-4 shrink-0" />,
            },
            {
              href: "/super-admin/platform",
              label: dict.nav.platform,
              icon: <Globe className="size-4 shrink-0" />,
            },
            {
              href: "/super-admin/audit",
              label: dict.nav.audit,
              icon: <ShieldCheck className="size-4 shrink-0" />,
            },
            {
              href: "/admin/billing",
              label: dict.nav.billing,
              icon: <CreditCard className="size-4 shrink-0" />,
            },
          ],
        },
        {
          label: dict.navGroups.operations,
          items: [
            {
              href: "/admin/employees",
              label: dict.nav.employees,
              icon: <Users className="size-4 shrink-0" />,
            },
            {
              href: "/admin/projects",
              label: dict.nav.projects,
              icon: <FolderKanban className="size-4 shrink-0" />,
            },
            {
              href: "/admin/tasks",
              label: dict.nav.tasks,
              icon: <CheckSquare className="size-4 shrink-0" />,
            },
            {
              href: "/admin/submissions",
              label: dict.nav.submissions,
              icon: <ClipboardCheck className="size-4 shrink-0" />,
            },
          ],
        },
        {
          label: dict.navGroups.planning,
          items: [
            {
              href: "/admin/tasks/bulk",
              label: dict.nav.bulkImport,
              icon: <FileSpreadsheet className="size-4 shrink-0" />,
            },
            {
              href: "/admin/task-templates",
              label: dict.nav.taskTemplates,
              icon: <LayoutTemplate className="size-4 shrink-0" />,
            },
            {
              href: "/admin/tasks/recurring",
              label: dict.nav.recurringTasks,
              icon: <Repeat className="size-4 shrink-0" />,
            },
          ],
        },
        {
          label: dict.navGroups.insights,
          items: [
            {
              href: "/admin/calendar",
              label: dict.nav.calendar,
              icon: <CalendarDays className="size-4 shrink-0" />,
            },
            {
              href: "/admin/reports",
              label: dict.nav.reports,
              icon: <BarChart3 className="size-4 shrink-0" />,
            },
            {
              href: "/admin/announcements",
              label: dict.nav.announcements,
              icon: <Megaphone className="size-4 shrink-0" />,
            },
            {
              href: "/admin/support",
              label: dict.nav.support,
              icon: <LifeBuoy className="size-4 shrink-0" />,
            },
            {
              href: "/admin/notifications",
              label: dict.nav.notifications,
              icon: <Bell className="size-4 shrink-0" />,
            },
          ],
        },
      ];
    }

    if (isAdminRole(role)) {
      const governanceItems: NavItem[] = isGovernanceAdmin(role)
        ? [
            {
              href: "/admin/billing",
              label: dict.nav.billing,
              icon: <CreditCard className="size-4 shrink-0" />,
            },
          ]
        : [];
      return [
        {
          label: dict.navGroups.operations,
          items: [
            {
              href: "/admin",
              label: dict.nav.overview,
              icon: <LayoutDashboard className="size-4 shrink-0" />,
            },
            {
              href: "/admin/employees",
              label: dict.nav.employees,
              icon: <Users className="size-4 shrink-0" />,
            },
            {
              href: "/admin/projects",
              label: dict.nav.projects,
              icon: <FolderKanban className="size-4 shrink-0" />,
            },
            {
              href: "/admin/tasks",
              label: dict.nav.tasks,
              icon: <CheckSquare className="size-4 shrink-0" />,
            },
            {
              href: "/admin/submissions",
              label: dict.nav.submissions,
              icon: <ClipboardCheck className="size-4 shrink-0" />,
            },
          ],
        },
        {
          label: dict.navGroups.planning,
          items: [
            {
              href: "/admin/tasks/bulk",
              label: dict.nav.bulkImport,
              icon: <FileSpreadsheet className="size-4 shrink-0" />,
            },
            {
              href: "/admin/task-templates",
              label: dict.nav.taskTemplates,
              icon: <LayoutTemplate className="size-4 shrink-0" />,
            },
            {
              href: "/admin/tasks/recurring",
              label: dict.nav.recurringTasks,
              icon: <Repeat className="size-4 shrink-0" />,
            },
            {
              href: "/admin/calendar",
              label: dict.nav.calendar,
              icon: <CalendarDays className="size-4 shrink-0" />,
            },
            {
              href: "/admin/reports",
              label: dict.nav.reports,
              icon: <BarChart3 className="size-4 shrink-0" />,
            },
          ],
        },
        {
          label: dict.navGroups.communication,
          items: [
            {
              href: "/admin/announcements",
              label: dict.nav.announcements,
              icon: <Megaphone className="size-4 shrink-0" />,
            },
            {
              href: "/admin/support",
              label: dict.nav.support,
              icon: <LifeBuoy className="size-4 shrink-0" />,
            },
            {
              href: "/admin/notifications",
              label: dict.nav.notifications,
              icon: <Bell className="size-4 shrink-0" />,
            },
            ...governanceItems,
          ],
        },
      ];
    }

    return [
      {
        label: dict.navGroups.workspace,
        items: [
          {
            href: "/worker",
            label: dict.nav.overview,
            icon: <LayoutDashboard className="size-4 shrink-0" />,
          },
          {
            href: "/worker/tasks",
            label: dict.nav.myTasks,
            icon: <CheckSquare className="size-4 shrink-0" />,
          },
          {
            href: "/worker/calendar",
            label: dict.nav.calendar,
            icon: <CalendarDays className="size-4 shrink-0" />,
          },
        ],
      },
      {
        label: dict.navGroups.communication,
        items: [
          {
            href: "/worker/announcements",
            label: dict.nav.announcements,
            icon: <Megaphone className="size-4 shrink-0" />,
          },
          {
            href: "/worker/support",
            label: dict.nav.support,
            icon: <LifeBuoy className="size-4 shrink-0" />,
          },
          {
            href: "/worker/notifications",
            label: dict.nav.notifications,
            icon: <Bell className="size-4 shrink-0" />,
          },
        ],
      },
    ];
  }, [role, dict]);

  const paletteOptions: PaletteNavOption[] = React.useMemo(
    () =>
      navGroups.flatMap((g) =>
        g.items.map((item) => ({
          id: `nav-${item.href}`,
          label: item.label,
          group: g.label,
          href: item.href,
        }))
      ),
    [navGroups]
  );

  const currentNavLabel = React.useMemo(() => {
    const flat = navGroups.flatMap((g) => g.items);
    const exact = flat.find((item) => item.href === pathname);
    if (exact) return exact.label;
    const prefixMatch = flat
      .filter((item) => item.href !== "/admin" && item.href !== "/worker" && item.href !== "/super-admin")
      .sort((a, b) => b.href.length - a.href.length)
      .find((item) => pathname.startsWith(`${item.href}/`));
    return prefixMatch?.label ?? dict.nav.overview;
  }, [navGroups, pathname, dict.nav.overview]);

  const homeHref = getDefaultDashboardPath(role);

  async function handleOrgChange(nextCompanyId: string) {
    if (!nextCompanyId || nextCompanyId === companyId || switchingOrg) return;
    setSwitchingOrg(true);
    try {
      await onSwitchOrganization(nextCompanyId);
    } finally {
      setSwitchingOrg(false);
    }
  }

  const handleLanguageSwitch = React.useCallback(async () => {
    const nextLang: LanguageCode = language === "en" ? "ta" : "en";
    await onSwitchLanguage(nextLang);
    router.refresh();
  }, [language, onSwitchLanguage, router]);

  function isNavActive(href: string): boolean {
    return (
      pathname === href ||
      (href !== "/admin" &&
        href !== "/worker" &&
        href !== "/super-admin" &&
        !(
          href === "/admin/tasks" &&
          (pathname.startsWith("/admin/tasks/bulk") ||
            pathname.startsWith("/admin/tasks/recurring"))
        ) &&
        pathname.startsWith(`${href}/`))
    );
  }

  function renderSidebar(isCompact: boolean) {
    return (
      <div className="flex h-full flex-col justify-between bg-sidebar text-sidebar-foreground">
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            className={cn(
              "flex h-14 shrink-0 items-center border-b border-sidebar-border px-3",
              isCompact ? "justify-center" : "justify-between"
            )}
          >
            <Link
              href={homeHref}
              className="flex items-center gap-2.5 overflow-hidden"
              title={companyName}
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground shadow-2xs">
                W
              </div>
              {!isCompact ? (
                <div className="min-w-0 leading-tight">
                  <div className="text-sm font-semibold tracking-tight">
                    {dict.brand}
                  </div>
                  <div className="max-w-[140px] truncate text-[11px] text-muted-foreground">
                    {companyName}
                  </div>
                </div>
              ) : null}
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent lg:hidden"
              aria-label="Close navigation"
            >
              <X className="size-4" />
            </button>
          </div>

          <nav
            className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3"
            aria-label="Primary navigation"
          >
            {!isCompact ? (
              <div className="space-y-1.5 rounded-lg border border-sidebar-border bg-background/60 p-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Organization
                  </span>
                  <Link
                    href="/onboarding?mode=new"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center gap-0.5 text-[10px] font-medium text-primary hover:underline"
                    title="Create new organization"
                  >
                    <Plus className="size-3" /> New
                  </Link>
                </div>
                {memberships.length > 1 ? (
                  <select
                    aria-label="Switch organization"
                    value={companyId}
                    disabled={switchingOrg}
                    onChange={(e) => void handleOrgChange(e.target.value)}
                    className="w-full truncate rounded-md border border-border bg-background px-2 py-1 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {memberships.map((m) => (
                      <option key={m.companyId} value={m.companyId}>
                        {m.companyName} ({dict.roles[m.role]})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="truncate text-xs font-medium text-foreground">
                    {companyName}
                  </div>
                )}
              </div>
            ) : null}
            {navGroups.map((group) => (
              <div key={group.label} className="space-y-0.5">
                {!isCompact ? (
                  <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                    {group.label}
                  </div>
                ) : (
                  <div className="mx-2 my-1 border-t border-sidebar-border/60" />
                )}
                {group.items.map((item) => {
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={isCompact ? item.label : undefined}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex min-h-9 items-center rounded-lg text-[13px] font-medium transition-colors",
                        isCompact ? "justify-center px-2" : "gap-2.5 px-2.5 py-1.5",
                        active
                          ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-2xs"
                          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                      )}
                    >
                      {active && !isCompact ? (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 h-4 w-0.5 rounded-r bg-primary"
                        />
                      ) : null}
                      {item.icon}
                      {!isCompact ? (
                        <span className="truncate">{item.label}</span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="shrink-0 border-t border-sidebar-border p-2.5">
          {!isCompact ? (
            <div className="rounded-lg border border-sidebar-border bg-background/70 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold">
                  {userName}
                </span>
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {employeeCode}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {userEmail}
              </p>
              <p className="mt-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {dict.roles[role]}
              </p>
            </div>
          ) : null}
          <form action={onSignOut} className={isCompact ? "" : "mt-1.5"}>
            <Button
              type="submit"
              variant="ghost"
              size="sm"
              title={isCompact ? dict.nav.signOut : undefined}
              aria-label={dict.nav.signOut}
              className={cn(
                "w-full text-muted-foreground hover:text-foreground",
                isCompact ? "justify-center px-0" : "justify-start"
              )}
            >
              <LogOut className="size-4 shrink-0" />
              {!isCompact ? <span>{dict.nav.signOut}</span> : null}
            </Button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Collapsible Desktop Sidebar */}
      <aside
        className={cn(
          "hidden shrink-0 border-r border-sidebar-border transition-[width] duration-200 ease-out lg:block",
          collapsed ? "w-[68px]" : "w-64"
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebar(collapsed)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-sidebar-border bg-sidebar shadow-2xl">
            {renderSidebar(false)}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border bg-background/95 px-3 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="size-4" />
            </button>
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden size-8 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:inline-flex"
              aria-label={
                collapsed ? dict.nav.expandSidebar : dict.nav.collapseSidebar
              }
              title={
                collapsed ? dict.nav.expandSidebar : dict.nav.collapseSidebar
              }
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4" />
              ) : (
                <PanelLeftClose className="size-4" />
              )}
            </button>

            <nav
              aria-label="Workspace breadcrumb"
              className="flex min-w-0 items-center gap-1.5 text-xs"
            >
              <Link
                href={homeHref}
                className="hidden truncate font-medium text-muted-foreground hover:text-foreground sm:inline"
              >
                {companyName}
              </Link>
              <ChevronRight className="hidden size-3.5 shrink-0 text-muted-foreground/60 sm:inline" />
              <span className="truncate font-semibold text-foreground">
                {currentNavLabel}
              </span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-muted/40 px-2.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Open quick search and command palette"
            >
              <Search className="size-3.5 shrink-0" />
              <span className="hidden md:inline">{dict.nav.searchShortcut}</span>
              <kbd className="hidden rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
                {isMac ? "⌘K" : "Ctrl+K"}
              </kbd>
            </button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 px-2 sm:px-2.5"
              onClick={() => void handleLanguageSwitch()}
              title="Switch language (English / Tamil)"
            >
              <Languages className="size-3.5" />
              <span className="hidden xs:inline sm:inline">
                {language === "en" ? "EN" : "தமிழ்"}
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
            >
              {isDark ? (
                <Sun className="size-3.5" />
              ) : (
                <Moon className="size-3.5" />
              )}
            </Button>

            {notificationSlot}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 sm:px-6 sm:py-6">
          {children}
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        navOptions={paletteOptions}
        role={role}
        isDark={isDark}
        language={language}
        onToggleTheme={toggleTheme}
        onSwitchLanguage={() => void handleLanguageSwitch()}
      />
    </div>
  );
}
