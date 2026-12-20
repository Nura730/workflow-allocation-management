#!/usr/bin/env node
/**
 * Staging UAT Account Seeder & Live PostgreSQL RLS Security Verifier.
 *
 * SAFETY GUARDRAILS:
 *  - Requires explicit `--confirm-staging` CLI flag.
 *  - Refuses to execute against known production project ref (`jvwqsafuqqhaidoobcro`).
 *  - Uses synthetic `@staging.workflow.local` accounts only.
 */

import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const PRODUCTION_REF_BLOCKLIST = new Set(["jvwqsafuqqhaidoobcro"]);

function assertSafeStagingEnv() {
  if (!process.argv.includes("--confirm-staging")) {
    throw new Error(
      "Safety guard: pass --confirm-staging after confirming NEXT_PUBLIC_SUPABASE_URL points strictly to a STAGING project."
    );
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !anonKey || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, or SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  for (const blocked of PRODUCTION_REF_BLOCKLIST) {
    if (url.includes(blocked)) {
      throw new Error(
        `REFUSED: NEXT_PUBLIC_SUPABASE_URL references production project "${blocked}". Aborting.`
      );
    }
  }

  return { url, anonKey, serviceKey };
}

function randomPassword() {
  return `WfUat!${crypto.randomBytes(10).toString("hex")}9`;
}

async function ensureUser(adminClient, email, password, fullName) {
  const { data: listed } = await adminClient.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  const existing = listed?.users?.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase()
  );
  if (existing) {
    await adminClient.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    return existing.id;
  }

  const { data: created, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error || !created.user) {
    throw new Error(`Failed creating ${email}: ${error?.message}`);
  }
  return created.user.id;
}

async function main() {
  const { url, anonKey, serviceKey } = assertSafeStagingEnv();
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const pw = randomPassword();
  const roles = [
    { key: "E2E_OWNER", role: "owner", email: "uat-owner@staging.workflow.local", name: "UAT Owner", code: "EMP-0001" },
    { key: "E2E_ADMIN", role: "admin", email: "uat-admin@staging.workflow.local", name: "UAT Admin", code: "EMP-0002" },
    { key: "E2E_MANAGER", role: "manager", email: "uat-manager@staging.workflow.local", name: "UAT Manager", code: "EMP-0003" },
    { key: "E2E_TEAM_LEAD", role: "team_lead", email: "uat-lead@staging.workflow.local", name: "UAT Team Lead", code: "EMP-0004" },
    { key: "E2E_WORKER", role: "worker", email: "uat-worker@staging.workflow.local", name: "UAT Worker", code: "EMP-0005" },
    { key: "E2E_SUPER_ADMIN", role: "super_admin", email: "uat-superadmin@staging.workflow.local", name: "UAT Super Admin", code: "EMP-0006" },
  ];

  // Create Org A & Org B via service role
  const { data: orgA, error: orgAErr } = await admin
    .from("companies")
    .upsert(
      { name: "Acme Staging Operations", slug: "acme-staging-ops", next_employee_seq: 10 },
      { onConflict: "slug" }
    )
    .select("id")
    .single();
  if (orgAErr || !orgA) throw new Error(orgAErr?.message ?? "Org A failed");

  const { data: orgB, error: orgBErr } = await admin
    .from("companies")
    .upsert(
      { name: "Beta Tenant Isolation Corp", slug: "beta-tenant-isolation", next_employee_seq: 5 },
      { onConflict: "slug" }
    )
    .select("id")
    .single();
  if (orgBErr || !orgB) throw new Error(orgBErr?.message ?? "Org B failed");

  const userIds = {};
  for (const r of roles) {
    const uid = await ensureUser(admin, r.email, pw, r.name);
    userIds[r.role] = uid;
    await admin.from("company_members").upsert(
      {
        company_id: orgA.id,
        user_id: uid,
        email: r.email,
        full_name: r.name,
        role: r.role,
        employee_code: r.code,
        status: "active",
      },
      { onConflict: "company_id,email" }
    );
  }

  // Provision Org B Owner + cross-org membership for UAT Owner
  const orgBAdminEmail = "uat-org2-admin@staging.workflow.local";
  const orgBAdminId = await ensureUser(admin, orgBAdminEmail, pw, "Beta Org Admin");
  await admin.from("company_members").upsert(
    {
      company_id: orgB.id,
      user_id: orgBAdminId,
      email: orgBAdminEmail,
      full_name: "Beta Org Admin",
      role: "owner",
      employee_code: "EMP-0001",
      status: "active",
    },
    { onConflict: "company_id,email" }
  );

  // Live RLS verification checks using user JWT clients (NOT service role)
  const ownerClient = createClient(url, anonKey);
  await ownerClient.auth.signInWithPassword({ email: roles[0].email, password: pw });

  const { error: subTamperErr } = await ownerClient
    .from("company_subscriptions")
    .update({ plan_id: "enterprise", status: "active" })
    .eq("company_id", orgA.id);

  if (!subTamperErr) {
    throw new Error("SECURITY FAILURE: Owner could directly mutate company_subscriptions via PostgREST!");
  }

  const org2Client = createClient(url, anonKey);
  await org2Client.auth.signInWithPassword({ email: orgBAdminEmail, password: pw });
  const { data: leakedOrgARows } = await org2Client
    .from("company_members")
    .select("id")
    .eq("company_id", orgA.id);

  if (leakedOrgARows && leakedOrgARows.length > 0) {
    throw new Error("SECURITY FAILURE: Org B Admin read Org A members via PostgREST!");
  }

  const leadClient = createClient(url, anonKey);
  await leadClient.auth.signInWithPassword({ email: roles[3].email, password: pw });
  const { error: leadProjectErr } = await leadClient.from("projects").insert({
    company_id: orgA.id,
    name: "Unauthorized Lead Project",
    status: "active",
  });
  if (!leadProjectErr) {
    throw new Error("SECURITY FAILURE: team_lead inserted project directly via PostgREST!");
  }

  console.log("Staging UAT Accounts Ready & Live PostgREST RLS Verified:");
  for (const r of roles) {
    console.log(`${r.key}_EMAIL=${r.email}`);
    console.log(`${r.key}_PASSWORD=${pw}`);
  }
  console.log(`E2E_ORG2_ADMIN_EMAIL=${orgBAdminEmail}`);
  console.log(`E2E_ORG2_ADMIN_PASSWORD=${pw}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
