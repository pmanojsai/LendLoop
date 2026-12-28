import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  requireCurrentUser,
  requireOwnerOrAdmin,
  writeAuditLog,
} from "./lib/auth";
import { enforceRateLimit } from "./lib/rateLimit";
import { sanitizeText } from "./lib/validation";
import { toolCategoryValidator, toolConditionValidator } from "./schema";

/**
 * PUBLIC query — strict data minimization!
 * Returns ONLY tool name and category for currently available tools.
 * Owner IDs, emails, display names, descriptions, and loan history never leave the server.
 */
export const listPublicAvailable = query({
  args: {},
  handler: async (ctx) => {
    const availableTools = await ctx.db
      .query("tools")
      .withIndex("by_available", (q) => q.eq("available", true))
      .order("desc")
      .collect();

    return availableTools.map((tool) => ({
      _id: tool._id,
      name: tool.name,
      category: tool.category,
    }));
  },
});

/**
 * Authenticated browse query with optional category filtering.
 * Exposes safe display name and Trusted Lender badge, never owner email.
 */
export const listAllForMembers = query({
  args: {
    category: v.optional(toolCategoryValidator),
  },
  handler: async (ctx, args) => {
    const currentUser = await requireCurrentUser(ctx);

    const tools = args.category
      ? await ctx.db
          .query("tools")
          .filter((q) => q.eq(q.field("category"), args.category))
          .order("desc")
          .collect()
      : await ctx.db.query("tools").order("desc").collect();

    const ownerCache = new Map<
      string,
      { displayName: string; trustedLender: boolean }
    >();

    const results = [];
    for (const tool of tools) {
      let ownerSummary = ownerCache.get(tool.ownerId);
      if (!ownerSummary) {
        const owner = await ctx.db.get(tool.ownerId);
        ownerSummary = {
          displayName: owner?.displayName ?? "Neighbor",
          trustedLender: owner?.trustedLender ?? false,
        };
        ownerCache.set(tool.ownerId, ownerSummary);
      }

      results.push({
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        available: tool.available,
        ownerDisplayName: ownerSummary.displayName,
        ownerTrustedLender: ownerSummary.trustedLender,
        isOwner: tool.ownerId === currentUser._id,
        createdAt: tool.createdAt,
      });
    }

    return results;
  },
});

/**
 * Authenticated query for "My listings".
 */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const currentUser = await requireCurrentUser(ctx);
    return await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", currentUser._id))
      .order("desc")
      .collect();
  },
});

/**
 * Create a new tool listing owned strictly by the authenticated caller.
 */
export const create = mutation({
  args: {
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);

    await enforceRateLimit(ctx, {
      userId: user._id,
      scope: "tool.create",
      maxRequests: 10,
      windowMs: 60 * 60 * 1000,
    });

    let name: string;
    let description: string;
    try {
      name = sanitizeText(args.name, 2, 80, "Tool name");
      description = sanitizeText(args.description, 5, 300, "Description");
    } catch (err) {
      throw new ConvexError(err instanceof Error ? err.message : "Invalid input.");
    }

    const now = Date.now();
    const toolId = await ctx.db.insert("tools", {
      ownerId: user._id,
      name,
      category: args.category,
      condition: args.condition,
      description,
      available: true,
      createdAt: now,
      updatedAt: now,
    });

    return toolId;
  },
});

/**
 * Edit an existing tool listing. Allowed only for the owner (or admin).
 */
export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
    available: v.boolean(),
  },
  handler: async (ctx, args) => {
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new ConvexError("Listing not found.");
    }

    const actor = await requireOwnerOrAdmin(ctx, tool.ownerId);

    let name: string;
    let description: string;
    try {
      name = sanitizeText(args.name, 2, 80, "Tool name");
      description = sanitizeText(args.description, 5, 300, "Description");
    } catch (err) {
      throw new ConvexError(err instanceof Error ? err.message : "Invalid input.");
    }

    if (args.available) {
      const toolLoans = await ctx.db
        .query("loans")
        .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
        .collect();
      const hasActiveLoan = toolLoans.some((loan) => loan.status === "approved");
      if (hasActiveLoan) {
        throw new ConvexError(
          "Cannot mark this tool available while an approved loan is active. Mark the loan returned first."
        );
      }
    }

    await ctx.db.patch(args.toolId, {
      name,
      category: args.category,
      condition: args.condition,
      description,
      available: args.available,
      updatedAt: Date.now(),
    });

    if (actor.role === "admin" && actor._id !== tool.ownerId) {
      await writeAuditLog(ctx, {
        actor,
        action: "tool.updated_by_admin",
        targetType: "tool",
        targetId: args.toolId,
      });
    }

    return { ok: true };
  },
});

/**
 * Delete a listing. Owners can delete their own; admins can delete any listing.
 */
export const remove = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new ConvexError("Listing not found.");
    }

    const actor = await requireOwnerOrAdmin(ctx, tool.ownerId);

    const relatedLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .collect();

    const activeLoan = relatedLoans.find((loan) => loan.status === "approved");
    if (activeLoan && actor.role !== "admin") {
      throw new ConvexError(
        "Cannot delete a listing while it has an active approved loan. Mark it returned first."
      );
    }

    // Cancel any open pending requests (and approved loans for admin removal)
    // and dispatch cancellation notifications so borrowers are never left stranded.
    const now = Date.now();
    for (const loan of relatedLoans) {
      if (
        loan.status === "pending" ||
        (actor.role === "admin" && loan.status === "approved")
      ) {
        await ctx.db.patch(loan._id, { status: "cancelled", updatedAt: now });
        await ctx.scheduler.runAfter(0, internal.notifications.dispatchLoanEvent, {
          loanId: loan._id,
          eventType: "loan.cancelled",
          idempotencyKey: `event:${loan._id}:cancelled:tool_removed`,
        });
      }
    }

    await ctx.db.delete(args.toolId);

    if (actor.role === "admin" && actor._id !== tool.ownerId) {
      await writeAuditLog(ctx, {
        actor,
        action: "tool.deleted_by_admin",
        targetType: "tool",
        targetId: args.toolId,
        metadata: { toolName: tool.name },
      });
    }

    return { ok: true };
  },
});
