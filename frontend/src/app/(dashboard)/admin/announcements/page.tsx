import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_PANEL_ROLES } from "@/lib/permissions/roles";
import {
  AdminAnnouncementsClient,
  type AdminAnnouncementRow,
} from "./announcements-client";
import type { Announcement, Department } from "@/types/database";

export default async function AdminAnnouncementsPage() {
  const ctx = await requireRole(ADMIN_PANEL_ROLES, "/admin/announcements");
  const supabase = await createClient();

  const [{ data: announcements }, { data: departments }] = await Promise.all([
    supabase
      .from("announcements")
      .select("*")
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("departments")
      .select("id, company_id, name, description, created_at")
      .eq("company_id", ctx.company.id)
      .order("name", { ascending: true }),
  ]);

  const announcementList = (announcements as Announcement[]) ?? [];
  const announcementIds = announcementList.map((a) => a.id);

  const { data: views } =
    announcementIds.length > 0
      ? await supabase
          .from("announcement_views")
          .select("announcement_id")
          .eq("company_id", ctx.company.id)
          .in("announcement_id", announcementIds)
      : { data: [] as { announcement_id: string }[] };

  const countMap = new Map<string, number>();
  for (const v of views ?? []) {
    countMap.set(v.announcement_id, (countMap.get(v.announcement_id) ?? 0) + 1);
  }

  const rows: AdminAnnouncementRow[] = announcementList.map((a) => ({
    ...a,
    readCount: countMap.get(a.id) ?? 0,
  }));

  return (
    <AdminAnnouncementsClient
      announcements={rows}
      departments={(departments as Department[]) ?? []}
      timezone={ctx.company.timezone}
    />
  );
}
