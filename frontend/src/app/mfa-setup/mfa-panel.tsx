"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Check, Copy, RefreshCw, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  prepareTotpEnrollment,
  type MfaApiClient,
} from "@/lib/auth/mfa";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";

type PanelMode = "idle" | "enrolling" | "unverified" | "challenge";

export function MfaPanel({
  initialState,
  initialFactorId,
}: {
  initialState: "verified" | "unverified" | "none";
  initialFactorId: string | null;
}) {
  const router = useRouter();
  const [mode, setMode] = React.useState<PanelMode>(() =>
    initialState === "verified"
      ? "challenge"
      : initialState === "unverified"
        ? "unverified"
        : "idle"
  );
  const [enrolledFactorId, setEnrolledFactorId] = React.useState<string | null>(
    initialFactorId
  );
  const [qrSvg, setQrSvg] = React.useState<string | null>(null);
  const [totpSecret, setTotpSecret] = React.useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = React.useState(false);
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [info, setInfo] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const inFlightRef = React.useRef(false);

  async function runEnrollment(resetUnverified: boolean) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const result = await prepareTotpEnrollment(
        supabase.auth.mfa as unknown as MfaApiClient,
        { resetUnverified }
      );

      if (result.outcome === "challenge_verified") {
        setQrSvg(null);
        setTotpSecret(null);
        setEnrolledFactorId(result.factorId);
        setMode("challenge");
        setInfo(
          "An authenticator app is already verified on your account. Enter your 6-digit verification code."
        );
        return;
      }

      if (result.outcome === "pending_unverified") {
        setQrSvg(null);
        setTotpSecret(null);
        setEnrolledFactorId(result.factorId);
        setMode("unverified");
        setInfo(
          "An incomplete authenticator enrollment already exists. Enter the 6-digit code if you already scanned it, or remove it to generate a fresh QR code."
        );
        return;
      }

      if (result.outcome === "error") {
        setError(result.message);
        return;
      }

      setEnrolledFactorId(result.factorId);
      setQrSvg(result.qrCode);
      setTotpSecret(result.secret);
      setMode("enrolling");
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  async function handleCopySecret() {
    if (!totpSecret) return;
    try {
      await navigator.clipboard.writeText(totpSecret);
      setCopiedSecret(true);
      window.setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (!enrolledFactorId || inFlightRef.current) return;

    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setError("Enter a valid 6-digit authenticator code.");
      return;
    }

    inFlightRef.current = true;
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: challengeData, error: challengeErr } =
        await supabase.auth.mfa.challenge({ factorId: enrolledFactorId });
      if (challengeErr || !challengeData) {
        setError(challengeErr?.message ?? "Could not start MFA challenge.");
        return;
      }

      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId: enrolledFactorId,
        challengeId: challengeData.id,
        code: cleanCode,
      });
      if (verifyErr) {
        setError(verifyErr.message);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }

  const showCodeForm =
    (mode === "challenge" || mode === "enrolling" || mode === "unverified") &&
    Boolean(enrolledFactorId);

  return (
    <div className="space-y-4">
      {error ? <Alert variant="destructive">{error}</Alert> : null}
      {info ? <Alert>{info}</Alert> : null}

      {mode === "idle" ? (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Your company security policy requires multi-factor authentication
            for Super Admins and Admins. Enroll an authenticator app (Google
            Authenticator, 1Password, or Authy) to continue.
          </p>
          <Button
            type="button"
            onClick={() => void runEnrollment(false)}
            loading={loading}
            className="w-full"
          >
            {loading ? "Checking MFA status..." : "Set up Authenticator App"}
          </Button>
        </div>
      ) : null}

      {mode === "challenge" ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            Enter the current 6-digit code from your verified WorkFlow
            Authenticator app to elevate this session.
          </span>
        </div>
      ) : null}

      {mode === "unverified" ? (
        <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs dark:border-amber-900/70 dark:bg-amber-950/30">
          <p className="leading-relaxed text-amber-900 dark:text-amber-200">
            An unverified authenticator setup was started earlier. Enter the
            6-digit code to finish verifying it, or remove the incomplete setup
            to scan a new QR code.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void runEnrollment(true)}
            className="w-full"
          >
            <RefreshCw className="size-3.5" />
            Remove Unverified Factor &amp; Generate New QR Code
          </Button>
        </div>
      ) : null}

      {mode === "enrolling" && qrSvg ? (
        <div className="space-y-3 rounded-lg border border-border bg-white p-4 text-neutral-900">
          <div className="flex justify-center">
            <Image
              src={qrSvg}
              alt="Scan QR code with your authenticator app"
              width={176}
              height={176}
              unoptimized
              className="size-44"
            />
          </div>
          <p className="text-center text-[11px] text-neutral-600">
            Scan this QR code with your authenticator app, then enter the
            6-digit code below.
          </p>
          {totpSecret ? (
            <div className="rounded-md border border-neutral-200 bg-neutral-50 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                  Manual Setup Secret
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopySecret()}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-200"
                >
                  {copiedSecret ? (
                    <>
                      <Check className="size-3 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="size-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <p className="mt-1 break-all font-mono text-xs font-medium select-all">
                {totpSecret}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {showCodeForm ? (
        <form onSubmit={verifyCode} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="mfa-code">6-digit Authenticator Code</Label>
            <Input
              id="mfa-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="123456"
            />
          </div>
          <Button type="submit" className="w-full" loading={loading}>
            {loading ? "Verifying..." : "Verify & Continue"}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
