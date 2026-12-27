"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Calendar,
  Check,
  Inbox,
  LayoutGrid,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  TOOL_CATEGORIES,
  TOOL_CATEGORY_LABELS,
  TOOL_CONDITIONS,
  TOOL_CONDITION_LABELS,
  type ToolCategory,
  type ToolCondition,
} from "@convex/lib/validation";
import ConfirmDialog from "@/components/ConfirmDialog";
import TiltCard from "@/components/TiltCard";
import ToastContainer, { type ToastMessage } from "@/components/Toast";
import {
  AutomationTimeline,
  AvatarInitials,
  CategoryBadge,
  CategoryIcon,
  ConditionBadge,
  LoanStatusBadge,
  TrustedLenderBadge,
} from "@/components/StatusBadges";
import { getToolImageSrc } from "@/lib/toolArt";
import { defaultStartAndEndDates, getErrorMessage } from "@/lib/format";

type TabId = "browse" | "my-listings" | "my-requests" | "incoming";

type ToolFormState = {
  toolId?: Id<"tools">;
  name: string;
  category: ToolCategory;
  condition: ToolCondition;
  description: string;
  available: boolean;
};

const EMPTY_FORM: ToolFormState = {
  name: "",
  category: "power-tools",
  condition: "good",
  description: "",
  available: true,
};

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<TabId>("browse");
  const [categoryFilter, setCategoryFilter] = useState<ToolCategory | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastSeqRef = useRef(0);
  const pushToast = (kind: ToastMessage["kind"], text: string) => {
    toastSeqRef.current += 1;
    const id = toastSeqRef.current;
    setToasts((prev) => [...prev, { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  // Listing modal state
  const [showToolForm, setShowToolForm] = useState(false);
  const [toolForm, setToolForm] = useState<ToolFormState>(EMPTY_FORM);
  const [submittingTool, setSubmittingTool] = useState(false);

  // Borrow modal state
  const [requestTarget, setRequestTarget] = useState<{
    _id: Id<"tools">;
    name: string;
  } | null>(null);
  const defaults = defaultStartAndEndDates();
  const [startDate, setStartDate] = useState(defaults.startDate);
  const [endDate, setEndDate] = useState(defaults.endDate);
  const [requestNote, setRequestNote] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);

  // Accessible confirmation dialog (replaces window.confirm)
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const me = useQuery(api.users.me);
  const allTools = useQuery(
    api.tools.listAllForMembers,
    me
      ? categoryFilter === "all"
        ? {}
        : { category: categoryFilter }
      : "skip"
  );
  const myListings = useQuery(api.tools.listMine, me ? {} : "skip");
  const myRequests = useQuery(api.loans.listMyRequests, me ? {} : "skip");
  const incomingRequests = useQuery(
    api.loans.listIncomingRequests,
    me ? {} : "skip"
  );

  const createTool = useMutation(api.tools.create);
  const updateTool = useMutation(api.tools.update);
  const removeTool = useMutation(api.tools.remove);
  const requestLoan = useMutation(api.loans.requestLoan);
  const transitionLoan = useMutation(api.loans.transitionLoan);

  const filteredTools = useMemo(() => {
    if (!allTools) return [];
    const q = searchQuery.trim().toLowerCase();
    return allTools.filter((tool) => {
      if (availableOnly && !tool.available) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.ownerDisplayName.toLowerCase().includes(q)
      );
    });
  }, [allTools, searchQuery, availableOnly]);

  async function handleSaveTool(e: FormEvent) {
    e.preventDefault();
    setSubmittingTool(true);
    try {
      if (toolForm.toolId) {
        await updateTool({
          toolId: toolForm.toolId,
          name: toolForm.name,
          category: toolForm.category,
          condition: toolForm.condition,
          description: toolForm.description,
          available: toolForm.available,
        });
        pushToast("success", "Listing updated.");
      } else {
        await createTool({
          name: toolForm.name,
          category: toolForm.category,
          condition: toolForm.condition,
          description: toolForm.description,
        });
        pushToast("success", "Tool published for your neighbors.");
      }
      setToolForm(EMPTY_FORM);
      setShowToolForm(false);
    } catch (err) {
      pushToast("error", getErrorMessage(err));
    } finally {
      setSubmittingTool(false);
    }
  }

  function promptDeleteTool(toolId: Id<"tools">, name: string) {
    setConfirmState({
      title: `Remove "${name}"?`,
      description:
        "This permanently removes the listing and cancels any open pending requests.",
      confirmLabel: "Remove listing",
      destructive: true,
      onConfirm: async () => {
        try {
          await removeTool({ toolId });
          pushToast("success", `Removed "${name}".`);
        } catch (err) {
          pushToast("error", getErrorMessage(err));
        }
      },
    });
  }

  async function handleSubmitBorrowRequest(e: FormEvent) {
    e.preventDefault();
    if (!requestTarget) return;
    setSubmittingRequest(true);
    try {
      await requestLoan({
        toolId: requestTarget._id,
        startDate,
        endDate,
        note: requestNote.trim() || undefined,
      });
      pushToast("success", `Borrow request sent for "${requestTarget.name}".`);
      setRequestTarget(null);
      setRequestNote("");
      setActiveTab("my-requests");
    } catch (err) {
      pushToast("error", getErrorMessage(err));
    } finally {
      setSubmittingRequest(false);
    }
  }

  async function handleLoanTransition(
    loanId: Id<"loans">,
    nextStatus: "approved" | "declined" | "cancelled" | "returned",
    successMsg: string
  ) {
    try {
      await transitionLoan({ loanId, nextStatus });
      pushToast("success", successMsg);
    } catch (err) {
      pushToast("error", getErrorMessage(err));
    }
  }

  if (me === undefined) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-stone-200" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-2xl border border-line bg-surface"
            />
          ))}
        </div>
      </div>
    );
  }

  if (me === null) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brand" />
        <p className="mt-4 text-sm text-muted">Syncing your LendLoop profile…</p>
      </div>
    );
  }

  const pendingIncoming =
    incomingRequests?.filter((r) => r.status === "pending").length ?? 0;

  const navItems: {
    id: TabId;
    label: string;
    icon: typeof LayoutGrid;
    count?: number;
  }[] = [
    { id: "browse", label: "Browse tools", icon: LayoutGrid, count: allTools?.length },
    { id: "my-listings", label: "My listings", icon: Package, count: myListings?.length },
    { id: "my-requests", label: "My requests", icon: Send, count: myRequests?.length },
    { id: "incoming", label: "Incoming", icon: Inbox, count: pendingIncoming },
  ];

  return (
    <div className="bg-dotted min-h-[calc(100vh-4rem)]">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12">
        {/* Left Sidebar (Desktop) */}
        <aside className="min-w-0 lg:col-span-3">
          <div className="sticky top-24 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card lg:block lg:p-5">
              <div className="flex items-center gap-3">
                <AvatarInitials name={me.displayName} />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">
                    {me.displayName}
                  </p>
                  <p className="text-xs capitalize text-muted">
                    {me.role} account
                  </p>
                </div>
              </div>
              {me.trustedLender && (
                <div className="hidden lg:mt-3 lg:block">
                  <TrustedLenderBadge />
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setToolForm(EMPTY_FORM);
                  setShowToolForm(true);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-brand-hover sm:text-sm lg:mt-4 lg:w-full lg:py-2.5 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                List a tool
              </button>
            </div>

            <nav className="rounded-2xl border border-line bg-surface p-2 shadow-card">
              <div className="flex gap-1 overflow-x-auto lg:flex-col">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
                        active
                          ? "bg-brand-soft text-brand"
                          : "text-muted hover:bg-surface-muted hover:text-ink"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                      <span className="inline-flex items-center gap-2">
                        {typeof item.count === "number" && (
                          <>
                            {item.id === "incoming" && item.count > 0 && (
                              <span className="h-1.5 w-1.5 rounded-full bg-brand-emerald" />
                            )}
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                active
                                  ? item.id === "incoming" && item.count > 0
                                    ? "bg-[#fef3dc] text-[#a35a08]"
                                    : "bg-surface text-brand"
                                  : item.id === "incoming" && item.count > 0
                                    ? "bg-[#fef3dc] text-[#a35a08]"
                                    : "bg-canvas-alt text-muted"
                              }`}
                            >
                              {item.count}
                            </span>
                          </>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>
          </div>
        </aside>

        {/* Main Workspace Panel */}
        <section className="min-w-0 lg:col-span-9">
          {/* BROWSE TOOLS */}
          {activeTab === "browse" && (
            <div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="font-serif text-[32px] font-semibold tracking-[-0.02em] text-ink">
                    Neighborhood catalog
                  </h1>
                  <p className="mt-0.5 text-sm text-muted">
                    Filter by category, search descriptions, or request dates.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 self-start rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium text-ink shadow-card cursor-pointer">
                  <input
                    type="checkbox"
                    checked={availableOnly}
                    onChange={(e) => setAvailableOnly(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-brand"
                  />
                  Available only
                </label>
              </div>

              <div className="mt-5 flex flex-col gap-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by tool name, description, or neighbor…"
                    className="w-full rounded-xl border border-line bg-surface py-2.5 pl-10 pr-4 text-sm text-ink shadow-card placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/10"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("all")}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                      categoryFilter === "all"
                        ? "bg-brand text-white"
                        : "border border-line bg-surface text-muted hover:text-ink"
                    }`}
                  >
                    All categories
                  </button>
                  {TOOL_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                        categoryFilter === cat
                          ? "bg-brand text-white"
                          : "border border-line bg-surface text-muted hover:text-ink"
                      }`}
                    >
                      <CategoryIcon category={cat} className="h-3 w-3" />
                      {TOOL_CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                </div>
              </div>

              {allTools === undefined ? (
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-44 animate-pulse rounded-2xl border border-line bg-surface"
                    />
                  ))}
                </div>
              ) : filteredTools.length === 0 ? (
                <div className="mt-6 rounded-2xl border border-dashed border-line bg-surface p-12 text-center text-sm text-muted">
                  No tools match your current filters.
                </div>
              ) : (
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {filteredTools.map((tool, idx) => (
                    <article
                      key={tool._id}
                      className="animate-rise"
                      style={{ animationDelay: `${Math.min(idx * 50, 300)}ms` }}
                    >
                      <TiltCard
                        maxTilt={4}
                        className="flex h-full flex-col justify-between rounded-2xl border border-line bg-surface p-5 shadow-card hover:border-brand/30"
                      >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-line/70 bg-pedestal">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={getToolImageSrc(tool.name, tool.category)}
                              alt={tool.name}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              tool.available
                                ? "border-emerald-200 bg-[#eaf6f0] text-[#1b6d4c]"
                                : "border-line bg-canvas-alt text-muted"
                            }`}
                          >
                            {tool.available ? "Available" : "On loan"}
                          </span>
                        </div>

                        <h3 className="mt-4 text-base font-semibold text-ink">
                          {tool.name}
                        </h3>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <CategoryBadge category={tool.category} />
                          <ConditionBadge condition={tool.condition} />
                        </div>
                        <p className="mt-3 text-sm leading-relaxed text-muted">
                          {tool.description}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
                        <div className="flex items-center gap-2.5">
                          <AvatarInitials
                            name={tool.isOwner ? me.displayName : tool.ownerDisplayName}
                            subtle={!tool.ownerTrustedLender}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-ink">
                              {tool.isOwner ? "Your listing" : tool.ownerDisplayName}
                            </p>
                            {tool.ownerTrustedLender && (
                              <p className="text-[11px] font-medium text-emerald-700">
                                Verified Trusted Lender
                              </p>
                            )}
                          </div>
                        </div>

                        {!tool.isOwner && (
                          <button
                            type="button"
                            disabled={!tool.available}
                            onClick={() =>
                              setRequestTarget({ _id: tool._id, name: tool.name })
                            }
                            className="btn-sheen rounded-xl bg-brand px-3.5 py-2 text-xs font-medium text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted cursor-pointer"
                          >
                            {tool.available ? "Request" : "Unavailable"}
                          </button>
                        )}
                      </div>
                      </TiltCard>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MY LISTINGS */}
          {activeTab === "my-listings" && (
            <div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h1 className="font-serif text-[32px] font-semibold tracking-[-0.02em] text-ink">
                    My listings
                  </h1>
                  <p className="mt-0.5 text-sm text-muted">
                    Manage the tools you share with your neighborhood.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setToolForm(EMPTY_FORM);
                    setShowToolForm(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  New listing
                </button>
              </div>

              {myListings === undefined ? (
                <p className="mt-6 text-sm text-muted">Loading…</p>
              ) : myListings.length === 0 ? (
                <div className="mt-6 rounded-2xl border border-dashed border-line bg-surface p-12 text-center">
                  <Package className="mx-auto h-7 w-7 text-muted" />
                  <p className="mt-3 text-sm font-semibold text-ink">
                    You haven’t listed any tools yet
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    Click “New listing” to share your first item.
                  </p>
                </div>
              ) : (
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {myListings.map((tool) => (
                    <article
                      key={tool._id}
                      className="rounded-2xl border border-line bg-surface p-5 shadow-card"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line/70 bg-pedestal">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={getToolImageSrc(tool.name, tool.category)}
                              alt={tool.name}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div>
                            <h3 className="font-semibold text-ink">{tool.name}</h3>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              <ConditionBadge condition={tool.condition} />
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  tool.available
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-surface-muted text-muted"
                                }`}
                              >
                                {tool.available ? "Available" : "Unavailable"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setToolForm({
                                toolId: tool._id,
                                name: tool.name,
                                category: tool.category,
                                condition: tool.condition,
                                description: tool.description,
                                available: tool.available,
                              });
                              setShowToolForm(true);
                            }}
                            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
                            aria-label={`Edit ${tool.name}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => promptDeleteTool(tool._id, tool.name)}
                            className="rounded-lg p-1.5 text-muted hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                            aria-label={`Delete ${tool.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-3 text-sm leading-relaxed text-muted">
                        {tool.description}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MY REQUESTS */}
          {activeTab === "my-requests" && (
            <div>
              <h1 className="font-serif text-[32px] font-semibold tracking-[-0.02em] text-ink">
                My borrow requests
              </h1>
              <p className="mt-0.5 text-sm text-muted">
                Track approvals, due dates, and automated n8n notifications.
              </p>

              <div className="mt-6 space-y-4">
                {myRequests === undefined ? (
                  <p className="text-sm text-muted">Loading…</p>
                ) : myRequests.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line bg-surface p-12 text-center text-sm text-muted">
                    No borrow requests yet. Browse the catalog to request a tool.
                  </div>
                ) : (
                  myRequests.map((loan) => (
                    <article
                      key={loan._id}
                      className="rounded-2xl border border-line bg-surface p-5 shadow-card"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-ink">
                              {loan.toolName}
                            </h3>
                            <LoanStatusBadge
                              status={loan.status}
                              isOverdue={loan.isOverdue}
                            />
                          </div>
                          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                            <Calendar className="h-3.5 w-3.5" />
                            <span>
                              {loan.startDate} → {loan.endDate}
                            </span>
                            <span>·</span>
                            <span>
                              Owner:{" "}
                              <strong className="text-ink">
                                {loan.ownerDisplayName}
                              </strong>
                            </span>
                            {loan.ownerTrustedLender && <TrustedLenderBadge />}
                          </p>
                          {loan.note && (
                            <p className="mt-2.5 text-sm text-muted">
                              “{loan.note}”
                            </p>
                          )}
                        </div>

                        {loan.status === "pending" && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                title: "Cancel borrow request?",
                                description: `Withdraw your pending request for "${loan.toolName}".`,
                                confirmLabel: "Cancel request",
                                destructive: true,
                                onConfirm: async () => {
                                  await handleLoanTransition(
                                    loan._id,
                                    "cancelled",
                                    "Borrow request cancelled."
                                  );
                                },
                              })
                            }
                            className="rounded-xl border border-line px-3.5 py-2 text-xs font-medium text-muted transition hover:bg-surface-muted hover:text-ink cursor-pointer"
                          >
                            Cancel request
                          </button>
                        )}
                      </div>

                      <AutomationTimeline items={loan.automationActivity} />
                    </article>
                  ))
                )}
              </div>
            </div>
          )}

          {/* INCOMING REQUESTS */}
          {activeTab === "incoming" && (
            <div>
              <h1 className="font-serif text-[34px] font-semibold tracking-[-0.02em] text-ink">
                Incoming requests
              </h1>
              <p className="mt-1 text-sm text-muted">
                {pendingIncoming} pending ·{" "}
                {incomingRequests?.filter((r) => r.status === "approved").length ?? 0}{" "}
                active loan(s) requiring action
              </p>

              <div className="mt-6 space-y-4">
                {incomingRequests === undefined ? (
                  <p className="text-sm text-muted">Loading…</p>
                ) : incomingRequests.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line bg-surface p-12 text-center text-sm text-muted">
                    No neighbors have requested your tools yet.
                  </div>
                ) : (
                  incomingRequests.map((loan) => (
                    <article
                      key={loan._id}
                      className="rounded-2xl border border-line bg-surface p-6 shadow-card"
                    >
                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-line/70 bg-pedestal">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={getToolImageSrc(loan.toolName, loan.toolCategory)}
                              alt={loan.toolName}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-[18px] font-semibold text-ink">
                                {loan.toolName}
                              </h3>
                              <LoanStatusBadge
                                status={loan.status}
                                isOverdue={loan.isOverdue}
                              />
                            </div>
                            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-muted">
                              <span>
                                {loan.startDate} → {loan.endDate}
                              </span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1.5">
                                Borrower:
                                <AvatarInitials
                                  name={loan.borrowerDisplayName}
                                  size="sm"
                                  subtle
                                />
                                <strong className="font-semibold text-ink">
                                  {loan.borrowerDisplayName}
                                </strong>
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {loan.status === "pending" && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleLoanTransition(
                                    loan._id,
                                    "approved",
                                    "Request approved."
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-medium text-white hover:bg-brand-hover cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleLoanTransition(
                                    loan._id,
                                    "declined",
                                    "Request declined."
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-surface px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                                Decline
                              </button>
                            </>
                          )}
                          {loan.status === "approved" && (
                            <button
                              type="button"
                              onClick={() =>
                                handleLoanTransition(
                                  loan._id,
                                  "returned",
                                  "Loan marked as returned."
                                )
                              }
                              className="btn-sheen inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-[13px] font-medium text-white shadow-xs transition hover:bg-brand-hover cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Mark returned
                            </button>
                          )}
                        </div>
                      </div>

                      {loan.note && (
                        <div className="mt-4 rounded-xl border border-line/80 bg-[#f6f5f0] px-4 py-3 text-[13.5px] italic text-[#404741]">
                          “{loan.note}”
                        </div>
                      )}

                      <AutomationTimeline items={loan.automationActivity} />
                    </article>
                  ))
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Create / Edit Listing Modal */}
      {showToolForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveTool}
            className="animate-modal-in max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-float sm:p-6"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-ink">
                  {toolForm.toolId ? "Edit tool listing" : "List a new tool"}
                </h2>
                <p className="text-xs text-muted">
                  Only name &amp; category appear publicly; details require sign-in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowToolForm(false);
                  setToolForm(EMPTY_FORM);
                }}
                className="rounded-lg p-1 text-muted hover:bg-surface-muted cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="mt-5 block text-sm">
              <span className="font-medium text-ink">Tool name</span>
              <input
                required
                minLength={2}
                maxLength={80}
                value={toolForm.name}
                onChange={(e) =>
                  setToolForm({ ...toolForm, name: e.target.value })
                }
                placeholder="e.g. Cordless Hammer Drill (18V)"
                className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/10"
              />
            </label>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="font-medium text-ink">Category</span>
                <select
                  value={toolForm.category}
                  onChange={(e) =>
                    setToolForm({
                      ...toolForm,
                      category: e.target.value as ToolCategory,
                    })
                  }
                  className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm focus:border-brand focus:outline-none"
                >
                  {TOOL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {TOOL_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm">
                <span className="font-medium text-ink">Condition</span>
                <select
                  value={toolForm.condition}
                  onChange={(e) =>
                    setToolForm({
                      ...toolForm,
                      condition: e.target.value as ToolCondition,
                    })
                  }
                  className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm focus:border-brand focus:outline-none"
                >
                  {TOOL_CONDITIONS.map((cond) => (
                    <option key={cond} value={cond}>
                      {TOOL_CONDITION_LABELS[cond]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="mt-4 block text-sm">
              <div className="flex justify-between">
                <span className="font-medium text-ink">Short description</span>
                <span className="text-xs text-muted">
                  {toolForm.description.length}/300
                </span>
              </div>
              <textarea
                required
                minLength={5}
                maxLength={300}
                rows={3}
                value={toolForm.description}
                onChange={(e) =>
                  setToolForm({ ...toolForm, description: e.target.value })
                }
                placeholder="Accessories included, pickup hours, or quick usage tips."
                className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/10"
              />
            </label>

            {toolForm.toolId && (
              <label className="mt-3 inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={toolForm.available}
                  onChange={(e) =>
                    setToolForm({ ...toolForm, available: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-brand"
                />
                Currently available for borrow requests
              </label>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowToolForm(false);
                  setToolForm(EMPTY_FORM);
                }}
                className="rounded-xl border border-line px-4 py-2.5 text-sm font-medium text-muted hover:bg-surface-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingTool}
                className="rounded-xl bg-brand px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60 cursor-pointer"
              >
                {submittingTool
                  ? "Saving…"
                  : toolForm.toolId
                    ? "Save changes"
                    : "Publish listing"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Borrow Request Modal */}
      {requestTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitBorrowRequest}
            className="animate-modal-in max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-float sm:p-6"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-ink">
                  Request to borrow
                </h2>
                <p className="text-sm text-muted">{requestTarget.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setRequestTarget(null)}
                className="rounded-lg p-1 text-muted hover:bg-surface-muted cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="font-medium text-ink">Start date</span>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-ink">End date</span>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
              </label>
            </div>

            <label className="mt-4 block text-sm">
              <div className="flex justify-between">
                <span className="font-medium text-ink">
                  Note to owner{" "}
                  <span className="font-normal text-muted">(optional)</span>
                </span>
                <span className="text-xs text-muted">{requestNote.length}/200</span>
              </div>
              <textarea
                maxLength={200}
                rows={2}
                value={requestNote}
                onChange={(e) => setRequestNote(e.target.value)}
                placeholder="Quick context on what you're working on."
                className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3.5 py-2 text-sm focus:border-brand focus:outline-none"
              />
            </label>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRequestTarget(null)}
                className="rounded-xl border border-line px-4 py-2 text-sm font-medium text-muted hover:bg-surface-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingRequest}
                className="rounded-xl bg-brand px-5 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60 cursor-pointer"
              >
                {submittingRequest ? "Sending…" : "Send request"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title ?? ""}
        description={confirmState?.description ?? ""}
        confirmLabel={confirmState?.confirmLabel}
        destructive={confirmState?.destructive}
        loading={confirmLoading}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          setConfirmLoading(true);
          try {
            await confirmState.onConfirm();
          } finally {
            setConfirmLoading(false);
            setConfirmState(null);
          }
        }}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) =>
          setToasts((prev) => prev.filter((t) => t.id !== id))
        }
      />
      </div>
    </div>
  );
}
