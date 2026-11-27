import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import HistoryPanel from '@/modules/b2c/assistant/HistoryPanel';

const getChatSession = vi.fn();
vi.mock('@/modules/b2c/support-chat/chatbotApi', () => ({
  getChatSession: (...a: unknown[]) => getChatSession(...a),
  getChatSessionHistory: () =>
    Promise.resolve({
      total: 2, skip: 0, limit: 20,
      sessions: [
        { session_id: 'a', title: 'First chat', status: 'active', updated_at: '2026-11-20T10:00:00Z' },
        { session_id: 'b', title: 'Second chat', status: 'active', updated_at: '2026-11-21T10:00:00Z' },
      ],
    }),
}));

type Pending = { resolve: (text: string) => Promise<void>; reject: () => Promise<void> };
const pending: Record<string, Pending> = {};

beforeEach(() => {
  getChatSession.mockReset().mockImplementation(
    (id: string) =>
      new Promise((resolve, reject) => {
        pending[id] = {
          resolve: (text) => act(async () => resolve({ messages: [{ message_id: id, role: 'assistant', content: text }] })),
          reject: () => act(async () => reject(new Error('nope'))),
        };
      }),
  );
});

const click = async (name: RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};
const open = async () => {
  await act(async () => {
    render(<HistoryPanel onBack={vi.fn()} onNewChat={vi.fn()} onFullHistory={vi.fn()} />);
  });
};

describe('History panel: late responses', () => {
  it('keeps the conversation chosen last when an earlier one answers afterwards', async () => {
    await open();
    await click(/First chat/);
    await click(/^Back$/);
    await click(/Second chat/);
    await pending.b.resolve('Answer from the second chat');
    await pending.a.resolve('Answer from the first chat');
    expect(screen.getByText('Answer from the second chat')).toBeInTheDocument();
    expect(screen.queryByText('Answer from the first chat')).not.toBeInTheDocument();
  });

  it('does not reopen a conversation after Back', async () => {
    await open();
    await click(/First chat/);
    await click(/^Back$/);
    await pending.a.resolve('Answer from the first chat');
    expect(screen.getByRole('heading', { name: 'Your conversations' })).toBeInTheDocument();
    expect(screen.queryByText('Answer from the first chat')).not.toBeInTheDocument();
  });

  it('does not show an earlier failure over the conversation chosen last', async () => {
    await open();
    await click(/First chat/);
    await click(/^Back$/);
    await click(/Second chat/);
    await pending.a.reject();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Second chat' })).toBeInTheDocument();
  });
});
