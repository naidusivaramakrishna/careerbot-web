"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  CircleCheck,
  MessageSquareText,
  MessagesSquare,
  Plus,
  Search,
  Ticket as TicketIcon,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  escalateToSupport,
  uploadTicketAttachment,
  type TicketAttachmentSummary,
} from "@/modules/b2c/support-chat/chatbotApi";
import { getProfile } from "@/modules/candidate-features/profile/userApi";
import {
  TICKET_CATEGORIES,
  FEATURE_ISSUE_TYPES,
  MAX_TICKET_ATTACHMENTS,
  MAX_TICKET_ATTACHMENT_BYTES,
  MAX_TICKET_SUBJECT_CHARS,
  TICKET_CONTEXT_PARAM,
  readTicketContext,
  clearTicketContext,
} from "@/modules/b2c/support-chat/ticketCategories";
import TicketAttachmentLink from "@/modules/b2c/support-chat/components/TicketAttachmentLink";
import ConversationHistorySection from "@/modules/b2c/dashboard/components/support-history/ConversationHistorySection";
import MyTicketsSection from "@/modules/b2c/dashboard/components/support-history/MyTicketsSection";

type DashboardView = "overview" | "tickets";

const NAV_ITEMS: { id: DashboardView; label: string; icon: React.ElementType }[] = [
  { id: "overview", label: "Support Center", icon: MessageSquareText },
  { id: "tickets", label: "My Tickets", icon: TicketIcon },
];

const describeError = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback;

const getHttpStatus = (error: unknown): number | undefined =>
  typeof error === "object" && error !== null && "response" in error
    ? (error as { response?: { status?: number } }).response?.status
    : undefined;

// Same logic ChatApp.tsx and the guest ticket portal use to derive a ticket
// subject from the question that preceded an unhelpful answer -- duplicated
// here (not imported) since it's a small pure text helper, not shared
// business logic.
const firstSentence = (text: string): string => {
  const firstLine = text.split("\n")[0];

  const match = firstLine.match(/^.{20,}?[.!?](?=\s|$)/);
  if (match) return match[0].trim();

  if (firstLine.length >= 20) return firstLine.trim();

  if (text.length > 160) {
    const truncated = text.substring(0, 160);
    const lastSpace = truncated.lastIndexOf(" ");
    if (lastSpace > 20) return truncated.substring(0, lastSpace).trim() + "…";
  }

  return text.trim();
};

const MIN_SUBJECT_LENGTH = 5;
const MIN_DESCRIPTION_LENGTH = 20;

type FieldErrors = Partial<Record<"category" | "subject" | "description", string>>;

export default function SupportHistoryPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeView, setActiveView] = useState<DashboardView>(() =>
    searchParams.get("tab") === "tickets" ? "tickets" : "overview"
  );
  const [searchQuery, setSearchQuery] = useState("");
  // Receives ?raise=1 (open the create-ticket form at once) plus the
  // original Q&A, for the subject prefill: the chatbot's "Raise a support
  // ticket" entry points send signed-in users here (ChatApp.tsx
  // redirectToTicketPage), with the Q&A in sessionStorage (?ctx=) or, when
  // that failed, ?question=&answer= -- same hand-off as /support/tickets/new.
  //
  // This is state, not a plain one-time read, specifically so it can be
  // CLEARED (see clearRaiseContext below): without that, the question/
  // answer captured from the URL would stick around for the rest of the
  // page visit and get attached to every later ticket too -- including
  // ones opened via the unrelated "Create Ticket" button for a completely
  // different issue.
  //
  // Read after mount, not in a state initializer: this page is
  // server-rendered and sessionStorage exists only in the browser, so an
  // initializer gave the server an empty prefill and the client the stored
  // one (a hydration mismatch). The create-ticket form waits for this read
  // (raiseContextReady) because it takes its subject prefill once, at mount.
  const [raiseContext, setRaiseContext] = useState<{ question: string; answer: string } | null>(null);
  const [raiseContextReady, setRaiseContextReady] = useState(false);
  useEffect(() => {
    // Capped defensively here too (readTicketContext caps; ChatApp.tsx
    // already caps before handing them over) -- this page must not trust
    // the query string alone. Only a non-empty read is applied: a re-run
    // after the hand-off was cleared (or the params stripped) must not
    // drop the context already captured.
    const { question, answer } = readTicketContext(searchParams);
    if (question || answer) setRaiseContext({ question, answer });
    // One-time hand-off: drop the stored Q&A once read.
    clearTicketContext(searchParams);
    setRaiseContextReady(true);
  }, [searchParams]);
  const [autoRaise] = useState(() => searchParams.get("raise") === "1");
  // Lifted to page level so the Create Ticket action is reachable from both
  // the sidebar nav item and the main content's header button.
  const [showCreateForm, setShowCreateForm] = useState(autoRaise);

  // Drops raise/question/answer from the URL (keeping any other param,
  // e.g. ?tab=) so refreshing or going back never reopens the create-ticket
  // form with stale prefill -- the URL otherwise keeps them forever, since
  // nothing else ever removes them.
  const stripRaiseParamsFromUrl = () => {
    if (
      !searchParams.has("raise") &&
      !searchParams.has("question") &&
      !searchParams.has("answer") &&
      !searchParams.has(TICKET_CONTEXT_PARAM)
    ) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete("raise");
    next.delete("question");
    next.delete("answer");
    next.delete(TICKET_CONTEXT_PARAM);
    const query = next.toString();
    router.replace(`/dashboard/support-history${query ? `?${query}` : ""}`);
  };

  const clearRaiseContext = () => {
    setRaiseContext(null);
    stripRaiseParamsFromUrl();
  };
  // Bumped after a successful creation so an already-mounted
  // SupportTicketsSection remounts and refetches -- if the ticket was
  // created while on the Support Center view instead, that section simply
  // fetches fresh data the next time it mounts, same as today.
  const [ticketsRefreshKey, setTicketsRefreshKey] = useState(0);

  // Bumped when the signed-in account actually changes (detected the same
  // way ChatApp.tsx does: a storage event on the auth keys, or the tab
  // regaining focus). Used as part of both sections' `key` below, so React
  // unmounts and remounts them on a switch -- without this, a second
  // account signing in from another tab would leave this page showing the
  // FIRST account's conversations/tickets, and any ticket created here
  // would be filed under the account whose cookie is now active, not the
  // one still displayed as "Submitting as". Also closes any open
  // create-ticket modal, since it isn't safe to let a submission in flight
  // land under a different account than the one that opened it.
  const [accountGeneration, setAccountGeneration] = useState(0);
  const knownEmailRef = useRef<string | null>(null);
  // Set when a check fails before any baseline exists: the sections may
  // have loaded under an account we never identified, so the first
  // successful read afterwards refetches them instead of being trusted.
  const baselineMissedRef = useRef(false);
  // storage and visibilitychange can both fire checkAccount back-to-back,
  // and their getProfile requests can resolve out of order -- without a
  // sequence number, a slow OLDER check resolving after a fast NEWER one
  // would overwrite knownEmailRef with its stale read, re-detecting (or
  // masking) a switch on every check after. Same pattern as ChatApp.tsx's
  // checkAuthStatus (authCheckSeqRef/answeredAuthCheckRef).
  const checkSeqRef = useRef(0);
  const answeredCheckSeqRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const checkAccount = async () => {
      const checkSeq = ++checkSeqRef.current;
      try {
        const profile = await getProfile({ skipAuthRedirect: true });
        if (cancelled) return;
        // A newer check already produced a definite answer -- this one's
        // result is stale by the time it arrived, discard it.
        if (checkSeq < answeredCheckSeqRef.current) return;
        answeredCheckSeqRef.current = checkSeq;
        const email = profile?.email || null;
        if (knownEmailRef.current && email && knownEmailRef.current !== email) {
          setAccountGeneration((g) => g + 1);
          setShowCreateForm(false);
          clearRaiseContext();
        } else if (!knownEmailRef.current && email && baselineMissedRef.current) {
          setAccountGeneration((g) => g + 1);
        }
        if (email) baselineMissedRef.current = false;
        knownEmailRef.current = email;
      } catch {
        if (!knownEmailRef.current) baselineMissedRef.current = true;
        // Signed out, or the check itself failed -- neither is treated as
        // a confirmed switch to a DIFFERENT account here, and (being
        // inconclusive) never marks this sequence number as answered, so
        // it can't block a different in-flight check from applying its
        // own result once it resolves.
      }
    };
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "access_token" || e.key === "user_email" || e.key === "token_last_refreshed_at") {
        checkAccount();
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") checkAccount();
    };
    checkAccount();
    window.addEventListener("storage", handleStorageChange);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      cancelled = true;
      window.removeEventListener("storage", handleStorageChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex min-h-screen bg-gradient-to-b from-[#f7f9fd] to-[#f1f4f9] text-gray-950">
      <aside className="flex w-16 shrink-0 flex-col border-r border-gray-200/80 bg-white px-2 py-5 sm:w-64 sm:px-4">
        <Link
          href="/dashboard"
          className="mb-4 inline-flex items-center gap-1.5 px-1 text-xs font-bold text-gray-400 transition hover:text-[#2557a7]"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">Dashboard</span>
        </Link>

        <div className="mb-6 flex items-center gap-2 px-1">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#3a73c9] to-[#2557a7] text-white shadow-[0_6px_16px_rgba(37,87,167,0.3)]">
            <Bot className="h-[18px] w-[18px]" />
          </span>
          <span className="hidden text-base font-black tracking-[-0.02em] text-gray-950 sm:inline">CareerBot</span>
        </div>

        <nav className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                title={item.label}
                aria-current={isActive ? "page" : undefined}
                className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-black transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7]/40 ${
                  isActive ? "bg-[#eef4ff] text-[#2557a7]" : "text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                }`}
              >
                {isActive && (
                  <span aria-hidden className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-[#2557a7]" />
                )}
                <Icon className="h-[18px] w-[18px] shrink-0 transition-transform duration-150 group-hover:scale-110 motion-reduce:transform-none" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto hidden flex-col items-center rounded-2xl border border-[#e3ecfb] bg-gradient-to-b from-[#f5f8ff] to-white px-4 py-5 text-center shadow-sm sm:flex">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#2557a7] shadow-sm ring-1 ring-[#d9e5f8]">
            <MessagesSquare className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-black text-gray-950">Need help?</p>
          <p className="mt-0.5 text-xs text-gray-500">We&apos;re here for you</p>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        <div className="mx-auto max-w-5xl space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="group relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 transition-colors group-focus-within:text-[#2557a7]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversations or tickets…"
                aria-label="Search conversations or tickets"
                className="h-11 w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-3 text-sm text-gray-700 shadow-sm transition duration-150 placeholder:text-gray-400 focus:border-[#2557a7] focus:outline-none focus:ring-4 focus:ring-[#2557a7]/10"
              />
            </div>
            <button
              onClick={() => {
                // A fresh, unrelated ticket -- never reuses whatever
                // question/answer brought the user here originally.
                clearRaiseContext();
                setShowCreateForm(true);
              }}
              className="group inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#2f68c0] to-[#2557a7] px-5 text-sm font-black text-white shadow-[0_12px_28px_rgba(37,87,167,0.25)] transition duration-150 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_rgba(37,87,167,0.32)] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#2557a7]/30 active:translate-y-0 motion-reduce:transform-none"
            >
              <Plus className="h-4 w-4 transition-transform duration-150 group-hover:rotate-90 motion-reduce:transform-none" />
              Create Ticket
            </button>
          </div>

          {activeView === "overview" ? (
            <ConversationHistorySection
              key={accountGeneration}
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery("")}
            />
          ) : (
            <MyTicketsSection
              key={`${accountGeneration}-${ticketsRefreshKey}`}
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery("")}
            />
          )}
        </div>
      </main>

      {showCreateForm && raiseContextReady && (
        <RaiseTicketModal
          originalQuestion={raiseContext?.question || ""}
          chatbotAnswer={raiseContext?.answer || ""}
          onClose={() => {
            setShowCreateForm(false);
            clearRaiseContext();
          }}
          onCreated={() => {
            setShowCreateForm(false);
            clearRaiseContext();
            setTicketsRefreshKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}

// The conversation list lives in ./_components/ConversationHistorySection.

/* ══════════════════════════════════════════════════════════════
   SUPPORT TICKETS
══════════════════════════════════════════════════════════════ */

// The ticket list, filters, pagination and details dialog live in ./_components/MyTicketsSection.

function RaiseTicketModal({
  originalQuestion = "",
  chatbotAnswer = "",
  onClose,
  onCreated,
}: {
  originalQuestion?: string;
  chatbotAnswer?: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState("");
  const [issueType, setIssueType] = useState("");
  const [priority, setPriority] = useState<1 | 2>(1);
  // Prefilled from the chatbot's "Raise a support ticket" context, same as
  // the old in-widget modal and the guest ticket portal both already do --
  // subject is a concise issue title, so it comes from the user's original
  // QUESTION, never the (potentially long) chatbot answer.
  const [subject, setSubject] = useState(() =>
    originalQuestion ? firstSentence(originalQuestion).slice(0, MAX_TICKET_SUBJECT_CHARS) : ""
  );
  const [description, setDescription] = useState("");
  const [stepsToReproduce, setStepsToReproduce] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [attachmentNotice, setAttachmentNotice] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [created, setCreated] = useState<{ ticket_id: string } | null>(null);
  const [successAttachments, setSuccessAttachments] = useState<TicketAttachmentSummary[]>([]);
  // escalateToSupport relies on the httpOnly session cookie, not a captured
  // value -- if the account switches (another tab) between opening this
  // modal and submitting, the cookie now belongs to the NEW account, and
  // the ticket would be filed under them instead of whoever actually filled
  // out the form. Captured at mount so handleSubmit can detect that switch
  // and abort instead of silently misattributing the ticket.
  const authenticatedEmailRef = useRef<string | null>(null);
  // Separate from the ref above being null: true once the signed-in
  // user's email has actually been read successfully at least once. If
  // the mount-time fetch below fails, this stays false and the pre-step
  // check must establish the baseline (or block) instead of silently
  // skipping the switch guard for the rest of the modal's lifetime.
  const accountBaselineConfirmedRef = useRef(false);
  // Keyed by File object identity so a retry (after a failed submit, or an
  // account-check abort) never re-uploads a file that already succeeded.
  const uploadedAttachmentsRef = useRef<Map<File, TicketAttachmentSummary>>(new Map());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const profile = await getProfile({ skipAuthRedirect: true });
        if (!cancelled) {
          setName(profile.full_name || "");
          setEmail(profile.email || "");
          authenticatedEmailRef.current = profile.email || null;
          accountBaselineConfirmedRef.current = true;
        }
      } catch {
        // Submitting as an authenticated user doesn't need these for the
        // ticket body (the backend reads the session cookie) -- they're
        // display-only here, so a failed fetch just leaves them blank.
        // The switch guard's baseline is deliberately left unconfirmed
        // here -- verifyAccountUnchanged below establishes it on the
        // first successful re-check instead of defaulting to "no guard".
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCategoryChange = (value: string) => {
    setCategory(value);
    setIssueType("");
  };

  const handleAttachmentUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      const picked = Array.from(files);
      const tooLarge = picked.filter((f) => f.size > MAX_TICKET_ATTACHMENT_BYTES);
      const fitting = picked.filter((f) => f.size <= MAX_TICKET_ATTACHMENT_BYTES);
      const room = Math.max(0, MAX_TICKET_ATTACHMENTS - attachments.length);
      const overCount = fitting.slice(room);
      const notes: string[] = [];
      if (tooLarge.length > 0) {
        notes.push(`Not attached (larger than 5 MB): ${tooLarge.map((f) => f.name).join(", ")}.`);
      }
      if (overCount.length > 0) {
        notes.push(`You can attach up to ${MAX_TICKET_ATTACHMENTS} files. Not attached: ${overCount.map((f) => f.name).join(", ")}.`);
      }
      setAttachmentNotice(notes.join(" "));
      setAttachments((prev) => [...prev, ...fitting.slice(0, room)]);
      event.target.value = "";
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => {
      uploadedAttachmentsRef.current.delete(prev[index]);
      return prev.filter((_, i) => i !== index);
    });
  };

  const validate = (): boolean => {
    const errors: FieldErrors = {};
    if (!category) errors.category = "Please select an issue category.";
    if (!subject.trim()) errors.subject = "Subject is required.";
    else if (subject.trim().length < MIN_SUBJECT_LENGTH) errors.subject = `Subject must be at least ${MIN_SUBJECT_LENGTH} characters.`;
    if (!description.trim()) errors.description = "Description is required.";
    else if (description.trim().length < MIN_DESCRIPTION_LENGTH) errors.description = `Description must be at least ${MIN_DESCRIPTION_LENGTH} characters.`;
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Re-reads the signed-in account and tells apart three outcomes, since
  // only one of them is actually "the account changed": the check itself
  // failing (network/server error, or the session expired) says nothing
  // about which account is active and must never be reported as a switch;
  // no confirmed baseline existing yet (the mount-time fetch failed) makes
  // this successful read the baseline instead of a false "switch"; and a
  // confirmed baseline that genuinely disagrees with this read.
  const verifyAccountUnchanged = async (): Promise<{ ok: true } | { ok: false; message: string }> => {
    let profile: { email?: string } | null = null;
    try {
      profile = await getProfile({ skipAuthRedirect: true });
    } catch (error) {
      if (getHttpStatus(error) === 401) {
        return { ok: false, message: "You've been signed out. Please sign in again and resubmit this ticket." };
      }
      return { ok: false, message: "Couldn't confirm your account before continuing. Please check your connection and try again." };
    }
    const currentEmail = profile.email || null;
    if (!accountBaselineConfirmedRef.current) {
      authenticatedEmailRef.current = currentEmail;
      accountBaselineConfirmedRef.current = true;
      return { ok: true };
    }
    if (currentEmail !== authenticatedEmailRef.current) {
      return {
        ok: false,
        message: "Your account changed in another tab since you opened this form. Please refresh and submit again to avoid filing this ticket under the wrong account.",
      };
    }
    return { ok: true };
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitError("");
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      // Checked before anything irreversible happens (an upload, or the
      // submission itself) -- catches an already-switched account before
      // a single file is sent under the wrong one.
      const preUploadCheck = await verifyAccountUnchanged();
      if (!preUploadCheck.ok) {
        setSubmitError(preUploadCheck.message);
        return;
      }

      let uploaded: TicketAttachmentSummary[] = [];
      let failedAttachmentNames: string[] = [];
      if (attachments.length > 0) {
        const results = await Promise.allSettled(
          attachments.map(async (file) => {
            const cached = uploadedAttachmentsRef.current.get(file);
            if (cached) return cached;
            const result = await uploadTicketAttachment(file);
            const summary: TicketAttachmentSummary = { attachment_id: result.attachment_id, filename: result.filename };
            uploadedAttachmentsRef.current.set(file, summary);
            return summary;
          }),
        );
        uploaded = results
          .filter((r): r is PromiseFulfilledResult<TicketAttachmentSummary> => r.status === "fulfilled")
          .map((r) => r.value);
        // A failed upload must never silently vanish -- the ticket still
        // goes out without it (resilience), but the submitter needs to know
        // which file(s) didn't make it so they can resend some other way.
        failedAttachmentNames = results
          .map((r, i) => (r.status === "rejected" ? attachments[i].name : null))
          .filter((name): name is string => name !== null);
      }
      const attachmentIds = uploaded.map((a) => a.attachment_id);

      const preSubmitCheck = await verifyAccountUnchanged();
      if (!preSubmitCheck.ok) {
        setSubmitError(preSubmitCheck.message);
        return;
      }

      const response = await escalateToSupport({
        issue_category: category,
        issue_title: subject.trim(),
        issue_description: description.trim(),
        // Signed in: verifyAccountUnchanged just confirmed it with getProfile.
        authenticated: true,
        attachment_ids: attachmentIds.length > 0 ? attachmentIds : undefined,
        issue_details: {
          feature: category,
          issue_type: issueType || undefined,
          priority,
          steps_to_reproduce: stepsToReproduce.trim() || undefined,
          original_question: originalQuestion || undefined,
          chatbot_answer: chatbotAnswer || undefined,
        },
      });
      // Guest tickets get a view_url back per attachment (a single-use,
      // login-free link); authenticated tickets don't (never needed --
      // TicketAttachmentLink falls back to the credentialed fetch for
      // whichever attachment has no view_url).
      const viewUrlByAttachmentId = new Map((response.attachments || []).map((a) => [a.attachment_id, a.view_url]));
      setSuccessAttachments(uploaded.map((a) => ({ ...a, view_url: viewUrlByAttachmentId.get(a.attachment_id) })));
      setCreated({ ticket_id: response.ticket_id });
      toast.success("Support ticket submitted.");
      if (failedAttachmentNames.length > 0) {
        toast.warning(
          `${failedAttachmentNames.length === 1 ? "This file" : "These files"} couldn't be attached: ${failedAttachmentNames.join(", ")}. The ticket was submitted without ${failedAttachmentNames.length === 1 ? "it" : "them"} -- reply to the confirmation email to send it another way.`,
        );
      }
    } catch (err) {
      setSubmitError(describeError(err, "Failed to create ticket. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  // The request keeps running if the form unmounts, and its success view
  // and list refresh would be lost -- so no closing mid-submit.
  const closeUnlessSubmitting = () => {
    if (!isSubmitting) onClose();
  };

  if (created) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
        onKeyDown={(e) => { if (e.key === "Escape") onCreated(); }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ticket-created-modal-title"
          className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-2xl"
        >
          <CircleCheck className="mx-auto h-12 w-12 text-green-600" />
          <h3 id="ticket-created-modal-title" className="mt-4 text-lg font-black text-gray-950">Ticket submitted</h3>
          <p className="mt-2 text-sm text-gray-600">
            Your ticket <strong>{created.ticket_id}</strong> has been raised. Our support team will follow up by email.
          </p>
          {successAttachments.length > 0 && (
            <div className="mt-4 flex flex-col gap-1.5 text-left">
              {successAttachments.map((att) => (
                <TicketAttachmentLink key={att.attachment_id} ticketId={created.ticket_id} attachment={att} />
              ))}
            </div>
          )}
          <button
            autoFocus
            onClick={onCreated}
            className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#2557a7] text-sm font-black text-white transition hover:bg-[#1f4a91]"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      onClick={closeUnlessSubmitting}
      onKeyDown={(e) => { if (e.key === "Escape") closeUnlessSubmitting(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="raise-ticket-modal-title"
        className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <h3 id="raise-ticket-modal-title" className="text-lg font-black text-gray-950">Raise a support ticket</h3>
          <button autoFocus onClick={closeUnlessSubmitting} aria-label="Close" className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
            Submitting as <strong>{name || "your account"}</strong> {email && `(${email})`}
          </div>

          <div>
            <label htmlFor="dash-ticket-category" className="mb-1.5 block text-sm font-semibold text-gray-700">
              Issue category <span className="text-red-500">*</span>
            </label>
            <select
              id="dash-ticket-category"
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value)}
              disabled={isSubmitting}
              className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                fieldErrors.category ? "border-red-400 focus:ring-red-300" : "border-gray-300 focus:ring-[#2557a7]"
              }`}
            >
              <option value="">Select a category…</option>
              {TICKET_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            {fieldErrors.category && <p className="mt-1 text-xs font-semibold text-red-500">{fieldErrors.category}</p>}
          </div>

          <div>
            <label htmlFor="dash-ticket-issue-type" className="mb-1.5 block text-sm font-semibold text-gray-700">
              Feature / Issue Type
            </label>
            <select
              id="dash-ticket-issue-type"
              value={issueType}
              onChange={(e) => setIssueType(e.target.value)}
              disabled={isSubmitting || !category}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2557a7]"
            >
              <option value="">{category ? "Select an issue type…" : "Select a category first"}</option>
              {category && (FEATURE_ISSUE_TYPES[category] || FEATURE_ISSUE_TYPES.other).map((type) => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-gray-700">Priority</label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPriority(1)}
                disabled={isSubmitting}
                className={`flex-1 rounded-lg border px-4 py-2 text-sm font-semibold transition ${
                  priority === 1 ? "border-[#2557a7] bg-[#2557a7] text-white" : "border-gray-300 bg-white text-gray-700"
                }`}
              >
                Normal
              </button>
              <button
                type="button"
                onClick={() => setPriority(2)}
                disabled={isSubmitting}
                className={`flex-1 rounded-lg border px-4 py-2 text-sm font-semibold transition ${
                  priority === 2 ? "border-red-600 bg-red-600 text-white" : "border-gray-300 bg-white text-gray-700"
                }`}
              >
                🔥 Urgent
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="dash-ticket-subject" className="mb-1.5 block text-sm font-semibold text-gray-700">
              Subject <span className="text-red-500">*</span>
            </label>
            <input
              id="dash-ticket-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value.slice(0, MAX_TICKET_SUBJECT_CHARS))}
              maxLength={MAX_TICKET_SUBJECT_CHARS}
              placeholder="Brief summary of your issue"
              disabled={isSubmitting}
              className={`w-full rounded-lg border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                fieldErrors.subject ? "border-red-400 focus:ring-red-300" : "border-gray-300 focus:ring-[#2557a7]"
              }`}
            />
            {fieldErrors.subject && <p className="mt-1 text-xs font-semibold text-red-500">{fieldErrors.subject}</p>}
          </div>

          <div>
            <label htmlFor="dash-ticket-description" className="mb-1.5 block text-sm font-semibold text-gray-700">
              Detailed description <span className="text-red-500">*</span>
            </label>
            <textarea
              id="dash-ticket-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your issue in as much detail as possible"
              rows={5}
              disabled={isSubmitting}
              className={`w-full resize-y rounded-lg border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                fieldErrors.description ? "border-red-400 focus:ring-red-300" : "border-gray-300 focus:ring-[#2557a7]"
              }`}
            />
            {fieldErrors.description && <p className="mt-1 text-xs font-semibold text-red-500">{fieldErrors.description}</p>}
          </div>

          <div>
            <label htmlFor="dash-ticket-steps" className="mb-1.5 block text-sm font-semibold text-gray-700">
              Steps to reproduce <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <textarea
              id="dash-ticket-steps"
              value={stepsToReproduce}
              onChange={(e) => setStepsToReproduce(e.target.value)}
              rows={3}
              disabled={isSubmitting}
              className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2557a7]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-gray-700">
              Attachments <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleAttachmentUpload}
              accept=".png,.jpg,.jpeg,.pdf"
              multiple
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSubmitting}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              📎 Upload screenshot/file
            </button>
            {attachmentNotice && <p role="alert" className="mt-1 text-xs font-semibold text-amber-600">{attachmentNotice}</p>}
            {attachments.length > 0 && (
              <ul className="mt-2 space-y-1">
                {attachments.map((file, index) => (
                  <li key={index} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm">
                    <span className="truncate">{file.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      onClick={() => removeAttachment(index)}
                      disabled={isSubmitting}
                      className="ml-2 text-gray-400 hover:text-red-500"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {submitError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-[#2557a7] py-2.5 text-sm font-black text-white transition hover:bg-[#1f4a91] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Submitting…" : "Submit ticket"}
          </button>
        </form>
      </div>
    </div>
  );
}
