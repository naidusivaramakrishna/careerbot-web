/**
 * Contract of POST /api/v1/assistant/turn (careerbot-api app/modules/assistant/contract.py).
 *
 * The server owns the conversation: the client sends what the person did (typed text, or the
 * id of a button the server offered) and renders what comes back. Who the person is, and which
 * tenant they are in, is never sent -- the server knows it from the session cookie.
 */
export interface TurnContext {
  page?: string;
  job_id?: string;
}

export interface TurnRequestBody {
  /** Idempotency key: a retry with the same id returns the stored reply instead of running the turn twice. */
  request_id: string;
  session_id?: string;
  text?: string;
  button_id?: string;
  context?: TurnContext;
}

export interface TurnMessage {
  id: string;
  text: string;
  /** Knowledge-base topic ids ("domain.intent") the text came from. */
  citations: string[];
  /** The source to show under a reviewed answer, built by the server from the topic. */
  source?: string | null;
}

export interface TurnButton {
  id: string;
  label: string;
  /** "card": one of a menu's main choices; "primary": the one solid button; else a reply chip. */
  style?: 'card' | 'chip' | 'primary';
}

export interface TurnAction {
  type: 'deep_link' | 'ticket_form';
  id: string;
  label?: string | null;
  /** deep_link: an in-app path. */
  url?: string | null;
  /** ticket_form: login_access | general. */
  category?: string | null;
  /** ticket_form: the person's own words. */
  prefill?: string | null;
  /** ticket_form: open the form straight away. */
  open?: boolean;
  /** ticket_form: suggested ticket category id. */
  topic?: string | null;
  /** ticket_form: what the person was last told (passed to support with the ticket). */
  last_answer?: string | null;
}

/** One card of the features carousel. */
export interface FeatureCard {
  id: string;
  title: string;
  text: string;
  citations: string[];
  source?: string | null;
  actions: TurnAction[];
}

/** What the ticket form is opened with. */
export interface TicketRequest {
  category: string;
  prefill: string;
  topic?: string | null;
  lastAnswer?: string | null;
}

export interface TurnResponse {
  session_id: string;
  request_id: string;
  messages: TurnMessage[];
  buttons: TurnButton[];
  actions: TurnAction[];
  requires_login: boolean;
  features?: FeatureCard[];
}

export type FeedbackValue = 'up' | 'down';
export type FeedbackReason = 'did_not_answer' | 'wrong_info' | 'too_long' | 'other';

export interface FeedbackBody {
  session_id: string;
  message_id: string;
  value: FeedbackValue;
  reason?: FeedbackReason;
}

/** A ticket raised from inside the chat (wireframe S8). Only what the server confirmed. */
export interface TicketConfirmation {
  number: string;
  topic: string;
  /** The server's expected response time, when it gives one. Never invented here. */
  responseTime: string | null;
  signedIn: boolean;
  attachmentFailed: boolean;
}

/** One line of the transcript, as the UI shows it. */
export type ChatEntry =
  | { key: string; role: 'user'; text: string }
  | { key: string; role: 'ticket'; ticket: TicketConfirmation }
  | {
      key: string;
      role: 'bot';
      messages: TurnMessage[];
      buttons: TurnButton[];
      actions: TurnAction[];
      requiresLogin: boolean;
      features?: FeatureCard[];
    };
