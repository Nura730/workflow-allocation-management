import { createClient } from "@/lib/supabase/server";
import { NotificationBellClient } from "@/components/layouts/notification-bell";
import type { UserRole } from "@/types/database";

export async function NotificationBellServer({
  userId,
  role,
  timezone,
}: {
  userId: string;
  role: UserRole;
  timezone: string;
}) {
  const supabase = await createClient();
  const notificationsHref =
    role === "worker" ? "/worker/notifications" : "/admin/notifications";

  const [{ count }, { data: recent }] = await Promise.all([
    supabase
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("is_read", false),
    supabase
      .from("notifications")
      .select("id, title, message, link, is_read, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(6),
  ]);

  return (
    <NotificationBellClient
      userId={userId}
      initialUnreadCount={count ?? 0}
      initialItems={recent ?? []}
      notificationsHref={notificationsHref}
      timezone={timezone}
    />
  );
}
