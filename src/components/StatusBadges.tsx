"use client";

import {
  AlertTriangle,
  Bell,
  Car,
  CheckCircle2,
  Clock,
  Home,
  Package,
  ShieldCheck,
  Sprout,
  Tent,
  Utensils,
  Wrench,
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

export function CategoryIcon({
  category,
  className = "h-4 w-4",
}: {
  category: ToolCategory;
  className?: string;
}) {
  switch (category) {
    case "power-tools":
      return <Wrench className={className} />;
    case "garden":
      return <Sprout className={className} />;
    case "kitchen":
      return <Utensils className={className} />;
    case "camping":
      return <Tent className={className} />;
    case "automotive":
      return <Car className={className} />;
    case "household":
      return <Home className={className} />;
    default:
      return <Package className={className} />;
  }
}

export function CategoryTone(category: ToolCategory): string {
  switch (category) {
    case "power-tools":
      return "bg-amber-50 text-amber-800 ring-amber-200/80";
    case "garden":
      return "bg-emerald-50 text-emerald-800 ring-emerald-200/80";
    case "kitchen":
      return "bg-rose-50 text-rose-800 ring-rose-200/80";
    case "camping":
      return "bg-sky-50 text-sky-800 ring-sky-200/80";
    case "automotive":
      return "bg-slate-100 text-slate-800 ring-slate-200";
    case "household":
      return "bg-indigo-50 text-indigo-800 ring-indigo-200/80";
    default:
      return "bg-stone-100 text-stone-700 ring-stone-200";
  }
}

export function CategoryBadge({ category }: { category: ToolCategory }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ${CategoryTone(category)}`}
    >
      <CategoryIcon category={category} className="h-3 w-3" />
      {TOOL_CATEGORY_LABELS[category] ?? category}
    </span>
  );
}

export function ConditionBadge({ condition }: { condition: ToolCondition }) {
  return (
    <span className="inline-flex items-center rounded-md border border-line bg-surface px-2 py-0.5 text-xs font-medium text-muted">
      {TOOL_CONDITION_LABELS[condition] ?? condition}
    </span>
  );
}

export function TrustedLenderBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
      <ShieldCheck className="h-3 w-3" />
      Trusted Lender
    </span>
  );
}

export function AvatarInitials({
  name,
  subtle = false,
}: {
  name: string;
  subtle?: boolean;
}) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) ?? "NL").toUpperCase();
  return (
    <span
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
        subtle
          ? "bg-surface-muted text-muted ring-1 ring-line"
          : "bg-brand-soft text-brand ring-1 ring-brand/15"
      }`}
    >
      {initials}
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
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ${styles[status]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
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
    <div className="mt-4 rounded-xl border border-line bg-canvas/80 p-3.5">
      <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
        <Bell className="h-3 w-3 text-brand" />
        Automation activity
      </p>
      <ol className="relative space-y-2 border-l border-line pl-4">
        {items.map((item) => (
          <li
            key={item._id}
            className="relative flex items-start justify-between gap-3 text-xs text-ink"
          >
            <span
              className={`absolute -left-[21px] top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-surface ${
                item.status === "failed"
                  ? "text-rose-600"
                  : item.status === "sent"
                    ? "text-emerald-600"
                    : "text-muted"
              }`}
            >
              {item.status === "failed" ? (
                <XCircle className="h-3.5 w-3.5" />
              ) : item.status === "sent" ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <Clock className="h-3.5 w-3.5" />
              )}
            </span>
            <span className="leading-snug">{item.summary}</span>
            <span className="shrink-0 text-[11px] text-muted">
              {formatRelativeTime(item.createdAt)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
