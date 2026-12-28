import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
const convexConnectOrigins = ["https://*.convex.cloud", "wss://*.convex.cloud"];
if (isDev) {
  convexConnectOrigins.push(
    "http://127.0.0.1:3210",
    "ws://127.0.0.1:3210",
    "http://localhost:3210",
    "ws://localhost:3210"
  );
}

const scriptSrc = [
  "'self'",
  "'unsafe-inline'",
  ...(isDev ? ["'unsafe-eval'"] : []),
  "https://*.clerk.accounts.dev",
  "https://*.clerk.com",
].join(" ");

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  // Clerk & Next.js require script/style allowances for auth UI & hydration
  `script-src ${scriptSrc}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://img.clerk.com https://*.clerk.com",
  "font-src 'self' data:",
  `connect-src 'self' ${convexConnectOrigins.join(" ")} https://*.clerk.accounts.dev https://*.clerk.com`,
  "frame-src 'self' https://*.clerk.accounts.dev https://*.clerk.com",
  "worker-src 'self' blob:",
].join("; ");

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
        ],
      },
    ];
  },
};

export default nextConfig;
