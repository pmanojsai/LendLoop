import { internalMutation } from "./_generated/server";

/**
 * Idempotent demo seed script runnable from the Convex CLI:
 *   npx convex run seed:seedDemoData
 *
 * Seeds two sample neighbors, 6 neighborhood tools, and 1 overdue loan
 * so you can immediately verify the public board and n8n overdue workflow.
 */
export const seedDemoData = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existingTools = await ctx.db.query("tools").take(1);
    if (existingTools.length > 0) {
      return { seeded: false, message: "Database already contains tools." };
    }

    const now = Date.now();
    const aliceId = await ctx.db.insert("users", {
      clerkId: "seed_alice",
      email: "alice.demo@lendloop.local",
      displayName: "Alice M.",
      role: "user",
      trustedLender: true,
      createdAt: now,
      updatedAt: now,
    });
    const benId = await ctx.db.insert("users", {
      clerkId: "seed_ben",
      email: "ben.demo@lendloop.local",
      displayName: "Ben K.",
      role: "user",
      trustedLender: false,
      createdAt: now,
      updatedAt: now,
    });

    const drillId = await ctx.db.insert("tools", {
      ownerId: aliceId,
      name: "Cordless Hammer Drill (18V)",
      category: "power-tools",
      condition: "like-new",
      description: "Includes two batteries, charger, and masonry bit set.",
      available: true,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("tools", {
      ownerId: aliceId,
      name: "Electric Hedge Trimmer",
      category: "garden",
      condition: "good",
      description: "20-inch dual-action blade, great for spring pruning.",
      available: true,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("tools", {
      ownerId: benId,
      name: "4-Person Dome Camping Tent",
      category: "camping",
      condition: "good",
      description: "Waterproof rainfly, stakes, and carry bag included.",
      available: true,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("tools", {
      ownerId: benId,
      name: "Stand Mixer (5-Quart)",
      category: "kitchen",
      condition: "like-new",
      description: "Comes with dough hook, whisk, and flat beater.",
      available: true,
      createdAt: now,
      updatedAt: now,
    });

    const ladderId = await ctx.db.insert("tools", {
      ownerId: aliceId,
      name: "Folding Step Ladder (8ft)",
      category: "household",
      condition: "good",
      description: "Sturdy fiberglass ladder for ceiling lights or gutters.",
      available: false,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("tools", {
      ownerId: benId,
      name: "OBD2 Car Code Reader",
      category: "automotive",
      condition: "like-new",
      description: "Reads and clears check-engine diagnostic codes quickly.",
      available: true,
      createdAt: now,
      updatedAt: now,
    });

    // Seed one overdue approved loan to demonstrate n8n overdue reminders.
    const twoDaysAgo = new Date(now - 2 * 86_400_000).toISOString().slice(0, 10);
    const fiveDaysAgo = new Date(now - 5 * 86_400_000).toISOString().slice(0, 10);

    const overdueLoanId = await ctx.db.insert("loans", {
      toolId: ladderId,
      ownerId: aliceId,
      borrowerId: benId,
      startDate: fiveDaysAgo,
      endDate: twoDaysAgo,
      note: "Fixing porch light fixture over the weekend.",
      status: "approved",
      createdAt: now - 5 * 86_400_000,
      updatedAt: now - 5 * 86_400_000,
    });

    await ctx.db.insert("automationEvents", {
      loanId: overdueLoanId,
      eventType: "loan.approved",
      status: "logged",
      summary: "Seeded overdue demo loan for n8n reminder testing",
      idempotencyKey: `seed:${overdueLoanId}:approved`,
      createdAt: now - 5 * 86_400_000,
    });

    return { seeded: true, drillId, overdueLoanId };
  },
});
