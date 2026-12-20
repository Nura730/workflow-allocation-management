"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  bootstrapWorkspaceSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from "@/lib/validations/auth";
import { ACTIVE_ORG_COOKIE, recordLoginActivity } from "@/lib/auth/session";
import { selectActiveMembership, type MemberWithCompany } from "@/lib/auth/membership-selector";
import { getDefaultDashboardPath } from "@/lib/permissions/roles";
import type { LanguageCode, UserRole } from "@/types/database";

export interface ActionState {
  error?: string;
  success?: string;
}

async function getRequestOrigin(): Promise<string> {
  const headerStore = await headers();
  const origin = headerStore.get("origin");
  if (origin) return origin;
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") ?? "http";
  if (host) return `${proto}://${host}`;
  return "http://localhost:3000";
}

async function getClientKey(prefix: string, email?: string): Promise<string> {
  const headerStore = await headers();
  const ip = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  return `${prefix}:${ip}:${(email ?? "").toLowerCase()}`;
}

export async function loginAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid credentials" };
  }

  const rate = checkRateLimit(
    await getClientKey("login", parsed.data.email),
    8,
    60_000
  );
  if (!rate.allowed) {
    return {
      error: `Too many sign-in attempts. Please wait ${rate.retryAfterSeconds} seconds and try again.`,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return { error: "Invalid email or password." };
  }

  // Claim any pending invitation if present
  await supabase.rpc("claim_pending_membership");

  const cookieStore = await cookies();
  const preferredCompanyId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value ?? null;

  const { data: allMembers } = await supabase
    .from("company_members")
    .select("*")
    .eq("user_id", data.user.id)
    .order("created_at", { ascending: true });

  const memberList = (allMembers ?? []) as MemberWithCompany[];
  const selectedMember = selectActiveMembership(memberList, preferredCompanyId);

  await recordLoginActivity(
    data.user.id,
    selectedMember?.company_id ?? null,
    "password_login"
  );

  if (memberList.length > 0 && memberList.every((m) => m.status === "suspended")) {
    redirect("/suspended");
  }

  if (selectedMember?.company_id) {
    cookieStore.set(ACTIVE_ORG_COOKIE, selectedMember.company_id, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      httpOnly: true,
    });
  }

  const nextPath = String(formData.get("next") ?? "").trim();
  if (nextPath.startsWith("/") && !nextPath.startsWith("//")) {
    redirect(nextPath);
  }

  redirect("/dashboard");
}

export async function signupAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = signupSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
    companyName: formData.get("companyName") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid signup input" };
  }

  const rate = checkRateLimit(
    await getClientKey("signup", parsed.data.email),
    5,
    60_000
  );
  if (!rate.allowed) {
    return {
      error: `Too many registration attempts. Retry in ${rate.retryAfterSeconds}s.`,
    };
  }

  const supabase = await createClient();
  const origin = await getRequestOrigin();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
      data: {
        full_name: parsed.data.fullName,
      },
    },
  });

  if (error) {
    return { error: error.message };
  }

  if (data.session && data.user) {
    const { data: claimedCompanyId } = await supabase.rpc(
      "claim_pending_membership"
    );

    if (!claimedCompanyId && parsed.data.companyName?.trim()) {
      await supabase.rpc("bootstrap_company_workspace", {
        p_company_name: parsed.data.companyName.trim(),
        p_full_name: parsed.data.fullName,
      });
    }

    redirect("/dashboard");
  }

  return {
    success:
      "Account created. Please verify your email address using the link we sent before signing in.",
  };
}

export async function forgotPasswordAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Enter a valid email" };
  }

  const rate = checkRateLimit(
    await getClientKey("forgot", parsed.data.email),
    5,
    60_000
  );
  if (!rate.allowed) {
    return {
      error: `Please wait ${rate.retryAfterSeconds} seconds before requesting another reset link.`,
    };
  }

  const supabase = await createClient();
  const origin = await getRequestOrigin();

  await supabase.auth.resetPasswordForEmail(parsed.data.email.toLowerCase(), {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  return {
    success:
      "If an account exists for that email, a password reset link has been sent.",
  };
}

export async function resetPasswordAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid password" };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return { error: error.message };
  }

  redirect("/dashboard");
}

export async function bootstrapWorkspaceAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const parsed = bootstrapWorkspaceSchema.safeParse({
    companyName: formData.get("companyName"),
    fullName: formData.get("fullName"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid details" };
  }

  const isAdditional = String(formData.get("mode") ?? "") === "new";
  const supabase = await createClient();

  if (isAdditional) {
    const { data: newCompanyId, error } = await supabase.rpc(
      "create_additional_organization",
      {
        p_company_name: parsed.data.companyName,
        p_full_name: parsed.data.fullName,
      }
    );

    if (error) {
      return { error: error.message };
    }

    if (newCompanyId) {
      const cookieStore = await cookies();
      cookieStore.set(ACTIVE_ORG_COOKIE, String(newCompanyId), {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
        sameSite: "lax",
        httpOnly: true,
      });
    }

    redirect("/admin");
  }

  const { data: createdCompanyId, error } = await supabase.rpc(
    "bootstrap_company_workspace",
    {
      p_company_name: parsed.data.companyName,
      p_full_name: parsed.data.fullName,
    }
  );

  if (error) {
    return { error: error.message };
  }

  if (createdCompanyId) {
    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_ORG_COOKIE, String(createdCompanyId), {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      httpOnly: true,
    });
  }

  redirect("/super-admin");
}

export async function switchOrganizationAction(
  companyId: string
): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Authentication required" };
  }

  const { data: member } = await supabase
    .from("company_members")
    .select("company_id, role, status")
    .eq("user_id", user.id)
    .eq("company_id", companyId)
    .maybeSingle();

  if (!member) {
    return { error: "You do not belong to that organization." };
  }

  if (member.status === "suspended") {
    return { error: "Your membership in that organization is suspended." };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_ORG_COOKIE, companyId, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
  });

  redirect(getDefaultDashboardPath(member.role as UserRole));
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_ORG_COOKIE);
  redirect("/login");
}

export async function switchLanguageAction(lang: LanguageCode): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set("wf_lang", lang, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    await supabase
      .from("profiles")
      .update({ preferred_language: lang })
      .eq("id", user.id);
  }
}
