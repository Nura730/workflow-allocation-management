"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/tasks/actions";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

export interface BellNotificationItem {
  id: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export function NotificationBellClient({
  userId,
  initialUnreadCount,
  initialItems,
  notificationsHref,
  timezone,
}: {
  userId: string;
  initialUnreadCount: number;
  initialItems: BellNotificationItem[];
  notificationsHref: string;
  timezone: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [liveItems, setLiveItems] = React.useState<BellNotificationItem[]>([]);
  const [locallyReadIds, setLocallyReadIds] = React.useState<string[]>([]);
  const [markedAllRead, setMarkedAllRead] = React.useState(false);
  const [busyAll, setBusyAll] = React.useState(false);
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onPointerDown(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  // Lightweight live notification updates scoped strictly to current user
  React.useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`wf-notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as BellNotificationItem | undefined;
          if (!row?.id) return;
          setMarkedAllRead(false);
          setLiveItems((prev) =>
            prev.some((p) => p.id === row.id) ? prev : [row, ...prev]
          );
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  const readSet = React.useMemo(
    () => new Set(locallyReadIds),
    [locallyReadIds]
  );

  const items = React.useMemo(() => {
    const seen = new Set<string>();
    const merged: BellNotificationItem[] = [];
    for (const item of [...liveItems, ...initialItems]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push({
        ...item,
        is_read: markedAllRead || item.is_read || readSet.has(item.id),
      });
    }
    return merged.slice(0, 6);
  }, [liveItems, initialItems, markedAllRead, readSet]);

  const liveNewUnread = liveItems.filter(
    (item) =>
      !item.is_read &&
      !readSet.has(item.id) &&
      !initialItems.some((init) => init.id === item.id)
  ).length;

  const initialMarkedLocally = initialItems.filter(
    (item) => !item.is_read && readSet.has(item.id)
  ).length;

  const unreadCount = markedAllRead
    ? liveNewUnread
    : Math.max(0, initialUnreadCount + liveNewUnread - initialMarkedLocally);

  async function handleMarkRead(id: string) {
    const target = items.find((i) => i.id === id);
    if (!target || target.is_read) return;
    setLocallyReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    const fd = new FormData();
    fd.set("notificationId", id);
    await markNotificationReadAction(fd);
    router.refresh();
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0) return;
    setBusyAll(true);
    try {
      setMarkedAllRead(true);
      await markAllNotificationsReadAction();
      toast.success("All notifications marked as read");
      router.refresh();
    } finally {
      setBusyAll(false);
    }
  }

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative inline-flex size-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell className="size-4" />
        {unreadCount > 0 ? (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white tabular-nums">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Recent notifications"
          className="wf-fade-up fixed top-14 right-3 left-3 z-50 rounded-xl border border-border bg-popover text-popover-foreground shadow-xl sm:absolute sm:top-10 sm:right-0 sm:left-auto sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <div>
              <p className="text-xs font-semibold">Notifications</p>
              <p className="text-[11px] text-muted-foreground">
                {unreadCount} unread
              </p>
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 ? (
                <button
                  type="button"
                  disabled={busyAll}
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                >
                  <CheckCheck className="size-3" />
                  Mark all read
                </button>
              ) : null}
            </div>
          </div>

          <div className="max-h-80 divide-y divide-border overflow-y-auto">
            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-muted-foreground">
                <Bell className="mb-2 size-4 opacity-60" />
                You are all caught up.
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "flex items-start justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-muted/40",
                    item.is_read ? "opacity-75" : ""
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {!item.is_read ? (
                        <span className="size-1.5 shrink-0 rounded-full bg-brand" />
                      ) : null}
                      <p className="truncate font-medium">{item.title}</p>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                      {item.message}
                    </p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      {formatDateTime(item.created_at, timezone)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {item.link ? (
                      <Link
                        href={item.link}
                        onClick={() => {
                          setOpen(false);
                          if (!item.is_read) void handleMarkRead(item.id);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[11px] font-medium hover:bg-muted"
                      >
                        Open
                        <ExternalLink className="size-2.5" />
                      </Link>
                    ) : null}
                    {!item.is_read ? (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(item.id)}
                        className="text-[10px] text-muted-foreground hover:text-foreground hover:underline"
                      >
                        Mark read
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-border px-4 py-2 text-center">
            <Link
              href={notificationsHref}
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-foreground hover:underline"
            >
              Open Notification Inbox
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
