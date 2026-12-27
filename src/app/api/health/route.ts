import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "lendloop-web",
      timestamp: new Date().toISOString(),
      config: {
        clerkConfigured: Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY),
        convexConfigured: Boolean(process.env.NEXT_PUBLIC_CONVEX_URL),
      },
    },
    {
      status: 200,
      headers: {
        "cache-control": "no-store",
      },
    }
  );
}
