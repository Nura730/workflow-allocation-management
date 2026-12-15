import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/tasks/actions";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export async function NotificationsList({
  userId,
  timezone,
}: {
  userId: string;
  timezone: string;
}) {
  const supabase = await createClient();
  const { data: items } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);

  const notifications = items ?? [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Notifications</h1>
          <p className="text-xs text-muted-foreground">
            {unreadCount} unread notification{unreadCount === 1 ? "" : "s"}.
          </p>
        </div>
        {unreadCount > 0 ? (
          <form action={markAllNotificationsReadAction}>
            <Button type="submit" variant="outline" size="sm">
              <CheckCheck className="size-3.5" />
              Mark all as read
            </Button>
          </form>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Inbox</CardTitle>
          <CardDescription>
            Assignments, submissions, reviews, and request updates.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center py-8 text-center text-xs text-muted-foreground">
              <Bell className="mb-2 size-5" />
              No notifications yet.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between ${
                  n.is_read ? "opacity-75" : ""
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    {!n.is_read ? (
                      <span className="size-2 rounded-full bg-primary" />
                    ) : null}
                    <span className="text-sm font-medium">{n.title}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {n.message}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {formatDateTime(n.created_at, timezone)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {n.link ? (
                    <Link
                      href={n.link}
                      className="rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                    >
                      Open
                    </Link>
                  ) : null}
                  {!n.is_read ? (
                    <form action={markNotificationReadAction}>
                      <input type="hidden" name="notificationId" value={n.id} />
                      <Button type="submit" variant="ghost" size="xs">
                        Mark read
                      </Button>
                    </form>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
