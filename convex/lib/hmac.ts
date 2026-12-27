/**
 * Shared HMAC-SHA256 request signing and verification using Web Crypto APIs.
 * Compatible with Convex default runtime, browsers, and Node.js 18+.
 *
 * Wire format:
 *   X-LendLoop-Timestamp: <unix seconds>
 *   X-LendLoop-Signature: sha256=<hex(HMAC_SHA256(secret, `${timestamp}.${rawBody}`))>
 */

export const HMAC_HEADERS = {
  timestamp: "x-lendloop-timestamp",
  signature: "x-lendloop-signature",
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
  | { ok: true; timestampSec: number }
  | { ok: false; reason: string };

export async function verifySignedRequest(params: {
  rawBody: string;
  timestampHeader: string | null;
  signatureHeader: string | null;
  secret: string | undefined;
  nowSec?: number;
  maxSkewSec?: number;
}): Promise<VerifyResult> {
  const {
    rawBody,
    timestampHeader,
    signatureHeader,
    secret,
    nowSec = Math.floor(Date.now() / 1000),
    maxSkewSec = DEFAULT_MAX_SKEW_SECONDS,
  } = params;

  if (!secret) {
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

  const expectedHex = await computeHmacHex(secret, `${timestampHeader}.${rawBody}`);
  if (!timingSafeEqual(providedHex, expectedHex)) {
    return { ok: false, reason: "Invalid HMAC signature" };
  }

  return { ok: true, timestampSec };
}
