"use client";

import React, { useEffect, useState } from "react";
import { Check, Headset, Loader2, User, X } from "lucide-react";
import { toast } from "sonner";
import { cancelTicket, getTicketDetails, type SupportTicket } from "@/modules/b2c/support-chat/doors/chatbotApi";
import { CANCELLABLE_TICKET_STATUSES, formatFeatureLabel } from "@/modules/b2c/support-chat/doors/ticketCategories";
import TicketAttachmentLink from "@/modules/b2c/support-chat/doors/TicketAttachmentLink";
import { PriorityBadge, StatusBadge } from "./TicketBadges";
import {
  buildTimeline,
  formatDate,
  formatDateTime,
  isFromRequester,
  visibleReplies,
  type TimelineStep,
} from "./ticketView";

const describeError = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback;

function TicketTimeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <ol aria-label="Ticket progress" className="space-y-0">
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        const dot =
          step.state === "done"
            ? "bg-[#2557a7] text-white"
            : step.state === "current"
              ? "bg-white text-[#2557a7] ring-2 ring-[#2557a7]"
              : "bg-gray-100 text-gray-300 ring-1 ring-gray-200";
        return (
          <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0" aria-current={step.state === "current" ? "step" : undefined}>
            {!isLast && (
              <span
                aria-hidden
                className={`absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-0.5 ${step.state === "done" ? "bg-[#2557a7]" : "bg-gray-200"}`}
              />
            )}
            <span className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${dot}`}>
              {step.state === "done" ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <span className={`h-2 w-2 rounded-full ${step.state === "current" ? "bg-[#2557a7]" : "bg-gray-300"}`} />
              )}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={`text-sm font-bold ${step.state === "upcoming" ? "text-gray-400" : "text-gray-900"}`}>{step.label}</p>
              {step.at && (
                <p className="text-xs text-gray-500">
                  {step.note ? `${step.note}: ` : ""}
                  {formatDateTime(step.at)}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function TicketConversation({ ticket }: { ticket: SupportTicket }) {
  const replies = visibleReplies(ticket);
  return (
    <section aria-label="Conversation">
      <p className="text-xs font-black uppercase tracking-[0.1em] text-gray-400">Conversation</p>
      {replies.length === 0 ? (
        <p className="mt-2 rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-500">
          No replies from our support team yet. We&apos;ll email you as soon as they respond.
        </p>
      ) : (
        <ul className="mt-2 space-y-3">
          {replies.map((reply, index) => {
            const mine = isFromRequester(reply);
            const Icon = mine ? User : Headset;
            return (
              <li key={`${reply.created_at ?? "reply"}-${index}`} className={`flex gap-2.5 ${mine ? "flex-row-reverse" : ""}`}>
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    mine ? "bg-gray-100 text-gray-500" : "bg-[#eef4ff] text-[#2557a7]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div
                  className={`min-w-0 max-w-[85%] rounded-2xl px-4 py-3 ${
                    mine ? "rounded-tr-sm bg-[#2557a7] text-white" : "rounded-tl-sm border border-gray-200 bg-white text-gray-800"
                  }`}
                >
                  <p className={`text-[11px] font-black ${mine ? "text-blue-100" : "text-gray-500"}`}>
                    {mine ? "You" : "Support Team"}
                    {reply.created_at && <span className="font-bold"> · {formatDateTime(reply.created_at)}</span>}
                  </p>
                  {/* Rendered as text (never HTML): a reply is user-visible content from another person */}
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{reply.message}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default function TicketDetailModal({
  ticketId,
  onClose,
  onCancelled,
}: {
  ticketId: string;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const data = await getTicketDetails(ticketId);
        if (!cancelled) setTicket(data);
      } catch (err) {
        if (!cancelled) setError(describeError(err, "Failed to load ticket details."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ticketId]);

  const handleCancel = async () => {
    if (!window.confirm("Cancel this ticket? This cannot be undone.")) return;
    setCancelling(true);
    try {
      await cancelTicket(ticketId);
      toast.success("Ticket cancelled.");
      onCancelled();
    } catch (err) {
      toast.error(describeError(err, "Failed to cancel ticket."));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      onClick={onClose}
      onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-detail-modal-title"
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <h3 id="ticket-detail-modal-title" className="text-lg font-black text-gray-950">Ticket {ticketId}</h3>
          <button autoFocus onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading && (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-[#2557a7]" />
          </div>
        )}

        {error && <p className="mt-4 text-sm font-semibold text-red-600">{error}</p>}

        {ticket && (
          <div className="mt-4 space-y-6">
            <StatusBadge status={ticket.status} />
            <div>
              <p className="text-base font-black text-gray-950">{ticket.subject}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-600">{ticket.description}</p>
            </div>
            <div className="grid grid-cols-2 gap-4 rounded-xl bg-gray-50 p-4 text-xs text-gray-500 sm:grid-cols-4">
              <div>
                <p className="font-black uppercase tracking-[0.1em] text-gray-400">Category</p>
                <p className="mt-1 font-bold text-gray-700">{formatFeatureLabel(ticket.affected_feature)}</p>
              </div>
              {ticket.issue_type && (
                <div>
                  <p className="font-black uppercase tracking-[0.1em] text-gray-400">Subcategory</p>
                  <p className="mt-1 font-bold text-gray-700">{formatFeatureLabel(ticket.issue_type)}</p>
                </div>
              )}
              <div>
                <p className="font-black uppercase tracking-[0.1em] text-gray-400">Priority</p>
                <p className="mt-1"><PriorityBadge priority={ticket.priority} /></p>
              </div>
              <div>
                <p className="font-black uppercase tracking-[0.1em] text-gray-400">Created</p>
                <p className="mt-1 font-bold text-gray-700">{formatDate(ticket.created_at)}</p>
              </div>
              <div>
                <p className="font-black uppercase tracking-[0.1em] text-gray-400">Last updated</p>
                <p className="mt-1 font-bold text-gray-700">{formatDate(ticket.updated_at)}</p>
              </div>
            </div>

            <section>
              <p className="mb-3 text-xs font-black uppercase tracking-[0.1em] text-gray-400">Progress</p>
              <TicketTimeline steps={buildTimeline(ticket)} />
            </section>

            <TicketConversation ticket={ticket} />

            {ticket.attachments && ticket.attachments.length > 0 && (
              <div>
                <p className="text-xs font-black uppercase tracking-[0.1em] text-gray-400">Attachments</p>
                <div className="mt-2 flex flex-col gap-1.5">
                  {ticket.attachments.map((att) => (
                    <TicketAttachmentLink key={att.attachment_id} ticketId={ticketId} attachment={att} />
                  ))}
                </div>
              </div>
            )}
            {CANCELLABLE_TICKET_STATUSES.has(ticket.status) && (
              <button
                onClick={handleCancel}
                disabled={cancelling}
                className="w-full rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-black text-red-600 transition hover:bg-red-100 disabled:opacity-60"
              >
                {cancelling ? "Cancelling…" : "Cancel ticket"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
