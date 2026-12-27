/**
 * Structured JSON logger with automatic PII / secret key redaction.
 * Output format is compatible with Datadog, CloudWatch Logs Insights, and Axiom.
 */

const REDACTED_KEYS = new Set([
  "email",
  "secret",
  "token",
  "password",
  "authorization",
  "signature",
  "x-lendloop-signature",
  "svix-signature",
  "cookie",
]);

export type LogLevel = "info" | "warn" | "error";

export function redactMetadata(
  meta: Record<string, unknown>
): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      safe[key] = "[REDACTED]";
    } else if (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value)
    ) {
      safe[key] = redactMetadata(value as Record<string, unknown>);
    } else {
      safe[key] = value;
    }
  }
  return safe;
}

export function logStructured(
  level: LogLevel,
  event: string,
  meta: Record<string, unknown> = {}
): void {
  const record = {
    timestamp: new Date().toISOString(),
    level,
    service: "lendloop-convex",
    event,
    ...redactMetadata(meta),
  };
  const line = JSON.stringify(record);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}
