import { requireAuthContext } from "@/lib/auth/session";
import { NotificationsList } from "@/components/shared/notifications-list";

export default async function WorkerNotificationsPage() {
  const ctx = await requireAuthContext("/worker/notifications");
  return (
    <NotificationsList userId={ctx.userId} timezone={ctx.company.timezone} />
  );
}
