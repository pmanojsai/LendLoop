"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Show,
  SignInButton,
  UserButton,
} from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { Repeat2, ShieldCheck } from "lucide-react";
import { api } from "@convex/_generated/api";

export default function Navbar() {
  const pathname = usePathname();
  const me = useQuery(api.users.me);
  const isAdmin = me?.role === "admin";

  const linkClass = (href: string) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      pathname === href
        ? "bg-brand-soft text-brand"
        : "text-muted hover:bg-stone-100 hover:text-ink"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-ink">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
              <Repeat2 className="h-4 w-4" />
            </span>
            <span className="text-base">LendLoop</span>
          </Link>

          <Show when="signed-in">
            <nav className="hidden items-center gap-1 sm:flex">
              <Link href="/dashboard" className={linkClass("/dashboard")}>
                Dashboard
              </Link>
              {isAdmin && (
                <Link href="/admin" className={linkClass("/admin")}>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Admin
                  </span>
                </Link>
              )}
            </nav>
          </Show>
        </div>

        <div className="flex items-center gap-3">
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button
                type="button"
                className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-hover cursor-pointer"
              >
                Sign in to lend or borrow
              </button>
            </SignInButton>
          </Show>

          <Show when="signed-in">
            {me?.trustedLender && (
              <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200 sm:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5" />
                Trusted Lender
              </span>
            )}
            <Link href="/dashboard" className="sm:hidden rounded-lg border border-line px-3 py-1.5 text-xs font-medium">
              Dashboard
            </Link>
            <UserButton />
          </Show>
        </div>
      </div>
    </header>
  );
}
