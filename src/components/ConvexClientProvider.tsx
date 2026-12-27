"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useAuth } from "@clerk/nextjs";
import {
  ConvexReactClient,
  useConvexAuth,
  useMutation,
} from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { api } from "@convex/_generated/api";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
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

export default function ConvexClientProvider({
  children,
}: {
  children: ReactNode;
}) {
  if (!convexClient) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16">
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-amber-950">
          <h1 className="text-lg font-semibold">Convex URL not configured</h1>
          <p className="mt-2 text-sm leading-relaxed">
            Set <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">NEXT_PUBLIC_CONVEX_URL</code>{" "}
            in <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">.env.local</code>{" "}
            by running <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">npx convex dev</code>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ConvexProviderWithClerk client={convexClient} useAuth={useAuth}>
      <UserSync />
      {children}
    </ConvexProviderWithClerk>
  );
}
