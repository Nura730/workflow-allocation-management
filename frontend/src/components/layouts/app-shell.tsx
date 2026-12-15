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
  ClipboardCheck,
  FileSpreadsheet,
  FolderKanban,
  Languages,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Repeat,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n/dictionary";
import type { LanguageCode, UserRole } from "@/types/database";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

interface AppShellProps {
  companyName: string;
  userName: string;
  userEmail: string;
  employeeCode: string;
  role: UserRole;
  language: LanguageCode;
  unreadNotifications: number;
  children: React.ReactNode;
  onSignOut: () => Promise<void>;
  onSwitchLanguage: (lang: LanguageCode) => Promise<void>;
}

export function AppShell({
  companyName,
  userName,
  userEmail,
  employeeCode,
  role,
  language,
  unreadNotifications,
  children,
  onSignOut,
  onSwitchLanguage,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const dict = getDictionary(language);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const isDark = React.useSyncExternalStore(
    (onStoreChange) => {
      const handler = () => onStoreChange();
      window.addEventListener("wf-theme-change", handler);
      return () => window.removeEventListener("wf-theme-change", handler);
    },
    () => document.documentElement.classList.contains("dark"),
    () => false
  );

  React.useEffect(() => {
    const stored = window.localStorage.getItem("wf_theme");
    const prefersDark =
      stored === "dark" ||
      (!stored && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", prefersDark);
    window.dispatchEvent(new Event("wf-theme-change"));
  }, []);

  function toggleTheme() {
    const next = !isDark;
    document.documentElement.classList.toggle("dark", next);
    window.localStorage.setItem("wf_theme", next ? "dark" : "light");
    window.dispatchEvent(new Event("wf-theme-change"));
  }

  const navItems: NavItem[] = React.useMemo(() => {
    if (role === "super_admin") {
      return [
        {
          href: "/super-admin",
          label: dict.nav.overview,
          icon: <LayoutDashboard className="size-4" />,
        },
        {
          href: "/admin",
          label: dict.nav.operationsDesk,
          icon: <Building2 className="size-4" />,
        },
        {
          href: "/admin/employees",
          label: dict.nav.employees,
          icon: <Users className="size-4" />,
        },
        {
          href: "/admin/projects",
          label: dict.nav.projects,
          icon: <FolderKanban className="size-4" />,
        },
        {
          href: "/admin/tasks",
          label: dict.nav.tasks,
          icon: <CheckSquare className="size-4" />,
        },
        {
          href: "/admin/tasks/bulk",
          label: dict.nav.bulkImport,
          icon: <FileSpreadsheet className="size-4" />,
        },
        {
          href: "/admin/task-templates",
          label: dict.nav.taskTemplates,
          icon: <LayoutTemplate className="size-4" />,
        },
        {
          href: "/admin/tasks/recurring",
          label: dict.nav.recurringTasks,
          icon: <Repeat className="size-4" />,
        },
        {
          href: "/admin/submissions",
          label: dict.nav.submissions,
          icon: <ClipboardCheck className="size-4" />,
        },
        {
          href: "/admin/calendar",
          label: dict.nav.calendar,
          icon: <CalendarDays className="size-4" />,
        },
        {
          href: "/admin/reports",
          label: dict.nav.reports,
          icon: <BarChart3 className="size-4" />,
        },
        {
          href: "/admin/announcements",
          label: dict.nav.announcements,
          icon: <Megaphone className="size-4" />,
        },
        {
          href: "/admin/support",
          label: dict.nav.support,
          icon: <LifeBuoy className="size-4" />,
        },
        {
          href: "/super-admin/audit",
          label: dict.nav.audit,
          icon: <ShieldCheck className="size-4" />,
        },
      ];
    }

    if (role === "admin") {
      return [
        {
          href: "/admin",
          label: dict.nav.overview,
          icon: <LayoutDashboard className="size-4" />,
        },
        {
          href: "/admin/employees",
          label: dict.nav.employees,
          icon: <Users className="size-4" />,
        },
        {
          href: "/admin/projects",
          label: dict.nav.projects,
          icon: <FolderKanban className="size-4" />,
        },
        {
          href: "/admin/tasks",
          label: dict.nav.tasks,
          icon: <CheckSquare className="size-4" />,
        },
        {
          href: "/admin/tasks/bulk",
          label: dict.nav.bulkImport,
          icon: <FileSpreadsheet className="size-4" />,
        },
        {
          href: "/admin/task-templates",
          label: dict.nav.taskTemplates,
          icon: <LayoutTemplate className="size-4" />,
        },
        {
          href: "/admin/tasks/recurring",
          label: dict.nav.recurringTasks,
          icon: <Repeat className="size-4" />,
        },
        {
          href: "/admin/submissions",
          label: dict.nav.submissions,
          icon: <ClipboardCheck className="size-4" />,
        },
        {
          href: "/admin/calendar",
          label: dict.nav.calendar,
          icon: <CalendarDays className="size-4" />,
        },
        {
          href: "/admin/reports",
          label: dict.nav.reports,
          icon: <BarChart3 className="size-4" />,
        },
        {
          href: "/admin/announcements",
          label: dict.nav.announcements,
          icon: <Megaphone className="size-4" />,
        },
        {
          href: "/admin/support",
          label: dict.nav.support,
          icon: <LifeBuoy className="size-4" />,
        },
        {
          href: "/admin/notifications",
          label: dict.nav.notifications,
          icon: <Bell className="size-4" />,
        },
      ];
    }

    return [
      {
        href: "/worker",
        label: dict.nav.overview,
        icon: <LayoutDashboard className="size-4" />,
      },
      {
        href: "/worker/tasks",
        label: dict.nav.myTasks,
        icon: <CheckSquare className="size-4" />,
      },
      {
        href: "/worker/calendar",
        label: dict.nav.calendar,
        icon: <CalendarDays className="size-4" />,
      },
      {
        href: "/worker/announcements",
        label: dict.nav.announcements,
        icon: <Megaphone className="size-4" />,
      },
      {
        href: "/worker/support",
        label: dict.nav.support,
        icon: <LifeBuoy className="size-4" />,
      },
      {
        href: "/worker/notifications",
        label: dict.nav.notifications,
        icon: <Bell className="size-4" />,
      },
    ];
  }, [role, dict]);

  const notificationsHref =
    role === "worker" ? "/worker/notifications" : "/admin/notifications";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-sidebar text-sidebar-foreground">
      <div>
        <div className="flex h-14 items-center justify-between border-b border-sidebar-border px-4">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex size-7 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
              W
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight">
                {dict.brand}
              </div>
              <div className="max-w-[140px] truncate text-[11px] text-muted-foreground">
                {companyName}
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1 text-muted-foreground hover:bg-sidebar-accent lg:hidden"
            aria-label="Close navigation"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav className="space-y-1 p-3" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/admin" &&
                item.href !== "/worker" &&
                item.href !== "/super-admin" &&
                !(
                  item.href === "/admin/tasks" &&
                  (pathname.startsWith("/admin/tasks/bulk") ||
                    pathname.startsWith("/admin/tasks/recurring"))
                ) &&
                pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                )}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-sidebar-border p-3">
        <div className="rounded-lg border border-sidebar-border bg-background/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold">{userName}</span>
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {employeeCode}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {userEmail}
          </p>
          <p className="mt-1 text-[11px] font-medium text-foreground">
            {dict.roles[role]}
          </p>
        </div>
        <form action={onSignOut} className="mt-2">
          <Button
            type="submit"
            variant="ghost"
            size="sm"
            className="w-full justify-start text-muted-foreground hover:text-foreground"
          >
            <LogOut className="size-4" />
            <span>{dict.nav.signOut}</span>
          </Button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-sidebar-border lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-sidebar-border bg-sidebar">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-border p-1.5 text-muted-foreground hover:bg-muted lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="size-4" />
            </button>
            <span className="text-xs font-medium text-muted-foreground">
              {dict.tagline}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                const nextLang: LanguageCode =
                  language === "en" ? "ta" : "en";
                await onSwitchLanguage(nextLang);
                router.refresh();
              }}
              title="Switch language (English / Tamil)"
            >
              <Languages className="size-3.5" />
              <span>{language === "en" ? "EN" : "தமிழ்"}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
            >
              {isDark ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
            </Button>

            <Link
              href={notificationsHref}
              className="relative inline-flex size-7 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Notifications"
            >
              <Bell className="size-3.5" />
              {unreadNotifications > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
                  {unreadNotifications > 9 ? "9+" : unreadNotifications}
                </span>
              ) : null}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
