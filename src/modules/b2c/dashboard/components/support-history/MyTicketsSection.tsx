"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  FolderOpen,
  Loader2,
  RotateCcw,
  Ticket as TicketIcon,
} from "lucide-react";
import { getSupportTickets, type SupportTicket } from "@/modules/b2c/support-chat/doors/chatbotApi";
import { TICKET_STATUS_META, formatFeatureLabel } from "@/modules/b2c/support-chat/doors/ticketCategories";
import { PriorityBadge, StatusBadge } from "./TicketBadges";
import TicketDetailModal from "./TicketDetailModal";
import { DATE_RANGES, PAGE_SIZES, formatDate, pageWindow, statusBucket, withinLastDays } from "./ticketView";

const describeError = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback;

// The status dropdown offers a trimmed set (display-only: "Waiting on You" and
// "Closed" tickets are still returned by the API and shown under "All
// Statuses"). "In Progress" is offered because it has its own summary card.
const STATUS_FILTER_KEYS = ["open", "in_progress", "resolved", "cancelled"] as const;

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "all", label: "All Statuses" },
  ...STATUS_FILTER_KEYS.map((status) => ({ value: status, label: TICKET_STATUS_META[status].label })),
];

const PRIORITY_FILTERS = [
  { value: "all", label: "All Priorities" },
  { value: "urgent", label: "Urgent" },
  { value: "normal", label: "Normal" },
];

const SUMMARY_CARDS: {
  key: string;
  label: string;
  icon: React.ElementType;
  tint: string;
  /** Replaces `tint` while the card is the selected one */
  active: string;
  iconTint: string;
}[] = [
  { key: "all", label: "Total Tickets", icon: TicketIcon, tint: "bg-[#eef4ff] border-[#d9e5f8]", active: "bg-[#dbe7fb] border-[#2557a7] ring-2 ring-[#2557a7]/30 shadow-md", iconTint: "bg-[#dbe7fb] text-[#2557a7]" },
  { key: "open", label: "Open", icon: FolderOpen, tint: "bg-[#eef4ff] border-[#d9e5f8]", active: "bg-[#dbe7fb] border-[#2557a7] ring-2 ring-[#2557a7]/30 shadow-md", iconTint: "bg-[#dbe7fb] text-[#2557a7]" },
  { key: "in_progress", label: "In Progress", icon: Clock, tint: "bg-amber-50 border-amber-100", active: "bg-amber-100 border-amber-500 ring-2 ring-amber-400/40 shadow-md", iconTint: "bg-amber-100 text-amber-600" },
  { key: "resolved", label: "Resolved", icon: CircleCheck, tint: "bg-green-50 border-green-100", active: "bg-green-100 border-green-500 ring-2 ring-green-400/40 shadow-md", iconTint: "bg-green-100 text-green-600" },
];

const selectClass =
  "h-10 min-w-0 rounded-xl border border-gray-200 bg-white px-3 text-sm font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#2557a7]";

export default function MyTicketsSection({
  searchQuery,
  onClearSearch,
}: {
  searchQuery: string;
  onClearSearch?: () => void;
}) {
  // The full, unfiltered list -- summary counts always reflect every ticket
  // regardless of the filters/search applied to the table below them.
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateRange, setDateRange] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

  const loadTickets = async () => {
    try {
      setLoading(true);
      setError(null);
      // Summary counts (and search/filter below) need the user's COMPLETE
      // ticket set, not just the first page -- walk every page the list
      // endpoint reports rather than assuming everything fits on page 1.
      // 50 is the backend's hard max for `limit` (422 above it).
      const first = await getSupportTickets(undefined, 1, 50);
      let all = first.data;
      for (let pageNumber = 2; pageNumber <= first.total_pages; pageNumber++) {
        const next = await getSupportTickets(undefined, pageNumber, 50);
        all = all.concat(next.data);
      }
      setTickets(all);
    } catch (err) {
      setError(describeError(err, "Failed to load support tickets."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const query = searchQuery.trim().toLowerCase();

  // Back to the first page whenever what is being listed changes
  useEffect(() => {
    setPage(1);
  }, [query, statusFilter, priorityFilter, categoryFilter, dateRange, pageSize]);

  const counts = useMemo(() => {
    const byStatus: Record<string, number> = { all: tickets.length };
    for (const t of tickets) {
      const bucket = statusBucket(t.status);
      byStatus[bucket] = (byStatus[bucket] || 0) + 1;
    }
    return byStatus;
  }, [tickets]);

  const categories = useMemo(
    () =>
      Array.from(new Set(tickets.map((t) => t.affected_feature).filter(Boolean)))
        .map((value) => ({ value, label: formatFeatureLabel(value) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [tickets]
  );

  const days = DATE_RANGES.find((r) => r.value === dateRange)?.days ?? null;
  const filtered = tickets.filter((t) => {
    if (statusFilter !== "all" && statusBucket(t.status) !== statusFilter) return false;
    if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
    if (categoryFilter !== "all" && t.affected_feature !== categoryFilter) return false;
    if (!withinLastDays(t.created_at, days)) return false;
    return !query || t.subject.toLowerCase().includes(query) || t.ticket_id.toLowerCase().includes(query);
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const visibleTickets = filtered.slice(startIndex, startIndex + pageSize);

  const hasActiveFilters =
    statusFilter !== "all" || priorityFilter !== "all" || categoryFilter !== "all" || dateRange !== "all" || query !== "";
  const clearFilters = () => {
    setStatusFilter("all");
    setPriorityFilter("all");
    setCategoryFilter("all");
    setDateRange("all");
    onClearSearch?.();
  };

  const openDetails = (ticketId: string) => setSelectedTicketId(ticketId);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-gray-200 bg-white shadow-[0_18px_55px_rgba(15,23,42,0.055)]">
        <div className="px-5 pt-5 sm:px-6">
          <h2 className="text-lg font-black tracking-[-0.025em] text-gray-950">My Tickets</h2>
          <p className="mt-0.5 text-sm text-gray-500">Track and manage all your support requests in one place.</p>
        </div>

        <div className="grid grid-cols-2 gap-3 px-5 py-4 sm:px-6 lg:grid-cols-4">
          {SUMMARY_CARDS.map((card) => {
            const Icon = card.icon;
            // The selected card is highlighted. A status card filters the table to that
            // status (click again to undo); "Total Tickets" (key "all") is the selected one
            // whenever no status filter is on, and shows everything.
            const pressed = statusFilter === card.key;
            return (
              <button
                key={card.key}
                type="button"
                aria-pressed={pressed}
                onClick={() => setStatusFilter(card.key === "all" || pressed ? "all" : card.key)}
                className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7] ${
                  pressed ? card.active : card.tint
                }`}
              >
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${card.iconTint}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-gray-600">{card.label}</span>
                  <span className="block text-2xl font-black text-gray-950">{counts[card.key] || 0}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-y border-gray-200 px-5 py-3 sm:px-6">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter tickets by status"
            className={selectClass}
          >
            {STATUS_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>{f.label}</option>
            ))}
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter tickets by priority"
            className={selectClass}
          >
            {PRIORITY_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>{f.label}</option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter tickets by category"
            className={selectClass}
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
          <label className="relative">
            <CalendarDays aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              aria-label="Filter tickets by date range"
              className={`${selectClass} pl-9`}
            >
              {DATE_RANGES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={clearFilters}
            disabled={!hasActiveFilters}
            className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-black text-[#2557a7] transition hover:bg-[#eef4ff] disabled:cursor-default disabled:text-gray-300 disabled:hover:bg-transparent"
          >
            <RotateCcw className="h-4 w-4" />
            Clear Filters
          </button>
        </div>

        {error && (
          <div className="m-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex min-h-[30vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#2557a7]" />
          </div>
        ) : !error && filtered.length === 0 ? (
          <div className="px-5 py-12 text-center sm:px-6">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eef4ff] text-[#2557a7] ring-1 ring-[#d9e5f8]">
              <TicketIcon className="h-5 w-5" />
            </span>
            <h3 className="mt-4 text-base font-black text-gray-950">
              {tickets.length === 0 ? "No tickets yet" : "No tickets match your search/filter"}
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
              {tickets.length === 0
                ? "Raise a ticket whenever you need help from a human."
                : 'Try a different search term or filter, or choose "Clear Filters".'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop/tablet: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-[11px] font-black uppercase tracking-[0.1em] text-gray-400">
                    <th className="px-5 py-3 sm:px-6">Ticket ID</th>
                    <th className="px-5 py-3">Subject</th>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Priority</th>
                    <th className="px-5 py-3">Created On</th>
                    <th className="px-5 py-3">Last Updated</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right sm:pr-6">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {visibleTickets.map((ticket) => (
                    <tr
                      key={ticket.ticket_id}
                      className="cursor-pointer transition hover:bg-gray-50"
                      onClick={() => openDetails(ticket.ticket_id)}
                    >
                      <td className="px-5 py-3 font-mono text-xs font-bold text-gray-500 sm:px-6">{ticket.ticket_id}</td>
                      <td className="max-w-[220px] truncate px-5 py-3 font-black text-gray-950" title={ticket.subject}>{ticket.subject}</td>
                      <td className="px-5 py-3 text-xs font-bold text-gray-500">{formatFeatureLabel(ticket.affected_feature)}</td>
                      <td className="px-5 py-3">
                        <PriorityBadge priority={ticket.priority} />
                      </td>
                      <td className="px-5 py-3 text-xs text-gray-500">{formatDate(ticket.created_at)}</td>
                      <td className="px-5 py-3 text-xs text-gray-500">{formatDate(ticket.updated_at)}</td>
                      <td className="px-5 py-3">
                        <StatusBadge status={ticket.status} />
                      </td>
                      <td className="px-5 py-3 text-right sm:pr-6">
                        <button
                          type="button"
                          aria-label={`View details for ${ticket.ticket_id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetails(ticket.ticket_id);
                          }}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-black text-[#2557a7] transition hover:border-[#2557a7] hover:bg-[#eef4ff] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7]"
                        >
                          View Details
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile: cards */}
            <ul className="divide-y divide-gray-100 md:hidden">
              {visibleTickets.map((ticket) => (
                <li key={ticket.ticket_id} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-black text-gray-950">{ticket.subject}</p>
                    <span className="shrink-0">
                      <StatusBadge status={ticket.status} />
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs font-bold text-gray-400">{ticket.ticket_id}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                    <span className="font-bold">{formatFeatureLabel(ticket.affected_feature)}</span>
                    <PriorityBadge priority={ticket.priority} />
                  </div>
                  <p className="mt-2 text-[11px] font-bold text-gray-400">
                    Created {formatDate(ticket.created_at)} · Updated {formatDate(ticket.updated_at)}
                  </p>
                  <button
                    type="button"
                    aria-label={`View details for ${ticket.ticket_id}`}
                    onClick={() => openDetails(ticket.ticket_id)}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-black text-[#2557a7] transition hover:border-[#2557a7] hover:bg-[#eef4ff]"
                  >
                    View Details
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>

            <div className="flex flex-col gap-3 border-t border-gray-200 px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-gray-500" aria-live="polite">
                Showing {startIndex + 1}–{startIndex + visibleTickets.length} of {filtered.length} ticket{filtered.length === 1 ? "" : "s"}
              </p>
              <nav aria-label="Ticket pages" className="flex flex-wrap items-center gap-1.5">
                {totalPages > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous page"
                      disabled={currentPage === 1}
                      onClick={() => setPage(currentPage - 1)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:bg-gray-50 disabled:cursor-default disabled:text-gray-300 disabled:hover:bg-white"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    {pageWindow(currentPage, totalPages).map((entry, index) =>
                      entry === "…" ? (
                        <span key={`gap-${index}`} aria-hidden className="px-1 text-gray-400">…</span>
                      ) : (
                        <button
                          key={entry}
                          type="button"
                          aria-label={`Page ${entry}`}
                          aria-current={entry === currentPage ? "page" : undefined}
                          onClick={() => setPage(entry)}
                          className={`h-9 min-w-9 rounded-lg border px-2 text-sm font-black transition ${
                            entry === currentPage
                              ? "border-[#2557a7] bg-[#2557a7] text-white"
                              : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                          }`}
                        >
                          {entry}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      aria-label="Next page"
                      disabled={currentPage === totalPages}
                      onClick={() => setPage(currentPage + 1)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:bg-gray-50 disabled:cursor-default disabled:text-gray-300 disabled:hover:bg-white"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  aria-label="Tickets per page"
                  className="h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-[#2557a7]"
                >
                  {PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>{size} / page</option>
                  ))}
                </select>
              </nav>
            </div>
          </>
        )}

        {selectedTicketId && (
          <TicketDetailModal
            ticketId={selectedTicketId}
            onClose={() => setSelectedTicketId(null)}
            onCancelled={() => {
              setSelectedTicketId(null);
              loadTickets();
            }}
          />
        )}
      </section>
    </div>
  );
}
