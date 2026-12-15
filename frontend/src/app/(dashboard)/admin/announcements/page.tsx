import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import {
  AdminAnnouncementsClient,
  type AdminAnnouncementRow,
} from "./announcements-client";
import type { Announcement, Department } from "@/types/database";

export default async function AdminAnnouncementsPage() {
  const ctx = await requireRole(["super_admin", "admin"], "/admin/announcements");
  const supabase = await createClient();

  const [{ data: announcements }, { data: departments }, { data: views }] =
    await Promise.all([
      supabase
        .from("announcements")
        .select("*")
        .eq("company_id", ctx.company.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("departments")
        .select("*")
        .eq("company_id", ctx.company.id)
        .order("name", { ascending: true }),
      supabase
        .from("announcement_views")
        .select("announcement_id")
        .eq("company_id", ctx.company.id),
    ]);

  const countMap = new Map<string, number>();
  for (const v of views ?? []) {
    countMap.set(v.announcement_id, (countMap.get(v.announcement_id) ?? 0) + 1);
  }

  const rows: AdminAnnouncementRow[] = ((announcements as Announcement[]) ?? []).map(
    (a) => ({
      ...a,
      readCount: countMap.get(a.id) ?? 0,
    })
  );

  return (
    <AdminAnnouncementsClient
      announcements={rows}
      departments={(departments as Department[]) ?? []}
      timezone={ctx.company.timezone}
    />
  );
}
