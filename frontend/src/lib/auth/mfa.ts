export const WORKFLOW_MFA_FRIENDLY_NAME = "WorkFlow Authenticator";

export interface MfaFactorSummary {
  id: string;
  factor_type: string;
  status: string;
  friendly_name?: string;
}

export interface MfaFactorsListPayload {
  all?: MfaFactorSummary[] | null;
  totp?: MfaFactorSummary[] | null;
}

export type ClassifiedMfaState =
  | {
      state: "verified";
      verifiedFactor: MfaFactorSummary;
      unverifiedFactors: MfaFactorSummary[];
    }
  | {
      state: "unverified";
      unverifiedFactor: MfaFactorSummary;
      unverifiedFactors: MfaFactorSummary[];
    }
  | {
      state: "none";
      unverifiedFactors: [];
    };

export function classifyTotpFactors(
  factorsData: MfaFactorsListPayload | null | undefined
): ClassifiedMfaState {
  const seen = new Map<string, MfaFactorSummary>();
  for (const factor of [...(factorsData?.totp ?? []), ...(factorsData?.all ?? [])]) {
    if (factor && factor.id && factor.factor_type === "totp") {
      seen.set(factor.id, factor);
    }
  }

  const totpFactors = Array.from(seen.values());
  const verifiedFactor = totpFactors.find((f) => f.status === "verified");
  const unverifiedFactors = totpFactors.filter(
    (f) => f.status === "unverified"
  );

  if (verifiedFactor) {
    return {
      state: "verified",
      verifiedFactor,
      unverifiedFactors,
    };
  }

  if (unverifiedFactors.length > 0) {
    const preferredUnverified =
      unverifiedFactors.find(
        (f) => f.friendly_name === WORKFLOW_MFA_FRIENDLY_NAME
      ) ?? unverifiedFactors[0];
    return {
      state: "unverified",
      unverifiedFactor: preferredUnverified,
      unverifiedFactors,
    };
  }

  return {
    state: "none",
    unverifiedFactors: [],
  };
}

export function isDuplicateMfaFactorError(
  message: string | null | undefined
): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("already exists") ||
    lower.includes("friendly name") ||
    lower.includes("duplicate")
  );
}

export interface MfaApiClient {
  listFactors: () => Promise<{
    data: MfaFactorsListPayload | null;
    error: { message: string } | null;
  }>;
  enroll: (params: {
    factorType: "totp";
    friendlyName: string;
  }) => Promise<{
    data: {
      id: string;
      totp: {
        qr_code: string;
        secret: string;
        uri?: string;
      };
    } | null;
    error: { message: string } | null;
  }>;
  unenroll: (params: { factorId: string }) => Promise<{
    data: { id: string } | null;
    error: { message: string } | null;
  }>;
}

export type EnrollmentPreparationResult =
  | {
      outcome: "challenge_verified";
      factorId: string;
    }
  | {
      outcome: "pending_unverified";
      factorId: string;
      unverifiedFactors: MfaFactorSummary[];
    }
  | {
      outcome: "enrolled";
      factorId: string;
      qrCode: string;
      secret: string;
    }
  | {
      outcome: "error";
      message: string;
    };

/**
 * Inspects Supabase MFA factors before enrolling TOTP:
 * - Verified factor exists -> directs straight to verification/challenge (never unenrolls verified factors)
 * - Unverified factor exists -> returns pending_unverified unless resetUnverified=true, in which case
 *   only unverified factors are removed before starting a fresh TOTP enrollment
 * - No factor exists -> starts normal TOTP enrollment
 */
export async function prepareTotpEnrollment(
  mfaApi: MfaApiClient,
  options: { resetUnverified?: boolean } = {}
): Promise<EnrollmentPreparationResult> {
  const { data: listed, error: listErr } = await mfaApi.listFactors();
  if (listErr) {
    return {
      outcome: "error",
      message: listErr.message || "Unable to inspect existing MFA factors.",
    };
  }

  const classified = classifyTotpFactors(listed);

  if (classified.state === "verified") {
    return {
      outcome: "challenge_verified",
      factorId: classified.verifiedFactor.id,
    };
  }

  if (classified.state === "unverified") {
    if (!options.resetUnverified) {
      return {
        outcome: "pending_unverified",
        factorId: classified.unverifiedFactor.id,
        unverifiedFactors: classified.unverifiedFactors,
      };
    }

    // Only remove explicitly unverified TOTP factors; verified factors are never touched.
    for (const pending of classified.unverifiedFactors) {
      if (pending.status !== "unverified") continue;
      const { error: unenrollErr } = await mfaApi.unenroll({
        factorId: pending.id,
      });
      if (unenrollErr) {
        return {
          outcome: "error",
          message:
            unenrollErr.message ||
            "Could not remove incomplete MFA setup before restarting.",
        };
      }
    }
  }

  const { data: enrolled, error: enrollErr } = await mfaApi.enroll({
    factorType: "totp",
    friendlyName: WORKFLOW_MFA_FRIENDLY_NAME,
  });

  if (enrollErr || !enrolled) {
    if (isDuplicateMfaFactorError(enrollErr?.message)) {
      const { data: rechecked } = await mfaApi.listFactors();
      const after = classifyTotpFactors(rechecked);
      if (after.state === "verified") {
        return {
          outcome: "challenge_verified",
          factorId: after.verifiedFactor.id,
        };
      }
      if (after.state === "unverified") {
        return {
          outcome: "pending_unverified",
          factorId: after.unverifiedFactor.id,
          unverifiedFactors: after.unverifiedFactors,
        };
      }
    }

    return {
      outcome: "error",
      message: enrollErr?.message ?? "Failed to initialize MFA setup.",
    };
  }

  return {
    outcome: "enrolled",
    factorId: enrolled.id,
    qrCode: enrolled.totp.qr_code.trimEnd(),
    secret: enrolled.totp.secret,
  };
}
