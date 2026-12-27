import { ConvexError } from "convex/values";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

type DbCtx = QueryCtx | MutationCtx;

/**
 * Looks up the currently authenticated user's record in Convex.
 * Returns null if unauthenticated or if the user record hasn't been synced yet.
 */
export async function getOptionalCurrentUser(
  ctx: DbCtx
): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    return null;
  }
  return await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique();
}

/**
 * Ensures the caller has a valid Clerk JWT and a synced Convex user record.
 */
export async function requireCurrentUser(ctx: DbCtx): Promise<Doc<"users">> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError("Authentication required.");
  }
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique();
  if (!user) {
    throw new ConvexError("User profile is not initialized yet.");
  }
  return user;
}

/**
 * Ensures the caller is an authenticated administrator.
 * Never rely on client-side UI checks alone — call this in every admin function.
 */
export async function requireAdmin(ctx: DbCtx): Promise<Doc<"users">> {
  const user = await requireCurrentUser(ctx);
  if (user.role !== "admin") {
    throw new ConvexError("Forbidden: admin role required.");
  }
  return user;
}

/**
 * Ensures the caller owns the target record or is an admin.
 */
export async function requireOwnerOrAdmin(
  ctx: DbCtx,
  ownerId: Id<"users">
): Promise<Doc<"users">> {
  const user = await requireCurrentUser(ctx);
  if (user._id !== ownerId && user.role !== "admin") {
    throw new ConvexError("Forbidden: you do not own this resource.");
  }
  return user;
}

/**
 * Records a security-relevant action in the append-only auditLogs table.
 */
export async function writeAuditLog(
  ctx: MutationCtx,
  params: {
    actor: Doc<"users"> | null;
    action: string;
    targetType: string;
    targetId: string;
    metadata?: Record<string, string | number | boolean>;
  }
): Promise<void> {
  await ctx.db.insert("auditLogs", {
    actorId: params.actor?._id,
    actorRole: params.actor?.role ?? "system",
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    metadata: params.metadata ? JSON.stringify(params.metadata) : undefined,
    createdAt: Date.now(),
  });
}
