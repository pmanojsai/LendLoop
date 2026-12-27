/**
 * Shared HMAC-SHA256 request signing and verification using Web Crypto APIs.
 * Supports zero-downtime dual-secret rotation (current + optional previous secret).
 *
 * Wire format:
 *   X-LendLoop-Timestamp: <unix seconds>
 *   X-LendLoop-Signature: sha256=<hex(HMAC_SHA256(secret, `${timestamp}.${rawBody}`))>
 *   X-LendLoop-Correlation-Id: <optional uuid for distributed tracing>
 */

export const HMAC_HEADERS = {
  timestamp: "x-lendloop-timestamp",
  signature: "x-lendloop-signature",
  correlationId: "x-lendloop-correlation-id",
} as const;

export const DEFAULT_MAX_SKEW_SECONDS = 300; // 5-minute replay window

const textEncoder = new TextEncoder();

function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Constant-time string equality check to avoid timing side-channel leaks.
 */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

export async function computeHmacHex(
  secret: string,
  message: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: { name: "SHA-256" } },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    textEncoder.encode(message)
  );
  return bufferToHex(sigBuffer);
}

export async function signPayload(
  rawBody: string,
  secret: string,
  timestampSec: number = Math.floor(Date.now() / 1000)
): Promise<{ timestamp: string; signature: string }> {
  const timestamp = String(timestampSec);
  const signedMessage = `${timestamp}.${rawBody}`;
  const digest = await computeHmacHex(secret, signedMessage);
  return {
    timestamp,
    signature: `sha256=${digest}`,
  };
}

export type VerifyResult =
  | { ok: true; timestampSec: number; matchedKey: "current" | "previous" }
  | { ok: false; reason: string };

/**
 * Verifies an HMAC-signed request against the current secret and (optionally)
 * a previous secret so rotating LENDLOOP_HMAC_SECRET never drops in-flight webhooks.
 */
export async function verifySignedRequest(params: {
  rawBody: string;
  timestampHeader: string | null;
  signatureHeader: string | null;
  secret: string | undefined;
  previousSecret?: string | undefined;
  nowSec?: number;
  maxSkewSec?: number;
}): Promise<VerifyResult> {
  const {
    rawBody,
    timestampHeader,
    signatureHeader,
    secret,
    previousSecret,
    nowSec = Math.floor(Date.now() / 1000),
    maxSkewSec = DEFAULT_MAX_SKEW_SECONDS,
  } = params;

  const candidateSecrets: Array<{ label: "current" | "previous"; value: string }> = [];
  if (secret) candidateSecrets.push({ label: "current", value: secret });
  if (previousSecret) {
    candidateSecrets.push({ label: "previous", value: previousSecret });
  }

  if (candidateSecrets.length === 0) {
    return { ok: false, reason: "Server webhook secret is not configured" };
  }
  if (!timestampHeader || !signatureHeader) {
    return { ok: false, reason: "Missing signature or timestamp header" };
  }
  if (!/^\d+$/.test(timestampHeader)) {
    return { ok: false, reason: "Invalid timestamp header format" };
  }

  const timestampSec = Number(timestampHeader);
  if (!Number.isSafeInteger(timestampSec)) {
    return { ok: false, reason: "Invalid timestamp value" };
  }

  const age = Math.abs(nowSec - timestampSec);
  if (age > maxSkewSec) {
    return { ok: false, reason: "Signature timestamp outside allowed window" };
  }

  if (!signatureHeader.startsWith("sha256=")) {
    return { ok: false, reason: "Signature must use sha256= prefix" };
  }

  const providedHex = signatureHeader.slice("sha256=".length).toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(providedHex)) {
    return { ok: false, reason: "Malformed signature digest" };
  }

  const message = `${timestampHeader}.${rawBody}`;
  for (const candidate of candidateSecrets) {
    const expectedHex = await computeHmacHex(candidate.value, message);
    if (timingSafeEqual(providedHex, expectedHex)) {
      return { ok: true, timestampSec, matchedKey: candidate.label };
    }
  }

  return { ok: false, reason: "Invalid HMAC signature" };
}

/**
 * Verifies Clerk / Svix webhook signatures using pure Web Crypto APIs.
 * Supports `whsec_...` base64 signing secrets and multiple space-separated `v1,<b64>` signatures.
 */
function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function verifySvixWebhook(params: {
  rawBody: string;
  svixId: string | null;
  svixTimestamp: string | null;
  svixSignature: string | null;
  signingSecret: string | undefined;
  nowSec?: number;
  maxSkewSec?: number;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const {
    rawBody,
    svixId,
    svixTimestamp,
    svixSignature,
    signingSecret,
    nowSec = Math.floor(Date.now() / 1000),
    maxSkewSec = DEFAULT_MAX_SKEW_SECONDS,
  } = params;

  if (!signingSecret) {
    return { ok: false, reason: "Clerk webhook secret is not configured" };
  }
  if (!svixId || !svixTimestamp || !svixSignature) {
    return { ok: false, reason: "Missing Svix signature headers" };
  }
  if (!/^\d+$/.test(svixTimestamp)) {
    return { ok: false, reason: "Invalid Svix timestamp" };
  }
  if (Math.abs(nowSec - Number(svixTimestamp)) > maxSkewSec) {
    return { ok: false, reason: "Svix timestamp outside allowed window" };
  }

  const rawSecretB64 = signingSecret.startsWith("whsec_")
    ? signingSecret.slice("whsec_".length)
    : signingSecret;

  let keyBytes: Uint8Array;
  try {
    keyBytes = base64ToBytes(rawSecretB64);
  } catch {
    return { ok: false, reason: "Malformed webhook signing secret" };
  }

  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes as BufferSource,
    { name: "HMAC", hash: { name: "SHA-256" } },
    false,
    ["sign"]
  );
  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  const mac = await crypto.subtle.sign("HMAC", key, textEncoder.encode(signedContent));
  const expectedB64 = bytesToBase64(new Uint8Array(mac));

  const signatures = svixSignature.split(/\s+/).filter(Boolean);
  for (const entry of signatures) {
    const [version, value] = entry.split(",");
    if (version === "v1" && value && timingSafeEqual(value, expectedB64)) {
      return { ok: true };
    }
  }

  return { ok: false, reason: "Invalid Svix webhook signature" };
}
