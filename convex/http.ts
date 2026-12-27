import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { HMAC_HEADERS, verifySignedRequest } from "./lib/hmac";

const http = httpRouter();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}

async function authorizeHmac(request: Request, rawBody: string) {
  const result = await verifySignedRequest({
    rawBody,
    timestampHeader: request.headers.get(HMAC_HEADERS.timestamp),
    signatureHeader: request.headers.get(HMAC_HEADERS.signature),
    secret: process.env.LENDLOOP_HMAC_SECRET,
  });
  return result;
}

/**
 * Signed endpoint for n8n Workflow 2 (daily overdue reminder schedule).
 * For GET requests, sign `${timestamp}.` (empty raw body).
 */
http.route({
  path: "/api/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const auth = await authorizeHmac(request, "");
    if (!auth.ok) {
      return jsonResponse({ error: auth.reason }, 401);
    }

    const overdue = await ctx.runQuery(internal.loans.getOverdueLoansInternal, {});
    return jsonResponse(overdue, 200);
  }),
});

/**
 * Signed, idempotent write-back endpoint for n8n Workflow 2.
 * Always verifies HMAC against the RAW request text before JSON.parse.
 */
http.route({
  path: "/api/n8n/reminder-result",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const auth = await authorizeHmac(request, rawBody);
    if (!auth.ok) {
      return jsonResponse({ error: auth.reason }, 401);
    }

    let body: {
      loanId?: string;
      idempotencyKey?: string;
      status?: string;
      summary?: string;
    };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON payload." }, 400);
    }

    if (
      typeof body.loanId !== "string" ||
      typeof body.idempotencyKey !== "string" ||
      body.idempotencyKey.trim().length < 4
    ) {
      return jsonResponse(
        { error: "loanId and idempotencyKey are required strings." },
        400
      );
    }

    const isFailed = body.status === "failed";
    const summary =
      typeof body.summary === "string" && body.summary.trim().length >= 2
        ? body.summary.trim()
        : isFailed
          ? "Overdue reminder failed"
          : "Overdue reminder sent";

    try {
      const result = await ctx.runMutation(
        internal.loans.recordAutomationEventInternal,
        {
          loanId: body.loanId as Id<"loans">,
          eventType: isFailed ? "reminder.failed" : "reminder.sent",
          status: isFailed ? "failed" : "sent",
          summary,
          idempotencyKey: body.idempotencyKey.trim(),
        }
      );
      return jsonResponse(result, 200);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Write-back failed";
      return jsonResponse({ error: message }, 400);
    }
  }),
});

/**
 * Signed endpoint for n8n Workflow 3 (Error Workflow) so failed runs
 * are durably recorded in Convex auditLogs and never fail silently.
 */
http.route({
  path: "/api/n8n/error-report",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const auth = await authorizeHmac(request, rawBody);
    if (!auth.ok) {
      return jsonResponse({ error: auth.reason }, 401);
    }

    let body: {
      workflowName?: string;
      errorMessage?: string;
      executionId?: string;
    };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON payload." }, 400);
    }

    const result = await ctx.runMutation(
      internal.loans.recordSystemErrorAuditInternal,
      {
        workflowName: body.workflowName ?? "unknown-workflow",
        errorMessage: body.errorMessage ?? "Unspecified workflow error",
        executionId: body.executionId,
      }
    );
    return jsonResponse(result, 200);
  }),
});

export default http;
