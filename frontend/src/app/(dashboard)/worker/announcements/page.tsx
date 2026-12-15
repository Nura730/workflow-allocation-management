import { createClient } from "@/lib/supabase/server";
import { requireAuthContext } from "@/lib/auth/session";
import {
  WorkerAnnouncementsClient,
  type WorkerAnnouncementRow,
} from "./worker-announcements-client";
import type { Announcement } from "@/types/database";

export default async function WorkerAnnouncementsPage() {
  const ctx = await requireAuthContext("/worker/announcements");
  const supabase = await createClient();

  const [{ data: announcements }, { data: views }] = await Promise.all([
    supabase
      .from("announcements")
      .select("*")
      .eq("company_id", ctx.company.id)
      .in("status", ["published", "scheduled"])
      .order("published_at", { ascending: false }),
    supabase
      .from("announcement_views")
      .select("announcement_id")
      .eq("user_id", ctx.userId),
  ]);

  const nowIso = new Date().toISOString();
  const readSet = new Set((views ?? []).map((v) => v.announcement_id));

  // Filter strictly in-window announcements on top of RLS
  const visible: WorkerAnnouncementRow[] = (
    (announcements as Announcement[]) ?? []
  )
    .filter((a) => {
      if (a.published_at && a.published_at > nowIso) return false;
      if (a.expires_at && a.expires_at <= nowIso) return false;
      if (a.target_scope === "departments") {
        return Boolean(
          ctx.member.department_id &&
            (a.target_department_ids ?? []).includes(ctx.member.department_id)
        );
      }
      return true;
    })
    .map((a) => ({
      ...a,
      isRead: readSet.has(a.id),
    }));

  return (
    <WorkerAnnouncementsClient
      announcements={visible}
      timezone={ctx.company.timezone}
    />
  );
}
