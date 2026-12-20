import Link from "next/link";
import {
  Activity,
  CheckSquare,
  FolderKanban,
  KeyRound,
  ShieldCheck,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { getDictionary } from "@/lib/i18n/dictionary";
import { isAdminRole } from "@/lib/permissions/roles";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MemberStatusBadge } from "@/components/shared/status-badge";
import { CompanySettingsForm } from "./company-settings-form";
import { formatDateTime } from "@/lib/format";

export default async function SuperAdminPage() {
  const ctx = await requireRole(["super_admin"], "/super-admin");
  const supabase = await createClient();

  const [
    { data: members },
    { count: projectCount },
    { count: taskCount },
    { data: recentAudits },
    { data: recentLogins },
  ] = await Promise.all([
    supabase
      .from("company_members")
      .select("id, full_name, email, role, employee_code, status, created_at")
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("projects")
      .select("*", { count: "exact", head: true })
      .eq("company_id", ctx.company.id),
    supabase
      .from("tasks")
      .select("*", { count: "exact", head: true })
      .eq("company_id", ctx.company.id),
    supabase
      .from("audit_events")
      .select("id, action, target_type, created_at")
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("login_activity")
      .select("id, event_type, ip_address, created_at")
      .eq("company_id", ctx.company.id)
      .order("created_at", { ascending: false })
      .limit(6),
  ]);

  const allMembers = members ?? [];
  const admins = allMembers.filter((m) => isAdminRole(m.role as never));
  const rolesDict = getDictionary(ctx.language).roles;
  const suspendedCount = allMembers.filter((m) => m.status === "suspended").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Super Admin Console"
        description={`Company governance, administrator oversight, and security configuration for ${ctx.company.name}.`}
        actions={
          <>
            <Link
              href="/admin"
              className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
            >
              Open Operations Desk
            </Link>
            <Link
              href="/super-admin/audit"
              className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              View Audit Logs
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Members"
          value={allMembers.length}
          hint={`${admins.length} admins · ${suspendedCount} suspended`}
          icon={<Users className="size-4" />}
          href="/admin/employees"
        />
        <StatCard
          label="Total Projects"
          value={projectCount ?? 0}
          icon={<FolderKanban className="size-4" />}
          href="/admin/projects"
        />
        <StatCard
          label="Total Tasks"
          value={taskCount ?? 0}
          icon={<CheckSquare className="size-4" />}
          href="/admin/tasks"
        />
        <StatCard
          label="Authentication"
          value="Email + Password"
          tone="success"
          icon={<ShieldCheck className="size-4" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Company &amp; Defaults</CardTitle>
            <CardDescription>
              Configure tenant defaults, employee ID prefixing, language, and
              company timezone.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CompanySettingsForm company={ctx.company} />
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Administrators ({admins.length})</CardTitle>
            <CardDescription>
              Users with privileged operational access.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {admins.map((admin) => (
              <Link
                key={admin.id}
                href={`/admin/employees/${admin.id}`}
                className="flex items-center justify-between rounded-lg border border-border p-3 transition-colors hover:bg-muted/40"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">
                      {admin.full_name}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {admin.employee_code}
                    </span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {admin.email} ·{" "}
                    {rolesDict[admin.role as keyof typeof rolesDict] ?? admin.role}
                  </p>
                </div>
                <MemberStatusBadge status={admin.status} />
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Audit Events</CardTitle>
              <CardDescription>
                Immutable trail of administrative and security events.
              </CardDescription>
            </div>
            <Link
              href="/super-admin/audit"
              className="text-xs font-medium text-foreground hover:underline"
            >
              Full log
            </Link>
          </CardHeader>
          <CardContent>
            {(recentAudits ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No audit events recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {(recentAudits ?? []).map((evt) => (
                  <div
                    key={evt.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Activity className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate font-mono font-medium">
                        {evt.action}
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        ({evt.target_type})
                      </span>
                    </div>
                    <span className="shrink-0 text-muted-foreground">
                      {formatDateTime(evt.created_at, ctx.company.timezone)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Login Activity</CardTitle>
              <CardDescription>Latest authentication sign-ins.</CardDescription>
            </div>
            <Link
              href="/super-admin/audit"
              className="text-xs font-medium text-foreground hover:underline"
            >
              Inspect
            </Link>
          </CardHeader>
          <CardContent>
            {(recentLogins ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No recent login events recorded.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {(recentLogins ?? []).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <KeyRound className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="font-mono font-medium">
                        {log.event_type}
                      </span>
                      {log.ip_address ? (
                        <span className="text-muted-foreground">
                          · {log.ip_address}
                        </span>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-muted-foreground">
                      {formatDateTime(log.created_at, ctx.company.timezone)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
