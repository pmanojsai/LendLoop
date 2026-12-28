import { clerkMiddleware } from "@clerk/nextjs/server";

const PROTECTED_PREFIXES = ["/dashboard", "/admin"];

/**
 * Next.js 16 proxy (formerly middleware.ts) powered by Clerk.
 * Keeps "/" strictly public; enforces authentication before serving
 * member or admin routes. Authorization (RBAC) is ALSO enforced inside
 * every Convex query and mutation — never rely on route guards alone.
 */
export default clerkMiddleware(async (auth, req) => {
  const pathname = req.nextUrl.pathname;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (isProtected) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    "/((?!_next|api/health|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api(?!/health)|trpc)(.*)",
  ],
};
