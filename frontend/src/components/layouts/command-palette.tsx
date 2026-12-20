"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckSquare,
  CornerDownLeft,
  FolderKanban,
  Languages,
  Megaphone,
  Moon,
  Plus,
  Search,
  Sun,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { GlobalSearchItem } from "@/app/api/search/route";
import { isAdminRole } from "@/lib/permissions/roles";
import type { LanguageCode, UserRole } from "@/types/database";

export interface PaletteNavOption {
  id: string;
  label: string;
  group: string;
  href: string;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  navOptions: PaletteNavOption[];
  role: UserRole;
  isDark: boolean;
  language: LanguageCode;
  onToggleTheme: () => void;
  onSwitchLanguage: () => void;
}

interface CommandItem {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

function CommandPaletteDialog({
  onClose,
  navOptions,
  role,
  isDark,
  language,
  onToggleTheme,
  onSwitchLanguage,
}: Omit<CommandPaletteProps, "open">) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [remoteItems, setRemoteItems] = React.useState<GlobalSearchItem[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, []);

  React.useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const json = (await res.json()) as { items?: GlobalSearchItem[] };
        setRemoteItems(json.items ?? []);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setRemoteItems([]);
        }
      } finally {
        setSearching(false);
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const items = React.useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: CommandItem[] = [];

    for (const r of remoteItems) {
      list.push({
        id: r.id,
        group: "Search Results",
        label: r.title,
        subtitle: r.subtitle,
        icon:
          r.kind === "employee" ? (
            <Users className="size-3.5 text-muted-foreground" />
          ) : r.kind === "project" ? (
            <FolderKanban className="size-3.5 text-muted-foreground" />
          ) : r.kind === "announcement" ? (
            <Megaphone className="size-3.5 text-muted-foreground" />
          ) : (
            <CheckSquare className="size-3.5 text-muted-foreground" />
          ),
        onSelect: () => {
          onClose();
          router.push(r.href);
        },
      });
    }

    const quickActions: CommandItem[] = [];
    if (isAdminRole(role)) {
      quickActions.push(
        {
          id: "qa-new-task",
          group: "Quick Actions",
          label: "Allocate New Task",
          subtitle: "Open quick task assignment dialog",
          icon: <Plus className="size-3.5 text-muted-foreground" />,
          onSelect: () => {
            onClose();
            router.push("/admin/tasks?new=1");
          },
        },
        {
          id: "qa-bulk-import",
          group: "Quick Actions",
          label: "Import Tasks from Excel / CSV",
          subtitle: "Bulk allocation wizard",
          icon: <ArrowRight className="size-3.5 text-muted-foreground" />,
          onSelect: () => {
            onClose();
            router.push("/admin/tasks/bulk");
          },
        }
      );
    }

    quickActions.push(
      {
        id: "qa-theme",
        group: "Preferences",
        label: isDark ? "Switch to Light Theme" : "Switch to Dark Theme",
        icon: isDark ? (
          <Sun className="size-3.5 text-muted-foreground" />
        ) : (
          <Moon className="size-3.5 text-muted-foreground" />
        ),
        onSelect: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: "qa-lang",
        group: "Preferences",
        label:
          language === "en"
            ? "Switch Language to தமிழ் (Tamil)"
            : "Switch Language to English",
        icon: <Languages className="size-3.5 text-muted-foreground" />,
        onSelect: () => {
          onSwitchLanguage();
          onClose();
        },
      }
    );

    for (const qa of quickActions) {
      if (
        !q ||
        qa.label.toLowerCase().includes(q) ||
        (qa.subtitle?.toLowerCase().includes(q) ?? false)
      ) {
        list.push(qa);
      }
    }

    for (const nav of navOptions) {
      if (
        !q ||
        nav.label.toLowerCase().includes(q) ||
        nav.group.toLowerCase().includes(q)
      ) {
        list.push({
          id: nav.id,
          group: "Navigation",
          label: nav.label,
          subtitle: nav.group,
          icon: <ArrowRight className="size-3.5 text-muted-foreground" />,
          onSelect: () => {
            onClose();
            router.push(nav.href);
          },
        });
      }
    }

    return list;
  }, [
    query,
    remoteItems,
    role,
    isDark,
    language,
    navOptions,
    onClose,
    router,
    onToggleTheme,
    onSwitchLanguage,
  ]);

  const safeActiveIndex =
    items.length === 0 ? 0 : Math.min(activeIndex, items.length - 1);

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((idx) =>
          items.length === 0 ? 0 : (idx + 1) % items.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((idx) =>
          items.length === 0 ? 0 : (idx - 1 + items.length) % items.length
        );
      } else if (e.key === "Enter" && items[safeActiveIndex]) {
        e.preventDefault();
        items[safeActiveIndex].onSelect();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [items, safeActiveIndex, onClose]);

  function handleQueryChange(nextVal: string) {
    setQuery(nextVal);
    setActiveIndex(0);
    if (nextVal.trim().length < 2) {
      setRemoteItems([]);
      setSearching(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-3 pt-16 backdrop-blur-[2px] sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label="Global search and command palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="wf-fade-up w-full max-w-xl overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl">
        <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Search tasks, employees, projects, or jump to a page..."
            aria-label="Search commands and records"
            className="h-8 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {searching ? (
            <span className="text-[11px] text-muted-foreground">Searching…</span>
          ) : null}
          <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
            ESC
          </kbd>
        </div>

        <div role="listbox" className="max-h-80 overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              No matching pages, commands, or records found.
            </div>
          ) : (
            items.map((item, idx) => {
              const showGroupHeader =
                idx === 0 || items[idx - 1]?.group !== item.group;
              const isSelected = idx === safeActiveIndex;
              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader ? (
                    <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {item.group}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                      isSelected
                        ? "bg-accent text-accent-foreground"
                        : "hover:bg-accent/50"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {item.icon}
                      <div className="min-w-0">
                        <div className="truncate font-medium">{item.label}</div>
                        {item.subtitle ? (
                          <div className="truncate text-[11px] text-muted-foreground">
                            {item.subtitle}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    {isSelected ? (
                      <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" />
                    ) : null}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border bg-muted/30 px-3.5 py-2 text-[11px] text-muted-foreground">
          <span>Use ↑↓ arrows to navigate, Enter to open</span>
          <span>Role-scoped search active</span>
        </div>
      </div>
    </div>
  );
}

export function CommandPalette(props: CommandPaletteProps) {
  if (!props.open) return null;
  return <CommandPaletteDialog {...props} />;
}
