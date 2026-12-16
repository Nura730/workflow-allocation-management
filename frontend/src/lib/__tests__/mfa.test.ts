import { describe, expect, it, vi } from "vitest";
import {
  WORKFLOW_MFA_FRIENDLY_NAME,
  classifyTotpFactors,
  isDuplicateMfaFactorError,
  prepareTotpEnrollment,
  type MfaApiClient,
} from "@/lib/auth/mfa";

describe("MFA factor classification & safe enrollment flow", () => {
  it("State 1 (verified): routes directly to challenge and NEVER unenrolls verified factor", async () => {
    const listFactors = vi.fn().mockResolvedValue({
      data: {
        totp: [
          {
            id: "fac-verified-1",
            factor_type: "totp",
            status: "verified",
            friendly_name: WORKFLOW_MFA_FRIENDLY_NAME,
          },
        ],
        all: [
          {
            id: "fac-verified-1",
            factor_type: "totp",
            status: "verified",
            friendly_name: WORKFLOW_MFA_FRIENDLY_NAME,
          },
        ],
      },
      error: null,
    });
    const unenroll = vi.fn();
    const enroll = vi.fn();

    const api: MfaApiClient = { listFactors, unenroll, enroll };

    // Even if resetUnverified is requested, verified factors must NEVER be unenrolled
    const res = await prepareTotpEnrollment(api, { resetUnverified: true });

    expect(res).toEqual({
      outcome: "challenge_verified",
      factorId: "fac-verified-1",
    });
    expect(unenroll).not.toHaveBeenCalled();
    expect(enroll).not.toHaveBeenCalled();
  });

  it("State 2 (unverified): pauses for resume or reset, and safely resets only unverified factors when requested", async () => {
    const unverifiedFactor = {
      id: "fac-unverified-1",
      factor_type: "totp",
      status: "unverified",
      friendly_name: WORKFLOW_MFA_FRIENDLY_NAME,
    };

    const listFactors = vi.fn().mockResolvedValue({
      data: {
        totp: [], // Supabase excludes unverified factors from totp[]
        all: [unverifiedFactor],
      },
      error: null,
    });
    const unenroll = vi.fn().mockResolvedValue({
      data: { id: "fac-unverified-1" },
      error: null,
    });
    const enroll = vi.fn().mockResolvedValue({
      data: {
        id: "fac-new-2",
        totp: {
          qr_code: "data:image/svg+xml;utf-8,<svg></svg>\n",
          secret: "JBSWY3DPEHPK3PXP",
        },
      },
      error: null,
    });

    const api: MfaApiClient = { listFactors, unenroll, enroll };

    // Initial attempt sees the unverified factor instead of throwing duplicate-factor error
    const firstAttempt = await prepareTotpEnrollment(api, {
      resetUnverified: false,
    });
    expect(firstAttempt).toEqual({
      outcome: "pending_unverified",
      factorId: "fac-unverified-1",
      unverifiedFactors: [unverifiedFactor],
    });
    expect(unenroll).not.toHaveBeenCalled();
    expect(enroll).not.toHaveBeenCalled();

    // Explicit restart removes ONLY the unverified factor and starts a clean enrollment
    const restartAttempt = await prepareTotpEnrollment(api, {
      resetUnverified: true,
    });
    expect(unenroll).toHaveBeenCalledTimes(1);
    expect(unenroll).toHaveBeenCalledWith({ factorId: "fac-unverified-1" });
    expect(enroll).toHaveBeenCalledWith({
      factorType: "totp",
      friendlyName: WORKFLOW_MFA_FRIENDLY_NAME,
    });
    expect(restartAttempt).toEqual({
      outcome: "enrolled",
      factorId: "fac-new-2",
      qrCode: "data:image/svg+xml;utf-8,<svg></svg>",
      secret: "JBSWY3DPEHPK3PXP",
    });
  });

  it("State 3 (none): enrolls a new TOTP factor normally and trims trailing newline from QR data URI", async () => {
    const listFactors = vi.fn().mockResolvedValue({
      data: { totp: [], all: [] },
      error: null,
    });
    const unenroll = vi.fn();
    const enroll = vi.fn().mockResolvedValue({
      data: {
        id: "fac-fresh-1",
        totp: {
          qr_code: "data:image/svg+xml;utf-8,<svg>ok</svg>\n",
          secret: "SECRET123456",
        },
      },
      error: null,
    });

    const res = await prepareTotpEnrollment(
      { listFactors, unenroll, enroll },
      { resetUnverified: false }
    );

    expect(res).toEqual({
      outcome: "enrolled",
      factorId: "fac-fresh-1",
      qrCode: "data:image/svg+xml;utf-8,<svg>ok</svg>",
      secret: "SECRET123456",
    });
    expect(unenroll).not.toHaveBeenCalled();
    expect(enroll).toHaveBeenCalledTimes(1);
  });

  it("recovers gracefully if enroll reports a duplicate friendly name error", async () => {
    const listFactors = vi
      .fn()
      .mockResolvedValueOnce({ data: { totp: [], all: [] }, error: null })
      .mockResolvedValueOnce({
        data: {
          totp: [],
          all: [
            {
              id: "fac-race-1",
              factor_type: "totp",
              status: "unverified",
              friendly_name: WORKFLOW_MFA_FRIENDLY_NAME,
            },
          ],
        },
        error: null,
      });

    const enroll = vi.fn().mockResolvedValue({
      data: null,
      error: {
        message:
          "A factor with the friendly name 'WorkFlow Authenticator' for this user already exists",
      },
    });

    const res = await prepareTotpEnrollment({
      listFactors,
      unenroll: vi.fn(),
      enroll,
    });

    expect(isDuplicateMfaFactorError("A factor with the friendly name already exists")).toBe(
      true
    );
    expect(res).toEqual({
      outcome: "pending_unverified",
      factorId: "fac-race-1",
      unverifiedFactors: [
        {
          id: "fac-race-1",
          factor_type: "totp",
          status: "unverified",
          friendly_name: WORKFLOW_MFA_FRIENDLY_NAME,
        },
      ],
    });
  });

  it("classifies mixed verified and unverified factors without losing verified priority", () => {
    const classified = classifyTotpFactors({
      totp: [{ id: "v1", factor_type: "totp", status: "verified" }],
      all: [
        { id: "u1", factor_type: "totp", status: "unverified" },
        { id: "v1", factor_type: "totp", status: "verified" },
      ],
    });

    expect(classified.state).toBe("verified");
    if (classified.state === "verified") {
      expect(classified.verifiedFactor.id).toBe("v1");
    }
  });
});
