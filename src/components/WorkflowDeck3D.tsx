"use client";

import { useEffect, useState } from "react";
import { Bell, CheckCircle2, Lock, Wrench } from "lucide-react";

const STAGES = [
  {
    id: "request",
    badge: "RBAC",
    title: "Borrow request submitted",
    subtitle: "Date range, self-borrow, and overlap checks run in Convex.",
    detail: "Status: pending → rate-limited 15/hr",
    icon: Wrench,
  },
  {
    id: "webhook",
    badge: "HMAC",
    title: "Signed webhook → n8n",
    subtitle: "HMAC-SHA256 + 5-min timestamp replay defense on raw body.",
    detail: "X-LendLoop-Signature: sha256=…",
    icon: Lock,
  },
  {
    id: "cron",
    badge: "CRON",
    title: "Daily overdue reminders",
    subtitle: "Scheduled workflow fetches overdue loans & writes back idempotently.",
    detail: "Key: overdue:<loanId>:<YYYY-MM-DD>",
    icon: Bell,
  },
  {
    id: "return",
    badge: "AUDIT",
    title: "Marked returned & audited",
    subtitle: "Availability restored; immutable audit & activity trail recorded.",
    detail: "Event persisted in automationEvents",
    icon: CheckCircle2,
  },
] as const;

/**
 * Interactive 3D lifecycle deck.
 * Purpose: makes the invisible security & automation architecture tangible —
 * users can click any stage to bring its depth layer forward and inspect
 * the exact security control protecting that step.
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
    }, 3400);
    return () => window.clearInterval(timer);
  }, [paused]);

  const active = STAGES[activeIndex];
  const ActiveIcon = active.icon;

  return (
    <div
      className="perspective-1000 animate-float-slow"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div
        className="preserve-3d rounded-2xl border border-line bg-surface p-6 shadow-float transition-transform duration-500 ease-out"
        style={{
          transform: `rotateX(3deg) rotateY(${activeIndex % 2 === 0 ? -4 : -2}deg)`,
        }}
      >
        <div className="flex items-center justify-between border-b border-line pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Automated Workflow · Step {activeIndex + 1}/{STAGES.length}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-ink">
              End-to-end loan lifecycle
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <span className="animate-live-dot h-2 w-2 rounded-full bg-emerald-500" />
            Verified
          </span>
        </div>

        {/* Highlighted 3D focal layer */}
        <div className="mt-4 rounded-xl border border-brand/20 bg-brand-soft/65 p-4 transition-all duration-300">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
              <ActiveIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{active.title}</p>
                <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand ring-1 ring-brand/15">
                  {active.badge}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {active.subtitle}
              </p>
              <p className="mt-2 font-mono text-[11px] text-brand">
                {active.detail}
              </p>
            </div>
          </div>
        </div>

        {/* Interactive step selector */}
        <ol className="mt-4 space-y-2">
          {STAGES.map((step, idx) => {
            const Icon = step.icon;
            const isActive = idx === activeIndex;
            return (
              <li key={step.id}>
                <button
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-all duration-200 cursor-pointer ${
                    isActive
                      ? "bg-surface-muted text-ink translate-x-1"
                      : "text-muted hover:bg-canvas hover:text-ink"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs ${
                      isActive
                        ? "bg-brand text-white"
                        : "bg-surface-muted text-muted"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="flex-1 truncate text-xs font-medium">
                    {step.title}
                  </span>
                  <span className="font-mono text-[10px] font-semibold opacity-75">
                    {step.badge}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
