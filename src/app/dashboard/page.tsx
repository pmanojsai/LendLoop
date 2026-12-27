"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Calendar,
  Check,
  Pencil,
  Plus,
  RotateCcw,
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
import {
  AutomationTimeline,
  CategoryBadge,
  ConditionBadge,
  LoanStatusBadge,
  TrustedLenderBadge,
} from "@/components/StatusBadges";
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
  const [categoryFilter, setCategoryFilter] = useState<ToolCategory | "all">(
    "all"
  );
  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  // Listing modal / inline form state
  const [showToolForm, setShowToolForm] = useState(false);
  const [toolForm, setToolForm] = useState<ToolFormState>(EMPTY_FORM);
  const [submittingTool, setSubmittingTool] = useState(false);

  // Borrow request modal state
  const [requestTarget, setRequestTarget] = useState<{
    _id: Id<"tools">;
    name: string;
  } | null>(null);
  const defaults = defaultStartAndEndDates();
  const [startDate, setStartDate] = useState(defaults.startDate);
  const [endDate, setEndDate] = useState(defaults.endDate);
  const [requestNote, setRequestNote] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);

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

  const showToast = (kind: "success" | "error", text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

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
        showToast("success", "Listing updated.");
      } else {
        await createTool({
          name: toolForm.name,
          category: toolForm.category,
          condition: toolForm.condition,
          description: toolForm.description,
        });
        showToast("success", "Tool listed for your neighbors.");
      }
      setToolForm(EMPTY_FORM);
      setShowToolForm(false);
    } catch (err) {
      showToast("error", getErrorMessage(err));
    } finally {
      setSubmittingTool(false);
    }
  }

  async function handleDeleteTool(toolId: Id<"tools">, name: string) {
    if (!window.confirm(`Remove "${name}"? Open pending requests will be cancelled.`)) {
      return;
    }
    try {
      await removeTool({ toolId });
      showToast("success", `Removed "${name}".`);
    } catch (err) {
      showToast("error", getErrorMessage(err));
    }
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
      showToast("success", `Request sent for "${requestTarget.name}".`);
      setRequestTarget(null);
      setRequestNote("");
      setActiveTab("my-requests");
    } catch (err) {
      showToast("error", getErrorMessage(err));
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
      showToast("success", successMsg);
    } catch (err) {
      showToast("error", getErrorMessage(err));
    }
  }

  if (me === undefined) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="h-8 w-48 animate-pulse rounded bg-stone-200" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-xl bg-stone-200" />
          ))}
        </div>
      </div>
    );
  }

  if (me === null) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-sm text-muted">Syncing your LendLoop profile…</p>
      </div>
    );
  }

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: "browse", label: "Browse tools", count: allTools?.length },
    { id: "my-listings", label: "My listings", count: myListings?.length },
    { id: "my-requests", label: "My requests", count: myRequests?.length },
    {
      id: "incoming",
      label: "Incoming requests",
      count: incomingRequests?.filter((r) => r.status === "pending").length,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            Hello, {me.displayName}
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            Role:{" "}
            <span className="font-medium capitalize text-ink">{me.role}</span>
            {me.trustedLender ? " · Trusted Lender" : ""}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setToolForm(EMPTY_FORM);
            setShowToolForm(true);
            setActiveTab("my-listings");
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-hover cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          List a tool
        </button>
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          className={`mt-4 flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${
            notice.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-1 border-b border-line pb-px">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
              activeTab === tab.id
                ? "border-brand text-brand"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {tab.label}
            {typeof tab.count === "number" && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] ${
                  activeTab === tab.id
                    ? "bg-brand-soft text-brand"
                    : "bg-stone-100 text-muted"
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* BROWSE TAB */}
      {activeTab === "browse" && (
        <section className="mt-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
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
                className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  categoryFilter === cat
                    ? "bg-brand text-white"
                    : "border border-line bg-surface text-muted hover:text-ink"
                }`}
              >
                {TOOL_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          {allTools === undefined ? (
            <p className="mt-6 text-sm text-muted">Loading tools…</p>
          ) : allTools.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-line bg-surface p-10 text-center text-sm text-muted">
              No tools match this category yet.
            </div>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {allTools.map((tool) => (
                <article
                  key={tool._id}
                  className="flex flex-col justify-between rounded-xl border border-line bg-surface p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-ink">{tool.name}</h3>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          tool.available
                            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                            : "bg-stone-100 text-stone-600 ring-1 ring-stone-200"
                        }`}
                      >
                        {tool.available ? "Available" : "On loan"}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <CategoryBadge category={tool.category} />
                      <ConditionBadge condition={tool.condition} />
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-muted">
                      {tool.description}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted">
                        Listed by{" "}
                        <strong className="font-medium text-ink">
                          {tool.isOwner ? "You" : tool.ownerDisplayName}
                        </strong>
                      </span>
                      {tool.ownerTrustedLender && <TrustedLenderBadge />}
                    </div>

                    {!tool.isOwner && (
                      <button
                        type="button"
                        disabled={!tool.available}
                        onClick={() =>
                          setRequestTarget({ _id: tool._id, name: tool.name })
                        }
                        className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500 cursor-pointer"
                      >
                        {tool.available ? "Request" : "Unavailable"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* MY LISTINGS TAB */}
      {activeTab === "my-listings" && (
        <section className="mt-6 space-y-6">
          {showToolForm && (
            <form
              onSubmit={handleSaveTool}
              className="rounded-xl border border-line bg-surface p-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-ink">
                  {toolForm.toolId ? "Edit tool listing" : "Add a new tool"}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowToolForm(false);
                    setToolForm(EMPTY_FORM);
                  }}
                  className="rounded p-1 text-muted hover:bg-stone-100 cursor-pointer"
                  aria-label="Close form"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="font-medium text-ink">Tool name</span>
                  <input
                    required
                    minLength={2}
                    maxLength={80}
                    value={toolForm.name}
                    onChange={(e) =>
                      setToolForm({ ...toolForm, name: e.target.value })
                    }
                    placeholder="e.g. Cordless Hammer Drill"
                    className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm focus:border-brand focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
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
                      className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm focus:border-brand focus:outline-none"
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
                      className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm focus:border-brand focus:outline-none"
                    >
                      {TOOL_CONDITIONS.map((cond) => (
                        <option key={cond} value={cond}>
                          {TOOL_CONDITION_LABELS[cond]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <label className="mt-4 block text-sm">
                <span className="font-medium text-ink">Short description</span>
                <textarea
                  required
                  minLength={5}
                  maxLength={300}
                  rows={2}
                  value={toolForm.description}
                  onChange={(e) =>
                    setToolForm({ ...toolForm, description: e.target.value })
                  }
                  placeholder="Share what's included or any pickup tips."
                  className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
              </label>

              {toolForm.toolId && (
                <label className="mt-3 inline-flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={toolForm.available}
                    onChange={(e) =>
                      setToolForm({ ...toolForm, available: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-line accent-brand"
                  />
                  Mark as currently available
                </label>
              )}

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowToolForm(false);
                    setToolForm(EMPTY_FORM);
                  }}
                  className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-muted hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTool}
                  className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60 cursor-pointer"
                >
                  {submittingTool
                    ? "Saving…"
                    : toolForm.toolId
                      ? "Save changes"
                      : "Publish listing"}
                </button>
              </div>
            </form>
          )}

          {myListings === undefined ? (
            <p className="text-sm text-muted">Loading your listings…</p>
          ) : myListings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-surface p-10 text-center text-sm text-muted">
              You haven’t listed any tools yet. Click “List a tool” to share one
              with neighbors.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {myListings.map((tool) => (
                <article
                  key={tool._id}
                  className="rounded-xl border border-line bg-surface p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-ink">{tool.name}</h3>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <CategoryBadge category={tool.category} />
                        <ConditionBadge condition={tool.condition} />
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            tool.available
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {tool.available ? "Available" : "Unavailable"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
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
                        className="rounded-lg p-1.5 text-muted hover:bg-stone-100 hover:text-ink cursor-pointer"
                        title="Edit listing"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTool(tool._id, tool.name)}
                        className="rounded-lg p-1.5 text-muted hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                        title="Delete listing"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-muted">{tool.description}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* MY REQUESTS TAB */}
      {activeTab === "my-requests" && (
        <section className="mt-6 space-y-4">
          {myRequests === undefined ? (
            <p className="text-sm text-muted">Loading your requests…</p>
          ) : myRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-surface p-10 text-center text-sm text-muted">
              You haven’t requested any tools yet.
            </div>
          ) : (
            myRequests.map((loan) => (
              <article
                key={loan._id}
                className="rounded-xl border border-line bg-surface p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-ink">{loan.toolName}</h3>
                      <LoanStatusBadge
                        status={loan.status}
                        isOverdue={loan.isOverdue}
                      />
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Calendar className="h-3.5 w-3.5" />
                      {loan.startDate} → {loan.endDate} · Owner:{" "}
                      <span className="font-medium text-ink">
                        {loan.ownerDisplayName}
                      </span>
                      {loan.ownerTrustedLender && <TrustedLenderBadge />}
                    </p>
                    {loan.note && (
                      <p className="mt-2 text-sm text-muted">“{loan.note}”</p>
                    )}
                  </div>

                  {loan.status === "pending" && (
                    <button
                      type="button"
                      onClick={() =>
                        handleLoanTransition(
                          loan._id,
                          "cancelled",
                          "Borrow request cancelled."
                        )
                      }
                      className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted hover:bg-stone-50 cursor-pointer"
                    >
                      Cancel request
                    </button>
                  )}
                </div>

                <AutomationTimeline items={loan.automationActivity} />
              </article>
            ))
          )}
        </section>
      )}

      {/* INCOMING REQUESTS TAB */}
      {activeTab === "incoming" && (
        <section className="mt-6 space-y-4">
          {incomingRequests === undefined ? (
            <p className="text-sm text-muted">Loading incoming requests…</p>
          ) : incomingRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-surface p-10 text-center text-sm text-muted">
              No neighbors have requested your tools yet.
            </div>
          ) : (
            incomingRequests.map((loan) => (
              <article
                key={loan._id}
                className="rounded-xl border border-line bg-surface p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-ink">{loan.toolName}</h3>
                      <LoanStatusBadge
                        status={loan.status}
                        isOverdue={loan.isOverdue}
                      />
                    </div>
                    <p className="mt-1 flex items-center gap-2 text-xs text-muted">
                      <Calendar className="h-3.5 w-3.5" />
                      {loan.startDate} → {loan.endDate} · Requested by{" "}
                      <span className="font-medium text-ink">
                        {loan.borrowerDisplayName}
                      </span>
                    </p>
                    {loan.note && (
                      <p className="mt-2 text-sm text-muted">“{loan.note}”</p>
                    )}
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
                          className="inline-flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover cursor-pointer"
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
                          className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Mark returned
                      </button>
                    )}
                  </div>
                </div>

                <AutomationTimeline items={loan.automationActivity} />
              </article>
            ))
          )}
        </section>
      )}

      {/* Borrow Request Modal */}
      {requestTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <form
            onSubmit={handleSubmitBorrowRequest}
            className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-xl"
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
                className="rounded p-1 text-muted hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block text-sm">
                <span className="font-medium text-ink">Start date</span>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-ink">End date</span>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
              </label>
            </div>

            <label className="mt-4 block text-sm">
              <span className="font-medium text-ink">
                Note to owner <span className="font-normal text-muted">(optional)</span>
              </span>
              <textarea
                maxLength={200}
                rows={2}
                value={requestNote}
                onChange={(e) => setRequestNote(e.target.value)}
                placeholder="Quick context on what project you're working on."
                className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm focus:border-brand focus:outline-none"
              />
            </label>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRequestTarget(null)}
                className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-muted hover:bg-stone-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingRequest}
                className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60 cursor-pointer"
              >
                {submittingRequest ? "Sending…" : "Send request"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
