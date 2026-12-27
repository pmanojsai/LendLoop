"use client";

import {
  AlertTriangle,
  Bell,
  Car,
  Check,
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
  className = "h-3.5 w-3.5",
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
      return "bg-[#fdf3de] text-[#8a5b14] border-[#f0dfba]";
    case "garden":
      return "bg-[#e7f3ec] text-[#1e6a46] border-[#cbe5d6]";
    case "kitchen":
      return "bg-[#fae8e7] text-[#9b3d3a] border-[#efc9c7]";
    case "camping":
      return "bg-[#e5f0f8] text-[#285f85] border-[#c4dcf0]";
    case "automotive":
      return "bg-[#f4e5ec] text-[#7a3554] border-[#e6c9d7]";
    case "household":
      return "bg-[#eaeaf7] text-[#45478f] border-[#cfcff0]";
    default:
      return "bg-[#f1f0eb] text-[#55564f] border-[#e0ded6]";
  }
}

export function CategoryBadge({ category }: { category: ToolCategory }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${CategoryTone(category)}`}
    >
      <CategoryIcon category={category} className="h-3 w-3" />
      {TOOL_CATEGORY_LABELS[category] ?? category}
    </span>
  );
}

export function ConditionBadge({ condition }: { condition: ToolCondition }) {
  return (
    <span className="inline-flex items-center rounded-md border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-muted">
      {TOOL_CONDITION_LABELS[condition] ?? condition}
    </span>
  );
}

export function TrustedLenderBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-[#eaf6f0] px-2.5 py-0.5 text-[11px] font-medium text-[#1b6d4c]">
      <ShieldCheck className="h-3 w-3" />
      Trusted Lender
    </span>
  );
}

export function AvatarInitials({
  name,
  size = "md",
  subtle = false,
}: {
  name: string;
  size?: "sm" | "md";
  subtle?: boolean;
}) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) ?? "NL").toUpperCase();
  const dims = size === "sm" ? "h-5 w-5 text-[9px]" : "h-8 w-8 text-[11px]";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${dims} ${
        subtle
          ? "bg-[#e7e8ec] text-[#4b515c]"
          : "bg-[#d6e5de] text-[#133d31]"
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
      <span className="inline-flex items-center gap-1 rounded-full border border-[#edd096] bg-[#fef3dc] px-2.5 py-0.5 text-xs font-medium text-[#9f5607]">
        <AlertTriangle className="h-3 w-3" />
        Overdue
      </span>
    );
  }

  const styles: Record<LoanStatus, string> = {
    pending: "bg-sky-50 text-sky-800 border-sky-200",
    approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
    declined: "bg-rose-50 text-rose-700 border-rose-200",
    cancelled: "bg-stone-100 text-stone-600 border-stone-200",
    returned: "bg-indigo-50 text-indigo-800 border-indigo-200",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${styles[status]}`}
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

/**
 * Matches design spec: recessed cream box with full-width amber highlight
 * row on overdue reminders and crisp vertical connector line.
 */
export function AutomationTimeline({
  items,
}: {
  items: AutomationActivityItem[];
}) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-line bg-[#f7f6f1]">
      <div className="flex items-center gap-1.5 px-4 pb-2 pt-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
        <Bell className="h-3.5 w-3.5 text-[#c77c16]" />
        Automation activity
      </div>
      <ol className="relative divide-y divide-line/60">
        {items.map((item, idx) => {
          const isReminder =
            item.eventType === "reminder.sent" ||
            item.summary.toLowerCase().includes("overdue");
          const isFailed = item.status === "failed";
          const showConnector = idx < items.length - 1;
          return (
            <li
              key={item._id}
              className={`relative flex items-center justify-between gap-3 px-4 py-2.5 text-[13px] ${
                isReminder
                  ? "bg-[#fdf3e0] text-[#1f241f]"
                  : isFailed
                    ? "bg-rose-50/70 text-rose-900"
                    : "text-[#2c332d]"
              }`}
            >
              <span className="relative flex items-center gap-2.5">
                {showConnector && (
                  <span
                    aria-hidden="true"
                    className="absolute left-[7px] top-[20px] h-[22px] w-px bg-[#d6d2c5]"
                  />
                )}
                {isFailed ? (
                  <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                ) : item.status === "sent" ? (
                  <Check className="h-4 w-4 shrink-0 text-[#1b6d4c]" strokeWidth={2.2} />
                ) : (
                  <Clock className="h-4 w-4 shrink-0 text-muted" />
                )}
                <span className={isReminder ? "font-medium" : ""}>
                  {item.summary}
                </span>
              </span>
              <span className="shrink-0 text-xs text-muted">
                {formatRelativeTime(item.createdAt)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export { CheckCircle2 };
