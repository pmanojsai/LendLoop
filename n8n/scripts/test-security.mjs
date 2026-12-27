#!/usr/bin/env node
/**
 * End-to-end HMAC, replay-protection, and idempotency verification script
 * for your live Convex HTTP endpoints.
 *
 * Usage:
 *   CONVEX_SITE_URL=https://your-deployment.convex.site \
 *   LENDLOOP_HMAC_SECRET=your_secret \
 *   npm run test:webhooks
 */
import crypto from "node:crypto";
import assert from "node:assert/strict";

const siteUrl = (process.env.CONVEX_SITE_URL || "").replace(/\/$/, "");
const secret = process.env.LENDLOOP_HMAC_SECRET || "";

if (!siteUrl || !secret) {
  console.error("Error: Set CONVEX_SITE_URL and LENDLOOP_HMAC_SECRET first.");
  process.exit(1);
}

function sign(rawBody, ts = Math.floor(Date.now() / 1000)) {
  const timestamp = String(ts);
  const sig =
    "sha256=" +
    crypto
      .createHmac("sha256", secret)
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");
  return {
    "x-lendloop-timestamp": timestamp,
    "x-lendloop-signature": sig,
  };
}

async function run() {
  console.log(`Testing Convex HTTP security against ${siteUrl}...\n`);

  // 1. Missing signature headers -> 401
  const r1 = await fetch(`${siteUrl}/api/n8n/overdue-loans`);
  assert.equal(r1.status, 401, "Expected 401 for missing signature");
  console.log("PASS 1/5: Missing signature rejected (401)");

  // 2. Wrong HMAC signature -> 401
  const r2 = await fetch(`${siteUrl}/api/n8n/overdue-loans`, {
    headers: {
      "x-lendloop-timestamp": String(Math.floor(Date.now() / 1000)),
      "x-lendloop-signature": "sha256=" + "0".repeat(64),
    },
  });
  assert.equal(r2.status, 401, "Expected 401 for invalid signature");
  console.log("PASS 2/5: Invalid HMAC signature rejected (401)");

  // 3. Expired timestamp (>5 min) -> 401
  const staleTs = Math.floor(Date.now() / 1000) - 600;
  const r3 = await fetch(`${siteUrl}/api/n8n/overdue-loans`, {
    headers: sign("", staleTs),
  });
  assert.equal(r3.status, 401, "Expected 401 for stale timestamp");
  console.log("PASS 3/5: Expired timestamp rejected (401 replay protection)");

  // 4. Valid signed GET -> 200
  const r4 = await fetch(`${siteUrl}/api/n8n/overdue-loans`, {
    headers: sign(""),
  });
  assert.equal(r4.status, 200, "Expected 200 for valid signed GET");
  const overdueData = await r4.json();
  console.log(
    `PASS 4/5: Valid signed GET returned ${overdueData.count} overdue loan(s)`
  );

  // 5. Idempotency write-back test (if at least one overdue loan exists)
  if (Array.isArray(overdueData.loans) && overdueData.loans.length > 0) {
    const sample = overdueData.loans[0];
    const body = JSON.stringify({
      loanId: sample.loanId,
      idempotencyKey: `smoke-test:${sample.loanId}:${overdueData.asOf}`,
      status: "sent",
      summary: "Security smoke-test reminder",
    });

    const first = await fetch(`${siteUrl}/api/n8n/reminder-result`, {
      method: "POST",
      headers: { "content-type": "application/json", ...sign(body) },
      body,
    });
    const firstJson = await first.json();
    assert.equal(first.status, 200);

    const second = await fetch(`${siteUrl}/api/n8n/reminder-result`, {
      method: "POST",
      headers: { "content-type": "application/json", ...sign(body) },
      body,
    });
    const secondJson = await second.json();
    assert.equal(second.status, 200);
    assert.equal(secondJson.deduplicated, true, "Expected duplicate write-back to be deduplicated");
    console.log(
      `PASS 5/5: Idempotent write-back confirmed (1st deduplicated=${firstJson.deduplicated}, 2nd deduplicated=${secondJson.deduplicated})`
    );
  } else {
    console.log(
      "SKIP 5/5: No overdue loans found. Run `npx convex run seed:seedDemoData` to test idempotency live."
    );
  }

  console.log("\nAll security checks passed.");
}

run().catch((err) => {
  console.error("Security test failed:", err);
  process.exit(1);
});
