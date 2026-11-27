"use client";

import React, { useEffect, useState } from "react";
import {
  ChevronRight,
  Loader2,
  MessageSquareText,
  MessageSquarePlus,
  MessagesSquare,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { getChatSessionHistory, deleteChatSession, type ChatSessionSummary } from "@/modules/b2c/support-chat/doors/chatbotApi";
import { formatDateTime } from "./ticketView";
import ConfirmDeleteDialog from "./ConfirmDeleteDialog";
import ConversationDetail from "./ConversationDetail";
import {
  HISTORY_FILTERS,
  HISTORY_SORTS,
  lastActivityOf,
  matchesFilter,
  matchesQuery,
  sortSessions,
  type HistoryFilter,
  type HistorySort,
} from "./historyFilters";

const describeError = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback;

// getChatSessionHistory's own default -- kept explicit here so loadMore's
// skip math (sessions.length is always a multiple of this after a full
// page) matches the page size actually requested.
const SESSIONS_PAGE_SIZE = 20;

const cardClass = "overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_18px_55px_rgba(15,23,42,0.055)]";

const messageCountLabel = (count: number) => `${count} message${count === 1 ? "" : "s"}`;

interface ConversationHistorySectionProps {
  searchQuery: string;
  /** Clears the page's search box; "Clear filters" resets it along with the filter and sort. */
  onClearSearch?: () => void;
}

export default function ConversationHistorySection({ searchQuery, onClearSearch }: ConversationHistorySectionProps) {
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  // `total` drops by one on a local delete so the empty state can show up; the
  // server's own total and how many rows have been fetched are kept apart,
  // because a delete only closes the session on the backend (it still counts
  // there) -- paging by the shrunken local length would re-fetch a loaded row.
  const [total, setTotal] = useState(0);
  const [serverTotal, setServerTotal] = useState(0);
  const [fetchedCount, setFetchedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [sort, setSort] = useState<HistorySort>("newest");
  // The conversation being read in place, and the one waiting on a delete confirmation.
  const [openSession, setOpenSession] = useState<ChatSessionSummary | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ChatSessionSummary | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const { sessions: data, total: count } = await getChatSessionHistory(0, SESSIONS_PAGE_SIZE);
        if (!cancelled) {
          setSessions(data);
          setTotal(count);
          setServerTotal(count);
          setFetchedCount(data.length);
        }
      } catch (err) {
        if (!cancelled) setError(describeError(err, "Failed to load conversation history."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const { sessions: data, total: count } = await getChatSessionHistory(fetchedCount, SESSIONS_PAGE_SIZE);
      setSessions((prev) => [...prev, ...data]);
      setTotal(count);
      setServerTotal(count);
      setFetchedCount((prev) => prev + data.length);
    } catch (err) {
      toast.error(describeError(err, "Failed to load more conversations."));
    } finally {
      setLoadingMore(false);
    }
  };

  // This page is chatbot-excluded (see chatbotVisibility.ts) so it can be a
  // true full-screen view -- the floating widget never sits on top of it.
  // That means continuing/starting a chat has to navigate to a page where
  // the widget IS allowed, so it's actually there to open. /dashboard
  // always qualifies. A full reload (not router.push) is required either
  // way: the widget only reads ?chat_session=/?chat=new from the URL once, on
  // its own mount.
  const continueConversation = (sessionId: string) => {
    window.location.href = `/dashboard?chat_session=${encodeURIComponent(sessionId)}`;
  };

  const startNewConversation = () => {
    window.location.href = `/dashboard?chat=new`;
  };

  // DELETE only closes a session on the backend (it is not erased) -- the
  // same semantics the old in-widget History sidebar's "Remove from
  // history" used, before conversation history moved to this page. Closed
  // sessions are already filtered out of visibleSessions below, but the
  // row is also dropped from `sessions`/`total` directly here so it
  // disappears immediately instead of waiting on that filter alone.
  const confirmDelete = async () => {
    const target = pendingDelete;
    if (!target) return;
    setDeletingSessionId(target.session_id);
    try {
      await deleteChatSession(target.session_id);
      setSessions((prev) => prev.filter((s) => s.session_id !== target.session_id));
      setTotal((prev) => Math.max(0, prev - 1));
      setOpenSession((current) => (current?.session_id === target.session_id ? null : current));
      setPendingDelete(null);
    } catch (err) {
      toast.error(describeError(err, "Failed to remove conversation. Please try again."));
      setPendingDelete(null);
    } finally {
      setDeletingSessionId(null);
    }
  };

  const deleteDialog = pendingDelete && (
    <ConfirmDeleteDialog
      title="Remove this conversation?"
      message={`"${pendingDelete.title}" will be removed from your history.`}
      confirmLabel="Remove"
      busy={deletingSessionId === pendingDelete.session_id}
      onConfirm={confirmDelete}
      onCancel={() => setPendingDelete(null)}
    />
  );

  if (loading) {
    return (
      <section className={`flex min-h-[40vh] items-center justify-center ${cardClass}`}>
        <div role="status" className="text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#2557a7]" />
          <p className="mt-3 text-sm font-black text-gray-950">Loading conversations</p>
        </div>
      </section>
    );
  }

  if (openSession && !error) {
    return (
      <section className={cardClass}>
        <ConversationDetail
          key={openSession.session_id}
          session={openSession}
          onBack={() => setOpenSession(null)}
          onContinue={continueConversation}
          onDelete={setPendingDelete}
        />
        {deleteDialog}
      </section>
    );
  }

  const query = searchQuery.trim().toLowerCase();
  // A closed session has no live conversation to continue -- the backend
  // keeps it (and still returns it from history) but a follow-up message
  // into it 409s, so it must not appear as an open, clickable row here.
  const activeSessions = sessions.filter((s) => s.status !== "closed");
  const visibleSessions = sortSessions(
    activeSessions.filter((s) => matchesQuery(s, query) && matchesFilter(s, filter)),
    sort
  );
  const hasMore = fetchedCount < serverTotal;
  const filtersActive = filter !== "all" || sort !== "newest" || query !== "";

  const clearFilters = () => {
    setFilter("all");
    setSort("newest");
    onClearSearch?.();
  };

  const emptyTitle =
    query && filter !== "all"
      ? "No conversations match your search and filters"
      : query
        ? "No conversations match your search"
        : filter !== "all"
          ? "No conversations match this filter"
          : "No active conversations on this page";

  return (
    <section className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef4ff] text-[#2557a7] ring-1 ring-[#d9e5f8]">
            <MessagesSquare className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold leading-6 tracking-[-0.02em] text-gray-950 sm:text-xl">Chat History</h2>
              {/* Only conversations actually loaded and open are counted ("+" while older pages remain), so the
                  number never claims more or fewer than the list can show. */}
              {!error && activeSessions.length > 0 && (
                <span
                  role="img"
                  aria-label={`${activeSessions.length}${hasMore ? " or more" : ""} conversation${activeSessions.length === 1 && !hasMore ? "" : "s"}`}
                  className="inline-flex min-w-6 items-center justify-center rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-black text-[#2557a7] ring-1 ring-[#d9e5f8]"
                >
                  {activeSessions.length}
                  {hasMore ? "+" : ""}
                </span>
              )}
            </div>
            <p className="text-sm leading-5 text-gray-500">View and manage your previous conversations.</p>
          </div>
        </div>
        <button
          onClick={startNewConversation}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-b from-[#2f68c0] to-[#2557a7] px-4 py-2.5 text-sm font-black text-white shadow-[0_10px_24px_rgba(37,87,167,0.22)] transition duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#2557a7]/30 active:translate-y-0 motion-reduce:transform-none"
        >
          <MessageSquarePlus className="h-4 w-4" />
          New Chat
        </button>
      </div>

      {error && (
        <div className="m-5 rounded-xl border border-red-200 bg-red-50 px-4 py-4 text-sm font-semibold text-red-700">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-black text-red-700 hover:bg-red-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Try again
          </button>
        </div>
      )}

      {!error && activeSessions.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-gray-100 bg-[#fafbfe] px-4 py-3 sm:px-6">
          <div role="group" aria-label="Filter conversations" className="flex flex-wrap items-center gap-1.5">
            {HISTORY_FILTERS.map((option) => {
              const selected = filter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setFilter(option.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7]/40 ${
                    selected
                      ? "bg-[#2557a7] text-white shadow-sm"
                      : "border border-gray-200 bg-white text-gray-600 hover:border-[#2557a7]/40 hover:text-[#2557a7]"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <label htmlFor="chat-history-sort" className="sr-only">
              Sort conversations
            </label>
            <select
              id="chat-history-sort"
              value={sort}
              onChange={(event) => setSort(event.target.value as HistorySort)}
              className="h-8 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-bold text-gray-700 focus:border-[#2557a7] focus:outline-none focus:ring-2 focus:ring-[#2557a7]/20"
            >
              {HISTORY_SORTS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            {filtersActive && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-bold text-[#2557a7] transition-colors hover:bg-[#eef4ff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7]/40"
              >
                <X className="h-3.5 w-3.5" />
                Clear filters
              </button>
            )}
          </div>
        </div>
      )}

      {!error && (
        <>
          {/* "Load more" must be reachable regardless of whether the
              CURRENTLY loaded sessions happen to all be closed (filtered out
              above) -- nesting it inside the non-empty branch would strand a
              user whose most recent page is entirely closed conversations
              with no way to reach their older, still-active ones. */}
          {visibleSessions.length === 0 ? (
            total === 0 ? (
              <div className="px-5 py-14 text-center sm:px-6">
                <div className="relative mx-auto h-24 w-24">
                  <span aria-hidden className="absolute inset-0 rounded-full bg-[#eef4ff]" />
                  <span aria-hidden className="absolute inset-3 rounded-full bg-[#dbe7fb]" />
                  <span className="absolute inset-0 flex items-center justify-center text-[#2557a7]">
                    <MessageSquareText className="h-9 w-9" />
                  </span>
                  <span
                    aria-hidden
                    className="absolute -right-1 -top-1 flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#2557a7] shadow-md ring-1 ring-[#d9e5f8]"
                  >
                    <Sparkles className="h-4 w-4" />
                  </span>
                </div>
                <h3 className="mt-6 text-lg font-black text-gray-950">No conversations yet</h3>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-500">
                  Start a conversation with our support assistant to get help.
                </p>
                <button
                  onClick={startNewConversation}
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#2f68c0] to-[#2557a7] px-5 py-2.5 text-sm font-black text-white shadow-[0_12px_28px_rgba(37,87,167,0.25)] transition duration-150 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_rgba(37,87,167,0.32)] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#2557a7]/30 motion-reduce:transform-none"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  Start New Conversation
                </button>
              </div>
            ) : (
              <div className="px-5 py-12 text-center sm:px-6">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef4ff] text-[#2557a7] ring-1 ring-[#d9e5f8]">
                  <MessageSquareText className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-black text-gray-950">{emptyTitle}</h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
                  {filtersActive
                    ? // Search and filters only run against the sessions already loaded
                      // on this page -- with more still unloaded, "no match"
                      // would otherwise read as "none of your conversations
                      // match" when really only some were ever checked.
                      hasMore
                      ? "Try a different search or filter, or load more conversations to search within them too."
                      : "Try a different search or filter."
                    : hasMore
                      ? "Load more to see older conversations."
                      : "Closed conversations are hidden here."}
                </p>
                {filtersActive && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[#d9e5f8] bg-[#eef4ff] px-3.5 py-2 text-xs font-black text-[#2557a7] hover:bg-[#dbe7fb]"
                  >
                    <X className="h-3.5 w-3.5" />
                    Clear filters
                  </button>
                )}
              </div>
            )
          ) : (
            <ul className="divide-y divide-gray-100">
              {visibleSessions.map((session) => (
                <li
                  key={session.session_id}
                  className="group flex min-h-[76px] cursor-pointer items-center gap-3 px-4 py-3 shadow-[inset_3px_0_0_transparent] transition duration-150 hover:bg-[#f5f8ff] hover:shadow-[inset_3px_0_0_#2557a7] focus:outline-none focus-visible:bg-[#f5f8ff] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2557a7]/40 sm:gap-4 sm:px-6"
                  role="button"
                  tabIndex={0}
                  onClick={() => setOpenSession(session)}
                  onKeyDown={(event) => {
                    // Enter/Space on a button inside the row must act on that button only
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setOpenSession(session);
                    }
                  }}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#eef4ff] text-[#2557a7] transition-colors duration-150 group-hover:bg-[#dbe7fb]">
                    <MessageSquareText className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-950" title={session.title}>{session.title}</p>
                    <p className="mt-0.5 truncate text-[13px] text-gray-500" title={session.preview}>{session.preview}</p>
                    {/* Small screens have no right-hand column, so the date and count sit under the preview */}
                    <p className="mt-1 text-[11px] font-medium text-gray-400 sm:hidden">
                      {formatDateTime(lastActivityOf(session))} · {messageCountLabel(session.message_count)}
                    </p>
                  </div>
                  <div className="hidden shrink-0 flex-col items-end gap-0.5 text-right sm:flex">
                    <p className="text-xs font-medium text-gray-600">{formatDateTime(lastActivityOf(session))}</p>
                    <p className="text-[11px] text-gray-400">{messageCountLabel(session.message_count)}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Open conversation: ${session.title}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setOpenSession(session);
                    }}
                    className="hidden shrink-0 items-center gap-0.5 rounded-lg px-2 py-1.5 text-xs font-black text-[#2557a7] transition-colors hover:bg-[#dbe7fb] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7]/40 sm:inline-flex"
                  >
                    Open
                    <ChevronRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none" />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove from history"
                    title="Remove from history"
                    disabled={deletingSessionId === session.session_id}
                    onClick={(event) => {
                      event.stopPropagation();
                      setPendingDelete(session);
                    }}
                    // Always visible on every screen size (also without a mouse); only the colour changes on hover
                    className="shrink-0 rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-300 sm:hidden" aria-hidden />
                </li>
              ))}
            </ul>
          )}
          {hasMore && (
            <div className="border-t border-gray-100 px-5 py-4 text-center sm:px-6">
              <button
                onClick={loadMore}
                disabled={loadingMore}
                className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-black text-[#2557a7] transition-colors hover:border-[#2557a7]/40 hover:bg-[#f5f8ff] disabled:opacity-50"
              >
                {loadingMore ? "Loading…" : `Load more (${serverTotal - fetchedCount} remaining)`}
              </button>
            </div>
          )}
        </>
      )}
      {deleteDialog}
    </section>
  );
}
