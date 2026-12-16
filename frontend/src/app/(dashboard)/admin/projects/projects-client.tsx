"use client";

import * as React from "react";
import { Building2, FolderPlus } from "lucide-react";
import {
  createClientAction,
  createProjectAction,
  updateProjectStatusAction,
} from "@/features/projects/actions";
import type { ActionState } from "@/features/auth/actions";
import { formatDateOnly } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { ProjectStatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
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
import type { Client, CompanyMember, Project } from "@/types/database";

export interface ProjectSummaryRow extends Project {
  clientName: string;
  managerName: string;
  totalTasks: number;
  approvedTasks: number;
}

export function ProjectsClient({
  projects,
  clients,
  managers,
  timezone,
}: {
  projects: ProjectSummaryRow[];
  clients: Client[];
  managers: CompanyMember[];
  timezone: string;
}) {
  const toast = useToast();
  const [projectOpen, setProjectOpen] = React.useState(false);
  const [clientOpen, setClientOpen] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [archiveTarget, setArchiveTarget] = React.useState<{
    id: string;
    name: string;
  } | null>(null);
  const [archivePending, setArchivePending] = React.useState(false);
  const [projState, setProjState] = React.useState<ActionState>({});
  const [projPending, setProjPending] = React.useState(false);
  const [cliState, setCliState] = React.useState<ActionState>({});
  const [cliPending, setCliPending] = React.useState(false);

  async function handleCreateProject(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const fd = new FormData(formEl);
    setProjPending(true);
    try {
      const res = await createProjectAction({}, fd);
      setProjState(res);
      if (res.success) {
        toast.success("Project created", res.success);
        formEl.reset();
        setProjectOpen(false);
      } else if (res.error) {
        toast.error("Could not create project", res.error);
      }
    } finally {
      setProjPending(false);
    }
  }

  async function handleCreateClient(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const fd = new FormData(formEl);
    setCliPending(true);
    try {
      const res = await createClientAction({}, fd);
      setCliState(res);
      if (res.success) {
        toast.success("Client added", res.success);
        formEl.reset();
        setClientOpen(false);
      } else if (res.error) {
        toast.error("Could not add client", res.error);
      }
    } finally {
      setCliPending(false);
    }
  }

  async function handleConfirmArchive() {
    if (!archiveTarget) return;
    setArchivePending(true);
    try {
      const fd = new FormData();
      fd.set("projectId", archiveTarget.id);
      fd.set("status", "archived");
      await updateProjectStatusAction(fd);
      toast.success("Project archived", `"${archiveTarget.name}" moved to archive.`);
      setArchiveTarget(null);
    } finally {
      setArchivePending(false);
    }
  }

  const visibleProjects = React.useMemo(
    () =>
      projects.filter((p) =>
        statusFilter === "all" ? true : p.status === statusFilter
      ),
    [projects, statusFilter]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects & Clients"
        description="Organize allocations under clients, assign managers, and monitor completion progress."
        breadcrumbs={[
          { label: "Operations", href: "/admin" },
          { label: "Projects & Clients" },
        ]}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setClientOpen(true)}
            >
              <Building2 className="size-3.5" />
              Add Client
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setProjectOpen(true)}
            >
              <FolderPlus className="size-3.5" />
              New Project
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Projects ({visibleProjects.length})</CardTitle>
            <CardDescription>
              Progress is computed directly from approved vs total project
              tasks.
            </CardDescription>
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 w-36"
            aria-label="Filter projects by status"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="archived">Archived</option>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Manager</TableHead>
                <TableHead>Deadline</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleProjects.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="h-24 text-center text-xs text-muted-foreground"
                  >
                    No projects found. Create a project to group tasks.
                  </TableCell>
                </TableRow>
              ) : (
                visibleProjects.map((p) => {
                  const pct =
                    p.totalTasks > 0
                      ? Math.round((p.approvedTasks / p.totalTasks) * 100)
                      : 0;
                  return (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="font-medium">{p.name}</div>
                        {p.description ? (
                          <div className="max-w-xs truncate text-xs text-muted-foreground">
                            {p.description}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {p.clientName}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {p.managerName}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateOnly(p.deadline, timezone)}
                      </TableCell>
                      <TableCell>
                        <div className="w-28 space-y-1">
                          <div className="flex justify-between text-[11px] text-muted-foreground">
                            <span>
                              {p.approvedTasks}/{p.totalTasks}
                            </span>
                            <span>{pct}%</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full bg-primary transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <ProjectStatusBadge status={p.status} />
                      </TableCell>
                      <TableCell>
                        <form action={updateProjectStatusAction} className="flex items-center gap-1.5">
                          <input type="hidden" name="projectId" value={p.id} />
                          {p.status === "active" ? (
                            <>
                              <Button
                                type="submit"
                                name="status"
                                value="completed"
                                variant="outline"
                                size="xs"
                              >
                                Complete
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                onClick={() =>
                                  setArchiveTarget({ id: p.id, name: p.name })
                                }
                              >
                                Archive
                              </Button>
                            </>
                          ) : (
                            <Button
                              type="submit"
                              name="status"
                              value="active"
                              variant="outline"
                              size="xs"
                            >
                              Reopen
                            </Button>
                          )}
                        </form>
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
          <CardTitle>Clients ({clients.length})</CardTitle>
          <CardDescription>External or internal client accounts.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Client Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="h-20 text-center text-xs text-muted-foreground"
                  >
                    No clients added yet.
                  </TableCell>
                </TableRow>
              ) : (
                clients.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {c.contact_name || "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {c.contact_email || "—"}
                    </TableCell>
                    <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                      {c.notes || "—"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Modal
        open={projectOpen}
        onClose={() => setProjectOpen(false)}
        title="New Project"
        description="Create a project and optionally assign a client and manager."
      >
        <form onSubmit={handleCreateProject} className="space-y-3.5">
          {projState.error ? (
            <Alert variant="destructive">{projState.error}</Alert>
          ) : null}
          {projState.success ? (
            <Alert variant="success">{projState.success}</Alert>
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="proj-name">Project Name</Label>
            <Input id="proj-name" name="name" required />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="clientId">Client</Label>
              <Select id="clientId" name="clientId" defaultValue="">
                <option value="">Internal / No Client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="managerId">Project Manager</Label>
              <Select id="managerId" name="managerId" defaultValue="">
                <option value="">Unassigned</option>
                {managers
                  .filter((m) => m.user_id)
                  .map((m) => (
                    <option key={m.id} value={m.user_id!}>
                      {m.full_name} ({m.employee_code})
                    </option>
                  ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="proj-deadline">Target Deadline</Label>
            <Input id="proj-deadline" name="deadline" type="date" />
          </div>

          <div className="space-y-1">
            <Label htmlFor="proj-desc">Description</Label>
            <Textarea id="proj-desc" name="description" rows={3} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setProjectOpen(false)}
            >
              Close
            </Button>
            <Button type="submit" loading={projPending}>
              {projPending ? "Creating..." : "Create Project"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={clientOpen}
        onClose={() => setClientOpen(false)}
        title="Add Client"
        description="Register a client organization."
      >
        <form onSubmit={handleCreateClient} className="space-y-3.5">
          {cliState.error ? (
            <Alert variant="destructive">{cliState.error}</Alert>
          ) : null}
          {cliState.success ? (
            <Alert variant="success">{cliState.success}</Alert>
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="cli-name">Client Name</Label>
            <Input id="cli-name" name="name" required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="contactName">Contact Person</Label>
              <Input id="contactName" name="contactName" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="contactEmail">Contact Email</Label>
              <Input id="contactEmail" name="contactEmail" type="email" />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="cli-notes">Notes</Label>
            <Textarea id="cli-notes" name="notes" rows={2} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setClientOpen(false)}
            >
              Close
            </Button>
            <Button type="submit" loading={cliPending}>
              {cliPending ? "Saving..." : "Add Client"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleConfirmArchive}
        loading={archivePending}
        title={`Archive project "${archiveTarget?.name ?? ""}"?`}
        description="Archived projects are hidden from active task assignment dropdowns. Existing task history remains preserved."
        confirmLabel="Archive Project"
      />
    </div>
  );
}
