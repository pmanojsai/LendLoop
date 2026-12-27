"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import {
  Activity,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  AutomationTimeline,
  CategoryBadge,
  LoanStatusBadge,
  TrustedLenderBadge,
} from "@/components/StatusBadges";
import { formatRelativeTime, getErrorMessage } from "@/lib/format";

export default function AdminPage() {
  const me = useQuery(api.users.me);
  const isAdmin = me?.role === "admin";

  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const users = useQuery(api.users.listUsersAdmin, isAdmin ? {} : "skip");
  const allLoans = useQuery(api.loans.listAllAdmin, isAdmin ? {} : "skip");
  const allTools = useQuery(api.tools.listAllForMembers, isAdmin ? {} : "skip");
  const auditLogs = useQuery(api.loans.listAuditLogsAdmin, isAdmin ? {} : "skip");

  const setTrustedLender = useMutation(api.users.setTrustedLender);
  const removeTool = useMutation(api.tools.remove);
  const retryLoanWebhook = useMutation(api.loans.retryLoanWebhook);

  const showToast = (kind: "success" | "error", text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  if (me === undefined) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 text-sm text-muted">
        Checking permissions…
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" />
        <h1 className="mt-4 text-xl font-semibold text-ink">
          Admin access required
        </h1>
        <p className="mt-2 text-sm text-muted">
          All admin queries and mutations are enforced inside Convex. Contact a
          deployment administrator to promote your account via{" "}
          <code className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs">
            npx convex run users:setRoleInternal
          </code>
          .
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-block rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover"
        >
          Return to dashboard
        </Link>
      </div>
    );
  }

  async function handleToggleTrusted(userId: Id<"users">, next: boolean) {
    try {
      await setTrustedLender({ userId, trustedLender: next });
      showToast(
        "success",
        next ? "Marked as Trusted Lender." : "Removed Trusted Lender status."
      );
    } catch (err) {
      showToast("error", getErrorMessage(err));
    }
  }

  async function handleAdminDeleteTool(toolId: Id<"tools">, name: string) {
    if (!window.confirm(`Admin action: permanently remove "${name}"?`)) return;
    try {
      await removeTool({ toolId });
      showToast("success", `Removed listing "${name}".`);
    } catch (err) {
      showToast("error", getErrorMessage(err));
    }
  }

  async function handleRetryWebhook(loanId: Id<"loans">) {
    try {
      await retryLoanWebhook({ loanId });
      showToast("success", "Queued webhook replay for this loan.");
    } catch (err) {
      showToast("error", getErrorMessage(err));
    }
  }

  const overdueCount =
    allLoans?.filter((loan) => loan.isOverdue && loan.status === "approved")
      .length ?? 0;
  const trustedCount = users?.filter((u) => u.trustedLender).length ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-ink">
            <ShieldCheck className="h-6 w-6 text-brand" />
            Admin Console
          </h1>
          <p className="mt-1 text-sm text-muted">
            Manage listings, review every loan, grant Trusted Lender badges, and
            inspect security audit events.
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            notice.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Summary metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-medium text-muted">Total Listings</p>
          <p className="mt-1 text-2xl font-semibold text-ink">
            {allTools?.length ?? "—"}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-medium text-muted">Total Loans</p>
          <p className="mt-1 text-2xl font-semibold text-ink">
            {allLoans?.length ?? "—"}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-medium text-muted">Overdue Loans</p>
          <p className="mt-1 text-2xl font-semibold text-amber-700">
            {overdueCount}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="text-xs font-medium text-muted">Trusted Lenders</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700">
            {trustedCount}
          </p>
        </div>
      </div>

      {/* Trusted Lenders Management */}
      <section>
        <h2 className="text-lg font-semibold text-ink">Members &amp; Trusted Lenders</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-stone-50 text-xs uppercase text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(users ?? []).map((u) => (
                <tr key={u._id}>
                  <td className="px-4 py-3 font-medium text-ink">
                    {u.displayName}
                  </td>
                  <td className="px-4 py-3 text-muted">{u.email}</td>
                  <td className="px-4 py-3 capitalize text-muted">{u.role}</td>
                  <td className="px-4 py-3">
                    {u.trustedLender ? (
                      <TrustedLenderBadge />
                    ) : (
                      <span className="text-xs text-muted">Standard</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleTrusted(u._id, !u.trustedLender)
                      }
                      className="rounded-lg border border-line px-3 py-1 text-xs font-medium text-ink hover:bg-stone-50 cursor-pointer"
                    >
                      {u.trustedLender ? "Revoke badge" : "Mark trusted"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Listings Moderation */}
      <section>
        <h2 className="text-lg font-semibold text-ink">All Listings</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(allTools ?? []).map((tool) => (
            <div
              key={tool._id}
              className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface p-4"
            >
              <div>
                <p className="font-medium text-ink">{tool.name}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <CategoryBadge category={tool.category} />
                  <span className="text-xs text-muted">
                    by {tool.ownerDisplayName}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleAdminDeleteTool(tool._id, tool.name)}
                className="rounded-lg p-1.5 text-muted hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                title="Remove listing (admin)"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* All Loans */}
      <section>
        <h2 className="text-lg font-semibold text-ink">All Loans</h2>
        <div className="mt-3 space-y-3">
          {(allLoans ?? []).length === 0 ? (
            <p className="text-sm text-muted">No loans recorded yet.</p>
          ) : (
            (allLoans ?? []).map((loan) => (
              <div
                key={loan._id}
                className="rounded-xl border border-line bg-surface p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">
                      {loan.toolName}
                    </span>
                    <LoanStatusBadge
                      status={loan.status}
                      isOverdue={loan.isOverdue}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted">
                      {loan.startDate} → {loan.endDate}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRetryWebhook(loan._id)}
                      className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-[11px] font-medium text-muted hover:bg-stone-50 hover:text-ink cursor-pointer"
                      title="Replay latest loan webhook to n8n"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Replay webhook
                    </button>
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Owner: <strong className="text-ink">{loan.ownerDisplayName}</strong>{" "}
                  · Borrower:{" "}
                  <strong className="text-ink">{loan.borrowerDisplayName}</strong>
                </p>
                <AutomationTimeline items={loan.automationActivity} />
              </div>
            ))
          )}
        </div>
      </section>

      {/* Security Audit Log */}
      <section>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
          <Activity className="h-5 w-5 text-brand" />
          Security &amp; Workflow Audit Log
        </h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
          {(auditLogs ?? []).length === 0 ? (
            <p className="p-4 text-sm text-muted">No audit events recorded yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-stone-50 uppercase text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Action</th>
                  <th className="px-4 py-2.5 font-medium">Actor Role</th>
                  <th className="px-4 py-2.5 font-medium">Target</th>
                  <th className="px-4 py-2.5 font-medium text-right">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(auditLogs ?? []).map((log) => (
                  <tr key={log._id}>
                    <td className="px-4 py-2.5 font-mono text-ink">
                      {log.action}
                    </td>
                    <td className="px-4 py-2.5 text-muted">{log.actorRole}</td>
                    <td className="px-4 py-2.5 text-muted">
                      {log.targetType}:{log.targetId.slice(0, 10)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-muted">
                      {formatRelativeTime(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
