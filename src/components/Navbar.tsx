"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Show, UserButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import {
  LayoutGrid,
  Menu,
  Repeat2,
  ShieldCheck,
  X,
} from "lucide-react";
import { api } from "@convex/_generated/api";

export default function Navbar() {
  const pathname = usePathname();
  const me = useQuery(api.users.me);
  const isAdmin = me?.role === "admin";
  const [mobileOpen, setMobileOpen] = useState(false);

  const navClass = (href: string) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      pathname === href
        ? "bg-brand-soft text-brand"
        : "text-muted hover:bg-surface-muted hover:text-ink"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-semibold tracking-tight text-ink"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white shadow-sm">
              <Repeat2 className="h-4 w-4" />
            </span>
            <span className="text-[15px] font-semibold">LendLoop</span>
          </Link>

          <Show when="signed-in">
            <nav className="hidden items-center gap-1 sm:flex">
              <Link href="/dashboard" className={navClass("/dashboard")}>
                <LayoutGrid className="h-3.5 w-3.5" />
                Dashboard
              </Link>
              {isAdmin && (
                <Link href="/admin" className={navClass("/admin")}>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Admin
                </Link>
              )}
            </nav>
          </Show>
        </div>

        <div className="flex items-center gap-2.5">
          <Show when="signed-out">
            <Link
              href="/sign-in"
              className="hidden rounded-lg px-3 py-2 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-ink sm:inline-flex"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="inline-flex items-center rounded-xl bg-brand px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-brand-hover"
            >
              Sign in to lend or borrow
            </Link>
          </Show>

          <Show when="signed-in">
            {me?.trustedLender && (
              <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 md:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5" />
                Trusted Lender
              </span>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex rounded-lg border border-line p-2 text-muted hover:bg-surface-muted sm:hidden cursor-pointer"
              aria-label="Toggle navigation"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
            <UserButton />
          </Show>
        </div>
      </div>

      {/* Mobile Nav Drawer */}
      <Show when="signed-in">
        {mobileOpen && (
          <div className="border-t border-line bg-surface px-4 py-3 sm:hidden">
            <nav className="flex flex-col gap-1">
              <Link
                href="/dashboard"
                onClick={() => setMobileOpen(false)}
                className={navClass("/dashboard")}
              >
                <LayoutGrid className="h-4 w-4" />
                Dashboard
              </Link>
              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setMobileOpen(false)}
                  className={navClass("/admin")}
                >
                  <ShieldCheck className="h-4 w-4" />
                  Admin
                </Link>
              )}
            </nav>
          </div>
        )}
      </Show>
    </header>
  );
}
