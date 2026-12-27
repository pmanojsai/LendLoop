"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  Package,
  Repeat2,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import ConfirmDialog from "@/components/ConfirmDialog";
import TiltCard from "@/components/TiltCard";
import ToastContainer, { type ToastMessage } from "@/components/Toast";
import {
  CategoryBadge,
  LoanStatusBadge,
  TrustedLenderBadge,
} from "@/components/StatusBadges";
import { getToolImageSrc } from "@/lib/toolArt";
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
      <div className="bg-dotted min-h-[calc(100vh-4rem)] px-4 py-12 text-center text-sm text-muted">
        Checking permissions…
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="bg-dotted min-h-[calc(100vh-4rem)]">
        <div className="mx-auto max-w-lg px-4 py-20 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-600">
            <ShieldAlert className="h-6 w-6" />
          </span>
          <h1 className="mt-5 font-serif text-2xl font-semibold text-ink">
            Admin access required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Every admin query and mutation is enforced inside Convex. Promote your
            account server-side via{" "}
            <code className="rounded bg-canvas-alt px-1.5 py-0.5 font-mono text-xs">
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
  const availableCount = allTools?.filter((t) => t.available).length ?? 0;

  return (
    <div className="bg-dotted min-h-[calc(100vh-4rem)]">
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
        {/* Header */}
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-brand" />
            Administrator Workspace
          </p>
          <h1 className="mt-2 font-serif text-[28px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[36px]">
            Operations &amp; Security Console
          </h1>
          <p className="mt-1 text-sm text-muted">
            Moderation, Trusted Lender verification, dead-letter webhook replay,
            and append-only audit history.
          </p>
        </div>

        {/* 4 Mission-Control KPI cards (Screen 5) */}
        <div>
          <h2 className="mb-3 text-[15px] font-semibold text-ink">
            Mission-Control Telemetry
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {[
              {
                label: "Total Listings",
                value: allTools?.length ?? "—",
                sub: `${availableCount} available`,
                icon: Package,
                tone: "bg-[#f3eae0] text-[#7a5024]",
                valTone: "text-ink",
              },
              {
                label: "Total Loans",
                value: allLoans?.length ?? "—",
                sub: "All statuses",
                icon: Repeat2,
                tone: "bg-[#e7eff7] text-[#285d90]",
                valTone: "text-ink",
              },
              {
                label: "Overdue Loans",
                value: overdueCount,
                sub: overdueCount > 0 ? "Needs reminder" : "All on time",
                icon: AlertTriangle,
                tone: "bg-[#fceee8] text-[#b4532a]",
                valTone: overdueCount > 0 ? "text-[#b4532a]" : "text-ink",
              },
              {
                label: "Trusted Lenders",
                value: trustedCount,
                sub: "Verified members",
                icon: ShieldCheck,
                tone: "bg-[#e3f3eb] text-[#176b4c]",
                valTone: "text-[#176b4c]",
              },
            ].map((stat, idx) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="animate-rise"
                  style={{ animationDelay: `${idx * 55}ms` }}
                >
                  <TiltCard
                    maxTilt={3}
                    className="rounded-2xl border border-line bg-surface p-5 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-medium text-muted">
                          {stat.label}
                        </p>
                        <p
                          className={`mt-2 font-serif text-[38px] font-semibold leading-none tabular-nums ${stat.valTone}`}
                        >
                          {stat.value}
                        </p>
                        <p className="mt-2 text-xs text-muted">{stat.sub}</p>
                      </div>
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${stat.tone}`}
                      >
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                    </div>
                  </TiltCard>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2-Column Split: Members (Left) + Dead-Letter Replay & Audit Ledger (Right) — Screen 5 */}
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-card lg:col-span-6">
            <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[15.5px] font-semibold text-ink">
                  Members &amp; Trusted Lenders
                </h2>
                <p className="text-xs text-muted">
                  {users?.length ?? 0} registered account(s)
                </p>
              </div>
              <div className="relative w-full sm:w-44">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search…"
                  className="w-full rounded-lg border border-line bg-[#faf9f6] py-1.5 pl-8 pr-2.5 text-xs focus:border-brand focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-left text-xs">
                <thead className="border-b border-line bg-[#f7f6f1] text-[10.5px] uppercase tracking-[0.06em] text-muted">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">Member</th>
                    <th className="px-3 py-2.5 font-semibold">Role</th>
                    <th className="px-3 py-2.5 font-semibold">Badge</th>
                    <th className="px-5 py-2.5 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredUsers.map((u) => (
                    <tr key={u._id} className="hover:bg-[#faf9f6]">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-ink">{u.displayName}</p>
                        <p className="font-mono text-[11px] text-muted">{u.email}</p>
                      </td>
                      <td className="px-3 py-3.5 text-muted">{u.role}</td>
                      <td className="px-3 py-3.5">
                        {u.trustedLender ? (
                          <TrustedLenderBadge />
                        ) : (
                          <span className="rounded-full border border-line bg-canvas-alt px-2 py-0.5 text-[11px] text-muted">
                            Standard
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleTrusted(u._id, !u.trustedLender)
                          }
                          className={
                            u.trustedLender
                              ? "rounded-lg border border-line bg-surface px-3 py-1.5 text-[11.5px] font-medium text-ink transition hover:bg-canvas-alt cursor-pointer"
                              : "rounded-lg bg-brand-emerald px-3 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-brand cursor-pointer"
                          }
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

          <section className="min-w-0 rounded-2xl border border-line bg-surface p-5 shadow-card lg:col-span-6">
            <h2 className="text-[15.5px] font-semibold text-ink">
              Dead-Letter Replay &amp; Audit Ledger
            </h2>
            <p className="mt-1 text-xs font-medium text-muted">
              Webhook Recovery
            </p>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {(["all", "overdue", "pending", "approved", "returned"] as LoanFilter[]).map(
                (f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLoanFilter(f)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize transition cursor-pointer ${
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

            <div className="mt-3 space-y-2.5">
              {filteredLoans.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line p-4 text-xs text-muted">
                  No loans match this filter.
                </p>
              ) : (
                filteredLoans.slice(0, 3).map((loan) => (
                  <div
                    key={loan._id}
                    className="rounded-xl border border-line bg-[#faf6f0] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[13px] font-semibold text-ink">
                            {loan.toolName}
                          </span>
                          <LoanStatusBadge
                            status={loan.status}
                            isOverdue={loan.isOverdue}
                          />
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-muted">
                          Owner: {loan.ownerDisplayName} · Borrower: {loan.borrowerDisplayName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRetryWebhook(loan._id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11.5px] font-medium text-ink transition hover:bg-canvas-alt cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Replay webhook
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <p className="mt-5 text-xs font-medium text-muted">
              Append-only Audit Log
            </p>
            <div className="mt-2 overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-line bg-[#f7f6f1] text-[10px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Audit</th>
                    <th className="px-2 py-2 font-semibold">Status</th>
                    <th className="px-2 py-2 font-semibold">Target</th>
                    <th className="px-3 py-2 text-right font-semibold">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(auditLogs ?? []).slice(0, 5).map((log) => (
                    <tr key={log._id} className="hover:bg-[#faf9f6]">
                      <td className="px-3 py-2.5 font-mono text-ink break-words">
                        {log.action}
                      </td>
                      <td className="px-2 py-2.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                            log.actorRole === "admin"
                              ? "border-emerald-200 bg-[#eaf6f0] text-[#1b6d4c]"
                              : "border-[#edd096] bg-[#fef3dc] text-[#9f5607]"
                          }`}
                        >
                          {log.actorRole}
                        </span>
                      </td>
                      <td className="px-2 py-2.5 font-mono text-muted break-words">
                        {log.targetType}:{log.targetId.slice(0, 10)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right text-muted">
                        {formatRelativeTime(log.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Listings Moderation */}
        <section>
          <h2 className="font-serif text-[24px] font-semibold text-ink">
            Listings Moderation
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(allTools ?? []).map((tool) => (
              <div
                key={tool._id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-line/70 bg-pedestal">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getToolImageSrc(tool.name, tool.category)}
                      alt={tool.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {tool.name}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <CategoryBadge category={tool.category} />
                    </div>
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
    </div>
  );
}
