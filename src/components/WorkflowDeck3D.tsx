"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  KeyRound,
  Network,
} from "lucide-react";

const STAGES = [
  {
    id: "webhook",
    badge: "HMAC",
    title: "Signed webhook → n8n",
    subtitle: "HMAC-SHA256 + 5-min timestamp replay defense",
    code: "X-LendLoop-Signature: sha256=...",
    icon: Network,
    trailingIcon: KeyRound,
  },
  {
    id: "request",
    badge: "RBAC",
    title: "Borrow request submitted",
    subtitle: "Date range, self-borrow, and overlap checks run in Convex.",
    code: "status: pending · rate-limit: 15/hr",
    icon: ClipboardList,
  },
  {
    id: "cron",
    badge: "CRON",
    title: "Daily overdue reminders",
    subtitle: "Scheduled workflow writes back idempotently to Convex.",
    code: "overdue:<loanId>:<YYYY-MM-DD>",
    icon: Clock,
  },
  {
    id: "return",
    badge: "AUDIT",
    title: "Marked returned & audited",
    subtitle: "Availability restored; immutable trail persisted.",
    code: "event: loan.returned",
    icon: CheckCircle2,
  },
] as const;

/**
 * Exact design-spec card from Image 1 with interactive focus selection.
 */
export default function WorkflowDeck3D() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % STAGES.length);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [paused]);

  return (
    <div
      className="perspective-1000"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-float transition-transform duration-300 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Automated Workflow · Step {activeIndex + 1}/{STAGES.length}
            </p>
            <p className="mt-1 text-[17px] font-semibold tracking-tight text-ink">
              End-to-end loan lifecycle
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-[#eaf6f0] px-2.5 py-0.5 text-[11px] font-medium text-[#1b6d4c]">
            <span className="animate-live-dot h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Verified
          </span>
        </div>

        <ol className="mt-5 space-y-2.5">
          {STAGES.map((step, idx) => {
            const Icon = step.icon;
            const isActive = idx === activeIndex;
            const Trailing = "trailingIcon" in step ? step.trailingIcon : null;
            return (
              <li key={step.id}>
                <button
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`w-full rounded-xl border text-left transition-all duration-200 cursor-pointer ${
                    isActive
                      ? "border-line-strong bg-surface p-4 shadow-xs"
                      : "border-line bg-[#faf9f6] px-4 py-3 hover:border-line-strong hover:bg-surface"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                          isActive
                            ? "text-brand"
                            : "text-muted"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-[13.5px] leading-snug ${
                            isActive
                              ? "font-semibold text-ink"
                              : "font-medium text-[#2c332d]"
                          }`}
                        >
                          {step.title}
                        </p>
                        {isActive && (
                          <>
                            <p className="mt-1 text-xs text-muted">
                              {step.subtitle}
                            </p>
                            <p className="mt-2 font-mono text-[11px] text-muted">
                              {step.code}
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    {isActive && Trailing ? (
                      <Trailing className="mt-1 h-5 w-5 shrink-0 text-[#8a908a]" />
                    ) : (
                      <span className="shrink-0 rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[10px] font-medium text-muted">
                        {step.badge}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
