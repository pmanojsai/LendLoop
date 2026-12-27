"use client";

import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  TOOL_CATEGORY_LABELS,
  TOOL_CONDITION_LABELS,
  type LoanStatus,
  type ToolCategory,
  type ToolCondition,
} from "@convex/lib/validation";
import { formatRelativeTime } from "@/lib/format";

export function CategoryBadge({ category }: { category: ToolCategory }) {
  return (
    <span className="inline-flex items-center rounded-md bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700">
      {TOOL_CATEGORY_LABELS[category] ?? category}
    </span>
  );
}

export function ConditionBadge({ condition }: { condition: ToolCondition }) {
  return (
    <span className="inline-flex items-center rounded-md border border-line bg-white px-2 py-0.5 text-xs text-muted">
      {TOOL_CONDITION_LABELS[condition] ?? condition}
    </span>
  );
}

export function TrustedLenderBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200">
      <ShieldCheck className="h-3 w-3" />
      Trusted Lender
    </span>
  );
}

export function LoanStatusBadge({
  status,
  isOverdue,
}: {
  status: LoanStatus;
  isOverdue?: boolean;
}) {
  if (isOverdue && status === "approved") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-300">
        <AlertTriangle className="h-3 w-3" />
        Overdue
      </span>
    );
  }

  const styles: Record<LoanStatus, string> = {
    pending: "bg-sky-50 text-sky-800 ring-sky-200",
    approved: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    declined: "bg-rose-50 text-rose-700 ring-rose-200",
    cancelled: "bg-stone-100 text-stone-600 ring-stone-200",
    returned: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export type AutomationActivityItem = {
  _id: string;
  eventType: string;
  status: "sent" | "deduplicated" | "failed" | "logged";
  summary: string;
  createdAt: number;
};

export function AutomationTimeline({
  items,
}: {
  items: AutomationActivityItem[];
}) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 rounded-lg border border-line bg-stone-50/70 p-3">
      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
        <Bell className="h-3 w-3" />
        Automation activity
      </p>
      <ul className="space-y-1">
        {items.map((item) => (
          <li
            key={item._id}
            className="flex items-start justify-between gap-3 text-xs text-stone-700"
          >
            <span className="inline-flex items-center gap-1.5">
              {item.status === "failed" ? (
                <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
              ) : item.status === "sent" ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <Clock className="h-3.5 w-3.5 shrink-0 text-stone-500" />
              )}
              <span>{item.summary}</span>
            </span>
            <span className="shrink-0 text-[11px] text-muted">
              {formatRelativeTime(item.createdAt)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
