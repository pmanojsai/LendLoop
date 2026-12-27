"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import {
  Activity,
  AlertTriangle,
  Package,
  Repeat2,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import ConfirmDialog from "@/components/ConfirmDialog";
import TiltCard from "@/components/TiltCard";
import ToastContainer, { type ToastMessage } from "@/components/Toast";
import {
  AutomationTimeline,
  AvatarInitials,
  CategoryBadge,
  LoanStatusBadge,
  TrustedLenderBadge,
} from "@/components/StatusBadges";
import { formatRelativeTime, getErrorMessage } from "@/lib/format";

type LoanFilter = "all" | "overdue" | "pending" | "approved" | "returned";

export default function AdminPage() {
  const me = useQuery(api.users.me);
  const isAdmin = me?.role === "admin";

  const [memberSearch, setMemberSearch] = useState("");
  const [loanFilter, setLoanFilter] = useState<LoanFilter>("all");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastSeqRef = useRef(0);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: Id<"tools">;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const pushToast = (kind: ToastMessage["kind"], text: string) => {
    toastSeqRef.current += 1;
    const id = toastSeqRef.current;
    setToasts((prev) => [...prev, { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const users = useQuery(api.users.listUsersAdmin, isAdmin ? {} : "skip");
  const allLoans = useQuery(api.loans.listAllAdmin, isAdmin ? {} : "skip");
  const allTools = useQuery(api.tools.listAllForMembers, isAdmin ? {} : "skip");
  const auditLogs = useQuery(api.loans.listAuditLogsAdmin, isAdmin ? {} : "skip");

  const setTrustedLender = useMutation(api.users.setTrustedLender);
  const removeTool = useMutation(api.tools.remove);
  const retryLoanWebhook = useMutation(api.loans.retryLoanWebhook);

  const filteredUsers = useMemo(() => {
    const list = users ?? [];
    const q = memberSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [users, memberSearch]);

  const filteredLoans = useMemo(() => {
    const list = allLoans ?? [];
    if (loanFilter === "all") return list;
    if (loanFilter === "overdue") {
      return list.filter((l) => l.isOverdue && l.status === "approved");
    }
    return list.filter((l) => l.status === loanFilter);
  }, [allLoans, loanFilter]);

  if (me === undefined) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 text-sm text-muted">
        Checking permissions…
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
          <ShieldAlert className="h-6 w-6" />
        </span>
        <h1 className="mt-5 text-xl font-semibold text-ink">
          Admin access required
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Every admin query and mutation is enforced inside Convex. Promote your
          account server-side via{" "}
          <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs">
            npx convex run users:setRoleInternal
          </code>
          .
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex items-center rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-hover"
        >
          Return to dashboard
        </Link>
      </div>
    );
  }

  async function handleToggleTrusted(userId: Id<"users">, next: boolean) {
    try {
      await setTrustedLender({ userId, trustedLender: next });
      pushToast(
        "success",
        next ? "Marked as Trusted Lender." : "Removed Trusted Lender badge."
      );
    } catch (err) {
      pushToast("error", getErrorMessage(err));
    }
  }

  async function handleRetryWebhook(loanId: Id<"loans">) {
    try {
      await retryLoanWebhook({ loanId });
      pushToast("success", "Queued webhook replay and recorded audit event.");
    } catch (err) {
      pushToast("error", getErrorMessage(err));
    }
  }

  const overdueCount =
    allLoans?.filter((loan) => loan.isOverdue && loan.status === "approved")
      .length ?? 0;
  const trustedCount = users?.filter((u) => u.trustedLender).length ?? 0;

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand">
            <ShieldCheck className="h-3.5 w-3.5" />
            Administrator Workspace
          </span>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            Operations &amp; Security Console
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            Moderation, Trusted Lender verification, dead-letter webhook replay,
            and append-only audit history.
          </p>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Listings",
            value: allTools?.length ?? "—",
            icon: Package,
            tone: "bg-brand-soft text-brand",
          },
          {
            label: "Total Loans",
            value: allLoans?.length ?? "—",
            icon: Repeat2,
            tone: "bg-sky-50 text-sky-700",
          },
          {
            label: "Overdue Loans",
            value: overdueCount,
            icon: AlertTriangle,
            tone: "bg-amber-50 text-amber-700",
            valueClass: overdueCount > 0 ? "text-amber-700" : "text-ink",
          },
          {
            label: "Trusted Lenders",
            value: trustedCount,
            icon: Users,
            tone: "bg-emerald-50 text-emerald-700",
            valueClass: "text-emerald-700",
          },
        ].map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="animate-rise"
              style={{ animationDelay: `${idx * 60}ms` }}
            >
              <TiltCard
                maxTilt={4}
                className="rounded-2xl border border-line bg-surface p-5 shadow-card hover:border-brand/25"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted">{stat.label}</p>
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${stat.tone}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p
                  className={`mt-2 text-3xl font-semibold tracking-tight ${stat.valueClass ?? "text-ink"}`}
                >
                  {stat.value}
                </p>
              </TiltCard>
            </div>
          );
        })}
      </div>

      {/* Members & Trusted Lenders */}
      <section>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-ink">
            Members &amp; Trusted Lenders
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Search members…"
              className="w-full rounded-xl border border-line bg-surface py-2 pl-9 pr-3 text-sm focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-surface-muted/70 text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-5 py-3 font-semibold">Member</th>
                <th className="px-5 py-3 font-semibold">Email</th>
                <th className="px-5 py-3 font-semibold">Role</th>
                <th className="px-5 py-3 font-semibold">Badge</th>
                <th className="px-5 py-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredUsers.map((u) => (
                <tr key={u._id} className="hover:bg-canvas/60">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <AvatarInitials name={u.displayName} subtle={!u.trustedLender} />
                      <span className="font-medium text-ink">
                        {u.displayName}
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-muted">{u.email}</td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-medium capitalize ${
                        u.role === "admin"
                          ? "bg-brand-soft text-brand"
                          : "bg-surface-muted text-muted"
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    {u.trustedLender ? (
                      <TrustedLenderBadge />
                    ) : (
                      <span className="text-xs text-muted">Standard</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleTrusted(u._id, !u.trustedLender)
                      }
                      className="rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-muted cursor-pointer"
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

      {/* All Loans + DLQ Replay */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">
            All Loans &amp; Dead-Letter Replay
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(["all", "overdue", "pending", "approved", "returned"] as LoanFilter[]).map(
              (f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setLoanFilter(f)}
                  className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition cursor-pointer ${
                    loanFilter === f
                      ? "bg-brand text-white"
                      : "border border-line bg-surface text-muted hover:text-ink"
                  }`}
                >
                  {f}
                </button>
              )
            )}
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {filteredLoans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center text-sm text-muted">
              No loans match this filter.
            </div>
          ) : (
            filteredLoans.map((loan) => (
              <div
                key={loan._id}
                className="rounded-2xl border border-line bg-surface p-5 shadow-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-ink">
                        {loan.toolName}
                      </span>
                      <LoanStatusBadge
                        status={loan.status}
                        isOverdue={loan.isOverdue}
                      />
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Owner:{" "}
                      <strong className="text-ink">
                        {loan.ownerDisplayName}
                      </strong>{" "}
                      · Borrower:{" "}
                      <strong className="text-ink">
                        {loan.borrowerDisplayName}
                      </strong>{" "}
                      · {loan.startDate} → {loan.endDate}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRetryWebhook(loan._id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-surface-muted cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Replay webhook
                  </button>
                </div>
                <AutomationTimeline items={loan.automationActivity} />
              </div>
            ))
          )}
        </div>
      </section>

      {/* Listings Moderation */}
      <section>
        <h2 className="text-lg font-semibold text-ink">Listings Moderation</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(allTools ?? []).map((tool) => (
            <div
              key={tool._id}
              className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{tool.name}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <CategoryBadge category={tool.category} />
                  <span className="text-xs text-muted">
                    by {tool.ownerDisplayName}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDeleteTarget({ id: tool._id, name: tool.name })
                }
                className="rounded-lg p-1.5 text-muted hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                aria-label={`Remove ${tool.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Audit Log */}
      <section>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
          <Activity className="h-5 w-5 text-brand" />
          Security &amp; Workflow Audit Log
        </h2>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
          {(auditLogs ?? []).length === 0 ? (
            <p className="p-6 text-sm text-muted">No audit events recorded yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-surface-muted/70 uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-5 py-3 font-semibold">Action</th>
                  <th className="px-5 py-3 font-semibold">Actor</th>
                  <th className="px-5 py-3 font-semibold">Target</th>
                  <th className="px-5 py-3 text-right font-semibold">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(auditLogs ?? []).map((log) => (
                  <tr key={log._id} className="hover:bg-canvas/60">
                    <td className="px-5 py-3 font-mono text-ink">
                      {log.action}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-md px-2 py-0.5 font-medium ${
                          log.actorRole === "admin"
                            ? "bg-brand-soft text-brand"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {log.actorRole}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono text-muted">
                      {log.targetType}:{log.targetId.slice(0, 12)}
                    </td>
                    <td className="px-5 py-3 text-right text-muted">
                      {formatRelativeTime(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Admin remove "${deleteTarget?.name ?? ""}"?`}
        description="This action permanently deletes the listing and records an audit log entry."
        confirmLabel="Remove listing"
        destructive
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          try {
            await removeTool({ toolId: deleteTarget.id });
            pushToast("success", `Removed listing "${deleteTarget.name}".`);
          } catch (err) {
            pushToast("error", getErrorMessage(err));
          } finally {
            setDeleting(false);
            setDeleteTarget(null);
          }
        }}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) =>
          setToasts((prev) => prev.filter((t) => t.id !== id))
        }
      />
    </div>
  );
}
