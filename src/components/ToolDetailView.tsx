"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import type { ToolCategory, ToolCondition } from "@convex/lib/validation";
import { TOOL_CONDITION_LABELS } from "@convex/lib/validation";
import { AvatarInitials } from "@/components/StatusBadges";
import { getToolImageSrc } from "@/lib/toolArt";

export type ToolDetailTarget = {
  _id: string;
  name: string;
  category: ToolCategory;
  condition: ToolCondition;
  description: string;
  ownerDisplayName: string;
  ownerTrustedLender: boolean;
};

function computeDays(start: string, end: string): number {
  const s = Date.parse(`${start}T00:00:00Z`);
  const e = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return Math.round((e - s) / 86_400_000);
}

/**
 * Screen 3: Dedicated full split Tool Detail & Borrow Request view
 * with automatic duration calculation and signed confirmation state.
 */
export default function ToolDetailView({
  tool,
  startDate,
  endDate,
  note,
  submitting,
  confirmed,
  onStartDateChange,
  onEndDateChange,
  onNoteChange,
  onBack,
  onSubmit,
  onViewRequests,
}: {
  tool: ToolDetailTarget;
  startDate: string;
  endDate: string;
  note: string;
  submitting: boolean;
  confirmed: boolean;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  onNoteChange: (val: string) => void;
  onBack: () => void;
  onSubmit: (e: FormEvent) => void;
  onViewRequests: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const days = useMemo(() => computeDays(startDate, endDate), [startDate, endDate]);

  if (confirmed) {
    return (
      <div className="animate-rise mx-auto max-w-md rounded-2xl border border-line bg-surface p-8 text-center shadow-float">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald-200 bg-[#eaf6f0] text-[#1b6d4c]">
          <CheckCircle2 className="h-6 w-6" />
        </span>
        <h2 className="mt-4 font-serif text-[32px] font-semibold leading-tight text-ink">
          Request sent to {tool.ownerDisplayName}
        </h2>
        <p className="mt-2 text-sm text-muted">
          Pending approval · {startDate} → {endDate}
        </p>
        <div className="mt-3">
          <span className="inline-block rounded-md border border-line bg-[#f3f2ed] px-2.5 py-1 font-mono text-[11px] text-muted">
            Signed via HMAC-SHA256
          </span>
        </div>
        <div className="mt-5 aspect-square w-full max-w-[240px] mx-auto overflow-hidden rounded-xl border border-line bg-pedestal">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={getToolImageSrc(tool.name, tool.category)}
            alt={tool.name}
            className="h-full w-full object-cover"
          />
        </div>
        <button
          type="button"
          onClick={onViewRequests}
          className="mt-6 w-full rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-canvas-alt cursor-pointer"
        >
          View request status
        </button>
      </div>
    );
  }

  return (
    <div className="animate-rise rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-8">
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Large tool studio image + owner card */}
        <div className="min-w-0 lg:col-span-6">
          <div
            className="aspect-square overflow-hidden rounded-2xl border border-line bg-pedestal"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={getToolImageSrc(tool.name, tool.category)}
              alt={tool.name}
              className={`h-full w-full object-cover transition-transform duration-500 ${
                hovered ? "scale-105" : "scale-100"
              }`}
            />
          </div>

          <p className="mt-3 text-[13px] text-muted">{tool.description}</p>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-line bg-[#faf9f6] px-3 py-1 text-xs font-medium text-ink">
            <CheckCircle2 className="h-3.5 w-3.5 text-brand-emerald" />
            Condition: {TOOL_CONDITION_LABELS[tool.condition]}
          </span>

          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-line bg-[#faf9f6] px-4 py-3">
            <div className="flex items-center gap-3">
              <AvatarInitials
                name={tool.ownerDisplayName}
                subtle={!tool.ownerTrustedLender}
              />
              <div>
                <p className="text-sm font-semibold text-ink">
                  {tool.ownerDisplayName}
                </p>
                <p className="text-xs text-muted">
                  {tool.ownerTrustedLender
                    ? "Verified Trusted Lender"
                    : "Neighborhood Member"}
                </p>
              </div>
            </div>
            {tool.ownerTrustedLender && (
              <ShieldCheck className="h-5 w-5 text-brand-emerald" />
            )}
          </div>
        </div>

        {/* Right: Borrow Request Form */}
        <form onSubmit={onSubmit} className="min-w-0 lg:col-span-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted transition hover:bg-canvas-alt hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to catalog
          </button>

          <h2 className="mt-4 font-serif text-[32px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[36px]">
            {tool.name}
          </h2>
          <p className="mt-1 text-sm text-muted">
            Available from <strong className="text-ink">{tool.ownerDisplayName}</strong>
          </p>

          <div className="mt-6 rounded-xl border border-line bg-[#faf9f6] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-muted">
              Borrow dates
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr_auto] sm:items-center">
              <input
                type="date"
                required
                min={todayIso}
                value={startDate}
                onChange={(e) => onStartDateChange(e.target.value)}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
              />
              <span className="hidden text-muted sm:inline">→</span>
              <input
                type="date"
                required
                min={startDate || todayIso}
                value={endDate}
                onChange={(e) => onEndDateChange(e.target.value)}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
              />
              <span className="text-xs font-medium text-muted">
                {days > 0 ? `${days} ${days === 1 ? "day" : "days"}` : "Invalid"}
              </span>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-line bg-[#faf9f6] p-4">
            <div className="flex items-center justify-between">
              <label
                htmlFor="borrow-note-field"
                className="text-[11px] font-semibold uppercase tracking-[0.07em] text-muted"
              >
                Message to {tool.ownerDisplayName}
              </label>
              <span className="text-xs text-muted">{note.length}/200</span>
            </div>
            <textarea
              id="borrow-note-field"
              rows={3}
              maxLength={200}
              value={note}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder="Briefly share your project and return plan."
              className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
            />
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-line bg-[#f2f0ea] px-4 py-3 text-xs leading-relaxed text-muted">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
            <span>
              Zero PII leaked publicly — only {tool.ownerDisplayName} sees your
              request via server-enforced RBAC · HMAC-SHA256 Signed.
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting || days <= 0}
            className="btn-sheen mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-medium text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {submitting ? "Sending…" : "Send borrow request"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
