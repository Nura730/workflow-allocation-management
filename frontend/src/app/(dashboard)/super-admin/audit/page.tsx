import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth/session";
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
import { formatDateTime } from "@/lib/format";

export default async function SuperAdminAuditPage() {
  const ctx = await requireRole(["super_admin"], "/super-admin/audit");
  const supabase = await createClient();

  const [{ data: audits }, { data: logins }, { data: members }] =
    await Promise.all([
      supabase
        .from("audit_events")
        .select("*")
        .eq("company_id", ctx.company.id)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("login_activity")
        .select("*")
        .eq("company_id", ctx.company.id)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("company_members")
        .select("user_id, full_name, employee_code")
        .eq("company_id", ctx.company.id),
    ]);

  const memberByUserId = new Map(
    (members ?? [])
      .filter((m) => m.user_id)
      .map((m) => [m.user_id as string, m])
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Audit &amp; Login Activity
        </h1>
        <p className="text-xs text-muted-foreground">
          Append-only record of administrative actions and authentication events.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Audit Events</CardTitle>
          <CardDescription>Latest 100 security &amp; operational events</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(audits ?? []).length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="h-20 text-center text-xs text-muted-foreground"
                  >
                    No audit events yet.
                  </TableCell>
                </TableRow>
              ) : (
                (audits ?? []).map((evt) => {
                  const actor = evt.actor_id
                    ? memberByUserId.get(evt.actor_id)
                    : null;
                  return (
                    <TableRow key={evt.id}>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateTime(evt.created_at, ctx.company.timezone)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {actor
                          ? `${actor.full_name} (${actor.employee_code})`
                          : "System"}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {evt.action}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {evt.target_type}
                      </TableCell>
                      <TableCell className="max-w-xs truncate font-mono text-[11px] text-muted-foreground">
                        {evt.after_data ? JSON.stringify(evt.after_data) : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Login Activity</CardTitle>
          <CardDescription>Recent sign-in telemetry</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>IP Address</TableHead>
                <TableHead>Device / User Agent</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(logins ?? []).length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="h-20 text-center text-xs text-muted-foreground"
                  >
                    No login records yet.
                  </TableCell>
                </TableRow>
              ) : (
                (logins ?? []).map((log) => {
                  const actor = memberByUserId.get(log.user_id);
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateTime(log.created_at, ctx.company.timezone)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {actor
                          ? `${actor.full_name} (${actor.employee_code})`
                          : log.user_id}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {log.event_type}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {log.ip_address ?? "—"}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                        {log.user_agent ?? "—"}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
