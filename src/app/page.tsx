"use client";

import Link from "next/link";
import { Show, SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import {
  ArrowRight,
  Lock,
  Repeat2,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import { CategoryBadge } from "@/components/StatusBadges";

export default function PublicHomePage() {
  // Public query enforces strict data minimization on the server:
  // returns ONLY { _id, name, category } for available tools.
  const availableTools = useQuery(api.tools.listPublicAvailable);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      {/* Hero */}
      <section className="max-w-3xl">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand">
          <Repeat2 className="h-3.5 w-3.5" />
          Neighborhood Tool-Lending Board
        </span>

        <h1 className="mt-5 text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          Borrow what you need.{" "}
          <span className="text-brand">Lend what you don’t.</span>
        </h1>

        <p className="mt-4 text-base leading-relaxed text-muted sm:text-lg">
          LendLoop connects neighbors to share everyday tools safely — with
          role-based access control, minimal public data exposure, and
          automated request notifications &amp; overdue reminders powered by n8n.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white transition hover:bg-brand-hover cursor-pointer"
              >
                Sign in to lend or borrow
                <ArrowRight className="h-4 w-4" />
              </button>
            </SignInButton>
          </Show>

          <Show when="signed-in">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-white transition hover:bg-brand-hover"
            >
              Open dashboard
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Show>

          <span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-xs text-muted">
            <Lock className="h-3.5 w-3.5 text-brand" />
            Public view shows tool name &amp; category only
          </span>
        </div>
      </section>

      {/* Public Read-Only Tool List */}
      <section className="mt-14">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              Available tools right now
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              Read-only preview. Sign in to view descriptions, conditions, and
              send borrow requests.
            </p>
          </div>
          <span className="text-xs font-medium text-muted">
            {availableTools ? `${availableTools.length} available` : "Loading…"}
          </span>
        </div>

        {availableTools === undefined ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-24 animate-pulse rounded-xl border border-line bg-surface"
              />
            ))}
          </div>
        ) : availableTools.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-line bg-surface p-10 text-center">
            <Wrench className="mx-auto h-6 w-6 text-muted" />
            <p className="mt-2 text-sm font-medium text-ink">
              No tools are currently listed as available.
            </p>
            <p className="mt-1 text-xs text-muted">
              Sign in to list the first tool for your neighborhood.
            </p>
          </div>
        ) : (
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {availableTools.map((tool) => (
              <li
                key={tool._id}
                className="flex flex-col justify-between rounded-xl border border-line bg-surface p-4 transition hover:border-stone-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium text-ink">{tool.name}</span>
                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 mt-1.5" title="Available" />
                </div>
                <div className="mt-3">
                  <CategoryBadge category={tool.category} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Lightweight trust bar */}
      <section className="mt-14 grid gap-4 border-t border-line pt-8 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface p-4">
          <Lock className="h-4 w-4 text-brand" />
          <h3 className="mt-2 text-sm font-semibold text-ink">
            Minimal public data
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Owner profiles, emails, and loan history are never returned by the
            public Convex query.
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <ShieldCheck className="h-4 w-4 text-brand" />
          <h3 className="mt-2 text-sm font-semibold text-ink">
            Server-side RBAC
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Ownership and admin permissions are verified inside every Convex
            mutation and query, not just the UI.
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <Repeat2 className="h-4 w-4 text-brand" />
          <h3 className="mt-2 text-sm font-semibold text-ink">
            Signed n8n workflows
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Bidirectional HMAC-SHA256 webhooks with replay protection,
            idempotent reminders, and error workflows.
          </p>
        </div>
      </section>
    </div>
  );
}
