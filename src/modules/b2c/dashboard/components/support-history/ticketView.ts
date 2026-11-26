import type { SupportTicket, TicketReply } from "@/modules/b2c/support-chat/doors/chatbotApi";
import { TICKET_STATUS_META } from "@/modules/b2c/support-chat/doors/ticketCategories";

export const formatDate = (iso?: string | null): string =>
  iso
    ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : "—";

export const formatDateTime = (iso?: string | null): string =>
  iso
    ? new Date(iso).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

/**
 * The status a ticket is shown, counted and filtered under. A status this
 * frontend doesn't recognise (a future backend addition, a typo) already falls
 * back to the "Open" pill; counting and filtering it as "open" too keeps the
 * summary cards, the status filter and the row's badge in agreement.
 */
export const statusBucket = (status: string): string => (TICKET_STATUS_META[status] ? status : "open");

export const DATE_RANGES: { value: string; label: string; days: number | null }[] = [
  { value: "all", label: "Date Range", days: null },
  { value: "7", label: "Last 7 days", days: 7 },
  { value: "30", label: "Last 30 days", days: 30 },
  { value: "90", label: "Last 90 days", days: 90 },
];

/** Whether `iso` falls in the last `days` days (always true for no range). */
export const withinLastDays = (iso: string | undefined, days: number | null, now: number = Date.now()): boolean => {
  if (days === null) return true;
  const time = iso ? new Date(iso).getTime() : NaN;
  if (Number.isNaN(time)) return false;
  return time >= now - days * 24 * 60 * 60 * 1000;
};

export const PAGE_SIZES = [10, 20, 50] as const;

/** Page buttons to show: first, last, the current page and its neighbours, with "…" for the gaps. */
export const pageWindow = (current: number, total: number): (number | "…")[] => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) out.push("…");
    out.push(page);
  });
  return out;
};

export type TimelineState = "done" | "current" | "upcoming";

export interface TimelineStep {
  key: string;
  label: string;
  state: TimelineState;
  /** Only ever a timestamp the backend stored -- never inferred */
  at?: string | null;
  note?: string;
}

/**
 * The ticket's progress, from what the owner's ticket really carries: its
 * status plus created_at / resolved_at / closed_at. The staff activity log is
 * not part of the owner's view, so a step the backend gave no time for (e.g.
 * when work started) is shown without one rather than with a guessed date.
 */
export const buildTimeline = (ticket: SupportTicket): TimelineStep[] => {
  const status = statusBucket(ticket.status);
  const submitted: TimelineStep = { key: "submitted", label: "Ticket submitted", state: "done", at: ticket.created_at };

  if (status === "cancelled") {
    // updated_at moves on any later edit, so it is labelled as the last update, not as when the ticket was cancelled.
    return [submitted, { key: "cancelled", label: "Ticket cancelled", state: "current", at: ticket.updated_at, note: "Last update" }];
  }

  // Staff can close a ticket straight from Open (e.g. as a duplicate). Without a
  // resolved_at there is no evidence it was worked on or resolved, so those steps
  // are left out rather than shown as done.
  if (status === "closed" && !ticket.resolved_at) {
    return [submitted, { key: "closed", label: "Closed", state: "current", at: ticket.closed_at }];
  }

  const started = status === "in_progress" || status === "waiting_user" || status === "resolved" || status === "closed";
  const working: TimelineStep =
    status === "waiting_user"
      ? { key: "working", label: "Waiting for your response", state: "current", at: ticket.updated_at, note: "Last update" }
      : {
          key: "working",
          label: "Support is working on it",
          state: status === "in_progress" ? "current" : started ? "done" : "upcoming",
          at: status === "in_progress" ? ticket.updated_at : null,
          note: status === "in_progress" ? "Last update" : undefined,
        };

  const resolvedDone = status === "resolved" || status === "closed";
  const resolved: TimelineStep = {
    key: "resolved",
    label: "Resolved",
    state: status === "resolved" ? "current" : resolvedDone ? "done" : "upcoming",
    at: resolvedDone ? ticket.resolved_at : null,
  };

  const steps = [submitted, working, resolved];
  if (status === "closed") {
    steps.push({ key: "closed", label: "Closed", state: "current", at: ticket.closed_at });
  }
  return steps;
};

/** Replies the requester may see, oldest first. The backend already drops internal notes; this is a second guard. */
export const visibleReplies = (ticket: SupportTicket): TicketReply[] =>
  (Array.isArray(ticket.replies) ? ticket.replies : [])
    .filter((reply) => reply && !reply.internal && typeof reply.message === "string" && reply.message.trim() !== "")
    .sort((a, b) => (a.created_at ? new Date(a.created_at).getTime() : 0) - (b.created_at ? new Date(b.created_at).getTime() : 0));

/** The requester is 'customer'; anything else is a staff member, whose login is never shown. */
export const isFromRequester = (reply: TicketReply): boolean => (reply.author || "").toLowerCase() === "customer";
