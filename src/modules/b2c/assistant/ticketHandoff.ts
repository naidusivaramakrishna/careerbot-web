import { MAX_TICKET_QA_CHARS, TICKET_CONTEXT_PARAM, stashTicketContext } from '@/modules/b2c/support-chat/doors/ticketCategories';

/**
 * Where "open the ticket form" goes. Same destinations the existing chatbot uses: guests to the guest
 * portal (which only accepts login / access tickets -- the server already told the person so before
 * offering the form), signed-in users to the dashboard Support Center. The person's own words travel
 * in sessionStorage (not the URL, which lands in history and access logs); ?question= is only the
 * fallback when sessionStorage is unavailable.
 */
export function buildTicketHref(signedIn: boolean, prefill: string): string {
  const question = (prefill || '').slice(0, MAX_TICKET_QA_CHARS);
  const params = new URLSearchParams();
  if (signedIn) {
    params.set('tab', 'tickets');
    params.set('raise', '1');
  }
  if (question) {
    const contextId = stashTicketContext(question, '');
    if (contextId) params.set(TICKET_CONTEXT_PARAM, contextId);
    else params.set('question', question);
  }
  const query = params.toString();
  return `${signedIn ? '/dashboard/support-history' : '/support/tickets/new'}${query ? `?${query}` : ''}`;
}

/** The sign-in page, returning to where the person was (the app's existing login trigger). */
export function buildSignInHref(returnTo: string): string {
  return `/?showLogin=true&next=${encodeURIComponent(returnTo)}`;
}
