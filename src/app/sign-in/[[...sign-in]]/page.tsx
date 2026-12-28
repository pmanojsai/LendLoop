import { SignIn } from "@clerk/nextjs";
import { Lock, Repeat2 } from "lucide-react";

export default function SignInPage() {
  return (
    <div className="bg-dotted flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-4 py-12">
      <div className="animate-rise mb-6 flex flex-col items-center text-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand/20 bg-brand-soft text-brand shadow-xs">
          <Repeat2 className="h-5 w-5" />
        </span>
        <h1 className="mt-4 font-serif text-[32px] font-semibold leading-tight tracking-[-0.02em] text-ink">
          Welcome back to LendLoop
        </h1>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
          <Lock className="h-3.5 w-3.5 text-brand-emerald" />
          Protected by Clerk JWT authentication &amp; Convex RBAC
        </p>
      </div>
      <SignIn
        fallbackRedirectUrl="/dashboard"
        appearance={{
          elements: {
            card: "shadow-float border border-[#e6e2d8] rounded-2xl bg-[#ffffff]",
            headerTitle: "font-serif text-[#18221e]",
            formButtonPrimary:
              "bg-[#133d31] hover:bg-[#0e2d24] text-sm font-medium rounded-xl shadow-xs",
            footerActionLink: "text-[#14634c] hover:text-[#133d31] font-medium",
          },
        }}
      />
    </div>
  );
}
