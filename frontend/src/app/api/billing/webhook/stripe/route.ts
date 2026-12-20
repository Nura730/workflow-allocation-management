import { NextResponse } from "next/server";

/**
 * Stripe webhook ingestion endpoint.
 * Intentionally rejects all requests until STRIPE_WEBHOOK_SECRET and
 * verified Stripe SDK event parsing are explicitly configured.
 */
export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json(
      {
        error:
          "Stripe webhook handler is not active. Configure STRIPE_WEBHOOK_SECRET before enabling live billing webhooks.",
      },
      { status: 503 }
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header." },
      { status: 400 }
    );
  }

  return NextResponse.json(
    {
      error:
        "Stripe SDK signature verification is required before activating automated webhook state transitions.",
    },
    { status: 501 }
  );
}
