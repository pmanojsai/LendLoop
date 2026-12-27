"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Show } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Lock,
  Repeat2,
  Search,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import {
  TOOL_CATEGORIES,
  TOOL_CATEGORY_LABELS,
  type ToolCategory,
} from "@convex/lib/validation";
import {
  CategoryBadge,
  CategoryIcon,
  CategoryTone,
} from "@/components/StatusBadges";

export default function PublicHomePage() {
  // Public query enforces strict data minimization on the server:
  // returns ONLY { _id, name, category } for available tools.
  const availableTools = useQuery(api.tools.listPublicAvailable);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<ToolCategory | "all">("all");

  const filteredTools = useMemo(() => {
    if (!availableTools) return [];
    const q = search.trim().toLowerCase();
    return availableTools.filter((tool) => {
      const catOk =
        selectedCategory === "all" || tool.category === selectedCategory;
      const textOk =
        !q ||
        tool.name.toLowerCase().includes(q) ||
        TOOL_CATEGORY_LABELS[tool.category].toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [availableTools, search, selectedCategory]);

  return (
    <div>
      {/* Hero with subtle grid & workflow preview card */}
      <section className="bg-grid-subtle border-b border-line">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/15 bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
              <Sparkles className="h-3.5 w-3.5" />
              Neighborhood Tool-Lending Board
            </span>

            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-ink sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Borrow what you need.{" "}
              <span className="text-brand">Lend what you don’t.</span>
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
              Share everyday tools with neighbors safely — backed by Clerk
              authentication, server-side Convex RBAC, minimal public data
              exposure, and signed n8n automation for notifications &amp; overdue
              reminders.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Show when="signed-out">
                <Link
                  href="/sign-up"
                  className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-brand-hover"
                >
                  Sign in to lend or borrow
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Show>

              <Show when="signed-in">
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-brand-hover"
                >
                  Open dashboard
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Show>

              <span className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-xs font-medium text-muted shadow-card">
                <Lock className="h-3.5 w-3.5 text-brand" />
                Public board exposes name &amp; category only
              </span>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-6 border-t border-line pt-6 text-xs text-muted">
              <div>
                <p className="text-lg font-semibold text-ink">
                  {availableTools ? availableTools.length : "—"}
                </p>
                <p>Tools available</p>
              </div>
              <div className="h-8 w-px bg-line" />
              <div>
                <p className="text-lg font-semibold text-ink">HMAC-SHA256</p>
                <p>Dual-key webhook security</p>
              </div>
              <div className="h-8 w-px bg-line" />
              <div>
                <p className="text-lg font-semibold text-ink">Zero PII</p>
                <p>In public queries</p>
              </div>
            </div>
          </div>

          {/* Right visual card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-line bg-surface p-6 shadow-float">
              <div className="flex items-center justify-between border-b border-line pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Automated Workflow
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">
                    End-to-end loan lifecycle
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Verified
                </span>
              </div>

              <ol className="mt-5 space-y-4">
                {[
                  {
                    icon: Wrench,
                    title: "Borrow request submitted",
                    sub: "Validated date range & overlap check in Convex",
                    tag: "RBAC",
                  },
                  {
                    icon: Lock,
                    title: "Signed webhook → n8n",
                    sub: "HMAC-SHA256 + 5-min timestamp replay defense",
                    tag: "POST",
                  },
                  {
                    icon: Bell,
                    title: "Daily overdue reminders",
                    sub: "Idempotent write-back avoids duplicate alerts",
                    tag: "CRON",
                  },
                  {
                    icon: CheckCircle2,
                    title: "Marked returned & audited",
                    sub: "Availability restored, full event trail logged",
                    tag: "DONE",
                  },
                ].map((step) => {
                  const Icon = step.icon;
                  return (
                    <li key={step.title} className="flex items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand ring-1 ring-brand/10">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium text-ink">
                            {step.title}
                          </p>
                          <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted">
                            {step.tag}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted">{step.sub}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* Public Read-Only Tool Catalog */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-col gap-4 border-b border-line pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-ink">
              Available tools right now
            </h2>
            <p className="mt-1 text-sm text-muted">
              Read-only public catalog. Sign in to inspect conditions, owner
              details, and request borrow dates.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tools or category…"
              className="w-full rounded-xl border border-line bg-surface py-2 pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/10"
            />
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              selectedCategory === "all"
                ? "bg-brand text-white shadow-sm"
                : "border border-line bg-surface text-muted hover:text-ink"
            }`}
          >
            All ({availableTools?.length ?? 0})
          </button>
          {TOOL_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                selectedCategory === cat
                  ? "bg-brand text-white shadow-sm"
                  : "border border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              <CategoryIcon category={cat} className="h-3 w-3" />
              {TOOL_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        {availableTools === undefined ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="h-28 animate-pulse rounded-2xl border border-line bg-surface"
              />
            ))}
          </div>
        ) : filteredTools.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-line bg-surface p-12 text-center">
            <Wrench className="mx-auto h-7 w-7 text-muted" />
            <p className="mt-3 text-sm font-semibold text-ink">
              No matching available tools
            </p>
            <p className="mt-1 text-xs text-muted">
              Try clearing your filter or sign in to list a tool for your
              neighborhood.
            </p>
          </div>
        ) : (
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTools.map((tool) => (
              <li
                key={tool._id}
                className="group flex items-start gap-3.5 rounded-2xl border border-line bg-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:border-brand/25"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${CategoryTone(tool.category)}`}
                >
                  <CategoryIcon category={tool.category} className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="truncate font-semibold text-ink">
                      {tool.name}
                    </span>
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-500"
                      title="Available"
                    />
                  </div>
                  <div className="mt-2">
                    <CategoryBadge category={tool.category} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Architecture & Security Bento */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-card">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Lock className="h-4 w-4" />
            </span>
            <h3 className="mt-4 text-sm font-semibold text-ink">
              Strict data minimization
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              The public query returns strictly{" "}
              <code className="rounded bg-surface-muted px-1 py-0.5 font-mono text-xs">
                _id, name, category
              </code>
              . Emails, owner IDs, and loan records never leave Convex.
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-card">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <h3 className="mt-4 text-sm font-semibold text-ink">
              Server-enforced RBAC
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Ownership, admin roles, rate limits, and loan state transitions
              are validated inside every Convex function — never just in the UI.
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-card">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Repeat2 className="h-4 w-4" />
            </span>
            <h3 className="mt-4 text-sm font-semibold text-ink">
              Hardened n8n workflows
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Dual-secret HMAC rotation, replay defense, idempotent write-backs,
              retries with backoff, and persistent error audit logging.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-muted sm:px-6">
          <p className="flex items-center gap-2 font-medium text-ink">
            <Repeat2 className="h-3.5 w-3.5 text-brand" />
            LendLoop
          </p>
          <p>Next.js App Router · Clerk · Convex · n8n</p>
        </div>
      </footer>
    </div>
  );
}
