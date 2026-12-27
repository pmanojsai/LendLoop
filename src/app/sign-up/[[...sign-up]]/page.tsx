import { SignUp } from "@clerk/nextjs";
import { Repeat2, ShieldCheck } from "lucide-react";

export default function SignUpPage() {
  return (
    <div className="bg-grid-subtle flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-4 py-12">
      <div className="mb-6 flex flex-col items-center text-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
          <Repeat2 className="h-5 w-5" />
        </span>
        <h1 className="mt-3 text-xl font-semibold tracking-tight text-ink">
          Join your neighborhood board
        </h1>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-brand" />
          New accounts start with standard member permissions
        </p>
      </div>
      <SignUp
        fallbackRedirectUrl="/dashboard"
        appearance={{
          elements: {
            card: "shadow-float border border-[#e2e6e1] rounded-2xl",
            formButtonPrimary: "bg-[#0f3d32] hover:bg-[#0a2b23] text-sm font-medium",
          },
        }}
      />
    </div>
  );
}
