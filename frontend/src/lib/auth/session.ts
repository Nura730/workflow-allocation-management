import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getDefaultDashboardPath,
  resolveSessionRedirect,
} from "@/lib/permissions/roles";
import {
  selectActiveMembership,
  toOrganizationSummaries,
  type MemberWithCompany,
} from "@/lib/auth/membership-selector";
import type {
  Company,
  CompanyMember,
  LanguageCode,
  OrganizationMembershipSummary,
  Profile,
  UserRole,
} from "@/types/database";

export const ACTIVE_ORG_COOKIE = "wf_company_id";

export interface AuthContext {
  userId: string;
  email: string;
  profile: Profile | null;
  member: CompanyMember | null;
  company: Company | null;
  role: UserRole | null;
  language: LanguageCode;
  memberships: OrganizationMembershipSummary[];
}

export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const cookieStore = await cookies();
  const preferredCompanyId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value ?? null;

  const [{ data: profile }, { data: initialMembers }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("company_members")
      .select("*, department:departments(*), company:companies(*)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
  ]);

  let allMembers = ((initialMembers ?? []) as MemberWithCompany[]).filter(Boolean);

  // Auto-claim any pre-provisioned invited membership matching the signed-in email
  if (allMembers.length === 0) {
    await supabase.rpc("claim_pending_membership");
    const { data: claimedMembers } = await supabase
      .from("company_members")
      .select("*, department:departments(*), company:companies(*)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });
    allMembers = ((claimedMembers ?? []) as MemberWithCompany[]).filter(Boolean);
  }

  const rawMember = selectActiveMembership(allMembers, preferredCompanyId);

  let company: Company | null = rawMember?.company ?? null;
  if (rawMember && !company) {
    const { data: companyData } = await supabase
      .from("companies")
      .select("*")
      .eq("id", rawMember.company_id)
      .maybeSingle();
    company = (companyData as Company | null) ?? null;
  }

  const member: CompanyMember | null = rawMember
    ? (({ company: _ignoredCompany, ...rest }) => {
        void _ignoredCompany;
        return rest as CompanyMember;
      })(rawMember)
    : null;

  const langCookie = cookieStore.get("wf_lang")?.value;
  const language: LanguageCode =
    langCookie === "ta" || langCookie === "en"
      ? langCookie
      : profile?.preferred_language === "ta"
        ? "ta"
        : company?.default_language === "ta"
          ? "ta"
          : "en";

  const role = member?.role ?? null;
  const memberships = toOrganizationSummaries(allMembers);

  return {
    userId: user.id,
    email: user.email ?? "",
    profile: (profile as Profile | null) ?? null,
    member,
    company,
    role,
    language,
    memberships,
  };
});

export interface ActiveAuthContext extends AuthContext {
  member: CompanyMember;
  company: Company;
  role: UserRole;
}

export async function requireAuthContext(
  currentPath?: string
): Promise<ActiveAuthContext> {
  const ctx = await getAuthContext();
  const redirectTo = resolveSessionRedirect({
    hasUser: Boolean(ctx),
    hasMember: Boolean(ctx?.member),
    hasCompany: Boolean(ctx?.company),
    role: ctx?.role ?? null,
    status: ctx?.member?.status ?? null,
    currentPath,
  });

  if (redirectTo) {
    redirect(redirectTo);
  }
  return ctx as ActiveAuthContext;
}

export async function requireRole(
  allowedRoles: UserRole[],
  currentPath?: string
): Promise<ActiveAuthContext> {
  const ctx = await requireAuthContext(currentPath);
  if (!allowedRoles.includes(ctx.role)) {
    redirect(getDefaultDashboardPath(ctx.role));
  }
  return ctx;
}

export async function recordLoginActivity(
  userId: string,
  companyId: string | null,
  eventType: string = "login"
) {
  try {
    const supabase = await createClient();
    const headerStore = await headers();
    const forwarded = headerStore.get("x-forwarded-for");
    const ipAddress = forwarded ? forwarded.split(",")[0]?.trim() : null;
    const userAgent = headerStore.get("user-agent") ?? null;

    await supabase.from("login_activity").insert({
      user_id: userId,
      company_id: companyId,
      event_type: eventType,
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  } catch {
    // Non-blocking audit telemetry
  }
}
