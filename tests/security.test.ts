import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  HMAC_HEADERS,
  signPayload,
  timingSafeEqual,
  verifySignedRequest,
} from "../convex/lib/hmac.ts";
import {
  canTransitionLoanStatus,
  dateRangesOverlap,
  isLoanOverdue,
  isValidIsoDate,
  maskEmail,
  sanitizeText,
  validateDateRange,
} from "../convex/lib/validation.ts";

describe("HMAC signing & replay protection", () => {
  const secret = "test-secret-32-bytes-long-1234567890";
  const payload = JSON.stringify({ loanId: "abc", eventType: "loan.requested" });

  it("verifies a valid fresh signature", async () => {
    const nowSec = 1_760_000_000;
    const { timestamp, signature } = await signPayload(payload, secret, nowSec);
    const result = await verifySignedRequest({
      rawBody: payload,
      timestampHeader: timestamp,
      signatureHeader: signature,
      secret,
      nowSec: nowSec + 30,
    });
    assert.deepEqual(result, {
      ok: true,
      timestampSec: nowSec,
      matchedKey: "current",
    });
    assert.equal(HMAC_HEADERS.signature, "x-lendloop-signature");
  });

  it("rejects tampered payloads", async () => {
    const nowSec = 1_760_000_000;
    const { timestamp, signature } = await signPayload(payload, secret, nowSec);
    const result = await verifySignedRequest({
      rawBody: JSON.stringify({ loanId: "evil", eventType: "loan.approved" }),
      timestampHeader: timestamp,
      signatureHeader: signature,
      secret,
      nowSec,
    });
    assert.equal(result.ok, false);
  });

  it("rejects replayed timestamps outside the 5-minute window", async () => {
    const nowSec = 1_760_000_000;
    const { timestamp, signature } = await signPayload(
      payload,
      secret,
      nowSec - 301
    );
    const result = await verifySignedRequest({
      rawBody: payload,
      timestampHeader: timestamp,
      signatureHeader: signature,
      secret,
      nowSec,
    });
    assert.equal(result.ok, false);
  });

  it("rejects missing headers or malformed digests", async () => {
    assert.equal(
      (
        await verifySignedRequest({
          rawBody: payload,
          timestampHeader: null,
          signatureHeader: null,
          secret,
        })
      ).ok,
      false
    );
    assert.equal(
      (
        await verifySignedRequest({
          rawBody: payload,
          timestampHeader: String(Math.floor(Date.now() / 1000)),
          signatureHeader: "sha256=not-hex",
          secret,
        })
      ).ok,
      false
    );
  });

  it("performs constant-time comparison accurately", () => {
    assert.equal(timingSafeEqual("abcdef", "abcdef"), true);
    assert.equal(timingSafeEqual("abcdef", "abcdeg"), false);
    assert.equal(timingSafeEqual("abc", "abcd"), false);
  });
});

describe("Loan state machine & validation rules", () => {
  it("allows only valid state transitions", () => {
    assert.equal(canTransitionLoanStatus("pending", "approved"), true);
    assert.equal(canTransitionLoanStatus("pending", "declined"), true);
    assert.equal(canTransitionLoanStatus("pending", "cancelled"), true);
    assert.equal(canTransitionLoanStatus("approved", "returned"), true);

    assert.equal(canTransitionLoanStatus("pending", "returned"), false);
    assert.equal(canTransitionLoanStatus("declined", "approved"), false);
    assert.equal(canTransitionLoanStatus("declined", "returned"), false);
    assert.equal(canTransitionLoanStatus("returned", "approved"), false);
  });

  it("validates ISO calendar dates and borrow windows", () => {
    assert.equal(isValidIsoDate("2026-02-28"), true);
    assert.equal(isValidIsoDate("2026-02-30"), false);
    assert.equal(validateDateRange("2026-12-01", "2026-12-05").ok, true);
    assert.equal(validateDateRange("2026-12-05", "2026-12-05").ok, false);
    assert.equal(validateDateRange("2026-12-10", "2026-12-05").ok, false);
    assert.equal(validateDateRange("2026-01-01", "2026-05-01").ok, false);
    assert.equal(
      validateDateRange("2026-12-27", "2026-12-30", {
        disallowPastStart: true,
        todayIso: "2026-12-28",
      }).ok,
      false
    );
    assert.equal(
      validateDateRange("2026-12-28", "2026-12-30", {
        disallowPastStart: true,
        todayIso: "2026-12-28",
      }).ok,
      true
    );
  });

  it("detects overlapping date ranges and overdue status", () => {
    assert.equal(
      dateRangesOverlap("2026-12-01", "2026-12-05", "2026-12-04", "2026-12-08"),
      true
    );
    assert.equal(
      dateRangesOverlap("2026-12-01", "2026-12-05", "2026-12-06", "2026-12-08"),
      false
    );
    assert.equal(isLoanOverdue("2026-12-20", "approved", "2026-12-28"), true);
    assert.equal(isLoanOverdue("2026-12-28", "approved", "2026-12-28"), false);
    assert.equal(isLoanOverdue("2026-12-20", "returned", "2026-12-28"), false);
  });

  it("masks emails and sanitizes text for data minimization", () => {
    assert.equal(maskEmail("alice@example.com"), "a***e@example.com");
    assert.equal(maskEmail("ab@example.com"), "a***@example.com");
    assert.equal(sanitizeText("  Hammer   Drill  ", 2, 40, "Name"), "Hammer Drill");
    assert.throws(() => sanitizeText("a", 2, 40, "Name"));
  });
});
