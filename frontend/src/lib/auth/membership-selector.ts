import type {
  Company,
  CompanyMember,
  OrganizationMembershipSummary,
} from "@/types/database";

export type MemberWithCompany = CompanyMember & { company?: Company | null };

/**
 * Selects the active membership purely from the database-verified list of
 * memberships belonging to the authenticated user. Client-supplied company IDs
 * that do not match an authorized membership are ignored safely.
 */
export function selectActiveMembership(
  members: MemberWithCompany[],
  preferredCompanyId?: string | null
): MemberWithCompany | null {
  if (members.length === 0) return null;

  if (preferredCompanyId) {
    const requested = members.find(
      (m) => m.company_id === preferredCompanyId && m.status !== "suspended"
    );
    if (requested) return requested;
  }

  return members.find((m) => m.status === "active") ?? members[0] ?? null;
}

export function toOrganizationSummaries(
  members: MemberWithCompany[]
): OrganizationMembershipSummary[] {
  return members
    .filter((m) => Boolean(m.company))
    .map((m) => ({
      companyId: m.company_id,
      companyName: m.company?.name ?? "Workspace",
      companySlug: m.company?.slug ?? "",
      role: m.role,
      status: m.status,
      employeeCode: m.employee_code,
    }));
}
