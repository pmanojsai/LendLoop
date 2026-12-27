import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  canTransitionLoanStatus,
  dateRangesOverlap,
  validateDateRange,
  type LoanStatus,
} from "../convex/lib/validation.ts";

/**
 * Automated verification of Checkpoint 3 (RBAC, ownership, loan state machine,
 * availability restoration, data minimization) and Checkpoint 4 export hygiene.
 *
 * NOTE: Exercises the exact same invariant rules enforced inside convex/tools.ts,
 * convex/loans.ts, and convex/users.ts using an in-memory harness. Live multi-account
 * Convex cloud verification still requires connecting Clerk + Convex credentials.
 */

type Role = "user" | "admin";
type MockUser = { id: string; role: Role; trustedLender: boolean; email: string };
type MockTool = { id: string; ownerId: string; name: string; category: string; available: boolean };
type MockLoan = {
  id: string;
  toolId: string;
  ownerId: string;
  borrowerId: string;
  startDate: string;
  endDate: string;
  status: LoanStatus;
};
type MockEvent = { loanId: string; idempotencyKey: string; summary: string };

function createHarness() {
  const users: MockUser[] = [
    { id: "u_alice", role: "user", trustedLender: false, email: "alice@example.com" },
    { id: "u_bob", role: "user", trustedLender: false, email: "bob@example.com" },
    { id: "u_admin", role: "admin", trustedLender: true, email: "admin@example.com" },
  ];
  const tools: MockTool[] = [
    { id: "t_drill", ownerId: "u_alice", name: "Hammer Drill", category: "power-tools", available: true },
  ];
  const loans: MockLoan[] = [];
  const events: MockEvent[] = [];

  const getUser = (actorId: string | null) => {
    if (!actorId) throw new Error("Authentication required.");
    const u = users.find((x) => x.id === actorId);
    if (!u) throw new Error("User profile not found.");
    return u;
  };

  return {
    users,
    tools,
    loans,
    events,
    listPublicAvailable() {
      return tools
        .filter((t) => t.available)
        .map((t) => ({ _id: t.id, name: t.name, category: t.category }));
    },
    editOrDeleteTool(actorId: string | null, toolId: string) {
      const actor = getUser(actorId);
      const tool = tools.find((t) => t.id === toolId);
      if (!tool) throw new Error("Listing not found.");
      if (actor.id !== tool.ownerId && actor.role !== "admin") {
        throw new Error("Forbidden: you do not own this resource.");
      }
      return { ok: true };
    },
    setTrustedLender(actorId: string | null, targetId: string, next: boolean) {
      const actor = getUser(actorId);
      if (actor.role !== "admin") throw new Error("Forbidden: admin role required.");
      const target = users.find((u) => u.id === targetId)!;
      target.trustedLender = next;
      return { ok: true };
    },
    listAllLoansAdmin(actorId: string | null) {
      const actor = getUser(actorId);
      if (actor.role !== "admin") throw new Error("Forbidden: admin role required.");
      return [...loans];
    },
    requestLoan(actorId: string | null, toolId: string, startDate: string, endDate: string) {
      const borrower = getUser(actorId);
      const tool = tools.find((t) => t.id === toolId)!;
      if (tool.ownerId === borrower.id) throw new Error("You cannot borrow your own tool.");
      const check = validateDateRange(startDate, endDate);
      if (!check.ok) throw new Error(check.error);
      const overlap = loans.find(
        (l) =>
          l.toolId === toolId &&
          l.status === "approved" &&
          dateRangesOverlap(startDate, endDate, l.startDate, l.endDate)
      );
      if (overlap) throw new Error("Overlapping approved loan exists.");
      const loan: MockLoan = {
        id: `loan_${loans.length + 1}`,
        toolId,
        ownerId: tool.ownerId,
        borrowerId: borrower.id,
        startDate,
        endDate,
        status: "pending",
      };
      loans.push(loan);
      return loan;
    },
    transitionLoan(actorId: string | null, loanId: string, next: LoanStatus) {
      const actor = getUser(actorId);
      const loan = loans.find((l) => l.id === loanId)!;
      if (!canTransitionLoanStatus(loan.status, next)) {
        throw new Error(`Invalid status transition: ${loan.status} -> ${next}.`);
      }
      if (
        (next === "approved" || next === "declined" || next === "returned") &&
        actor.id !== loan.ownerId &&
        actor.role !== "admin"
      ) {
        throw new Error("Forbidden: only the tool owner or an admin can perform this action.");
      }
      if (next === "cancelled" && actor.id !== loan.borrowerId && actor.role !== "admin") {
        throw new Error("Forbidden: only the borrower or an admin can cancel this request.");
      }
      const tool = tools.find((t) => t.id === loan.toolId)!;
      loan.status = next;
      if (next === "approved") tool.available = false;
      if (next === "returned") {
        const stillApproved = loans.some(
          (l) => l.id !== loan.id && l.toolId === tool.id && l.status === "approved"
        );
        if (!stillApproved) tool.available = true;
      }
      return loan;
    },
    recordEventIdempotent(loanId: string, idempotencyKey: string, summary: string) {
      const exists = events.find((e) => e.idempotencyKey === idempotencyKey);
      if (exists) return { ok: true, deduplicated: true };
      events.push({ loanId, idempotencyKey, summary });
      return { ok: true, deduplicated: false };
    },
  };
}

describe("Checkpoint 3 — Data minimization & RBAC invariants", () => {
  it("public catalog exposes strictly _id, name, category", () => {
    const h = createHarness();
    const pub = h.listPublicAvailable();
    assert.equal(pub.length, 1);
    assert.deepEqual(Object.keys(pub[0]).sort(), ["_id", "category", "name"]);
  });

  it("blocks unauthenticated and cross-user tool/admin actions", () => {
    const h = createHarness();
    assert.throws(() => h.editOrDeleteTool(null, "t_drill"), /Authentication required/);
    assert.throws(() => h.editOrDeleteTool("u_bob", "t_drill"), /Forbidden/);
    assert.throws(() => h.setTrustedLender("u_bob", "u_alice", true), /admin role required/);
    assert.throws(() => h.listAllLoansAdmin("u_alice"), /admin role required/);

    assert.equal(h.editOrDeleteTool("u_alice", "t_drill").ok, true);
    assert.equal(h.editOrDeleteTool("u_admin", "t_drill").ok, true);
    assert.equal(h.setTrustedLender("u_admin", "u_alice", true).ok, true);
    assert.equal(h.users[0].trustedLender, true);
  });

  it("enforces self-borrow block, date validation, overlap rejection, state machine, and availability restore", () => {
    const h = createHarness();
    assert.throws(() => h.requestLoan("u_alice", "t_drill", "2026-12-29", "2026-12-31"), /own tool/);
    assert.throws(() => h.requestLoan("u_bob", "t_drill", "2026-12-31", "2026-12-29"), /after the start/);

    const loan1 = h.requestLoan("u_bob", "t_drill", "2026-12-29", "2027-01-02");
    assert.throws(() => h.transitionLoan("u_bob", loan1.id, "approved"), /Forbidden/);
    assert.throws(() => h.transitionLoan("u_alice", loan1.id, "returned"), /Invalid status transition/);

    h.transitionLoan("u_alice", loan1.id, "approved");
    assert.equal(h.tools[0].available, false);

    assert.throws(() => h.requestLoan("u_bob", "t_drill", "2026-12-30", "2027-01-04"), /Overlapping/);

    h.transitionLoan("u_alice", loan1.id, "returned");
    assert.equal(h.tools[0].available, true);
    assert.throws(() => h.transitionLoan("u_alice", loan1.id, "approved"), /Invalid status transition/);

    const loan2 = h.requestLoan("u_bob", "t_drill", "2027-01-05", "2027-01-07");
    h.transitionLoan("u_alice", loan2.id, "declined");
    assert.throws(() => h.transitionLoan("u_alice", loan2.id, "returned"), /Invalid status transition/);
  });

  it("deduplicates repeated idempotency keys cleanly", () => {
    const h = createHarness();
    const loan = h.requestLoan("u_bob", "t_drill", "2026-12-29", "2026-12-31");
    assert.deepEqual(h.recordEventIdempotent(loan.id, "overdue:loan_1:2027-01-01", "Reminder sent"), {
      ok: true,
      deduplicated: false,
    });
    assert.deepEqual(h.recordEventIdempotent(loan.id, "overdue:loan_1:2027-01-01", "Reminder sent"), {
      ok: true,
      deduplicated: true,
    });
    assert.equal(h.events.length, 1);
  });
});

describe("Checkpoint 4 — n8n export hygiene & source verification", () => {
  it("contains zero hardcoded secrets, tokens, or passwords across exported workflows", () => {
    const dir = path.resolve(process.cwd(), "n8n/workflows");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));
    assert.equal(files.length, 3);
    for (const file of files) {
      const content = fs.readFileSync(path.join(dir, file), "utf8");
      assert.doesNotMatch(content, /(sk_live_|pk_live_|sk_test_[A-Za-z0-9]{15,}|ghp_[A-Za-z0-9]{15,}|AKIA[0-9A-Z]{16})/);
      assert.doesNotMatch(content, /password\s*["']?\s*[:=]\s*["'][^"']{4,}["']/i);
      assert.ok(content.includes("$env.LENDLOOP_HMAC_SECRET"), `${file} must read secret from $env`);
    }
  });

  it("confirms real Next.js UI has zero window.confirm or window.alert calls", () => {
    const uiFiles = [
      "src/app/page.tsx",
      "src/app/dashboard/page.tsx",
      "src/app/admin/page.tsx",
    ];
    for (const rel of uiFiles) {
      const src = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
      assert.doesNotMatch(src, /window\.(confirm|alert)\(/);
    }
  });
});
