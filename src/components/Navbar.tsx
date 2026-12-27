"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Show, UserButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { Repeat2, ShieldCheck } from "lucide-react";
import { api } from "@convex/_generated/api";

export default function Navbar() {
  const pathname = usePathname();
  const me = useQuery(api.users.me);

  const pillItem = (href: string, active: boolean, label: string, compact = false) => (
    <Link
      href={href}
      className={`rounded-full font-medium transition ${
        compact ? "flex-1 py-1.5 text-center text-xs" : "px-4 py-1.5 text-[13px]"
      } ${
        active
          ? pathname === "/"
            ? "bg-surface text-ink shadow-xs ring-1 ring-line"
            : "bg-brand text-white shadow-xs"
          : "text-muted hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left brand */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 font-semibold tracking-tight text-ink sm:gap-2.5"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
            <Repeat2 className="h-4 w-4" />
          </span>
          <span className="text-[15px] font-semibold sm:text-[16px]">
            LendLoop
          </span>
        </Link>

        {/* Centered rounded pill navigation (tablet/desktop) */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-0.5 rounded-full border border-line bg-canvas-alt p-1 md:flex"
        >
          {pillItem("/", pathname === "/", "Explore")}
          {pillItem("/dashboard", pathname.startsWith("/dashboard"), "Dashboard")}
          {pillItem("/admin", pathname.startsWith("/admin"), "Admin")}
        </nav>

        {/* Right actions */}
        <div className="flex shrink-0 items-center gap-2">
          <Show when="signed-out">
            <Link
              href="/sign-in"
              className="inline-flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1.5 pr-3 text-xs font-medium text-ink shadow-xs transition hover:bg-canvas-alt sm:py-1.5 sm:pr-3.5 sm:text-[13px]"
            >
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-soft text-[10px] font-semibold text-brand">
                LL
              </span>
              <span className="hidden sm:inline">Sign in to lend or borrow</span>
              <span className="sm:hidden">Sign in</span>
            </Link>
          </Show>

          <Show when="signed-in">
            {me?.trustedLender && (
              <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1 text-xs font-medium text-emerald-800 sm:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5" />
                Trusted Lender
              </span>
            )}
            <UserButton />
          </Show>
        </div>
      </div>

      {/* Thumb-friendly segmented pill navigation on mobile (< md) */}
      <div className="border-t border-line/70 bg-surface px-4 py-2 md:hidden">
        <nav
          aria-label="Mobile navigation"
          className="mx-auto flex max-w-md items-center gap-1 rounded-full border border-line bg-canvas-alt p-1"
        >
          {pillItem("/", pathname === "/", "Explore", true)}
          {pillItem("/dashboard", pathname.startsWith("/dashboard"), "Dashboard", true)}
          {pillItem("/admin", pathname.startsWith("/admin"), "Admin", true)}
        </nav>
      </div>
    </header>
  );
}
