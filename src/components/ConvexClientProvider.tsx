"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useAuth } from "@clerk/nextjs";
import {
  ConvexReactClient,
  useConvexAuth,
  useMutation,
} from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { KeyRound, Repeat2, Terminal } from "lucide-react";
import { api } from "@convex/_generated/api";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const convexClient = convexUrl ? new ConvexReactClient(convexUrl) : null;

function UserSync() {
  const { isAuthenticated } = useConvexAuth();
  const syncUser = useMutation(api.users.syncCurrentUser);
  const syncedRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) {
      syncedRef.current = false;
      return;
    }
    if (syncedRef.current) return;
    syncedRef.current = true;
    syncUser().catch((err) => {
      console.error("Failed to sync user profile:", err);
      syncedRef.current = false;
    });
  }, [isAuthenticated, syncUser]);

  return null;
}

function SetupBanner() {
  return (
    <div className="bg-grid-subtle flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl rounded-2xl border border-line bg-surface p-8 shadow-float">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white">
            <Repeat2 className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl font-semibold text-ink">
              Finish connecting LendLoop
            </h1>
            <p className="text-sm text-muted">
              Add your Clerk &amp; Convex environment keys to enable live auth
              and database sync.
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-3 text-sm">
          <div className="flex items-start gap-3 rounded-xl border border-line bg-canvas p-4">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
            <div>
              <p className="font-medium text-ink">1. Configure Clerk keys</p>
              <p className="mt-0.5 text-xs text-muted">
                Copy <code className="rounded bg-surface-muted px-1">.env.example</code>{" "}
                to <code className="rounded bg-surface-muted px-1">.env.local</code>{" "}
                and set{" "}
                <code className="rounded bg-surface-muted px-1">
                  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
                </code>{" "}
                and{" "}
                <code className="rounded bg-surface-muted px-1">
                  CLERK_SECRET_KEY
                </code>
                . Current status:{" "}
                <strong>{clerkKey ? "Configured" : "Missing"}</strong>.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-line bg-canvas p-4">
            <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
            <div>
              <p className="font-medium text-ink">2. Connect Convex backend</p>
              <p className="mt-0.5 text-xs text-muted">
                Run{" "}
                <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono">
                  npx convex dev
                </code>{" "}
                to create your deployment, generate{" "}
                <code className="rounded bg-surface-muted px-1">
                  convex/_generated/*
                </code>
                , and populate{" "}
                <code className="rounded bg-surface-muted px-1">
                  NEXT_PUBLIC_CONVEX_URL
                </code>
                . Current status:{" "}
                <strong>{convexUrl ? "Configured" : "Missing"}</strong>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ConvexClientProvider({
  children,
}: {
  children: ReactNode;
}) {
  if (!convexClient) {
    return <SetupBanner />;
  }

  return (
    <ConvexProviderWithClerk client={convexClient} useAuth={useAuth}>
      <UserSync />
      {children}
    </ConvexProviderWithClerk>
  );
}
