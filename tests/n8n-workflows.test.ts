import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { signPayload, verifySignedRequest } from "../convex/lib/hmac.ts";

const WORKFLOW_DIR = path.resolve(process.cwd(), "n8n/workflows");
const TEST_SECRET = "contract-test-secret-32-bytes-0123456789";
const TEST_SITE_URL = "https://example-deployment.convex.site";

type WorkflowJson = {
  name: string;
  nodes: Array<{
    name: string;
    type: string;
    parameters?: Record<string, unknown>;
    retryOnFail?: boolean;
    maxTries?: number;
  }>;
  settings?: Record<string, unknown>;
  tags?: Array<{ id?: string; name?: string } | string>;
};

function loadWorkflow(fileName: string): WorkflowJson {
  const fullPath = path.join(WORKFLOW_DIR, fileName);
  return JSON.parse(fs.readFileSync(fullPath, "utf8")) as WorkflowJson;
}

function getNode(wf: WorkflowJson, name: string) {
  const node = wf.nodes.find((n) => n.name === name);
  assert.ok(node, `Expected node "${name}" in ${wf.name}`);
  return node;
}

function runCodeNode(
  code: string,
  inputJson: unknown,
  env: Record<string, string | undefined> = {},
  binary?: Record<string, { data: string }>
) {
  const logs: string[] = [];
  const errors: string[] = [];
  const sandbox = {
    require: (id: string) => {
      if (id === "crypto") return crypto;
      throw new Error(`Unexpected require("${id}") in n8n Code node`);
    },
    $input: {
      first: () => ({
        json: inputJson,
        binary,
      }),
    },
    $json: inputJson,
    $env: env,
    Buffer,
    console: {
      log: (...args: unknown[]) => logs.push(args.join(" ")),
      error: (...args: unknown[]) => errors.push(args.join(" ")),
    },
    Date,
    JSON,
    Math,
    Number,
    String,
    Array,
  };
  const wrapped = `(function() {\n${code}\n})()`;
  const result = vm.runInNewContext(wrapped, sandbox, { timeout: 2000 }) as Array<{
    json: Record<string, unknown>;
  }>;
  return { result, logs, errors };
}

describe("n8n Workflow 01 — Request Notifications", () => {
  const wf = loadWorkflow("01-request-notifications.json");

  it("enables rawBody on the Webhook node for accurate HMAC verification", () => {
    const webhook = getNode(wf, "LendLoop Webhook");
    const options = webhook.parameters?.options as Record<string, unknown> | undefined;
    assert.equal(options?.rawBody, true);
  });

  it("accepts a valid Convex-signed webhook and minimizes output fields", async () => {
    const code = String(getNode(wf, "Verify HMAC & Timestamp").parameters?.jsCode);
    const payload = {
      idempotencyKey: "event:loan1:requested",
      loanId: "loan1",
      eventType: "loan.requested",
      toolName: "Hammer Drill",
      toolCategory: "power-tools",
      status: "pending",
      startDate: "2026-12-29",
      endDate: "2026-12-31",
      recipientRole: "owner",
      recipientName: "Alice M.",
      recipientHint: "a***e@example.com",
      unexpectedSecretField: "should-be-dropped",
    };
    const rawBody = JSON.stringify(payload);
    const { timestamp, signature } = await signPayload(rawBody, TEST_SECRET);

    const { result } = runCodeNode(
      code,
      {
        headers: {
          "x-lendloop-timestamp": timestamp,
          "x-lendloop-signature": signature,
        },
        rawBody,
      },
      { LENDLOOP_HMAC_SECRET: TEST_SECRET },
      { data: { data: Buffer.from(rawBody, "utf8").toString("base64") } }
    );

    assert.equal(result[0].json.valid, true);
    assert.equal(result[0].json.statusCode, 200);
    const event = result[0].json.event as Record<string, unknown>;
    assert.equal(event.loanId, "loan1");
    assert.equal(event.unexpectedSecretField, undefined);
  });

  it("rejects missing, invalid, and expired signatures with 401", async () => {
    const code = String(getNode(wf, "Verify HMAC & Timestamp").parameters?.jsCode);
    const rawBody = JSON.stringify({ loanId: "loan1" });

    // Missing headers
    const missing = runCodeNode(
      code,
      { headers: {}, rawBody },
      { LENDLOOP_HMAC_SECRET: TEST_SECRET }
    );
    assert.equal(missing.result[0].json.valid, false);
    assert.equal(missing.result[0].json.statusCode, 401);

    // Tampered body
    const valid = await signPayload(rawBody, TEST_SECRET);
    const tampered = runCodeNode(
      code,
      {
        headers: {
          "x-lendloop-timestamp": valid.timestamp,
          "x-lendloop-signature": valid.signature,
        },
        rawBody: JSON.stringify({ loanId: "tampered" }),
      },
      { LENDLOOP_HMAC_SECRET: TEST_SECRET }
    );
    assert.equal(tampered.result[0].json.valid, false);
    assert.equal(tampered.result[0].json.statusCode, 401);

    // Stale timestamp (>5 min)
    const staleTs = Math.floor(Date.now() / 1000) - 600;
    const stale = await signPayload(rawBody, TEST_SECRET, staleTs);
    const replayed = runCodeNode(
      code,
      {
        headers: {
          "x-lendloop-timestamp": stale.timestamp,
          "x-lendloop-signature": stale.signature,
        },
        rawBody,
      },
      { LENDLOOP_HMAC_SECRET: TEST_SECRET }
    );
    assert.equal(replayed.result[0].json.valid, false);
    assert.equal(replayed.result[0].json.statusCode, 401);
  });

  it("fails safely with 500 when LENDLOOP_HMAC_SECRET is unset", () => {
    const code = String(getNode(wf, "Verify HMAC & Timestamp").parameters?.jsCode);
    const out = runCodeNode(code, { headers: {}, rawBody: "{}" }, {});
    assert.equal(out.result[0].json.valid, false);
    assert.equal(out.result[0].json.statusCode, 500);
  });
});

describe("n8n Workflow 02 — Overdue Reminders (cross-system HMAC contract)", () => {
  const wf = loadWorkflow("02-overdue-reminders.json");

  it("enables retries on HTTP Request nodes", () => {
    const fetchNode = getNode(wf, "Fetch Overdue Loans");
    const postNode = getNode(wf, "Write Back Reminder Status");
    assert.equal(fetchNode.retryOnFail, true);
    assert.ok((fetchNode.maxTries ?? 0) >= 3);
    assert.equal(postNode.retryOnFail, true);
    assert.ok((postNode.maxTries ?? 0) >= 3);
  });

  it("signs GET /api/n8n/overdue-loans compatible with Convex verifySignedRequest", async () => {
    const code = String(getNode(wf, "Sign GET Overdue Request").parameters?.jsCode);
    const { result } = runCodeNode(
      code,
      {},
      { LENDLOOP_HMAC_SECRET: TEST_SECRET, CONVEX_SITE_URL: TEST_SITE_URL }
    );

    const verify = await verifySignedRequest({
      rawBody: "",
      timestampHeader: String(result[0].json.timestamp),
      signatureHeader: String(result[0].json.signature),
      secret: TEST_SECRET,
    });
    assert.equal(verify.ok, true);
  });

  it("signs POST /api/n8n/reminder-result write-backs with idempotencyKey", async () => {
    const code = String(
      getNode(wf, "Send Reminder & Sign Write-Back").parameters?.jsCode
    );
    const { result, logs } = runCodeNode(
      code,
      {
        asOf: "2026-12-28",
        count: 1,
        loans: [
          {
            loanId: "loan_overdue_1",
            toolName: "Folding Step Ladder",
            endDate: "2026-12-25",
            daysOverdue: 3,
            borrowerName: "Ben K.",
            borrowerHint: "b***@example.com",
            idempotencyKey: "overdue:loan_overdue_1:2026-12-28",
          },
        ],
      },
      { LENDLOOP_HMAC_SECRET: TEST_SECRET, CONVEX_SITE_URL: TEST_SITE_URL }
    );

    assert.equal(result.length, 1);
    assert.equal(logs.length, 1);
    const rawBody = String(result[0].json.rawBody);
    const parsed = JSON.parse(rawBody) as Record<string, unknown>;
    assert.equal(parsed.idempotencyKey, "overdue:loan_overdue_1:2026-12-28");
    assert.equal(parsed.loanId, "loan_overdue_1");

    const verify = await verifySignedRequest({
      rawBody,
      timestampHeader: String(result[0].json.timestamp),
      signatureHeader: String(result[0].json.signature),
      secret: TEST_SECRET,
    });
    assert.equal(verify.ok, true);
  });
});

describe("n8n Workflow 03 — Error Handler", () => {
  const wf = loadWorkflow("03-error-handler.json");

  it("has an Error Trigger and retries persisting reports to Convex", () => {
    const trigger = getNode(wf, "Workflow Error Trigger");
    const postNode = getNode(wf, "Persist Error to Convex Audit Log");
    assert.equal(trigger.type, "n8n-nodes-base.errorTrigger");
    assert.equal(postNode.retryOnFail, true);
    assert.ok((postNode.maxTries ?? 0) >= 3);
  });

  it("logs and signs error reports compatible with Convex verifySignedRequest", async () => {
    const code = String(getNode(wf, "Log & Sign Error Report").parameters?.jsCode);
    const { result, errors } = runCodeNode(
      code,
      {
        workflow: { name: "LendLoop - 02 Overdue Reminders" },
        execution: {
          id: "exec-42",
          error: { message: "Upstream timeout" },
        },
      },
      { LENDLOOP_HMAC_SECRET: TEST_SECRET, CONVEX_SITE_URL: TEST_SITE_URL }
    );

    assert.equal(errors.length, 1);
    assert.equal(result[0].json.canReport, true);

    const rawBody = String(result[0].json.rawBody);
    const verify = await verifySignedRequest({
      rawBody,
      timestampHeader: String(result[0].json.timestamp),
      signatureHeader: String(result[0].json.signature),
      secret: TEST_SECRET,
    });
    assert.equal(verify.ok, true);
  });
});

describe("n8n workflow JSON import compatibility", () => {
  it("uses object-shaped or empty tags arrays so n8n v1.x CLI import never fails", () => {
    for (const file of [
      "01-request-notifications.json",
      "02-overdue-reminders.json",
      "03-error-handler.json",
    ]) {
      const wf = loadWorkflow(file);
      const tags = wf.tags ?? [];
      assert.ok(Array.isArray(tags), `${file}: tags must be an array`);
      for (const tag of tags) {
        assert.equal(
          typeof tag,
          "object",
          `${file}: plain string tags break n8n import:workflow (SQLITE_CONSTRAINT workflows_tags.tagId)`
        );
      }
    }
  });
});
