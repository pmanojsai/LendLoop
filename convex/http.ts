import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  HMAC_HEADERS,
  verifySignedRequest,
  verifySvixWebhook,
} from "./lib/hmac";
import { logStructured } from "./lib/logger";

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
  return await verifySignedRequest({
    rawBody,
    timestampHeader: request.headers.get(HMAC_HEADERS.timestamp),
    signatureHeader: request.headers.get(HMAC_HEADERS.signature),
    secret: process.env.LENDLOOP_HMAC_SECRET,
    previousSecret: process.env.LENDLOOP_HMAC_SECRET_PREVIOUS,
  });
}

/**
 * Unauthenticated readiness probe for uptime monitors (no secrets or PII).
 */
http.route({
  path: "/api/health",
  method: "GET",
  handler: httpAction(async (ctx) => {
    try {
      await ctx.runQuery(internal.loans.healthCheckInternal, {});
      return jsonResponse({
        status: "ok",
        service: "lendloop-convex",
        timestamp: new Date().toISOString(),
      });
    } catch {
      return jsonResponse(
        { status: "degraded", service: "lendloop-convex" },
        503
      );
    }
  }),
});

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
      logStructured("warn", "http.hmac_rejected", {
        path: "/api/n8n/overdue-loans",
        reason: auth.reason,
      });
      return jsonResponse({ error: auth.reason }, 401);
    }

    const overdue = await ctx.runQuery(internal.loans.getOverdueLoansInternal, {});
    logStructured("info", "http.overdue_loans_served", {
      count: overdue.count,
      matchedKey: auth.matchedKey,
    });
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
      logStructured("warn", "http.hmac_rejected", {
        path: "/api/n8n/reminder-result",
        reason: auth.reason,
      });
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
      logStructured("warn", "http.hmac_rejected", {
        path: "/api/n8n/error-report",
        reason: auth.reason,
      });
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
    logStructured("error", "n8n.workflow_error_recorded", {
      workflowName: body.workflowName ?? "unknown-workflow",
      executionId: body.executionId ?? "unknown",
    });
    return jsonResponse(result, 200);
  }),
});

/**
 * Svix-verified Clerk identity lifecycle webhook.
 * Handles user.updated (syncs profile) and user.deleted (scrubs PII safely).
 */
http.route({
  path: "/api/webhooks/clerk",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const verified = await verifySvixWebhook({
      rawBody,
      svixId: request.headers.get("svix-id"),
      svixTimestamp: request.headers.get("svix-timestamp"),
      svixSignature: request.headers.get("svix-signature"),
      signingSecret: process.env.CLERK_WEBHOOK_SIGNING_SECRET,
    });
    if (!verified.ok) {
      logStructured("warn", "clerk.webhook_rejected", {
        reason: verified.reason,
      });
      return jsonResponse({ error: verified.reason }, 401);
    }

    let event: {
      type?: string;
      data?: {
        id?: string;
        first_name?: string;
        last_name?: string;
        username?: string;
        email_addresses?: Array<{ email_address?: string; id?: string }>;
        primary_email_address_id?: string;
      };
    };
    try {
      event = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON payload." }, 400);
    }

    const clerkId = event.data?.id;
    if (!clerkId) {
      return jsonResponse({ error: "Missing user id." }, 400);
    }

    if (event.type === "user.deleted") {
      const res = await ctx.runMutation(
        internal.users.scrubDeletedClerkUserInternal,
        { clerkId }
      );
      logStructured("info", "clerk.user_deleted_scrubbed", {
        clerkId,
        scrubbed: res.scrubbed,
      });
      return jsonResponse({ ok: true, ...res }, 200);
    }

    if (event.type === "user.updated") {
      const emails = event.data?.email_addresses ?? [];
      const primary =
        emails.find((e) => e.id === event.data?.primary_email_address_id) ??
        emails[0];
      const fullName = [event.data?.first_name, event.data?.last_name]
        .filter(Boolean)
        .join(" ")
        .trim();
      const res = await ctx.runMutation(
        internal.users.syncFromClerkWebhookInternal,
        {
          clerkId,
          email: primary?.email_address ?? "",
          displayName: fullName || event.data?.username || "Neighbor",
        }
      );
      return jsonResponse({ ok: true, ...res }, 200);
    }

    return jsonResponse({ ok: true, ignored: event.type ?? "unknown" }, 200);
  }),
});

export default http;
