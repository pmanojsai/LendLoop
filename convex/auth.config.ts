import type { AuthConfig } from "convex/server";

/**
 * Clerk JWT configuration for Convex.
 * Set CLERK_FRONTEND_API_URL in your Convex deployment environment:
 *   npx convex env set CLERK_FRONTEND_API_URL https://<your-instance>.clerk.accounts.dev
 *
 * In Clerk Dashboard -> Configure -> JWT Templates, create a template named "convex"
 * (applicationID must match below).
 */
export default {
  providers: [
    {
      domain: process.env.CLERK_FRONTEND_API_URL!,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
