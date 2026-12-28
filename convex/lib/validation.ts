/**
 * Pure domain validation helpers and loan state-machine rules.
 * Kept framework-free so they can be shared by Convex functions,
 * UI components, and standalone unit tests.
 */

export const TOOL_CATEGORIES = [
  "power-tools",
  "garden",
  "kitchen",
  "camping",
  "automotive",
  "household",
  "other",
] as const;

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const TOOL_CATEGORY_LABELS: Record<ToolCategory, string> = {
  "power-tools": "Power Tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  automotive: "Automotive",
  household: "Household",
  other: "Other",
};

export const TOOL_CONDITIONS = ["like-new", "good", "fair"] as const;
export type ToolCondition = (typeof TOOL_CONDITIONS)[number];

export const TOOL_CONDITION_LABELS: Record<ToolCondition, string> = {
  "like-new": "Like New",
  good: "Good",
  fair: "Fair",
};

export const LOAN_STATUSES = [
  "pending",
  "approved",
  "declined",
  "cancelled",
  "returned",
] as const;

export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const VALID_LOAN_TRANSITIONS: Record<LoanStatus, readonly LoanStatus[]> = {
  pending: ["approved", "declined", "cancelled"],
  approved: ["returned"],
  declined: [],
  cancelled: [],
  returned: [],
};

export function canTransitionLoanStatus(
  current: LoanStatus,
  next: LoanStatus
): boolean {
  return VALID_LOAN_TRANSITIONS[current].includes(next);
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) {
    return false;
  }
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function validateDateRange(
  startDate: string,
  endDate: string,
  options?: { disallowPastStart?: boolean; todayIso?: string }
): { ok: true } | { ok: false; error: string } {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
    return { ok: false, error: "Dates must use valid YYYY-MM-DD format." };
  }
  if (options?.disallowPastStart) {
    const today = options.todayIso ?? todayUtcIso();
    if (startDate < today) {
      return { ok: false, error: "Start date cannot be in the past." };
    }
  }
  if (endDate <= startDate) {
    return { ok: false, error: "End date must be after the start date." };
  }
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  const maxDays = 60;
  if ((endMs - startMs) / 86_400_000 > maxDays) {
    return { ok: false, error: `Maximum borrow duration is ${maxDays} days.` };
  }
  return { ok: true };
}

/**
 * Returns true if two inclusive-start, inclusive-end ISO date ranges overlap.
 */
export function dateRangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function todayUtcIso(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function isLoanOverdue(
  endDate: string,
  status: LoanStatus,
  todayIso: string = todayUtcIso()
): boolean {
  return status === "approved" && endDate < todayIso;
}

export function sanitizeText(
  raw: string,
  minLength: number,
  maxLength: number,
  fieldLabel: string
): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (cleaned.length < minLength) {
    throw new Error(`${fieldLabel} must be at least ${minLength} characters.`);
  }
  if (cleaned.length > maxLength) {
    throw new Error(`${fieldLabel} must be at most ${maxLength} characters.`);
  }
  return cleaned;
}

/**
 * Data-minimization helper for outbound notifications so raw emails
 * are not needlessly leaked to third-party logs or channels.
 */
export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 0) return "***";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}
