import type { MemberStatus, TaskStatus, UserRole } from "@/types/database";

export function isAdminRole(role: UserRole): boolean {
  return role === "super_admin" || role === "admin";
}

export function isSuperAdmin(role: UserRole): boolean {
  return role === "super_admin";
}

/**
 * Admins may only manage workers. Super Admins may manage all roles.
 */
export function canManageMemberRole(
  actorRole: UserRole,
  targetRole: UserRole
): boolean {
  if (actorRole === "super_admin") return true;
  if (actorRole === "admin") return targetRole === "worker";
  return false;
}

export function getDefaultDashboardPath(role: UserRole): string {
  switch (role) {
    case "super_admin":
      return "/super-admin";
    case "admin":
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
  if (pathname.startsWith("/admin")) {
    return role === "super_admin" || role === "admin";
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
  if (params.currentPath && !canAccessRoutePrefix(params.role, params.currentPath)) {
    return getDefaultDashboardPath(params.role);
  }
  return null;
}
