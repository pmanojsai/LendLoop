import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { signPayload, verifySignedRequest, verifySvixWebhook } from "../convex/lib/hmac.ts";
import { redactMetadata } from "../convex/lib/logger.ts";
import { evaluateRateLimitWindow } from "../convex/lib/rateLimit.ts";

describe("Zero-downtime dual-secret HMAC rotation", () => {
  const currentSecret = "new-current-secret-32-bytes-000000001";
  const previousSecret = "old-previous-secret-32-bytes-00000002";
  const unknownSecret = "attacker-secret-32-bytes-000000000003";
  const rawBody = JSON.stringify({ event: "reminder.sent", loanId: "l1" });

  it("accepts signatures from the current secret", async () => {
    const nowSec = 1_760_000_000;
    const { timestamp, signature } = await signPayload(rawBody, currentSecret, nowSec);
    const result = await verifySignedRequest({
      rawBody,
      timestampHeader: timestamp,
      signatureHeader: signature,
      secret: currentSecret,
      previousSecret,
      nowSec,
    });
    assert.deepEqual(result, { ok: true, timestampSec: nowSec, matchedKey: "current" });
  });

  it("accepts signatures from the previous secret during rotation", async () => {
    const nowSec = 1_760_000_000;
    const { timestamp, signature } = await signPayload(rawBody, previousSecret, nowSec);
    const result = await verifySignedRequest({
      rawBody,
      timestampHeader: timestamp,
      signatureHeader: signature,
      secret: currentSecret,
      previousSecret,
      nowSec,
    });
    assert.deepEqual(result, { ok: true, timestampSec: nowSec, matchedKey: "previous" });
  });

  it("rejects signatures from an unknown secret", async () => {
    const nowSec = 1_760_000_000;
    const { timestamp, signature } = await signPayload(rawBody, unknownSecret, nowSec);
    const result = await verifySignedRequest({
      rawBody,
      timestampHeader: timestamp,
      signatureHeader: signature,
      secret: currentSecret,
      previousSecret,
      nowSec,
    });
    assert.equal(result.ok, false);
  });
});

describe("Clerk / Svix webhook signature verification", () => {
  const keyBytes = crypto.randomBytes(24);
  const signingSecret = `whsec_${keyBytes.toString("base64")}`;
  const rawBody = JSON.stringify({ type: "user.deleted", data: { id: "user_123" } });

  function signSvix(id: string, ts: number, body: string, secretBytes = keyBytes) {
    const digest = crypto
      .createHmac("sha256", secretBytes)
      .update(`${id}.${ts}.${body}`)
      .digest("base64");
    return `v1,${digest}`;
  }

  it("verifies a valid Svix signature (including multiple rotated signatures)", async () => {
    const nowSec = 1_760_000_000;
    const sig = signSvix("msg_1", nowSec, rawBody);
    const result = await verifySvixWebhook({
      rawBody,
      svixId: "msg_1",
      svixTimestamp: String(nowSec),
      svixSignature: `v1,invalidoldsig== ${sig}`,
      signingSecret,
      nowSec: nowSec + 10,
    });
    assert.deepEqual(result, { ok: true });
  });

  it("rejects wrong secret and expired timestamps", async () => {
    const nowSec = 1_760_000_000;
    const badSig = signSvix("msg_2", nowSec, rawBody, crypto.randomBytes(24));
    assert.equal(
      (
        await verifySvixWebhook({
          rawBody,
          svixId: "msg_2",
          svixTimestamp: String(nowSec),
          svixSignature: badSig,
          signingSecret,
          nowSec,
        })
      ).ok,
      false
    );

    const staleTs = nowSec - 600;
    const staleSig = signSvix("msg_3", staleTs, rawBody);
    assert.equal(
      (
        await verifySvixWebhook({
          rawBody,
          svixId: "msg_3",
          svixTimestamp: String(staleTs),
          svixSignature: staleSig,
          signingSecret,
          nowSec,
        })
      ).ok,
      false
    );
  });
});

describe("Structured logger PII/secret redaction", () => {
  it("redacts sensitive keys recursively while keeping safe metadata", () => {
    const redacted = redactMetadata({
      event: "webhook.delivered",
      correlationId: "req-42",
      email: "alice@example.com",
      headers: {
        authorization: "Bearer secret",
        "x-lendloop-signature": "sha256=deadbeef",
        "content-type": "application/json",
      },
    });
    assert.equal(redacted.email, "[REDACTED]");
    assert.equal(redacted.correlationId, "req-42");
    const headers = redacted.headers as Record<string, string>;
    assert.equal(headers.authorization, "[REDACTED]");
    assert.equal(headers["x-lendloop-signature"], "[REDACTED]");
    assert.equal(headers["content-type"], "application/json");
  });
});

describe("Per-user fixed-window rate limiter", () => {
  it("allows requests under the limit and blocks when exhausted", () => {
    const start = 1_000_000;
    const windowMs = 60_000;

    const ok = evaluateRateLimitWindow({
      existingCount: 9,
      existingWindowStart: start,
      nowMs: start + 5_000,
      windowMs,
      maxRequests: 10,
    });
    assert.equal(ok.allowed, true);
    assert.equal(ok.nextCount, 10);

    const blocked = evaluateRateLimitWindow({
      existingCount: 10,
      existingWindowStart: start,
      nowMs: start + 5_000,
      windowMs,
      maxRequests: 10,
    });
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.retryAfterSec, 55);

    const reset = evaluateRateLimitWindow({
      existingCount: 10,
      existingWindowStart: start,
      nowMs: start + windowMs,
      windowMs,
      maxRequests: 10,
    });
    assert.equal(reset.allowed, true);
    assert.equal(reset.nextCount, 1);
  });
});
