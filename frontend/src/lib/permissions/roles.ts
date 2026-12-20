import type { MemberStatus, TaskStatus, UserRole } from "@/types/database";

export const ALL_USER_ROLES: UserRole[] = [
  "super_admin",
  "owner",
  "admin",
  "manager",
  "team_lead",
  "worker",
];

/**
 * Operational staff who can access the `/admin` workspace.
 */
export const ADMIN_PANEL_ROLES: UserRole[] = [
  "super_admin",
  "owner",
  "admin",
  "manager",
  "team_lead",
];

/**
 * Management tiers permitted to administer employees, departments, clients,
 * projects, and company-wide announcements.
 */
export const MANAGEMENT_ROLES: UserRole[] = [
  "super_admin",
  "owner",
  "admin",
  "manager",
];

/**
 * Roles permitted to manage workspace billing, plans, and governance settings.
 */
export const BILLING_ROLES: UserRole[] = ["super_admin", "owner", "admin"];

export function isAdminRole(role: UserRole): boolean {
  return ADMIN_PANEL_ROLES.includes(role);
}

export function isSuperAdmin(role: UserRole): boolean {
  return role === "super_admin";
}

export function isOrganizationOwner(role: UserRole): boolean {
  return role === "super_admin" || role === "owner";
}

export function isGovernanceAdmin(role: UserRole): boolean {
  return role === "super_admin" || role === "owner" || role === "admin";
}

const ROLE_RANK: Record<UserRole, number> = {
  super_admin: 6,
  owner: 5,
  admin: 4,
  manager: 3,
  team_lead: 2,
  worker: 1,
};

export function getRoleRank(role: UserRole): number {
  return ROLE_RANK[role] ?? 1;
}

/**
 * Role management hierarchy:
 * - super_admin: all roles
 * - owner: all org roles except super_admin
 * - admin: manager, team_lead, worker
 * - manager: team_lead, worker
 * - team_lead / worker: cannot manage other members' roles
 */
export function canManageMemberRole(
  actorRole: UserRole,
  targetRole: UserRole
): boolean {
  if (actorRole === "super_admin") return true;
  if (actorRole === "owner") return targetRole !== "super_admin";
  if (actorRole === "admin") {
    return (
      targetRole === "manager" ||
      targetRole === "team_lead" ||
      targetRole === "worker"
    );
  }
  if (actorRole === "manager") {
    return targetRole === "team_lead" || targetRole === "worker";
  }
  return false;
}

export function getAssignableRoles(actorRole: UserRole): UserRole[] {
  return ALL_USER_ROLES.filter((role) => canManageMemberRole(actorRole, role));
}

export function getDefaultDashboardPath(role: UserRole): string {
  switch (role) {
    case "super_admin":
      return "/super-admin";
    case "owner":
    case "admin":
    case "manager":
    case "team_lead":
      return "/admin";
    case "worker":
      return "/worker";
  }
}

export function canAccessRoutePrefix(
  role: UserRole,
  pathname: string
): boolean {
  if (pathname.startsWith("/super-admin")) {
    return role === "super_admin";
  }
  if (pathname.startsWith("/admin/billing")) {
    return isGovernanceAdmin(role);
  }
  if (pathname.startsWith("/admin")) {
    return isAdminRole(role);
  }
  if (pathname.startsWith("/worker")) {
    return true;
  }
  return true;
}

export function canWorkerTransitionTask(
  currentStatus: TaskStatus,
  nextStatus: TaskStatus
): boolean {
  if (
    (currentStatus === "assigned" || currentStatus === "changes_requested") &&
    (nextStatus === "in_progress" || nextStatus === "submitted")
  ) {
    return true;
  }
  if (currentStatus === "in_progress" && nextStatus === "submitted") {
    return true;
  }
  return false;
}

export function isTaskOverdue(
  deadlineIso: string,
  status: TaskStatus,
  now: Date = new Date()
): boolean {
  if (status === "approved" || status === "cancelled") {
    return false;
  }
  return new Date(deadlineIso).getTime() < now.getTime();
}

export function resolveSessionRedirect(params: {
  hasUser: boolean;
  hasMember: boolean;
  hasCompany: boolean;
  role: UserRole | null;
  status: MemberStatus | null;
  currentPath?: string;
}): string | null {
  if (!params.hasUser) return "/login";
  if (!params.hasMember || !params.hasCompany || !params.role) {
    return "/onboarding";
  }
  if (params.status === "suspended") return "/suspended";
  if (params.status === "invited") return "/onboarding";
  if (
    params.currentPath &&
    !canAccessRoutePrefix(params.role, params.currentPath)
  ) {
    return getDefaultDashboardPath(params.role);
  }
  return null;
}
