import { requireAuthContext } from "@/lib/auth/session";
import { NotificationsList } from "@/components/shared/notifications-list";

export default async function AdminNotificationsPage() {
  const ctx = await requireAuthContext("/admin/notifications");
  return (
    <NotificationsList userId={ctx.userId} timezone={ctx.company.timezone} />
  );
}
