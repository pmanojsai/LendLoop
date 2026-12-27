import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { requireAdmin, requireCurrentUser, writeAuditLog } from "./lib/auth";
import { userRoleValidator } from "./schema";

function isAllowlistedAdminEmail(email: string): boolean {
  const raw = process.env.ADMIN_EMAILS ?? "";
  if (!raw.trim()) return false;
  const normalized = email.trim().toLowerCase();
  return raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}

/**
 * Called automatically when a signed-in Clerk user opens the app.
 * Security invariant: clients can NEVER specify or escalate their own role.
 * New accounts always default to "user" unless explicitly listed in the
 * server-side ADMIN_EMAILS environment variable.
 */
export const syncCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError("Authentication required.");
    }

    const email = (identity.email ?? "").trim().toLowerCase();
    const displayName =
      (identity.name ?? identity.nickname ?? email.split("@")[0] ?? "Neighbor")
        .trim()
        .slice(0, 80);

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .unique();

    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        email: email || existing.email,
        displayName: displayName || existing.displayName,
        updatedAt: now,
      });
      return existing._id;
    }

    const initialRole = email && isAllowlistedAdminEmail(email) ? "admin" : "user";

    const userId = await ctx.db.insert("users", {
      clerkId: identity.subject,
      email: email || `${identity.subject}@no-email.local`,
      displayName,
      role: initialRole,
      trustedLender: false,
      createdAt: now,
      updatedAt: now,
    });

    if (initialRole === "admin") {
      await writeAuditLog(ctx, {
        actor: null,
        action: "user.bootstrapped_admin",
        targetType: "user",
        targetId: userId,
        metadata: { via: "ADMIN_EMAILS" },
      });
    }

    return userId;
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (!user) return null;

    return {
      _id: user._id,
      displayName: user.displayName,
      email: user.email,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});

/**
 * Admin-only listing of users so admins can grant/revoke Trusted Lender status.
 */
export const listUsersAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").order("desc").collect();
    return users.map((u) => ({
      _id: u._id,
      displayName: u.displayName,
      email: u.email,
      role: u.role,
      trustedLender: u.trustedLender,
      createdAt: u.createdAt,
    }));
  },
});

/**
 * Admin-only mutation to mark/unmark a lender as "Trusted Lender".
 */
export const setTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    trustedLender: v.boolean(),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new ConvexError("User not found.");
    }

    await ctx.db.patch(args.userId, {
      trustedLender: args.trustedLender,
      updatedAt: Date.now(),
    });

    await writeAuditLog(ctx, {
      actor: admin,
      action: args.trustedLender
        ? "user.trusted_lender_granted"
        : "user.trusted_lender_revoked",
      targetType: "user",
      targetId: args.userId,
    });

    return { ok: true };
  },
});

/**
 * Internal-only role update intended to be run via the Convex CLI / dashboard:
 *   npx convex run users:setRoleInternal '{"email":"you@example.com","role":"admin"}'
 * Cannot be invoked from client browsers.
 */
export const setRoleInternal = internalMutation({
  args: {
    email: v.string(),
    role: userRoleValidator,
  },
  handler: async (ctx, args) => {
    const normalized = args.email.trim().toLowerCase();
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", normalized))
      .unique();
    if (!user) {
      throw new ConvexError(`No user found with email ${normalized}`);
    }

    await ctx.db.patch(user._id, {
      role: args.role,
      updatedAt: Date.now(),
    });

    await writeAuditLog(ctx, {
      actor: null,
      action: "user.role_updated_internal",
      targetType: "user",
      targetId: user._id,
      metadata: { previousRole: user.role, nextRole: args.role },
    });

    return { userId: user._id, role: args.role };
  },
});

/**
 * Utility query used by admin guard checks on client without exposing extra fields.
 */
export const myRole = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx).catch(() => null);
    return user ? user.role : null;
  },
});
