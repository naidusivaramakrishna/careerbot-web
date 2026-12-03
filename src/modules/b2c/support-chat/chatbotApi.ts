/**
 * Chatbot API Service
 *
 * Handles all communication with the backend chatbot endpoints.
 * Provides a clean interface for sending messages, managing sessions, and escalating issues.
 *
 * AUTHENTICATION REQUIREMENTS:
 * - Guest users (unauthorized): Can call sendChatMessage() for general/public queries
 * - Authenticated users: Can call all functions
 *
 * Backend Endpoints:
 * - POST /api/v1/chat/message - Send a chat message (works for guest & authenticated)
 * - GET /api/v1/chat/tickets - Get user's support tickets (REQUIRES AUTHENTICATION)
 * - POST /api/v1/chat/escalate - Escalate a chat to a support ticket (REQUIRES AUTHENTICATION)
 * - GET /api/v1/credits/costs - Get feature costs (PUBLIC)
 * - GET /api/v1/billing/summary - Get billing summary (REQUIRES AUTHENTICATION)
 * - GET /api/v1/invoices - Get user's invoices (REQUIRES AUTHENTICATION)
 * - GET /api/v1/invoices/{invoice_id} - Get invoice details (REQUIRES AUTHENTICATION)
 *
 * NOTE: Frontend enforces query classification (public vs authenticated).
 * Backend MUST also enforce authentication at the endpoint level.
 */

import { isAxiosError } from "axios";
import { httpClient } from "@/modules/foundation/http/doors/http";
import logger from "@/modules/foundation/logger/doors/logger";
import { isUserAuthenticated } from "@/modules/foundation/session/doors/chatbotAuth";
import { refreshAccessToken } from "@/modules/foundation/auth/doors/authApi";

/** HTTP status of a failed httpClient call (undefined for network/non-HTTP errors). */
const errorStatus = (error: unknown): number | undefined =>
  isAxiosError(error) ? error.response?.status : undefined;

/** Response body of a failed httpClient call, if any. */
const errorData = (error: unknown): unknown =>
  isAxiosError(error) ? error.response?.data : undefined;

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Map frontend feature IDs (with hyphens) to backend enum values (with underscores)
 */
const mapFeatureToBackend = (frontendFeature: string): string => {
  const featureMap: Record<string, string> = {
    'login-issues': 'account_organization',
    'ai-resume-builder': 'ai_resume_builder',
    'resume-parser': 'resume_parser',
    'resume-enhancer': 'resume_enhancer',
    'ai-cover-letter': 'ai_cover_letter',
    'job-search': 'job_search',
    'job-match': 'job_match',
    'mock-interview': 'mock_interview',
    'mock-test': 'mock_test',
    'browser-extension': 'browser_extension',
    'chatbot': 'chatbot_ai_support',
    'payment-billing': 'payment_billing',
    'account-organization': 'account_organization',
    'other': 'other',
  };
  return featureMap[frontendFeature] || frontendFeature;
};

/**
 * Map frontend priority (numeric) to backend priority (string enum)
 */
const mapPriorityToBackend = (frontendPriority: number | string | undefined): string => {
  if (typeof frontendPriority === 'string') {
    return ['normal', 'urgent'].includes(frontendPriority) ? frontendPriority : 'normal';
  }
  // Map numeric priority: 1 = normal, 2 = urgent
  return frontendPriority === 2 ? 'urgent' : 'normal';
};

/**
 * Request payload for sending a chat message
 */
export interface ChatMessageRequest {
  message: string;
  session_id?: string;
  context?: Record<string, unknown>;
}

/**
 * Response from sending a chat message
 */
export interface ChatMessageResponse {
  message: string;
  answer: string;
  category: string;
  authenticated: boolean;
  requires_escalation: boolean;
  escalation_reason?: string;
  confidence: number;
  /** 2-3 related questions from the KB for the topic just answered (may be empty). */
  suggestions?: string[];
  /** The help topic the answer was taken from ("Login help - Password"); absent otherwise. */
  source?: string | null;
  timestamp: string;
  sources?: string[];
  metadata?: Record<string, unknown>;
}

/**
 * Request payload for creating a support ticket (escalation)
 */
export interface EscalationRequest {
  issue_category: string;
  issue_title: string;
  issue_description: string;
  session_id?: string;
  contact_email?: string;
  contact_phone?: string;
  issue_details?: EscalationIssueDetails;
  /** Optional: ids returned by uploadTicketAttachment. A screenshot is
   * never required to raise a ticket -- omit or send an empty array. */
  attachment_ids?: string[];
  /** The caller's confirmed auth mode (a successful profile fetch), when it
   * has one: decides the first request shape instead of the
   * isUserAuthenticated() guess. Not sent to the backend. */
  authenticated?: boolean;
}

/** Response from POST /tickets/attachments/upload */
export interface TicketAttachmentUploadResponse {
  success: boolean;
  attachment_id: string;
  filename: string;
  content_type: string;
  size: number;
}

/**
 * Free-form ticket details collected by the chat UI. Only the fields
 * buildTicketBody reads are sent to the backend.
 */
export interface EscalationIssueDetails {
  feature?: string | null;
  issue_type?: string;
  steps_to_reproduce?: string;
  priority?: number | string;
  requester_name?: string;
  requester_email?: string;
  user_type?: string;
  verification_token?: string;
  transaction_id?: string;
  invoice_number?: string;
  payment_date?: string;
  /** The exact question the user asked the chatbot, when this ticket was
   * raised from a specific answer (e.g. "Raise a support ticket" after
   * marking a reply unhelpful). Undefined when raised with no prior Q&A. */
  original_question?: string;
  /** The chatbot's exact answer to original_question -- kept separate so
   * it's never mistaken for (or substituted as) the customer's question. */
  chatbot_answer?: string;
}

/**
 * Response from creating a support ticket
 */
export interface EscalationResponse {
  success: boolean;
  ticket_id: string;
  ticket_number?: string;
  status: string;
  message: string;
  reference_number?: string;
  expected_response_time?: string;
  /**
   * Only populated for guest tickets with a linked attachment -- each entry
   * is a single-use, time-limited link that works without logging in (see
   * GET /tickets/attachments/guest/{token}). Authenticated tickets get an
   * empty array here; owners/staff open theirs through
   * openOrDownloadTicketAttachment.
   */
  attachments?: Array<{ attachment_id: string; filename: string; view_url: string }>;
}

/**
 * Support ticket item in list (careerbot-api TicketResponse)
 */
/** Display-only metadata for a ticket attachment -- NOT the file itself.
 * Open it with openOrDownloadTicketAttachment() (or its view_url, guests). */
export interface TicketAttachmentSummary {
  attachment_id: string;
  filename: string;
  /** Guest-only: a single-use, login-free link (see EscalationResponse.attachments). */
  view_url?: string;
}

/** A reply on a ticket, as the ticket's owner gets it: the backend already drops
 * internal staff notes, and `author` is the replying staff member's login for a
 * support reply ('customer' for the requester) -- show a role, never that login. */
export interface TicketReply {
  message: string;
  author?: string;
  created_at?: string;
  internal?: boolean;
}

export interface SupportTicket {
  ticket_id: string;
  subject: string;
  description: string;
  affected_feature: string;
  status: string;
  /** 'normal' | 'urgent' */
  priority: string;
  /** Finer-grained subcategory within affected_feature (e.g. 'forgot_password'
   * under account_organization) -- undefined for tickets raised before this
   * field existed, or with no subcategory picked. Never fabricated when missing. */
  issue_type?: string | null;
  user_email: string;
  user_name?: string | null;
  created_at: string;
  updated_at: string;
  /** Stamped by the backend when support resolves / closes the ticket */
  resolved_at?: string | null;
  closed_at?: string | null;
  /** Public replies from support (single-ticket endpoint only) */
  replies?: TicketReply[];
  attachments?: TicketAttachmentSummary[];
}

/**
 * Response from getting tickets list
 */
export interface TicketsListResponse {
  page: number;
  limit: number;
  total_records: number;
  total_pages: number;
  data: SupportTicket[];
}

/**
 * Send a message to the chatbot
 *
 * @param message - The user's message
 * @param sessionId - Optional session ID (if not provided, server will create one)
 * @param context - Optional context data
 * @returns ChatMessageResponse with the chatbot's answer
 */
export const sendChatMessage = async (
  message: string,
  sessionId?: string,
  context?: Record<string, unknown>
): Promise<ChatMessageResponse> => {
  // Build payload - only include optional fields if provided
  const payload: ChatMessageRequest = {
    message,
    ...(sessionId && { session_id: sessionId }),
    ...(context && { context }),
  };

  try {
    const response = await httpClient.post<ChatMessageResponse>(
      "/chat/message",
      payload
    );

    return response.data;
  } catch (error: unknown) {
    const status = errorStatus(error);
    console.error("Failed to send chat message:", error);
    console.error("Error response data:", errorData(error));
    console.error("Error status:", status);
    console.error("Payload sent:", payload);

    if (status === 429) {
      throw new Error("Rate limit exceeded. Please wait before sending another message.");
    }

    if (status === 401) {
      throw new Error("Authentication required for this action.");
    }

    if (status === 422 || status === 400) {
      // The backend's validation detail (field names, JSON) is for the console above, not for
      // the person chatting: they get a message they can act on.
      throw new Error("Sorry, I couldn't process that message. Please rephrase it and try again.");
    }

    throw error;
  }
};

/**
 * Persisted chat session summary -- one row in the History tab.
 * Backend: app/api/v1/endpoints/chat_sessions.py SessionResponse.
 */
export interface ChatSessionSummary {
  session_id: string;
  user_id: string;
  status: string;
  created_at: string;
  updated_at?: string;
  title: string;
  preview: string;
  message_count: number;
}

export interface ChatSessionHistoryResponse {
  total: number;
  skip: number;
  limit: number;
  sessions: ChatSessionSummary[];
}

export interface ChatSessionMessage {
  message_id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

export interface ChatSessionDetail extends ChatSessionSummary {
  messages: ChatSessionMessage[];
}

/**
 * Reply to one message sent into a persisted session. Carries the same
 * category/confidence/escalation fields ChatMessageResponse does, computed
 * the same way server-side, so callers can reuse the exact same
 * confidence-gated display logic regardless of which endpoint answered.
 */
export interface SessionMessageResponse {
  message_id: string;
  session_id: string;
  content: string;
  timestamp: string;
  role: string;
  category: string;
  confidence: number;
  requires_escalation: boolean;
  escalation_reason?: string | null;
  /** 2-3 related questions from the KB for the topic just answered (may be empty). */
  suggestions?: string[];
  source?: string | null;
}

/**
 * Create a new persisted chat session for the authenticated user.
 * Requires authentication -- guests keep using sendChatMessage() above,
 * which has no persisted session.
 *
 * Backend endpoint: POST /api/v1/chat/sessions
 */
export const createChatSession = async (): Promise<ChatSessionSummary> => {
  const response = await httpClient.post<ChatSessionSummary>("/chat/sessions", {});
  return response.data;
};

/**
 * One URL path segment from a session/ticket/attachment id: percent-encoded,
 * and never empty, '.' or '..' (encodeURIComponent leaves dots alone, and a
 * URL resolver would treat them as "this/parent directory").
 */
const pathSegment = (id: string): string => {
  if (!id || id === "." || id === "..") {
    throw new Error("Invalid id in request path");
  }
  return encodeURIComponent(id);
};

/**
 * Send a message into an existing persisted session and get the
 * chatbot's reply. The backend loads prior messages as context, calls the
 * same chatbot/KB service sendChatMessage does, and persists both sides of
 * the exchange before responding.
 *
 * Backend endpoint: POST /api/v1/chat/sessions/{session_id}/messages
 */
export const sendSessionMessage = async (
  sessionId: string,
  content: string
): Promise<SessionMessageResponse> => {
  const response = await httpClient.post<SessionMessageResponse>(
    `/chat/sessions/${pathSegment(sessionId)}/messages`,
    { content }
  );
  return response.data;
};

/**
 * The authenticated user's own chat session history, most recently active
 * first. Backs the History tab.
 *
 * Backend endpoint: GET /api/v1/chat/sessions/history
 */
export const getChatSessionHistory = async (
  skip: number = 0,
  limit: number = 20
): Promise<ChatSessionHistoryResponse> => {
  const response = await httpClient.get<ChatSessionHistoryResponse>(
    "/chat/sessions/history",
    { params: { skip, limit } }
  );
  return response.data;
};

/**
 * One session's full message history, for restoring a previous
 * conversation into the chat UI.
 *
 * Backend endpoint: GET /api/v1/chat/sessions/{session_id}
 */
export const getChatSession = async (sessionId: string): Promise<ChatSessionDetail> => {
  const response = await httpClient.get<ChatSessionDetail>(`/chat/sessions/${pathSegment(sessionId)}`);
  return response.data;
};

/**
 * Remove one of the authenticated caller's own persisted chat sessions from
 * their History. The backend only CLOSES the session (status "closed"; the
 * session and its messages are kept, and history still returns it), so the
 * UI hides closed sessions and a message into one gets 409.
 *
 * Backend endpoint: DELETE /api/v1/chat/sessions/{session_id}
 */
export const deleteChatSession = async (sessionId: string): Promise<void> => {
  await httpClient.delete(`/chat/sessions/${pathSegment(sessionId)}`);
};

/**
 * Get user's support tickets
 *
 * @param statusFilter - Optional status filter (open, in_progress, resolved, closed)
 * @param page - Page number (default: 1)
 * @param limit - Items per page (default: 20)
 * @returns TicketsListResponse with list of tickets
 */
export const getSupportTickets = async (
  statusFilter?: string,
  page: number = 1,
  limit: number = 20
): Promise<TicketsListResponse> => {
  try {
    const params = {
      page,
      limit,
      ...(statusFilter && { status_filter: statusFilter }),
    };

    // Backend endpoint returns { tickets, total, page, limit } - map to the
    // { data, total_records, total_pages } shape callers expect.
    const response = await httpClient.get<{
      tickets: SupportTicket[];
      total: number;
      page: number;
      limit: number;
    }>("/tickets/list", { params });

    const { tickets, total, page: responsePage, limit: responseLimit } = response.data;

    return {
      data: tickets,
      page: responsePage,
      limit: responseLimit,
      total_records: total,
      total_pages: Math.ceil(total / responseLimit),
    };
  } catch (error: unknown) {
    console.error("Failed to get support tickets:", error);

    if (errorStatus(error) === 401) {
      throw new Error("Authentication required to view tickets.");
    }

    throw error;
  }
};

/**
 * Get a single ticket by ID -- used for the ?ticket= deep link from the
 * support-team notification email's "View Tickets" button. The backend
 * allows the ticket's owner OR support staff (moderator/admin/superadmin)
 * to view it; a plain 403 means the caller is neither (most likely: not
 * logged in as staff yet).
 *
 * Backend endpoint: GET /api/v1/tickets/{ticket_id}
 */
export const getTicketDetails = async (ticketId: string): Promise<SupportTicket> => {
  const response = await httpClient.get<SupportTicket>(`/tickets/${pathSegment(ticketId)}`);
  return response.data;
};

/**
 * Escalate a chat issue to a support ticket
 *
 * Backend endpoint: POST /api/v1/tickets/create
 * Accepts JSON body with ticket details
 * Authentication: JWT Bearer token via httpOnly cookies (for authenticated users)
 *
 * @param request - Escalation request with issue details
 * @returns EscalationResponse with ticket details
 */
// Authenticated users: backend expects AuthenticatedTicketCreate
// (no email/user_type/name/verification_token - user comes from the session cookie)
// Guest users: backend expects GuestTicketCreate
const buildTicketBody = (request: EscalationRequest, forAuthenticated: boolean) =>
  forAuthenticated
    ? {
        subject: request.issue_title,
        description: request.issue_description,
        affected_feature: mapFeatureToBackend(request.issue_category),
        priority: mapPriorityToBackend(request.issue_details?.priority),
        ...(request.issue_details?.issue_type && {
          issue_type: request.issue_details.issue_type
        }),
        ...(request.issue_details?.steps_to_reproduce && {
          steps_to_reproduce: request.issue_details.steps_to_reproduce
        }),
        ...(request.attachment_ids?.length && { attachment_ids: request.attachment_ids }),
        ...(request.issue_details?.original_question && {
          original_question: request.issue_details.original_question
        }),
        ...(request.issue_details?.chatbot_answer && {
          chatbot_answer: request.issue_details.chatbot_answer
        }),
      }
    : {
        subject: request.issue_title,
        description: request.issue_description,
        affected_feature: mapFeatureToBackend(request.issue_category),
        email: request.contact_email,
        user_type: request.issue_details?.user_type || 'other',
        name: request.issue_details?.requester_name,
        priority: mapPriorityToBackend(request.issue_details?.priority),
        ...(request.issue_details?.issue_type && {
          issue_type: request.issue_details.issue_type
        }),
        ...(request.issue_details?.steps_to_reproduce && {
          steps_to_reproduce: request.issue_details.steps_to_reproduce
        }),
        ...(request.attachment_ids?.length && { attachment_ids: request.attachment_ids }),
        ...(request.issue_details?.original_question && {
          original_question: request.issue_details.original_question
        }),
        ...(request.issue_details?.chatbot_answer && {
          chatbot_answer: request.issue_details.chatbot_answer
        }),
      };

// Backend error responses are wrapped as {success: false, error: {message, error_code}},
// not FastAPI's default {detail: "..."} - unwrap whichever shape shows up.
function extractBackendMessage(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const body = data as { error?: { message?: unknown }; detail?: unknown; message?: unknown };
  for (const candidate of [body.error?.message, body.detail, body.message]) {
    if (typeof candidate === "string" && candidate) return candidate;
  }
  return undefined;
}

/**
 * Upload a single screenshot/file to attach to a support ticket.
 *
 * Deliberately separate from escalateToSupport: works for guests and
 * authenticated users alike (no auth required), and succeeds or fails
 * independently of ticket creation -- a failed upload simply means that
 * one file isn't attached; the ticket can still be raised without it.
 *
 * Backend endpoint: POST /api/v1/tickets/attachments/upload (multipart/form-data)
 */
export const uploadTicketAttachment = async (
  file: File
): Promise<TicketAttachmentUploadResponse> => {
  const formData = new FormData();
  formData.append('file', file);

  // httpClient's underlying axios instance sets a default
  // 'Content-Type: application/json' header on every request (see
  // src/lib/http.ts) -- that default wins over axios's automatic
  // multipart-boundary detection unless explicitly overridden per-request,
  // so a FormData body sent without this override goes out mislabeled as
  // JSON. The backend then fails to parse `file` out of the body, the
  // upload throws, and (by design, see ChatApp.tsx's Promise.allSettled)
  // the ticket is still created -- just silently without the attachment.
  // Setting Content-Type to undefined here removes the inherited header so
  // the browser/axios can generate the correct multipart boundary itself.
  const response = await httpClient.post<TicketAttachmentUploadResponse>(
    '/tickets/attachments/upload',
    formData,
    { headers: { 'X-Skip-Auth-Redirect': 'true', 'Content-Type': undefined } }
  );
  return response.data;
};

/**
 * URL of the owner/staff attachment route. Not for a plain <a href>: that
 * gets 403 once the access cookie expires (see
 * openOrDownloadTicketAttachment, which every in-app caller uses). Guest
 * tickets use the backend's own view_url instead.
 */
export const getTicketAttachmentUrl = (ticketId: string, attachmentId: string): string =>
  `${httpClient.defaults.baseURL}/tickets/${pathSegment(ticketId)}/attachments/${pathSegment(attachmentId)}`;

const triggerBlobDownload = (objectUrl: string, filename: string) => {
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
};

// Explicit allowlist, not a startsWith('image/') prefix match: the preview
// tab is navigated to a same-origin blob URL (URL.createObjectURL inherits
// the app's own origin), so letting it preview inline is only safe for
// formats that cannot embed/execute script -- image/svg+xml can carry a
// <script> or event-handler attribute, which would then run with the app's
// own cookies, storage, and credentialed fetch access. Matches exactly what
// the upload form itself accepts (.png/.jpg/.jpeg/.pdf) -- nothing else is
// ever a legitimate attachment in the first place.
const PREVIEWABLE_CONTENT_TYPES = new Set(['image/png', 'image/jpeg', 'application/pdf']);

/**
 * Open (image/PDF preview) or download an authenticated ticket attachment.
 * Deliberately NOT a plain <a href> to GET /tickets/{id}/attachments/{id}:
 * that endpoint returns 403 "Please log in to view attachments" -- not 401
 * -- whenever the access-token cookie is missing or has expired (its
 * 30-minute TTL is normally invisible because httpClient's response
 * interceptor silently refreshes+retries on 401; it explicitly does NOT do
 * that for 403, which it also uses to mean "tenant mismatch" elsewhere). A
 * raw anchor navigation bypasses that interceptor entirely, so an otherwise
 * legitimate, already-logged-in ticket owner who simply hasn't made another
 * API call in the last half hour gets told to log in. Fetching through
 * httpClient and retrying once via the same refresh-token flow the
 * interceptor itself uses (refreshAccessToken) fixes that without touching
 * the backend's authorization check at all -- a genuinely unauthenticated
 * or unauthorized caller still gets rejected after the retry.
 */
export const openOrDownloadTicketAttachment = async (
  ticketId: string,
  attachmentId: string,
  filename: string,
): Promise<void> => {
  const url = `/tickets/${pathSegment(ticketId)}/attachments/${pathSegment(attachmentId)}`;
  const fetchBlob = () => httpClient.get<Blob>(url, { responseType: 'blob' });

  // Opened synchronously, before any `await`, so the browser still treats
  // it as a direct result of the user's click rather than a blocked popup,
  // even though the blob that fills it in arrives after an async fetch.
  //
  // Deliberately NOT passing the 'noopener' feature to window.open: per the
  // HTML spec, a 'noopener' open returns null for the new window reference
  // (the tab still opens, but there's nothing left to navigate to or close)
  // -- every use of previewTab below would be a no-op, so images/PDFs never
  // actually preview and a blank about:blank tab is left open on every
  // click. Setting .opener = null immediately after getting the reference
  // achieves the same "new tab can't reach back into window.opener"
  // protection, without losing the reference this function needs.
  const previewTab = window.open('', '_blank');
  if (previewTab) previewTab.opener = null;

  try {
    let response;
    try {
      response = await fetchBlob();
    } catch (error: unknown) {
      if (errorStatus(error) === 403 && isUserAuthenticated()) {
        await refreshAccessToken();
        response = await fetchBlob();
      } else {
        throw error;
      }
    }

    const contentType = String(response.headers?.['content-type'] || response.data.type || '');
    // Media type only, before any ';' parameter (e.g. "application/pdf;
    // charset=binary") -- a strict equality check on the raw header was
    // silently sending real PDFs with extra parameters to download instead
    // of preview.
    const mediaType = contentType.split(';')[0].trim().toLowerCase();
    const objectUrl = URL.createObjectURL(response.data);
    const isPreviewable = PREVIEWABLE_CONTENT_TYPES.has(mediaType);

    if (isPreviewable && previewTab) {
      previewTab.location.href = objectUrl;
    } else {
      previewTab?.close();
      triggerBlobDownload(objectUrl, filename);
    }
    // Revoke later -- the new tab/download needs time to actually load the
    // blob URL before it's freed.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  } catch (error) {
    previewTab?.close();
    throw error;
  }
};

export const escalateToSupport = async (
  request: EscalationRequest
): Promise<EscalationResponse> => {
  // Use the correct backend endpoint for ticket creation
  const endpoint = '/tickets/create';

  // Prepare headers with verification token if available
  const headers: Record<string, string> = {
    // Don't auto-logout on 401 — let the application handle it
    'X-Skip-Auth-Redirect': 'true',
  };
  if (request.issue_details?.verification_token) {
    headers['X-Verification-Token'] = request.issue_details.verification_token;
  }

  // isUserAuthenticated() is a local heuristic (token-refresh timestamp) that
  // can disagree with the backend's real httpOnly session cookie - a stale
  // cookie can outlive it, or the cookie can already be gone while the
  // timestamp hasn't expired yet. Send our best guess, and if the backend
  // reports the shape doesn't match the real session, retry once with the
  // other shape instead of failing the whole submission.
  let authenticated = request.authenticated ?? isUserAuthenticated();

  const attempt = async (forAuthenticated: boolean) => {
    const ticketBody = buildTicketBody(request, forAuthenticated);
    // Never log `headers`: it carries the X-Verification-Token.
    logger.debug('[escalateToSupport] Submitting ticket:', {
      url: endpoint,
      authenticatedShape: forAuthenticated,
      hasToken: !!request.issue_details?.verification_token,
    });
    return httpClient.post<EscalationResponse>(endpoint, ticketBody, { headers });
  };

  try {
    let response;
    try {
      response = await attempt(authenticated);
    } catch (error: unknown) {
      const backendMessage: string = extractBackendMessage(errorData(error)) || '';
      const shapeMismatch =
        errorStatus(error) === 400 &&
        (backendMessage.includes('Authenticated users must provide') ||
          backendMessage.includes('Guest users must provide'));

      if (shapeMismatch) {
        authenticated = !authenticated;
        response = await attempt(authenticated);
      } else {
        throw error;
      }
    }

    logger.debug('[escalateToSupport] Success:', response.data);
    return response.data;
  } catch (error: unknown) {
    const status = errorStatus(error);
    console.error("Failed to escalate to support:", error);
    console.error("Error details:", {
      status,
      message: extractBackendMessage(errorData(error)) || errorMessage(error),
      url: isAxiosError(error) ? error.response?.config?.url : undefined,
      data: errorData(error),
    });

    if (status === 401 || status === 403) {
      // Don't show auth error message - just re-throw for frontend to handle silently
      throw error;
    }

    if (status === 404) {
      const backendMessage = extractBackendMessage(errorData(error));
      throw new Error(
        backendMessage || "Ticket creation endpoint is not available on the backend. Please check if the backend is running and has the required endpoint implemented."
      );
    }

    if (status === 400) {
      const backendMessage = extractBackendMessage(errorData(error));
      throw new Error(
        backendMessage || "Invalid escalation request. Please check your input."
      );
    }

    if (!isAxiosError(error) || !error.response) {
      throw new Error(
        "Unable to connect to the backend service. Please ensure the backend is running."
      );
    }

    // Generic error with backend message if available
    const backendMessage = extractBackendMessage(errorData(error)) || errorMessage(error);
    throw new Error(
      `Failed to create ticket: ${backendMessage}`
    );
  }
};

/**
 * Cancel a support ticket the authenticated caller owns.
 *
 * Backend endpoint: PATCH /api/v1/tickets/{ticket_id}/status
 * The only transition this supports is open/in_progress/waiting_user ->
 * cancelled; the backend rejects anything else with 409 (already
 * resolved/closed/cancelled) or 400 (any target status other than
 * 'cancelled' -- this isn't a general status editor).
 *
 * @param ticketId - The ticket_id (e.g. "CB-00001") to cancel
 * @returns The updated ticket document, with status now 'cancelled'
 */
export const cancelTicket = async (ticketId: string): Promise<SupportTicket> => {
  try {
    const response = await httpClient.patch<SupportTicket>(
      `/tickets/${pathSegment(ticketId)}/status`,
      { status: "cancelled" }
    );
    return response.data;
  } catch (error: unknown) {
    console.error("Failed to cancel ticket:", error);

    const httpStatus = errorStatus(error);
    const backendMessage = extractBackendMessage(errorData(error));

    if (httpStatus === 401 || httpStatus === 403) {
      throw new Error(backendMessage || "You don't have permission to cancel this ticket.");
    }

    if (httpStatus === 404) {
      throw new Error(backendMessage || "Ticket not found.");
    }

    if (httpStatus === 409) {
      throw new Error(backendMessage || "This ticket can no longer be cancelled.");
    }

    throw new Error(backendMessage || errorMessage(error) || "Failed to cancel ticket. Please try again.");
  }
};

/**
 * Get feature cost information (public, no auth required)
 *
 * @returns Object with feature costs
 */
export const getFeatureCosts = async (): Promise<Record<string, unknown>> => {
  try {
    const response = await httpClient.get<Record<string, unknown>>("/credits/costs");
    return response.data;
  } catch (error: unknown) {
    console.error("Failed to get feature costs:", error);
    throw error;
  }
};

/**
 * Get billing summary (requires authentication)
 *
 * @returns Object with subscription, billing, and credits data
 */
export const getBillingSummary = async (): Promise<Record<string, unknown>> => {
  try {
    const response = await httpClient.get<Record<string, unknown>>("/billing/summary");
    return response.data;
  } catch (error: unknown) {
    console.error("Failed to get billing summary:", error);

    if (errorStatus(error) === 401) {
      throw new Error("Authentication required to view billing information.");
    }

    throw error;
  }
};

/**
 * Get list of invoices (requires authentication)
 *
 * @param page - Page number (default: 1)
 * @param limit - Items per page (default: 20)
 * @param statusFilter - Optional status filter
 * @returns Object with paginated invoices
 */
export const getInvoices = async (
  page: number = 1,
  limit: number = 20,
  statusFilter?: string
): Promise<Record<string, unknown>> => {
  try {
    const params = {
      page,
      limit,
      ...(statusFilter && { status_filter: statusFilter }),
    };

    const response = await httpClient.get<Record<string, unknown>>("/invoices", { params });
    return response.data;
  } catch (error: unknown) {
    console.error("Failed to get invoices:", error);

    if (errorStatus(error) === 401) {
      throw new Error("Authentication required to view invoices.");
    }

    throw error;
  }
};

/**
 * Get specific invoice details (requires authentication)
 *
 * @param invoiceId - Invoice ID
 * @returns Invoice details
 */
export const getInvoiceDetails = async (invoiceId: string): Promise<Record<string, unknown>> => {
  try {
    const response = await httpClient.get<Record<string, unknown>>(`/invoices/${invoiceId}`);
    return response.data;
  } catch (error: unknown) {
    console.error(`Failed to get invoice ${invoiceId}:`, error);
    const status = errorStatus(error);

    if (status === 404) {
      throw new Error("Invoice not found.");
    }

    if (status === 403) {
      throw new Error("You do not have access to this invoice.");
    }

    if (status === 401) {
      throw new Error("Authentication required.");
    }

    throw error;
  }
};

/**
 * Request to send OTP for ticket verification
 */
export interface SendTicketOtpRequest {
  email: string;
}

/**
 * Response when OTP is sent
 */
export interface SendTicketOtpResponse {
  success: boolean;
  message: string;
  otp_id?: string;
}

/**
 * Request to verify OTP
 */
export interface VerifyTicketOtpRequest {
  email: string;
  otp: string;
}

/**
 * Response when OTP is verified
 */
export interface VerifyTicketOtpResponse {
  success: boolean;
  verified: boolean;
  message: string;
  token?: string;
}

/**
 * Send OTP to user email for ticket verification
 * Used for unauthenticated users to verify email before creating tickets
 *
 * @param request - Email address to send OTP to
 * @returns Success message with OTP ID
 */
export const sendTicketOtp = async (
  request: SendTicketOtpRequest
): Promise<SendTicketOtpResponse> => {
  try {
    const response = await httpClient.post<SendTicketOtpResponse>(
      "/chat/ticket/send-otp",
      request,
      {
        headers: {
          'X-Skip-Auth-Redirect': 'true',
        },
      }
    );

    return response.data;
  } catch (error: unknown) {
    console.error("Failed to send OTP:", error);

    if (errorStatus(error) === 404) {
      console.error("Backend endpoint /api/v1/chat/ticket/send-otp not found");
      throw new Error(
        "OTP service is not available. Please contact support or try again later."
      );
    }

    throw new Error(
      extractBackendMessage(errorData(error)) || "Failed to send OTP to email"
    );
  }
};

/**
 * Verify OTP sent to user email
 * Used for unauthenticated users to complete ticket creation
 *
 * @param request - Email and OTP code
 * @returns Verification token if successful
 */
export const verifyTicketOtp = async (
  request: VerifyTicketOtpRequest
): Promise<VerifyTicketOtpResponse> => {
  try {
    const response = await httpClient.post<VerifyTicketOtpResponse>(
      "/chat/ticket/verify-otp",
      request,
      {
        headers: {
          'X-Skip-Auth-Redirect': 'true',
        },
      }
    );

    return response.data;
  } catch (error: unknown) {
    console.error("Failed to verify OTP:", error);

    if (errorStatus(error) === 404) {
      console.error("Backend endpoint /api/v1/chat/ticket/verify-otp not found");
      throw new Error(
        "OTP verification service is not available. Please contact support or try again later."
      );
    }

    throw new Error(
      extractBackendMessage(errorData(error)) || "Invalid or expired OTP"
    );
  }
};

const chatbotApi = {
  sendChatMessage,
  getSupportTickets,
  getTicketDetails,
  uploadTicketAttachment,
  getTicketAttachmentUrl,
  openOrDownloadTicketAttachment,
  escalateToSupport,
  getFeatureCosts,
  getBillingSummary,
  getInvoices,
  getInvoiceDetails,
  sendTicketOtp,
  verifyTicketOtp,
};

export default chatbotApi;
