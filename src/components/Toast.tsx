"use client";

import { CheckCircle2, Info, X, XCircle } from "lucide-react";

export type ToastMessage = {
  id: number;
  kind: "success" | "error" | "info";
  text: string;
};

export default function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const style =
          toast.kind === "success"
            ? "border-emerald-200 bg-surface text-emerald-950"
            : toast.kind === "error"
              ? "border-rose-200 bg-surface text-rose-950"
              : "border-line bg-surface text-ink";
        const Icon =
          toast.kind === "success"
            ? CheckCircle2
            : toast.kind === "error"
              ? XCircle
              : Info;
        const iconColor =
          toast.kind === "success"
            ? "text-emerald-600"
            : toast.kind === "error"
              ? "text-rose-600"
              : "text-brand";

        return (
          <div
            key={toast.id}
            className={`animate-toast-in flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-float ${style}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded p-0.5 text-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
