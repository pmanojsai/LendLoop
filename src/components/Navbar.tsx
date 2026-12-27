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

  const navLink = (href: string, active: boolean, label: string) => (
    <Link
      href={href}
      className={`relative px-2 py-1 text-[13.5px] font-medium transition ${
        active ? "text-ink" : "text-muted hover:text-ink"
      }`}
    >
      {label}
      {active && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-brand-emerald"
        />
      )}
    </Link>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left brand */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 font-semibold tracking-tight text-ink sm:gap-2.5"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-brand/20 bg-brand-soft text-brand">
            <Repeat2 className="h-4 w-4" />
          </span>
          <span className="font-serif text-[20px] font-semibold tracking-[-0.02em]">
            LendLoop
          </span>
        </Link>

        {/* Clean centered navigation with active emerald dot (Screens 2–5) */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-6 md:flex"
        >
          {navLink("/", pathname === "/", "Explore")}
          {navLink("/dashboard", pathname.startsWith("/dashboard"), "My Shed")}
          {navLink("/admin", pathname.startsWith("/admin"), "Security")}
        </nav>

        {/* Right actions */}
        <div className="flex shrink-0 items-center gap-2.5">
          <Show when="signed-out">
            <Link
              href="/sign-in"
              className="inline-flex items-center rounded-full border border-[#d6c2ae] bg-surface px-4 py-1.5 text-xs font-medium text-[#5f432b] transition hover:bg-[#faf5ee] sm:text-[13px]"
            >
              <span className="hidden sm:inline">Sign in to lend or borrow</span>
              <span className="sm:hidden">Sign in</span>
            </Link>
          </Show>

          <Show when="signed-in">
            {me?.trustedLender && (
              <span className="hidden items-center gap-1 rounded-full border border-emerald-200 bg-[#eaf6f0] px-2.5 py-0.5 text-[11px] font-medium text-[#1b6d4c] sm:inline-flex">
                <ShieldCheck className="h-3 w-3" />
                Trusted Lender
              </span>
            )}
            <UserButton />
          </Show>
        </div>
      </div>

      {/* Thumb-friendly mobile navigation bar (< md) */}
      <div className="border-t border-line/70 bg-surface px-4 py-2 md:hidden">
        <nav
          aria-label="Mobile navigation"
          className="mx-auto flex max-w-sm items-center justify-around"
        >
          {navLink("/", pathname === "/", "Explore")}
          {navLink("/dashboard", pathname.startsWith("/dashboard"), "My Shed")}
          {navLink("/admin", pathname.startsWith("/admin"), "Security")}
        </nav>
      </div>
    </header>
  );
}
