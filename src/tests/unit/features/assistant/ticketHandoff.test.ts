import { describe, it, expect, beforeEach } from 'vitest';
import { buildSignInHref, buildTicketHref } from '@/modules/b2c/assistant/ticketHandoff';
import { ASSISTANT_CORE_ENABLED } from '@/modules/b2c/assistant/flags';
import { MAX_TICKET_QA_CHARS, TICKET_CONTEXT_PARAM } from '@/modules/b2c/support-chat/ticketCategories';

beforeEach(() => sessionStorage.clear());

describe('buildTicketHref', () => {
  it('sends a guest to the guest portal', () => {
    expect(buildTicketHref(false, '')).toBe('/support/tickets/new');
  });

  it('sends a signed-in user to the dashboard Support Center, ready to raise', () => {
    expect(buildTicketHref(true, '')).toBe('/dashboard/support-history?tab=tickets&raise=1');
  });

  it("keeps the person's words out of the URL (sessionStorage), passing only an id", () => {
    const href = buildTicketHref(false, 'my resume upload keeps failing');
    expect(href).toContain(`${TICKET_CONTEXT_PARAM}=`);
    expect(decodeURIComponent(href)).not.toContain('resume upload');
  });

  it('falls back to a capped ?question= when sessionStorage is unavailable', () => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('blocked');
    };
    try {
      const href = buildTicketHref(false, 'x'.repeat(MAX_TICKET_QA_CHARS + 500));
      const question = new URLSearchParams(href.split('?')[1]).get('question');
      expect(question).toHaveLength(MAX_TICKET_QA_CHARS);
    } finally {
      Storage.prototype.setItem = original;
    }
  });
});

describe('buildSignInHref', () => {
  it("uses the app's login trigger and returns to where the person was", () => {
    expect(buildSignInHref('/pricing?plan=pro')).toBe('/?showLogin=true&next=%2Fpricing%3Fplan%3Dpro');
  });
});

describe('the flag', () => {
  it('is off unless the build turns it on (the existing ChatApp is the default and the rollback)', () => {
    expect(ASSISTANT_CORE_ENABLED).toBe(false);
  });
});
