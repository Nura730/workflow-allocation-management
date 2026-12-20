import Link from "next/link";
import { Building2, CheckSquare, FolderKanban, Globe, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateOnly } from "@/lib/format";
import type { PlatformOrganizationOverview } from "@/types/database";

export default async function PlatformAdminPage() {
  const ctx = await requireRole(["super_admin"], "/super-admin/platform");
  const supabase = await createClient();

  const [{ data: platformRow }, { data: overviewRows, error: overviewErr }] =
    await Promise.all([
      supabase
        .from("platform_admins")
        .select("user_id, granted_at")
        .eq("user_id", ctx.userId)
        .maybeSingle(),
      supabase.rpc("get_platform_organizations_overview"),
    ]);

  const isPlatformOperator = Boolean(platformRow) && !overviewErr;
  const orgs = isPlatformOperator
    ? ((overviewRows as PlatformOrganizationOverview[]) ?? [])
    : [];

  const totalMembers = orgs.reduce((sum, o) => sum + Number(o.member_count), 0);
  const totalProjects = orgs.reduce(
    (sum, o) => sum + Number(o.project_count),
    0
  );
  const totalTasks = orgs.reduce((sum, o) => sum + Number(o.task_count), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Administration"
        description="Cross-organization SaaS governance protected independently from tenant-level admin roles."
        breadcrumbs={[
          { label: "Governance", href: "/super-admin" },
          { label: "Platform Admin" },
        ]}
        actions={
          <Link
            href="/super-admin"
            className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium hover:bg-muted"
          >
            Organization Governance
          </Link>
        }
      />

      {isPlatformOperator ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Organizations"
              value={orgs.length}
              hint="Isolated tenant workspaces"
              icon={<Globe className="size-4" />}
            />
            <StatCard
              label="Total Seats"
              value={totalMembers}
              hint="Active & invited members"
              icon={<Users className="size-4" />}
            />
            <StatCard
              label="Active Projects"
              value={totalProjects}
              hint="Across all tenants"
              icon={<FolderKanban className="size-4" />}
            />
            <StatCard
              label="Allocated Tasks"
              value={totalTasks}
              hint="Platform-wide workload"
              icon={<CheckSquare className="size-4" />}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Tenant Organizations Directory</CardTitle>
              <CardDescription>
                Real-time summary generated via security-definer platform RPC
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Organization</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Seats</TableHead>
                    <TableHead className="text-right">Projects</TableHead>
                    <TableHead className="text-right">Tasks</TableHead>
                    <TableHead>Created</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orgs.map((org) => (
                    <TableRow key={org.company_id}>
                      <TableCell>
                        <div className="font-medium">{org.company_name}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {org.company_slug}
                        </div>
                      </TableCell>
                      <TableCell className="capitalize">
                        {org.plan_id.replace("_", " ")}
                      </TableCell>
                      <TableCell>
                        <Badge className="border-border bg-muted uppercase text-foreground">
                          {org.subscription_status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {org.member_count}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {org.project_count}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {org.task_count}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateOnly(org.created_at, ctx.company.timezone)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="size-4 text-primary" />
                Tenant Isolation Enforced
              </CardTitle>
              <CardDescription>
                Your account holds organization-level Super Admin access for{" "}
                <span className="font-medium text-foreground">
                  {ctx.company.name}
                </span>
                , which is strictly isolated from other customer organizations.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-muted-foreground">
              <p>
                Cross-tenant visibility requires explicit platform operator
                authorization inside PostgreSQL table{" "}
                <code>public.platform_admins</code>. Without an entry in that
                table, PostgreSQL RLS and RPC policies prevent any organization
                administrator from reading another company&apos;s existence or
                metrics.
              </p>
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <p className="font-semibold text-foreground">
                  Your Accessible Organizations ({ctx.memberships.length})
                </p>
                <ul className="mt-2 space-y-1">
                  {ctx.memberships.map((m) => (
                    <li
                      key={m.companyId}
                      className="flex items-center justify-between"
                    >
                      <span>{m.companyName}</span>
                      <Badge className="border-border bg-background text-foreground">
                        {m.role}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
