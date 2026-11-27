/**
 * The invite page for a signed-in student: claims for the current account.
 * An unexpected (non-API) failure must still show a message.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const claimWithInviteCode = vi.fn();
vi.mock('@/modules/college/institution/api/institutionApi', async () => {
  const actual = await vi.importActual<typeof import('@/modules/college/institution/api/institutionApi')>('@/modules/college/institution/api/institutionApi');
  return { ...actual, claimWithInviteCode: (c: string) => claimWithInviteCode(c) };
});
const refreshMemberships = vi.fn(async () => {});
vi.mock('@/modules/college/institution/context/InstitutionContext', () => ({ useInstitution: () => ({ refreshMemberships }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/modules/b2c/app-shell/components/Header', () => ({ default: () => null }));

import JoinWithAccount from '@/app/institution/join/JoinWithAccount';

beforeEach(() => { claimWithInviteCode.mockReset(); refreshMemberships.mockClear(); });

const submit = (code: string) => {
  fireEvent.change(screen.getByLabelText(/invite code/i), { target: { value: code } });
  fireEvent.click(screen.getByRole('button', { name: /join college/i }));
};

describe('JoinWithAccount (signed-in invite page)', () => {
  it('claims the trimmed code and refreshes memberships', async () => {
    claimWithInviteCode.mockResolvedValue({ institution_name: 'VIT' });
    render(<JoinWithAccount />);
    submit(' ABCDE-12345 ');
    await waitFor(() => expect(screen.getByText('You are in')).toBeInTheDocument());
    expect(claimWithInviteCode).toHaveBeenCalledWith('ABCDE-12345');
    expect(refreshMemberships).toHaveBeenCalled();
  });

  it('shows a message when the claim fails unexpectedly', async () => {
    claimWithInviteCode.mockRejectedValue(new TypeError('boom'));
    render(<JoinWithAccount />);
    submit('ABCDE-12345');
    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();
  });
});
