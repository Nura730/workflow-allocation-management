"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";

export function MfaPanel({
  hasVerifiedFactor,
  factorId,
}: {
  hasVerifiedFactor: boolean;
  factorId: string | null;
}) {
  const router = useRouter();
  const [qrSvg, setQrSvg] = React.useState<string | null>(null);
  const [enrolledFactorId, setEnrolledFactorId] = React.useState<string | null>(
    factorId
  );
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function startEnrollment() {
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: enrollErr } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "WorkFlow Authenticator",
      });
      if (enrollErr || !data) {
        setError(enrollErr?.message ?? "Failed to initialize MFA setup");
        return;
      }
      setEnrolledFactorId(data.id);
      setQrSvg(data.totp.qr_code);
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (!enrolledFactorId) return;
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: challengeData, error: challengeErr } =
        await supabase.auth.mfa.challenge({ factorId: enrolledFactorId });
      if (challengeErr || !challengeData) {
        setError(challengeErr?.message ?? "Could not start MFA challenge");
        return;
      }

      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId: enrolledFactorId,
        challengeId: challengeData.id,
        code: code.trim(),
      });
      if (verifyErr) {
        setError(verifyErr.message);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {error ? <Alert variant="destructive">{error}</Alert> : null}

      {!hasVerifiedFactor && !qrSvg ? (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Your company security policy requires multi-factor authentication
            for Super Admins and Admins. Enroll an authenticator app (Google
            Authenticator, 1Password, or Authy) to continue.
          </p>
          <Button
            type="button"
            onClick={startEnrollment}
            disabled={loading}
            className="w-full"
          >
            {loading ? "Generating QR Code..." : "Set up Authenticator App"}
          </Button>
        </div>
      ) : null}

      {qrSvg ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-white p-4">
          <Image
            src={qrSvg}
            alt="Scan QR code with your authenticator app"
            width={176}
            height={176}
            unoptimized
            className="size-44"
          />
          <p className="text-center text-[11px] text-neutral-600">
            Scan this QR code with your authenticator app, then enter the
            6-digit code below.
          </p>
        </div>
      ) : null}

      {(hasVerifiedFactor || qrSvg) && enrolledFactorId ? (
        <form onSubmit={verifyCode} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="mfa-code">6-digit Authenticator Code</Label>
            <Input
              id="mfa-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
            />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? "Verifying..." : "Verify & Continue"}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
