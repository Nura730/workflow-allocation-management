export interface EmailDispatchResult {
  configured: boolean;
  sent: boolean;
  reason?: string;
}

/**
 * Optional server-side email dispatcher powered by Resend when `RESEND_API_KEY`
 * is set in environment variables. Fails safely without pretending email was sent
 * when unconfigured.
 */
export async function dispatchTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<EmailDispatchResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.RESEND_FROM_EMAIL?.trim() || "WorkFlow <noreply@workflow.app>";

  if (!apiKey) {
    return {
      configured: false,
      sent: false,
      reason: "RESEND_API_KEY is not configured.",
    };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        text: params.text,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return {
        configured: true,
        sent: false,
        reason: `Email provider returned HTTP ${res.status}`,
      };
    }

    return { configured: true, sent: true };
  } catch (err) {
    return {
      configured: true,
      sent: false,
      reason: err instanceof Error ? err.message : "Email dispatch failed",
    };
  }
}
