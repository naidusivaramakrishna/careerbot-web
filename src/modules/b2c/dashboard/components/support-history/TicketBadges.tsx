import React from "react";
import { TICKET_STATUS_META } from "@/modules/b2c/support-chat/doors/ticketCategories";
import { statusBucket } from "./ticketView";

const statusPillClass = (color: string): string => {
  switch (color) {
    case "status-open":
      return "bg-blue-100 text-blue-700";
    case "status-progress":
      return "bg-amber-100 text-amber-700";
    case "status-resolved":
      return "bg-green-100 text-green-700";
    default:
      return "bg-gray-100 text-gray-600";
  }
};

export function StatusBadge({ status }: { status: string }) {
  const meta = TICKET_STATUS_META[statusBucket(status)];
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-black ${statusPillClass(meta.color)}`}>
      {meta.label}
    </span>
  );
}

// Shows exactly what's stored for this ticket -- never a default/guessed
// value. The backend only ever stores 'normal' or 'urgent' (TicketPriority
// enum), so anything else (unexpected data) still renders its raw value
// rather than silently becoming "Normal".
export function PriorityBadge({ priority }: { priority: string }) {
  const isUrgent = priority === "urgent";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black ${
        isUrgent ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-600"
      }`}
    >
      {isUrgent ? "🔥 Urgent" : priority === "normal" ? "Normal" : priority}
    </span>
  );
}
