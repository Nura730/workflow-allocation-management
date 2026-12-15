import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/auth/session";
import { isAdminRole } from "@/lib/permissions/roles";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  ALLOWED_SUPPORT_MIME_TYPES,
  MAX_SUPPORT_ATTACHMENT_BYTES,
  sanitizeFileName,
} from "@/lib/validations/communication";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.member || !ctx.company || !ctx.role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.member.status !== "active") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: ticketId } = await params;
  const { searchParams } = new URL(request.url);
  const attachmentId = searchParams.get("attachmentId");
  if (!attachmentId) {
    return NextResponse.json({ error: "Missing attachmentId" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: ticket } = await supabase
    .from("support_tickets")
    .select("id, company_id, created_by")
    .eq("id", ticketId)
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  if (!isAdminRole(ctx.role) && ticket.created_by !== ctx.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: att } = await supabase
    .from("support_ticket_attachments")
    .select("*")
    .eq("id", attachmentId)
    .eq("ticket_id", ticket.id)
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (!att) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }

  const { data: signed, error: signErr } = await supabase.storage
    .from("support-attachments")
    .createSignedUrl(att.storage_path, 60);

  if (signErr || !signed?.signedUrl) {
    return NextResponse.json(
      { error: signErr?.message ?? "Could not create download link" },
      { status: 500 }
    );
  }

  return NextResponse.redirect(signed.signedUrl);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.member || !ctx.company || !ctx.role) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.member.status !== "active") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rate = checkRateLimit(`support-upload:${ctx.userId}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many uploads. Wait ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const { id: ticketId } = await params;
  const supabase = await createClient();

  const { data: ticket } = await supabase
    .from("support_tickets")
    .select("id, company_id, created_by")
    .eq("id", ticketId)
    .eq("company_id", ctx.company.id)
    .maybeSingle();

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  if (!isAdminRole(ctx.role) && ticket.created_by !== ctx.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file selected." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_SUPPORT_ATTACHMENT_BYTES) {
    return NextResponse.json(
      { error: "File size must be between 1 byte and 5 MB." },
      { status: 400 }
    );
  }
  if (!ALLOWED_SUPPORT_MIME_TYPES.has(file.type)) {
    return NextResponse.json(
      {
        error:
          "Unsupported file type. Allowed: PNG, JPEG, WEBP, PDF, TXT, CSV.",
      },
      { status: 400 }
    );
  }

  const safeName = sanitizeFileName(file.name);
  const storagePath = `${ctx.company.id}/${ticket.id}/${ctx.userId}/${crypto.randomUUID()}-${safeName}`;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const { error: uploadErr } = await supabase.storage
    .from("support-attachments")
    .upload(storagePath, bytes, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 500 });
  }

  const { data: attRecord, error: dbErr } = await supabase
    .from("support_ticket_attachments")
    .insert({
      company_id: ctx.company.id,
      ticket_id: ticket.id,
      uploaded_by: ctx.userId,
      file_name: safeName,
      mime_type: file.type,
      file_size: file.size,
      storage_path: storagePath,
    })
    .select("*")
    .single();

  if (dbErr || !attRecord) {
    await supabase.storage.from("support-attachments").remove([storagePath]);
    return NextResponse.json(
      { error: dbErr?.message ?? "Failed to record attachment." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, attachment: attRecord }, { status: 201 });
}
