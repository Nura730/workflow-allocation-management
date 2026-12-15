import { redirect } from "next/navigation";
import { requireAuthContext } from "@/lib/auth/session";
import { getDefaultDashboardPath } from "@/lib/permissions/roles";

export default async function DashboardIndexPage() {
  const ctx = await requireAuthContext();
  redirect(getDefaultDashboardPath(ctx.role));
}
