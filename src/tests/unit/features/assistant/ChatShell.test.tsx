/**
 * ChatShell through the real components, with the server scripted: complete journeys, only the latest
 * buttons live, retry with the same request id, a lost session starting fresh, actions, feedback,
 * and the accessibility contract (role="log", labelled controls, focus stays in the input).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import '@testing-library/jest-dom';

Element.prototype.scrollIntoView = vi.fn();

const postTurn = vi.fn();
const postFeedback = vi.fn();
vi.mock('@/modules/b2c/assistant/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/modules/b2c/assistant/api')>();
  return { ...original, postTurn: (...a: unknown[]) => postTurn(...a), postFeedback: (...a: unknown[]) => postFeedback(...a) };
});

import { AssistantApiError } from '@/modules/b2c/assistant/api';
import ChatShell from '@/modules/b2c/assistant/ChatShell';
import type { TurnResponse } from '@/modules/b2c/assistant/types';

const reply = (over: Partial<TurnResponse> & { texts?: string[] } = {}): TurnResponse => ({
  session_id: 'session-0001',
  request_id: 'req',
  messages: (over.texts ?? ['Hello']).map((text, i) => ({ id: `m1_${i}`, text, citations: [] })),
  buttons: [],
  actions: [],
  requires_login: false,
  ...over,
});

const HOME = reply({
  texts: ["Hi, I'm CareerBOT. What brings you here?"],
  buttons: [
    { id: 'features', label: 'What can CareerBOT do?' },
    { id: 'login', label: "I can't log in / sign up" },
    { id: 'support', label: 'Talk to support' },
  ],
});

let onNavigate: ReturnType<typeof vi.fn>;
let onOpenTicket: ReturnType<typeof vi.fn>;

const renderShell = async (props: Partial<React.ComponentProps<typeof ChatShell>> = {}) => {
  render(<ChatShell onNavigate={onNavigate} onOpenTicket={onOpenTicket} {...props} />);
  await screen.findByText(/What brings you here/);
};

const press = async (label: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: label }));
  });
};

beforeEach(() => {
  postTurn.mockReset().mockResolvedValue(HOME);
  postFeedback.mockReset().mockResolvedValue(true);
  onNavigate = vi.fn();
  onOpenTicket = vi.fn();
});

describe('opening', () => {
  it('opens by asking the server for the home screen (no text, no button, no session)', async () => {
    await renderShell({ page: '/pricing' });
    expect(postTurn).toHaveBeenCalledTimes(1);
    const body = postTurn.mock.calls[0][0];
    expect(body).toMatchObject({ context: { page: '/pricing' } });
    expect(body.text).toBeUndefined();
    expect(body.button_id).toBeUndefined();
    expect(body.session_id).toBeUndefined();
    expect(body.request_id).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });

  it('shows the server\'s buttons, and never sends who the user is or which tenant', async () => {
    await renderShell();
    expect(screen.getByRole('button', { name: 'What can CareerBOT do?' })).toBeInTheDocument();
    const body = postTurn.mock.calls[0][0];
    expect(Object.keys(body).sort()).toEqual(['context', 'request_id'].filter((k) => k in body).sort());
    expect(JSON.stringify(body)).not.toMatch(/user|tenant/i);
  });
});

describe('a journey', () => {
  it('guest: home -> login help -> forgot password -> still stuck -> the ticket form', async () => {
    postTurn
      .mockResolvedValueOnce(HOME)
      .mockResolvedValueOnce(reply({ texts: ["What's happening when you try to log in?"], buttons: [{ id: 'forgot', label: 'Forgot password' }] }))
      .mockResolvedValueOnce({
        ...reply({ texts: ["On the sign-in page, click 'Forgot Password?'..."], buttons: [{ id: 'login_help.still_stuck', label: "It's still not working" }] }),
        messages: [{ id: 'm3_0', text: "On the sign-in page, click 'Forgot Password?'...", citations: ['login_support.password_forgot_or_change'] }],
      })
      .mockResolvedValueOnce(
        reply({
          texts: ["Sorry it's still not working. I can raise a ticket for you."],
          actions: [{ type: 'ticket_form', id: 'ticket_login_access', category: 'login_access', prefill: null }],
          buttons: [{ id: 'main_menu', label: 'Main menu' }],
        }),
      );
    await renderShell();

    await press("I can't log in / sign up");
    await press('Forgot password');
    expect(await screen.findByText(/Forgot Password\?/)).toBeInTheDocument();
    await press("It's still not working");
    const form = await screen.findByRole('button', { name: 'Open the ticket form' });
    await act(async () => {
      fireEvent.click(form);
    });

    expect(onOpenTicket).toHaveBeenCalledWith({ category: 'login_access', prefill: '' });
    const sent = postTurn.mock.calls.map((c) => c[0]);
    expect(sent.map((b: { button_id?: string }) => b.button_id)).toEqual([undefined, 'login', 'forgot', 'login_help.still_stuck']);
    expect(sent.slice(1).every((b: { session_id?: string }) => b.session_id === 'session-0001')).toBe(true);
  });

  it('echoes the label of the button the person pressed, and typed text', async () => {
    await renderShell();
    postTurn.mockResolvedValue(reply({ texts: ['Sure.'] }));
    await press('Talk to support');
    expect(screen.getAllByText('Talk to support').length).toBeGreaterThan(0);

    const input = screen.getByLabelText('Type your question');
    await act(async () => {
      fireEvent.change(input, { target: { value: 'how do I pay' } });
    });
    await act(async () => {
      fireEvent.submit(input.closest('form')!);
    });
    expect(postTurn.mock.calls.at(-1)![0]).toMatchObject({ text: 'how do I pay' });
    expect(screen.getByText('how do I pay')).toBeInTheDocument();
  });
});

describe('only the latest options are live', () => {
  it('older buttons disappear once a newer reply arrived (the server would reject them)', async () => {
    postTurn.mockResolvedValueOnce(HOME).mockResolvedValueOnce(reply({ texts: ['Next'], buttons: [{ id: 'x', label: 'Only now' }] }));
    await renderShell();
    await press('Talk to support');
    expect(screen.queryByRole('button', { name: 'What can CareerBOT do?' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Only now' })).toBeInTheDocument();
  });

  it('buttons are disabled while a turn is in flight (no double press)', async () => {
    let finish: (r: TurnResponse) => void = () => {};
    await renderShell();
    postTurn.mockReturnValueOnce(new Promise<TurnResponse>((resolve) => (finish = resolve)));
    await press('Talk to support');
    expect(screen.getByRole('button', { name: 'Talk to support' })).toBeDisabled();
    await act(async () => finish(reply({ texts: ['Done'] })));
  });
});

describe('failures', () => {
  it('shows a plain message with Try again and Raise a ticket, never a raw error', async () => {
    await renderShell();
    postTurn.mockRejectedValueOnce(new AssistantApiError('offline', "I can't reach the assistant right now. Your message is saved, so you can try again."));
    await press('Talk to support');
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/can't reach the assistant/)).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(alert.textContent).not.toMatch(/Error:|Validation|\{|undefined/);
  });

  it('Try again re-sends the SAME request id (the server returns the stored reply if the first landed)', async () => {
    await renderShell();
    postTurn.mockRejectedValueOnce(new AssistantApiError('offline', 'offline')).mockResolvedValueOnce(reply({ texts: ['Back'] }));
    await press('Talk to support');
    const failedId = postTurn.mock.calls.at(-1)![0].request_id;
    const again = await screen.findByRole('button', { name: 'Try again' });
    await act(async () => {
      fireEvent.click(again);
    });
    expect(postTurn.mock.calls.at(-1)![0].request_id).toBe(failedId);
    expect(await screen.findByText('Back')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('Raise a ticket on an error hands over to the ticket form', async () => {
    await renderShell();
    postTurn.mockRejectedValueOnce(new AssistantApiError('unknown', 'x'));
    await press('Talk to support');
    const raise = await screen.findByRole('button', { name: 'Raise a ticket' });
    await act(async () => {
      fireEvent.click(raise);
    });
    // the form starts from what the person had asked
    expect(onOpenTicket).toHaveBeenCalledWith({ category: 'general', prefill: 'Talk to support' });
  });

  it('a lost session (expired / not yours / stale option) starts fresh instead of looping', async () => {
    await renderShell();
    postTurn.mockRejectedValueOnce(new AssistantApiError('session', "That conversation isn't available any more, so let's start fresh."));
    await press('Talk to support');
    await screen.findByRole('alert');
    postTurn.mockResolvedValueOnce(HOME);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(postTurn.mock.calls.at(-1)![0].session_id).toBeUndefined();
    expect(await screen.findAllByText(/What brings you here/)).not.toHaveLength(0);
  });
});

describe('actions the server offers', () => {
  it('a sign-in action navigates to the in-app login path', async () => {
    postTurn.mockResolvedValueOnce(
      reply({ texts: ['Please sign in to see your account details.'], actions: [{ type: 'deep_link', id: 'sign_in', label: 'Sign in', url: '/login' }], requires_login: true }),
    );
    await renderShell().catch(() => undefined);
    await screen.findByText(/Please sign in/);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    });
    expect(onNavigate).toHaveBeenCalledWith('/login');
  });

  it('a ticket action carries the category and the persons own words', async () => {
    postTurn.mockResolvedValueOnce(
      reply({ texts: ['Sure.'], actions: [{ type: 'ticket_form', id: 't', category: 'general', prefill: 'my upload keeps failing' }] }),
    );
    render(<ChatShell onNavigate={onNavigate} onOpenTicket={onOpenTicket} />);
    const form = await screen.findByRole('button', { name: 'Open the ticket form' });
    await act(async () => {
      fireEvent.click(form);
    });
    expect(onOpenTicket).toHaveBeenCalledWith({ category: 'general', prefill: 'my upload keeps failing' });
  });
});

describe('start over', () => {
  it('forgets the session and opens a fresh conversation', async () => {
    await renderShell();
    postTurn.mockResolvedValueOnce(reply({ texts: ['Something else'] }));
    await press('Talk to support');
    postTurn.mockResolvedValueOnce(HOME);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Start a new conversation' }));
    });
    const body = postTurn.mock.calls.at(-1)![0];
    expect(body.session_id).toBeUndefined();
    expect(body.text).toBeUndefined();
    expect(await screen.findByText(/What brings you here/)).toBeInTheDocument();
    expect(screen.queryByText('Something else')).not.toBeInTheDocument();
  });
});

describe('feedback', () => {
  const answered = () =>
    postTurn.mockResolvedValueOnce(HOME).mockResolvedValueOnce({
      ...reply(),
      messages: [{ id: 'm2_0', text: 'You can reset it from the sign-in page.', citations: ['login_support.password_forgot_or_change'] }],
      buttons: [{ id: 'main_menu', label: 'Main menu' }],
    });

  it('thumbs-up is sent with the message id and the session', async () => {
    answered();
    await renderShell();
    await press('What can CareerBOT do?');
    const up = await screen.findByRole('button', { name: 'Yes, this was helpful' });
    await act(async () => {
      fireEvent.click(up);
    });
    expect(postFeedback).toHaveBeenCalledWith({ session_id: 'session-0001', message_id: 'm2_0', value: 'up' });
    expect(screen.getByText('Thanks for the feedback.')).toBeInTheDocument();
  });

  it('thumbs-down asks for a reason chip (no free text) and sends it', async () => {
    answered();
    await renderShell();
    await press('What can CareerBOT do?');
    const down = await screen.findByRole('button', { name: 'No, this was not helpful' });
    await act(async () => {
      fireEvent.click(down);
    });
    expect(screen.queryByRole('textbox', { name: /wrong|reason/i })).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Too long' }));
    });
    expect(postFeedback).toHaveBeenCalledWith({ session_id: 'session-0001', message_id: 'm2_0', value: 'down', reason: 'too_long' });
  });

  it('menus and prompts (no knowledge-base citation) get no thumbs', async () => {
    await renderShell();
    expect(screen.queryByText('Was this helpful?')).not.toBeInTheDocument();
  });

  it('a failing feedback call never breaks the chat', async () => {
    answered();
    postFeedback.mockRejectedValue(new Error('down'));
    await renderShell();
    await press('What can CareerBOT do?');
    const up = await screen.findByRole('button', { name: 'Yes, this was helpful' });
    await act(async () => {
      fireEvent.click(up);
    });
    expect(screen.getByLabelText('Type your question')).toBeInTheDocument();
  });
});

describe('accessibility', () => {
  it('the transcript is a polite live log, announcing completed replies', async () => {
    await renderShell();
    const log = screen.getByRole('log', { name: 'Conversation with CareerBOT' });
    expect(log).toHaveAttribute('aria-live', 'polite');
    expect(within(log).getByText(/What brings you here/)).toBeInTheDocument();
  });

  it('every control has an accessible name', async () => {
    await renderShell({ onMinimize: vi.fn() });
    for (const name of ['Start a new conversation', 'Minimize chat', 'Send']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.getByLabelText('Type your question')).toBeInTheDocument();
  });

  it('suggested replies are a labelled group of real buttons', async () => {
    await renderShell();
    const group = screen.getByRole('group', { name: 'Suggested replies' });
    expect(within(group).getAllByRole('button')).toHaveLength(3);
  });

  it('focus stays in the input while a reply arrives (it is never stolen)', async () => {
    await renderShell();
    const input = screen.getByLabelText('Type your question');
    input.focus();
    postTurn.mockResolvedValueOnce(reply({ texts: ['A new reply'] }));
    await act(async () => {
      fireEvent.change(input, { target: { value: 'hello' } });
    });
    await act(async () => {
      fireEvent.submit(input.closest('form')!);
    });
    await screen.findByText('A new reply');
    expect(document.activeElement).toBe(input);
  });

  it('Send is disabled until there is text', async () => {
    await renderShell();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Type your question'), { target: { value: 'hi' } });
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
  });

  it('the typing indicator is announced as a status while waiting', async () => {
    let finish: (r: TurnResponse) => void = () => {};
    await renderShell();
    postTurn.mockReturnValueOnce(new Promise<TurnResponse>((resolve) => (finish = resolve)));
    await press('Talk to support');
    // not at once (a quick reply would only flicker it), but after the 400 ms wait
    expect(screen.queryByRole('status', { name: 'CareerBOT is typing' })).not.toBeInTheDocument();
    expect(await screen.findByRole('status', { name: 'CareerBOT is typing' })).toBeInTheDocument();
    await act(async () => finish(reply({ texts: ['Done'] })));
    await waitFor(() => expect(screen.queryByRole('status', { name: 'CareerBOT is typing' })).not.toBeInTheDocument());
  });
});

describe('safety of what the server sends', () => {
  it('renders server text as plain text, never as HTML', async () => {
    postTurn.mockResolvedValueOnce(reply({ texts: ['<img src=x onerror="alert(1)"> and <b>bold</b>'] }));
    render(<ChatShell onNavigate={onNavigate} onOpenTicket={onOpenTicket} />);
    await screen.findByText(/onerror/);
    expect(document.querySelector('img')).toBeNull();
    expect(document.querySelector('b')).toBeNull();
  });
});
