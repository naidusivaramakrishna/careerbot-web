import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
// Shared ChatApp suite setup (fast text queries, 300 s test hang guard): see the file.
import './chatAppSuiteSetup';

/**
 * Guest welcome popup on the minimized launcher: a minimal informational card (blue header with logo,
 * Online status and close; a title and one line; one "Ask CareerBOT" button -- no input, bubbles
 * or option lists) that appears when the launcher is hovered/focused (or tapped on touch), never on
 * page load. The button opens the chat. Signed-in users never see it.
 */

Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;

let mockAuthenticated = false;

vi.mock('@/modules/foundation/session/chatbotAuth', () => ({
  isUserAuthenticated: () => mockAuthenticated,
  classifyQuery: () => 'PUBLIC',
  canGuestAnswer: () => true,
  getAuthRequiredMessage: () => '',
}));

vi.mock('@/modules/candidate-features/profile/userApi', () => ({
  getProfile: vi.fn().mockResolvedValue({ email: 'alice@example.com', full_name: 'Alice' }),
}));

vi.mock('@/modules/b2c/support-chat/chatbotApi', () => ({
  sendChatMessage: vi.fn(),
  escalateToSupport: vi.fn(),
  getSupportTickets: vi.fn().mockResolvedValue({ data: [] }),
  cancelTicket: vi.fn(),
  sendTicketOtp: vi.fn(),
  verifyTicketOtp: vi.fn(),
  createChatSession: vi.fn(),
  sendSessionMessage: vi.fn(),
  getChatSessionHistory: vi.fn().mockResolvedValue({ total: 0, skip: 0, limit: 20, sessions: [] }),
  getChatSession: vi.fn(),
}));

import ChatApp from '@/modules/b2c/support-chat/components/ChatApp';
import { announceAccountChanged } from '@/modules/foundation/session/accountChange';

beforeEach(() => {
  localStorage.clear();
  mockAuthenticated = false;
});

const hover = () => fireEvent.pointerEnter(screen.getByTitle('Chatbot Support'));
const unhover = () => fireEvent.pointerLeave(screen.getByTitle('Chatbot Support'));
// jsdom's PointerEvent drops pointerType, so build the touch pointerdown by hand.
const touchDown = (el: Element) => {
  const ev = new Event('pointerdown', { bubbles: true });
  Object.defineProperty(ev, 'pointerType', { value: 'touch' });
  fireEvent(el, ev);
};

const DESCRIPTION = 'Get instant help with resumes, interviews, and job applications.';
const CHAT_OPEN = /I help students and freshers/i;

describe('Launcher welcome popup -- content', () => {
  it('is not shown on page load', () => {
    render(<ChatApp />);
    expect(screen.queryByText('Online')).not.toBeInTheDocument();
    expect(screen.queryByText(DESCRIPTION)).not.toBeInTheDocument();
  });

  it('shows the header, Online status, the title, the line and the button on hover', () => {
    render(<ChatApp />);
    hover();
    expect(screen.getByText('CareerBOT')).toBeInTheDocument();
    expect(screen.getByText('Need career guidance?')).toBeInTheDocument();
    expect(screen.getByText('Online')).toBeInTheDocument();
    expect(screen.getByText(DESCRIPTION)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask CareerBOT' })).toBeInTheDocument();
  });

  it('has no input, send button, chat bubble or option cards', () => {
    render(<ChatApp />);
    hover();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Send')).not.toBeInTheDocument();
    expect(screen.queryByText(/How can I help/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Explore Products & Features')).not.toBeInTheDocument();
    expect(screen.queryByText('Plans & Payments')).not.toBeInTheDocument();
    expect(screen.queryByText('Customer Support')).not.toBeInTheDocument();
  });

  it('keeps the launcher icon turning for guests', () => {
    render(<ChatApp />);
    expect(screen.getByTitle('Chatbot Support').querySelector('svg')).toHaveClass('message-icon-rotate');
  });
});

describe('Launcher welcome popup -- hover behaviour', () => {
  it('stays while the pointer moves from the icon into the popup, and hides shortly after it leaves', () => {
    vi.useFakeTimers();
    try {
      render(<ChatApp />);
      hover();
      // Leaving the icon and entering the popup within the grace period: no flicker.
      unhover();
      fireEvent.pointerEnter(screen.getByLabelText('CareerBOT Assistant'));
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByText('Online')).toBeInTheDocument();

      // Leaving the whole zone hides it after the grace period, not instantly.
      fireEvent.pointerLeave(screen.getByLabelText('CareerBOT Assistant'));
      expect(screen.getByText('Online')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(screen.queryByText('Online')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('once closed with the X it does not come back on the next hover this page session', () => {
    render(<ChatApp />);
    hover();
    fireEvent.click(screen.getByTitle('Dismiss'));
    expect(screen.queryByText('Online')).not.toBeInTheDocument();
    unhover();
    hover();
    expect(screen.queryByText('Online')).not.toBeInTheDocument();
  });

  it('Escape dismisses it, and closing it never opens or clears the chat', () => {
    render(<ChatApp />);
    hover();
    fireEvent.keyDown(screen.getByLabelText('CareerBOT Assistant'), { key: 'Escape' });
    expect(screen.queryByText('Online')).not.toBeInTheDocument();
    expect(screen.queryByText(CHAT_OPEN)).not.toBeInTheDocument();
  });

  it('clicking the launcher still opens the full chat (not just the popup)', async () => {
    render(<ChatApp />);
    hover();
    await act(async () => {
      fireEvent.click(screen.getByTitle('Chatbot Support'));
    });
    expect(await screen.findByText(CHAT_OPEN)).toBeInTheDocument();
  });

  it('touch: the first tap reveals the popup, the second opens the chat; an outside tap closes it', async () => {
    render(<ChatApp />);
    const launcher = screen.getByTitle('Chatbot Support');
    touchDown(launcher);
    fireEvent.click(launcher);
    expect(screen.getByText('Online')).toBeInTheDocument();
    expect(screen.queryByText(CHAT_OPEN)).not.toBeInTheDocument();

    // Tap outside closes it.
    touchDown(document.body);
    expect(screen.queryByText('Online')).not.toBeInTheDocument();

    // Tap to reveal, tap again: the second tap opens the chat.
    touchDown(launcher);
    fireEvent.click(launcher);
    touchDown(launcher);
    await act(async () => {
      fireEvent.click(launcher);
    });
    expect(await screen.findByText(CHAT_OPEN)).toBeInTheDocument();
  });
});

describe('Launcher welcome popup -- Ask CareerBOT', () => {
  it('opens the chat', async () => {
    render(<ChatApp />);
    hover();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Ask CareerBOT' }));
    });
    await waitFor(() => expect(screen.getByText(CHAT_OPEN)).toBeInTheDocument());
    // The popup is gone once the chat is open.
    expect(screen.queryByText(DESCRIPTION)).not.toBeInTheDocument();
  });
});

describe('Launcher welcome popup -- same-tab sign-in / sign-out', () => {
  // ai-review P2 (codex) at 5a6b2e73: a same-tab credential sign-in or
  // sign-out announces 'careerbot-account-changed', not a storage event, and
  // the never-opened widget kept its old guest/auth state.
  it('hides the popup after a same-tab sign-in, in the order SignUpModal does it', async () => {
    render(<ChatApp />);
    hover();
    expect(screen.getByText('Online')).toBeInTheDocument();

    await act(async () => {
      // signIn() announces first; SignUpModal stamps the session right after.
      announceAccountChanged();
      mockAuthenticated = true;
    });

    await waitFor(() => {
      expect(screen.queryByText('Online')).not.toBeInTheDocument();
    });
    expect(screen.getByTitle('Chatbot Support').querySelector('svg')).not.toHaveClass('message-icon-rotate');
  });

  it('shows the popup again (on hover) after a same-tab sign-out', async () => {
    mockAuthenticated = true;
    render(<ChatApp />);
    hover();
    expect(screen.queryByText('Online')).not.toBeInTheDocument();

    await act(async () => {
      mockAuthenticated = false;
      announceAccountChanged();
    });

    hover();
    expect(await screen.findByText('Online')).toBeInTheDocument();
  });
});

describe('Launcher welcome popup -- authenticated users never see it', () => {
  it('no popup and no rotating icon once signed in', () => {
    mockAuthenticated = true;
    render(<ChatApp />);
    hover();

    expect(screen.queryByText('Online')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Dismiss')).not.toBeInTheDocument();
    expect(screen.getByTitle('Chatbot Support').querySelector('svg')).not.toHaveClass('message-icon-rotate');
  });
});
