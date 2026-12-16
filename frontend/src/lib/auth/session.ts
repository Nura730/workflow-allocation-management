import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  canAccessRoutePrefix,
  getDefaultDashboardPath,
} from "@/lib/permissions/roles";
import type {
  Company,
  CompanyMember,
  LanguageCode,
  Profile,
  UserRole,
} from "@/types/database";

export interface AuthContext {
  userId: string;
  email: string;
  profile: Profile | null;
  member: CompanyMember | null;
  company: Company | null;
  role: UserRole | null;
  language: LanguageCode;
  aal: "aal1" | "aal2" | null;
  mfaRequired: boolean;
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

  const [{ data: profile }, { data: initialMembers }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("company_members")
      .select("*, department:departments(*), company:companies(*)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1),
  ]);

  type MemberWithCompany = CompanyMember & { company?: Company | null };
  let rawMember = (initialMembers?.[0] as MemberWithCompany | undefined) ?? null;

  // Auto-claim any pre-provisioned invited membership matching the signed-in email
  if (!rawMember) {
    await supabase.rpc("claim_pending_membership");
    const { data: claimedMembers } = await supabase
      .from("company_members")
      .select("*, department:departments(*), company:companies(*)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1);
    rawMember = (claimedMembers?.[0] as MemberWithCompany | undefined) ?? null;
  }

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

  const cookieStore = await cookies();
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
  const needsMfaCheck = Boolean(
    company?.require_admin_mfa && (role === "super_admin" || role === "admin")
  );

  let aal: "aal1" | "aal2" | null = null;
  if (needsMfaCheck) {
    const { data: aalData } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    aal =
      aalData?.currentLevel === "aal2"
        ? "aal2"
        : aalData?.currentLevel === "aal1"
          ? "aal1"
          : null;
  }

  const mfaRequired = Boolean(needsMfaCheck && aal !== "aal2");

  return {
    userId: user.id,
    email: user.email ?? "",
    profile: (profile as Profile | null) ?? null,
    member,
    company,
    role,
    language,
    aal,
    mfaRequired,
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
  if (!ctx) {
    redirect("/login");
  }
  if (!ctx.member || !ctx.company || !ctx.role) {
    redirect("/onboarding");
  }
  if (ctx.member.status === "suspended") {
    redirect("/suspended");
  }
  if (ctx.member.status === "invited") {
    redirect("/onboarding");
  }
  if (ctx.mfaRequired && currentPath !== "/mfa-setup") {
    redirect("/mfa-setup");
  }
  if (currentPath && !canAccessRoutePrefix(ctx.role, currentPath)) {
    redirect(getDefaultDashboardPath(ctx.role));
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
