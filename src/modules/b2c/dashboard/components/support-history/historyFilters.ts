import type { ChatSessionSummary } from "@/modules/b2c/support-chat/doors/chatbotApi";

/** Which conversations the Chat History list shows, by when they were last active. */
export type HistoryFilter = "all" | "recent" | "today" | "older";
export type HistorySort = "newest" | "oldest";

export const HISTORY_FILTERS: { id: HistoryFilter; label: string }[] = [
  { id: "all", label: "All Conversations" },
  { id: "recent", label: "Recent" },
  { id: "today", label: "Today" },
  { id: "older", label: "Older" },
];

export const HISTORY_SORTS: { id: HistorySort; label: string }[] = [
  { id: "newest", label: "Newest First" },
  { id: "oldest", label: "Oldest First" },
];

/** "Recent" is the last 7 days (today included); "Older" is everything before that. */
export const RECENT_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** When the conversation last had activity: the update time, else when it was created. */
export const lastActivityOf = (session: Pick<ChatSessionSummary, "updated_at" | "created_at">): string =>
  session.updated_at || session.created_at;

const timeOf = (session: Pick<ChatSessionSummary, "updated_at" | "created_at">): number =>
  new Date(lastActivityOf(session)).getTime();

export const matchesFilter = (
  session: Pick<ChatSessionSummary, "updated_at" | "created_at">,
  filter: HistoryFilter,
  now: Date = new Date()
): boolean => {
  if (filter === "all") return true;
  const time = timeOf(session);
  // A date that cannot be read is only ever shown under "All Conversations".
  if (Number.isNaN(time)) return false;
  if (filter === "today") return new Date(time).toDateString() === now.toDateString();
  const withinRecent = now.getTime() - time <= RECENT_DAYS * DAY_MS;
  return filter === "recent" ? withinRecent : !withinRecent;
};

/** A sorted copy (the input is never reordered). Unreadable dates keep their place, last. */
export const sortSessions = <T extends Pick<ChatSessionSummary, "updated_at" | "created_at">>(
  sessions: T[],
  sort: HistorySort
): T[] => {
  const direction = sort === "newest" ? -1 : 1;
  return [...sessions].sort((a, b) => {
    const ta = timeOf(a);
    const tb = timeOf(b);
    if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
    if (Number.isNaN(ta)) return 1;
    if (Number.isNaN(tb)) return -1;
    return (ta - tb) * direction;
  });
};

export const matchesQuery = (session: Pick<ChatSessionSummary, "title" | "preview">, query: string): boolean => {
  const q = query.trim().toLowerCase();
  return !q || session.title.toLowerCase().includes(q) || session.preview.toLowerCase().includes(q);
};
