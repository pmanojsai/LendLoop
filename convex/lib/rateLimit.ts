import { ConvexError } from "convex/values";
import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

/**
 * Pure window calculation helper (unit-tested independently of Convex runtime).
 */
export function evaluateRateLimitWindow(params: {
  existingCount: number;
  existingWindowStart: number;
  nowMs: number;
  windowMs: number;
  maxRequests: number;
}): { allowed: boolean; nextCount: number; nextWindowStart: number; retryAfterSec: number } {
  const { existingCount, existingWindowStart, nowMs, windowMs, maxRequests } = params;

  if (nowMs - existingWindowStart >= windowMs) {
    return {
      allowed: true,
      nextCount: 1,
      nextWindowStart: nowMs,
      retryAfterSec: 0,
    };
  }

  if (existingCount >= maxRequests) {
    const remainingMs = Math.max(0, existingWindowStart + windowMs - nowMs);
    return {
      allowed: false,
      nextCount: existingCount,
      nextWindowStart: existingWindowStart,
      retryAfterSec: Math.ceil(remainingMs / 1000),
    };
  }

  return {
    allowed: true,
    nextCount: existingCount + 1,
    nextWindowStart: existingWindowStart,
    retryAfterSec: 0,
  };
}

/**
 * Transactional per-user fixed-window rate limiter stored in Convex.
 */
export async function enforceRateLimit(
  ctx: MutationCtx,
  params: {
    userId: Id<"users">;
    scope: string;
    maxRequests: number;
    windowMs: number;
  }
): Promise<void> {
  const key = `${params.scope}:${params.userId}`;
  const nowMs = Date.now();

  const existing = await ctx.db
    .query("rateLimits")
    .withIndex("by_key", (q) => q.eq("key", key))
    .unique();

  if (!existing) {
    await ctx.db.insert("rateLimits", {
      key,
      count: 1,
      windowStart: nowMs,
    });
    return;
  }

  const decision = evaluateRateLimitWindow({
    existingCount: existing.count,
    existingWindowStart: existing.windowStart,
    nowMs,
    windowMs: params.windowMs,
    maxRequests: params.maxRequests,
  });

  if (!decision.allowed) {
    throw new ConvexError(
      `Rate limit exceeded for ${params.scope}. Please retry in ${decision.retryAfterSec}s.`
    );
  }

  await ctx.db.patch(existing._id, {
    count: decision.nextCount,
    windowStart: decision.nextWindowStart,
  });
}
