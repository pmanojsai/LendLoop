import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { requireAdmin, requireCurrentUser, writeAuditLog } from "./lib/auth";
import { enforceRateLimit } from "./lib/rateLimit";
import {
  canTransitionLoanStatus,
  dateRangesOverlap,
  isLoanOverdue,
  maskEmail,
  sanitizeText,
  todayUtcIso,
  validateDateRange,
  type LoanStatus,
} from "./lib/validation";
import {
  automationEventStatusValidator,
  automationEventTypeValidator,
  loanStatusValidator,
} from "./schema";

async function enrichLoans(ctx: QueryCtx, loans: Doc<"loans">[]) {
  const today = todayUtcIso();
  const toolCache = new Map<string, Doc<"tools"> | null>();
  const userCache = new Map<string, Doc<"users"> | null>();

  const getTool = async (id: Id<"tools">) => {
    if (!toolCache.has(id)) toolCache.set(id, await ctx.db.get(id));
    return toolCache.get(id) ?? null;
  };
  const getUser = async (id: Id<"users">) => {
    if (!userCache.has(id)) userCache.set(id, await ctx.db.get(id));
    return userCache.get(id) ?? null;
  };

  const results = [];
  for (const loan of loans) {
    const [tool, owner, borrower, events] = await Promise.all([
      getTool(loan.toolId),
      getUser(loan.ownerId),
      getUser(loan.borrowerId),
      ctx.db
        .query("automationEvents")
        .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
        .order("desc")
        .take(5),
    ]);

    results.push({
      _id: loan._id,
      toolId: loan.toolId,
      toolName: tool?.name ?? "Removed tool",
      toolCategory: tool?.category ?? "other",
      ownerDisplayName: owner?.displayName ?? "Neighbor",
      ownerTrustedLender: owner?.trustedLender ?? false,
      borrowerDisplayName: borrower?.displayName ?? "Neighbor",
      startDate: loan.startDate,
      endDate: loan.endDate,
      note: loan.note,
      status: loan.status,
      isOverdue: isLoanOverdue(loan.endDate, loan.status, today),
      createdAt: loan.createdAt,
      returnedAt: loan.returnedAt,
      automationActivity: events.map((ev) => ({
        _id: ev._id,
        eventType: ev.eventType,
        status: ev.status,
        summary: ev.summary,
        createdAt: ev.createdAt,
      })),
    });
  }

  return results;
}

/**
 * Create a borrow request for a tool over a date range.
 */
export const requestLoan = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const borrower = await requireCurrentUser(ctx);

    await enforceRateLimit(ctx, {
      userId: borrower._id,
      scope: "loan.request",
      maxRequests: 15,
      windowMs: 60 * 60 * 1000,
    });

    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new ConvexError("Tool listing not found.");
    }
    if (tool.ownerId === borrower._id) {
      throw new ConvexError("You cannot borrow your own tool.");
    }
    if (!tool.available) {
      throw new ConvexError(
        "This tool is currently unavailable for new borrow requests."
      );
    }

    const owner = await ctx.db.get(tool.ownerId);
    if (!owner || owner.email.endsWith("@redacted.local")) {
      throw new ConvexError("This tool listing is no longer active.");
    }

    const dateCheck = validateDateRange(args.startDate, args.endDate, {
      disallowPastStart: true,
    });
    if (!dateCheck.ok) {
      throw new ConvexError(dateCheck.error);
    }

    let cleanedNote: string | undefined;
    if (args.note && args.note.trim().length > 0) {
      try {
        cleanedNote = sanitizeText(args.note, 1, 200, "Request note");
      } catch (err) {
        throw new ConvexError(err instanceof Error ? err.message : "Invalid note.");
      }
    }

    // Prevent booking dates that conflict with an already approved loan.
    const existingLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .collect();

    const conflict = existingLoans.find(
      (loan) =>
        loan.status === "approved" &&
        dateRangesOverlap(args.startDate, args.endDate, loan.startDate, loan.endDate)
    );
    if (conflict) {
      throw new ConvexError(
        `This tool is already booked from ${conflict.startDate} to ${conflict.endDate}.`
      );
    }

    const now = Date.now();
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId: borrower._id,
      startDate: args.startDate,
      endDate: args.endDate,
      note: cleanedNote,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.notifications.dispatchLoanEvent, {
      loanId,
      eventType: "loan.requested",
      idempotencyKey: `event:${loanId}:requested`,
    });

    return loanId;
  },
});

/**
 * Enforces both RBAC and the strict loan status state machine:
 *   pending -> approved (owner/admin)
 *   pending -> declined (owner/admin)
 *   pending -> cancelled (borrower/admin)
 *   approved -> returned (owner/admin)
 */
export const transitionLoan = mutation({
  args: {
    loanId: v.id("loans"),
    nextStatus: loanStatusValidator,
  },
  handler: async (ctx, args) => {
    const actor = await requireCurrentUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Loan request not found.");
    }

    const isOwner = loan.ownerId === actor._id;
    const isBorrower = loan.borrowerId === actor._id;
    const isAdmin = actor.role === "admin";

    if (!canTransitionLoanStatus(loan.status, args.nextStatus)) {
      throw new ConvexError(
        `Invalid status transition: ${loan.status} -> ${args.nextStatus}.`
      );
    }

    if (
      (args.nextStatus === "approved" ||
        args.nextStatus === "declined" ||
        args.nextStatus === "returned") &&
      !isOwner &&
      !isAdmin
    ) {
      throw new ConvexError(
        "Forbidden: only the tool owner or an admin can perform this action."
      );
    }

    if (args.nextStatus === "cancelled" && !isBorrower && !isAdmin) {
      throw new ConvexError(
        "Forbidden: only the borrower or an admin can cancel this request."
      );
    }

    const tool = await ctx.db.get(loan.toolId);
    const now = Date.now();

    if (args.nextStatus === "approved") {
      if (!tool) {
        throw new ConvexError("Cannot approve: tool listing no longer exists.");
      }
      const siblingLoans = await ctx.db
        .query("loans")
        .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId))
        .collect();
      const overlap = siblingLoans.find(
        (other) =>
          other._id !== loan._id &&
          other.status === "approved" &&
          dateRangesOverlap(loan.startDate, loan.endDate, other.startDate, other.endDate)
      );
      if (overlap) {
        throw new ConvexError(
          `Dates overlap with an already approved loan (${overlap.startDate} to ${overlap.endDate}).`
        );
      }
      await ctx.db.patch(tool._id, { available: false, updatedAt: now });
    }

    await ctx.db.patch(loan._id, {
      status: args.nextStatus,
      updatedAt: now,
      returnedAt: args.nextStatus === "returned" ? now : loan.returnedAt,
    });

    if (args.nextStatus === "returned" && tool) {
      const siblingLoans = await ctx.db
        .query("loans")
        .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId))
        .collect();
      const stillApproved = siblingLoans.some(
        (other) => other._id !== loan._id && other.status === "approved"
      );
      if (!stillApproved) {
        await ctx.db.patch(tool._id, { available: true, updatedAt: now });
      }
    }

    if (isAdmin && !isOwner && !isBorrower) {
      await writeAuditLog(ctx, {
        actor,
        action: `loan.${args.nextStatus}_by_admin`,
        targetType: "loan",
        targetId: loan._id,
      });
    }

    const eventMap: Record<
      Exclude<LoanStatus, "pending">,
      | "loan.approved"
      | "loan.declined"
      | "loan.cancelled"
      | "loan.returned"
    > = {
      approved: "loan.approved",
      declined: "loan.declined",
      cancelled: "loan.cancelled",
      returned: "loan.returned",
    };

    const eventType = eventMap[args.nextStatus as Exclude<LoanStatus, "pending">];
    await ctx.scheduler.runAfter(0, internal.notifications.dispatchLoanEvent, {
      loanId: loan._id,
      eventType,
      idempotencyKey: `event:${loan._id}:${args.nextStatus}`,
    });

    return { ok: true, status: args.nextStatus };
  },
});

export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .collect();
    return await enrichLoans(ctx, loans);
  },
});

export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();
    return await enrichLoans(ctx, loans);
  },
});

export const listAllAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").collect();
    return await enrichLoans(ctx, loans);
  },
});

export const listAuditLogsAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.db
      .query("auditLogs")
      .withIndex("by_createdAt")
      .order("desc")
      .take(50);
  },
});

/**
 * Internal query building a strictly data-minimized payload for n8n request webhooks.
 */
export const getNotificationPayloadInternal = internalQuery({
  args: {
    loanId: v.id("loans"),
    eventType: automationEventTypeValidator,
  },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.loanId);
    if (!loan) return null;

    const [tool, owner, borrower] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.ownerId),
      ctx.db.get(loan.borrowerId),
    ]);

    const notifyOwner =
      args.eventType === "loan.requested" || args.eventType === "loan.cancelled";

    return {
      loanId: loan._id,
      eventType: args.eventType,
      status: loan.status,
      toolName: tool?.name ?? "Tool",
      toolCategory: tool?.category ?? "other",
      startDate: loan.startDate,
      endDate: loan.endDate,
      recipientRole: notifyOwner ? "owner" : "borrower",
      recipientName: notifyOwner
        ? owner?.displayName ?? "Neighbor"
        : borrower?.displayName ?? "Neighbor",
      // Data minimization: masked hint only for logs/mock notifications.
      recipientHint: maskEmail(
        notifyOwner ? owner?.email ?? "" : borrower?.email ?? ""
      ),
    };
  },
});

/**
 * Internal query called by the HMAC-signed GET /api/n8n/overdue-loans endpoint.
 */
export const getOverdueLoansInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    const today = todayUtcIso();
    const approvedLoans = await ctx.db
      .query("loans")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();

    const overdue = approvedLoans.filter((loan) =>
      isLoanOverdue(loan.endDate, loan.status, today)
    );

    const todayMs = Date.parse(`${today}T00:00:00Z`);
    const items = [];
    for (const loan of overdue) {
      const [tool, borrower] = await Promise.all([
        ctx.db.get(loan.toolId),
        ctx.db.get(loan.borrowerId),
      ]);
      const dueMs = Date.parse(`${loan.endDate}T00:00:00Z`);
      const daysOverdue = Math.max(1, Math.round((todayMs - dueMs) / 86_400_000));

      items.push({
        loanId: loan._id,
        toolName: tool?.name ?? "Tool",
        endDate: loan.endDate,
        daysOverdue,
        borrowerName: borrower?.displayName ?? "Neighbor",
        borrowerHint: maskEmail(borrower?.email ?? ""),
        idempotencyKey: `overdue:${loan._id}:${today}`,
      });
    }

    return { asOf: today, count: items.length, loans: items };
  },
});

/**
 * Idempotent internal mutation for automation event logging & n8n write-backs.
 * Duplicate idempotencyKey values never create duplicate reminder records.
 */
export const recordAutomationEventInternal = internalMutation({
  args: {
    loanId: v.id("loans"),
    eventType: automationEventTypeValidator,
    status: automationEventStatusValidator,
    summary: v.string(),
    idempotencyKey: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotencyKey", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey)
      )
      .unique();

    if (existing) {
      return { ok: true, deduplicated: true, eventId: existing._id };
    }

    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Referenced loan does not exist.");
    }

    const eventId = await ctx.db.insert("automationEvents", {
      loanId: args.loanId,
      eventType: args.eventType,
      status: args.status,
      summary: sanitizeText(args.summary, 2, 180, "Summary"),
      idempotencyKey: args.idempotencyKey.trim().slice(0, 120),
      createdAt: Date.now(),
    });

    return { ok: true, deduplicated: false, eventId };
  },
});

export const recordSystemErrorAuditInternal = internalMutation({
  args: {
    workflowName: v.string(),
    errorMessage: v.string(),
    executionId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await writeAuditLog(ctx, {
      actor: null,
      action: "n8n.workflow_failed",
      targetType: "workflow",
      targetId: args.workflowName.slice(0, 100),
      metadata: {
        error: args.errorMessage.slice(0, 240),
        executionId: (args.executionId ?? "unknown").slice(0, 80),
      },
    });
    return { ok: true };
  },
});

/**
 * Admin dead-letter replay mutation: re-schedules a webhook notification
 * for a loan whose previous delivery failed.
 */
export const retryLoanWebhook = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("Loan not found.");
    }

    const eventType =
      loan.status === "pending"
        ? "loan.requested"
        : loan.status === "approved"
          ? "loan.approved"
          : loan.status === "declined"
            ? "loan.declined"
            : loan.status === "cancelled"
              ? "loan.cancelled"
              : "loan.returned";

    const replayKey = `replay:${loan._id}:${loan.status}:${Date.now()}`;

    await ctx.scheduler.runAfter(0, internal.notifications.dispatchLoanEvent, {
      loanId: loan._id,
      eventType,
      idempotencyKey: replayKey,
    });

    await writeAuditLog(ctx, {
      actor: admin,
      action: "webhook.manual_replay",
      targetType: "loan",
      targetId: loan._id,
      metadata: { eventType },
    });

    return { ok: true, replayKey };
  },
});

/**
 * Lightweight database readiness probe used by GET /api/health.
 */
export const healthCheckInternal = internalQuery({
  args: {},
  handler: async (ctx) => {
    await ctx.db.query("tools").take(1);
    return { dbReady: true };
  },
});
