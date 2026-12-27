import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { HMAC_HEADERS, signPayload } from "./lib/hmac";
import { automationEventTypeValidator } from "./schema";

const EVENT_LABELS: Record<string, string> = {
  "loan.requested": "New request notification",
  "loan.approved": "Approval notification",
  "loan.declined": "Decline notification",
  "loan.cancelled": "Cancellation notification",
  "loan.returned": "Return confirmation",
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Outbound signed webhook dispatcher: Convex -> n8n.
 * - Sends only minimal fields required for the notification.
 * - Signs `${timestamp}.${rawBody}` with HMAC-SHA256.
 * - Retries transient network/5xx failures with exponential backoff.
 * - Records outcome in automationEvents so failures are never silent.
 */
export const dispatchLoanEvent = internalAction({
  args: {
    loanId: v.id("loans"),
    eventType: automationEventTypeValidator,
    idempotencyKey: v.string(),
  },
  handler: async (ctx, args) => {
    const payload = await ctx.runQuery(
      internal.loans.getNotificationPayloadInternal,
      {
        loanId: args.loanId,
        eventType: args.eventType,
      }
    );
    if (!payload) {
      return { skipped: true, reason: "Loan not found" };
    }

    const label = EVENT_LABELS[args.eventType] ?? args.eventType;
    const webhookUrl = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.LENDLOOP_HMAC_SECRET;

    if (!webhookUrl || !secret) {
      await ctx.runMutation(internal.loans.recordAutomationEventInternal, {
        loanId: args.loanId,
        eventType: args.eventType,
        status: "logged",
        summary: `${label} logged locally (n8n webhook not configured)`,
        idempotencyKey: args.idempotencyKey,
      });
      return { ok: true, mode: "local-log" };
    }

    const bodyObject = {
      idempotencyKey: args.idempotencyKey,
      sentAt: new Date().toISOString(),
      ...payload,
    };
    const rawBody = JSON.stringify(bodyObject);

    const maxAttempts = 3;
    let lastError = "Unknown delivery error";

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const { timestamp, signature } = await signPayload(rawBody, secret);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);

        const response = await fetch(webhookUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            [HMAC_HEADERS.timestamp]: timestamp,
            [HMAC_HEADERS.signature]: signature,
          },
          body: rawBody,
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (response.ok) {
          await ctx.runMutation(internal.loans.recordAutomationEventInternal, {
            loanId: args.loanId,
            eventType: args.eventType,
            status: "sent",
            summary: `${label} sent to ${payload.recipientRole}`,
            idempotencyKey: args.idempotencyKey,
          });
          return { ok: true, attempt };
        }

        lastError = `HTTP ${response.status}`;
        // Do not retry 4xx errors (auth/signature/payload mismatch).
        if (response.status >= 400 && response.status < 500) {
          break;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Network error";
      }

      if (attempt < maxAttempts) {
        await sleep(350 * Math.pow(2, attempt - 1));
      }
    }

    console.error("Failed to deliver n8n webhook:", {
      loanId: args.loanId,
      eventType: args.eventType,
      error: lastError,
    });

    await ctx.runMutation(internal.loans.recordAutomationEventInternal, {
      loanId: args.loanId,
      eventType: "webhook.failed",
      status: "failed",
      summary: `${label} failed (${lastError})`,
      idempotencyKey: `${args.idempotencyKey}:failed`,
    });

    return { ok: false, error: lastError };
  },
});
