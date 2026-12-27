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
import { CategoryBadge } from "@/components/StatusBadges";
import { getToolImageSrc } from "@/lib/toolArt";

/**
 * Screen 1 + Screen 2 combined:
 * - Hero with dark "Live Webhook & RBAC Telemetry" floating card (Screen 1)
 * - 5-column portrait editorial public catalog (Screen 2, strictly _id/name/category)
 * - "How we keep neighbors safe" 3-column security strip
 */
export default function PublicHomePage() {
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
    <div className="bg-canvas">
      {/* SCREEN 1 — Hero + Dark Webhook Telemetry Card */}
      <section className="overflow-x-clip border-b border-line bg-[#f8f7f3]">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:py-20">
          <div className="animate-rise min-w-0 lg:col-span-6">
            <h1 className="font-serif text-[36px] font-semibold leading-[1.06] tracking-[-0.025em] text-ink sm:text-[50px] lg:text-[56px]">
              Borrow what you need.
              <br />
              Lend what you don’t.
            </h1>

            <p className="mt-5 max-w-lg text-[15.5px] leading-[1.6] text-muted">
              Share everyday tools with neighbors safely — backed by Clerk
              authentication, server-side Convex RBAC, minimal public data
              exposure, and signed n8n automation.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <Show when="signed-out">
                <a
                  href="#catalog"
                  className="btn-sheen inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-medium text-white shadow-xs transition hover:bg-brand-hover sm:w-auto"
                >
                  Explore Neighborhood Shed
                  <ArrowRight className="h-4 w-4" />
                </a>
              </Show>
              <Show when="signed-in">
                <Link
                  href="/dashboard"
                  className="btn-sheen inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-medium text-white shadow-xs transition hover:bg-brand-hover sm:w-auto"
                >
                  Open My Shed
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Show>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-2 text-xs font-medium text-muted">
                <Check className="h-3.5 w-3.5 text-brand-emerald" />
                zero-PII guarantee
              </span>
            </div>

            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-5 text-xs font-medium text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Wrench className="h-3.5 w-3.5" />
                {availableTools ? `${String(availableTools.length).padStart(2, "0")} Tools Ready` : "Tools Ready"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" />
                Zero PII Exposed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" />
                Dual-Key HMAC
              </span>
            </div>
          </div>

          {/* Right: Featured Tool Card + Floating Dark Telemetry Card */}
          <div className="relative min-w-0 lg:col-span-6">
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-float sm:max-w-[380px]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[16px] font-semibold text-ink">
                    Cordless Hammer Drill (18V)
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#eaf6f0] px-2 py-0.5 text-[11px] font-medium text-[#1b6d4c]">
                      <span className="animate-live-dot h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      Available
                    </span>
                    <span className="rounded-full border border-line bg-canvas-alt px-2 py-0.5 text-[11px] text-muted">
                      Power Tools
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 h-52 overflow-hidden rounded-xl border border-line/70 bg-pedestal">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/tools/drill.jpg"
                  alt="Cordless Hammer Drill (18V)"
                  className="h-full w-full object-cover"
                />
              </div>

              <p className="mt-3 rounded-lg border border-line bg-[#f7f6f1] px-3 py-2 font-mono text-[10.5px] text-muted">
                X-LendLoop-Signature: sha256=…
                <br />
                verified via Convex RBAC
              </p>

              <Link
                href="/dashboard"
                className="btn-sheen mt-3 inline-flex w-full items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-xs font-medium text-white hover:bg-brand-hover"
              >
                Request to Borrow · 0 Public PII
              </Link>
            </div>

            {/* Dark Live Webhook & RBAC Telemetry overlay card */}
            <div className="mt-4 rounded-2xl border border-emerald-950/80 bg-[#151816] p-4 text-[#e9eeea] shadow-float sm:absolute sm:right-0 sm:top-1/2 sm:mt-0 sm:w-[248px] sm:-translate-y-1/2">
              <p className="text-[13px] font-semibold leading-snug text-white">
                Live Webhook &amp;
                <br />
                RBAC Telemetry
              </p>

              <svg
                viewBox="0 0 220 34"
                className="mt-2.5 h-8 w-full"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M0 20 H44 L52 10 L60 28 L68 18 H98 L106 6 L116 30 L124 16 L132 22 H164 L172 13 L180 24 L188 18 H220"
                  stroke="#34d399"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>

              <p className="mt-1.5 font-mono text-[10.5px] text-[#9aa59d]">
                n8n workflow · Step 2/4
              </p>
              <ul className="mt-2 space-y-1 font-mono text-[10.5px] text-[#c7d3cb]">
                <li className="flex items-center gap-1.5">
                  <Check className="h-3 w-3 text-emerald-400" />
                  payload_hmac_verified
                </li>
                <li className="flex items-center gap-1.5">
                  <Check className="h-3 w-3 text-emerald-400" />
                  convex_rbac_check
                </li>
                <li className="flex items-center gap-1.5">
                  <Check className="h-3 w-3 text-emerald-400" />
                  loan.request_signed
                </li>
              </ul>
              <p className="mt-2.5 border-t border-white/10 pt-2 font-mono text-[10px] text-[#7c8a80]">
                sha256: verified_envelope
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SCREEN 2 — 5-Column Portrait Neighborhood Catalog */}
      <section id="catalog" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-serif text-[30px] font-semibold tracking-[-0.02em] text-ink sm:text-[34px]">
              Available tools in the neighborhood
            </h2>
            <p className="mt-1 text-sm text-muted">
              Read-only public board — borrow from verified neighbors without exposing personal data.
            </p>
          </div>

          <div className="relative w-full md:w-64">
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

        {/* Filter pills */}
        <div className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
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
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                selectedCategory === cat
                  ? "bg-brand text-white"
                  : "border border-line bg-surface text-muted hover:text-ink"
              }`}
            >
              {TOOL_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        {availableTools === undefined ? (
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-64 animate-pulse rounded-2xl border border-line bg-surface"
              />
            ))}
          </div>
        ) : filteredTools.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-line bg-surface p-12 text-center text-sm text-muted">
            No matching available tools right now.
          </div>
        ) : (
          <ul className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
            {filteredTools.map((tool, idx) => (
              <li
                key={tool._id}
                className="animate-rise"
                style={{ animationDelay: `${Math.min(idx * 45, 270)}ms` }}
              >
                <Link href="/dashboard" className="block h-full">
                  <TiltCard
                    maxTilt={4}
                    className="flex h-full flex-col rounded-2xl border border-line bg-surface p-3 shadow-card hover:border-line-strong"
                  >
                    <div className="aspect-square w-full overflow-hidden rounded-xl bg-pedestal">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getToolImageSrc(tool.name, tool.category)}
                        alt={tool.name}
                        className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                      />
                    </div>
                    <div className="mt-3 flex flex-1 flex-col justify-between px-0.5 pb-1">
                      <div>
                        <p className="text-[13.5px] font-semibold leading-snug text-ink">
                          {tool.name}
                        </p>
                        <div className="mt-2">
                          <CategoryBadge category={tool.category} />
                        </div>
                      </div>
                      <p className="mt-3 inline-flex items-center gap-1.5 text-[11.5px] font-medium text-muted">
                        <span className="animate-live-dot h-2 w-2 rounded-full bg-emerald-500" />
                        Ready today
                      </p>
                    </div>
                  </TiltCard>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {/* How we keep neighbors safe */}
        <div className="mt-14">
          <h3 className="font-serif text-[24px] font-semibold tracking-[-0.015em] text-ink">
            How we keep neighbors safe
          </h3>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {[
              {
                icon: Lock,
                title: "Strict data minimization",
                desc: "Emails and personal details stay locked inside Convex — public queries expose only _id, name, and category.",
              },
              {
                icon: ShieldCheck,
                title: "Server-enforced RBAC",
                desc: "Every listing edit and loan state transition is verified server-side inside Convex functions.",
              },
              {
                icon: Network,
                title: "Hardened n8n workflows",
                desc: "Dual-secret HMAC-SHA256 signatures, 5-min replay defense, idempotent write-backs, and error audit logging.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-line bg-surface p-5 shadow-card"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-[#f7f6f1] text-muted">
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <h4 className="text-[14px] font-semibold text-ink">
                      {item.title}
                    </h4>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
