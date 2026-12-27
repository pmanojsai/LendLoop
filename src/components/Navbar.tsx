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
  const isAdmin = me?.role === "admin";

  const pillItem = (href: string, active: boolean, label: string) => (
    <Link
      href={href}
      className={`rounded-full px-4 py-1.5 text-[13px] font-medium transition ${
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
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left brand */}
        <Link
          href="/"
          className="flex items-center gap-2.5 font-semibold tracking-tight text-ink"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
            <Repeat2 className="h-4 w-4" />
          </span>
          <span className="text-[16px] font-semibold">LendLoop</span>
        </Link>

        {/* Centered rounded pill navigation */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-0.5 rounded-full border border-line bg-canvas-alt p-1 md:flex"
        >
          {pillItem("/", pathname === "/", "Explore")}
          {pillItem("/dashboard", pathname.startsWith("/dashboard"), "Dashboard")}
          {pillItem("/admin", pathname.startsWith("/admin"), "Admin")}
        </nav>

        {/* Right actions */}
        <div className="flex items-center gap-2.5">
          <Show when="signed-out">
            <Link
              href="/sign-in"
              className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-[13px] font-medium text-ink shadow-xs transition hover:bg-canvas-alt"
            >
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-soft text-[11px] font-semibold text-brand">
                LL
              </span>
              Sign in to lend or borrow
            </Link>
          </Show>

          <Show when="signed-in">
            {me?.trustedLender && (
              <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1 text-xs font-medium text-emerald-800 sm:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5" />
                Trusted Lender
              </span>
            )}
            <Link
              href="/dashboard"
              className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-ink md:hidden"
            >
              Dashboard
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-ink md:hidden"
              >
                Admin
              </Link>
            )}
            <UserButton />
          </Show>
        </div>
      </div>
    </header>
  );
}
