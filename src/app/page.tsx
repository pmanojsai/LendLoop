"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Show } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import {
  ArrowRight,
  Check,
  KeyRound,
  Lock,
  Network,
  Repeat2,
  Search,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import {
  TOOL_CATEGORIES,
  TOOL_CATEGORY_LABELS,
  type ToolCategory,
} from "@convex/lib/validation";
import TiltCard from "@/components/TiltCard";
import WorkflowDeck3D from "@/components/WorkflowDeck3D";
import { CategoryBadge, CategoryIcon } from "@/components/StatusBadges";
import { getToolImageSrc } from "@/lib/toolArt";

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
      {/* HERO — exact editorial dotted canvas + Newsreader serif */}
      <section className="bg-dotted overflow-x-clip border-b border-line">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:py-24">
          <div className="animate-rise min-w-0 lg:col-span-7">
            <h1 className="font-serif text-[34px] font-semibold leading-[1.08] tracking-[-0.02em] text-brand sm:text-[48px] lg:text-[56px]">
              Borrow what you need.
              <br />
              Lend what you don’t.
            </h1>

            <p className="mt-4 max-w-xl text-[15px] leading-[1.6] text-muted sm:mt-5 sm:text-[16px]">
              Share everyday tools with neighbors safely — backed by Clerk
              authentication, server-side Convex RBAC, minimal public data
              exposure, and signed n8n automation for notifications &amp; overdue
              reminders.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-2.5 sm:mt-8">
              <Show when="signed-out">
                <a
                  href="#catalog"
                  className="btn-sheen inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-medium text-white shadow-xs transition hover:bg-brand-hover sm:w-auto"
                >
                  Browse Neighborhood Shed
                  <ArrowRight className="h-4 w-4" />
                </a>
              </Show>

              <Show when="signed-in">
                <Link
                  href="/dashboard"
                  className="btn-sheen inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-medium text-white shadow-xs transition hover:bg-brand-hover sm:w-auto"
                >
                  Browse Neighborhood Shed
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Show>

              <span className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium text-muted">
                <Check className="h-3.5 w-3.5 text-brand" />
                HMAC-SHA256 Verified
              </span>
              <span className="inline-flex items-center rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium text-muted">
                Zero Public PII
              </span>
            </div>

            <div className="mt-8 grid grid-cols-3 gap-3 border-t border-line pt-6 text-xs text-muted sm:mt-10 sm:flex sm:flex-wrap sm:items-center sm:gap-7 sm:border-t-0 sm:pt-0">
              <div>
                <p className="text-[17px] font-semibold text-ink sm:text-[18px]">
                  {availableTools ? availableTools.length : "—"}
                </p>
                <p className="mt-0.5 leading-snug">Tools available</p>
              </div>
              <div className="hidden h-9 w-px bg-line sm:block" />
              <div>
                <p className="text-[13px] font-semibold text-ink sm:text-[15px]">
                  HMAC-SHA256
                </p>
                <p className="mt-0.5 leading-snug">Dual-key security</p>
              </div>
              <div className="hidden h-9 w-px bg-line sm:block" />
              <div>
                <p className="text-[13px] font-semibold text-ink sm:text-[15px]">
                  Zero PII
                </p>
                <p className="mt-0.5 leading-snug">In public queries</p>
              </div>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-5">
            <WorkflowDeck3D />
          </div>
        </div>
      </section>

      {/* CATALOG — exact Image 2 editorial catalog */}
      <section id="catalog" className="bg-dotted border-b border-line">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="font-serif text-[30px] font-semibold tracking-[-0.02em] text-ink">
                Available tools right now
              </h2>
              <p className="mt-1 text-[13.5px] text-muted">
                Read-only public catalog. Hover any card to inspect with tactile 3D tilt.
              </p>
            </div>

            <div className="relative w-full md:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tools or category…"
                className="w-full rounded-xl border border-line bg-surface py-2 pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          {/* Category filter pills */}
          <div className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:mt-6 sm:flex-wrap sm:overflow-visible sm:px-0">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                selectedCategory === "all"
                  ? "bg-brand text-white"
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
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                  selectedCategory === cat
                    ? "bg-brand text-white"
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
              {[1, 2, 3, 4, 5].map((idx) => (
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
            </div>
          ) : (
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredTools.map((tool, idx) => (
                <li
                  key={tool._id}
                  className="animate-rise"
                  style={{ animationDelay: `${Math.min(idx * 50, 300)}ms` }}
                >
                  <TiltCard
                    maxTilt={4}
                    className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card hover:border-line-strong"
                  >
                    <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl border border-line/70 bg-pedestal">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getToolImageSrc(tool.name, tool.category)}
                        alt={tool.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[14.5px] font-semibold leading-snug text-ink">
                          {tool.name}
                        </span>
                        <span
                          className="animate-live-dot mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500"
                          title="Available"
                        />
                      </div>
                      <div className="mt-2">
                        <CategoryBadge category={tool.category} />
                      </div>
                    </div>
                  </TiltCard>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* PLATFORM INTEGRITY — exact Image 2 bottom section */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
          Platform Integrity
        </p>
        <h2 className="mt-1.5 font-serif text-[32px] font-semibold tracking-[-0.02em] text-ink">
          Trust &amp; Security Architecture
        </h2>
        <p className="mt-1 text-sm text-muted">
          Hardened by design. Peer-to-peer sharing with enterprise-grade safeguards.
        </p>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            {
              icon: Lock,
              title: "Strict data minimization",
              desc: "Public query returns strictly _id, name, category. Emails, owner IDs, and loan agreements never leave Convex.",
              pill: "[ _id, name, category ] · Zero PII leaked",
            },
            {
              icon: ShieldCheck,
              title: "Server-enforced RBAC",
              desc: "Ownership, admin roles, rate limits, and state transitions are verified cryptographically inside every Convex function.",
              pill: "CONVEX RBAC · STATE-ENFORCED",
            },
            {
              icon: Network,
              title: "Hardened n8n workflows",
              desc: "Dual-secret HMAC rotation, 5-min timestamp replay defense, idempotent write-backs, retries, and error audit logging.",
              pill: "HMAC-SHA256 · n8n.webhook",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <TiltCard
                key={item.title}
                maxTilt={3}
                className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-6 shadow-card"
              >
                <div>
                  <div className="flex items-center gap-3 text-muted">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-[#faf9f6] text-[#454d48]">
                      <Icon className="h-5 w-5" />
                    </span>
                    <KeyRound className="h-4 w-4 opacity-35" />
                    <span className="h-px flex-1 bg-line" />
                    <span className="h-2 w-2 rounded-full bg-emerald-500/70" />
                  </div>
                  <h3 className="mt-5 text-[15px] font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                    {item.desc}
                  </p>
                </div>
                <div className="mt-5">
                  <span className="inline-block rounded-md border border-line bg-[#f5f4ef] px-2.5 py-1 font-mono text-[10.5px] font-medium text-[#424943]">
                    {item.pill}
                  </span>
                </div>
              </TiltCard>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-muted sm:px-6">
          <span className="inline-flex items-center gap-2 font-semibold text-ink">
            <Repeat2 className="h-3.5 w-3.5 text-brand" />
            LendLoop
          </span>
          <span>Next.js App Router · Clerk · Convex · n8n</span>
        </div>
      </footer>
    </div>
  );
}
