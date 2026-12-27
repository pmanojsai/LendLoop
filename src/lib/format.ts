export function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "1 day ago";
  if (diffDays < 30) return `${diffDays} days ago`;
  return new Date(timestampMs).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function getErrorMessage(err: unknown): string {
  if (err && typeof err === "object") {
    if ("data" in err && typeof err.data === "string") {
      return err.data;
    }
    if ("message" in err && typeof err.message === "string") {
      return err.message.replace(/^\[CONVEX[^\]]*\]\s*/i, "").trim();
    }
  }
  return "Something went wrong. Please try again.";
}

export function defaultStartAndEndDates(): { startDate: string; endDate: string } {
  const start = new Date();
  const end = new Date(Date.now() + 3 * 86_400_000);
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}
