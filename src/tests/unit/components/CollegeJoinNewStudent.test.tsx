/**
 * The invite page for a signed-out student: code first, then they create
 * their own account (or sign in), then the code is claimed. The claim is the
 * server's decision; this page only sequences it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';

const getCollegeBranding = vi.fn();
vi.mock('@/modules/college/institution/public/api/institutionPublicApi', () => ({ getCollegeBranding: () => getCollegeBranding() }));

const claimWithInviteCode = vi.fn();
vi.mock('@/modules/college/institution/api/institutionApi', async () => {
  const actual = await vi.importActual<typeof import('@/modules/college/institution/api/institutionApi')>('@/modules/college/institution/api/institutionApi');
  return { ...actual, claimWithInviteCode: (c: string) => claimWithInviteCode(c) };
});
vi.mock('@/modules/b2c/app-shell/components/Header', () => ({ default: () => null }));

const modalProps = vi.fn();
vi.mock('@/modules/foundation/session-ui/SignUpModal', () => ({
  default: (props: Record<string, unknown>) => {
    modalProps(props);
    return props.open ? <div data-testid="auth-modal">{String(props.initialFormType)}</div> : null;
  },
}));

import JoinNewStudent from '@/app/institution/join/JoinNewStudent';
import { InstitutionApiError } from '@/modules/college/institution/api/institutionApi';

const lastModal = () => modalProps.mock.calls[modalProps.mock.calls.length - 1][0] as {
  open: boolean; initialFormType: string; hideSocial?: boolean; signInOnly?: boolean; onSuccess: () => void;
};

beforeEach(() => {
  getCollegeBranding.mockReset().mockResolvedValue({ id: 'vit', name: 'VIT' });
  claimWithInviteCode.mockReset();
  modalProps.mockReset();
});

const typeCode = (v: string) =>
  fireEvent.change(screen.getByLabelText(/invite code/i), { target: { value: v } });

describe('JoinNewStudent (signed-out invite page)', () => {
  it('names the college and asks for the code before any account step', async () => {
    render(<JoinNewStudent />);
    await waitFor(() => expect(screen.getByText('Join VIT')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /create my account/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeDisabled();
    expect(screen.queryByTestId('auth-modal')).not.toBeInTheDocument();
  });

  it('falls back to a generic title when the college name cannot be loaded', async () => {
    getCollegeBranding.mockResolvedValue(null);
    render(<JoinNewStudent />);
    await waitFor(() => expect(getCollegeBranding).toHaveBeenCalled());
    expect(screen.getByText('Join your college')).toBeInTheDocument();
  });

  it('opens sign-up (own password), without social buttons, once a code is typed', async () => {
    render(<JoinNewStudent />);
    await screen.findByText('Join VIT');
    typeCode('ABCDE-12345');
    fireEvent.click(screen.getByRole('button', { name: /create my account/i }));
    expect(screen.getByTestId('auth-modal')).toHaveTextContent('signup');
    const m = lastModal();
    expect(m.hideSocial).toBe(true);
    expect(m.signInOnly).toBeFalsy();
  });

  it('offers sign-in for a student who already has an account', async () => {
    render(<JoinNewStudent />);
    await screen.findByText('Join VIT');
    typeCode('ABCDE-12345');
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByTestId('auth-modal')).toHaveTextContent('signin');
  });

  it('claims the typed code (trimmed) as soon as the account step succeeds', async () => {
    claimWithInviteCode.mockResolvedValue({ institution_name: 'VIT' });
    render(<JoinNewStudent />);
    await screen.findByText('Join VIT');
    typeCode('  ABCDE-12345 ');
    fireEvent.click(screen.getByRole('button', { name: /create my account/i }));
    await act(async () => { lastModal().onSuccess(); });
    expect(claimWithInviteCode).toHaveBeenCalledWith('ABCDE-12345');
    await waitFor(() => expect(screen.getByText('You are in')).toBeInTheDocument());
  });

  it('on a refused code, keeps the student signed in and retries without the modal', async () => {
    claimWithInviteCode
      .mockRejectedValueOnce(new InstitutionApiError({ reason: 'INVALID_REQUEST', status: 400 }))
      .mockResolvedValueOnce({ institution_name: 'VIT' });
    render(<JoinNewStudent />);
    await screen.findByText('Join VIT');
    typeCode('WRONG-1');
    fireEvent.click(screen.getByRole('button', { name: /create my account/i }));
    await act(async () => { lastModal().onSuccess(); });
    const retry = await screen.findByRole('button', { name: /join college/i });
    expect(screen.queryByRole('button', { name: /sign in/i })).not.toBeInTheDocument();
    typeCode('ABCDE-12345');
    modalProps.mockClear();
    fireEvent.click(retry);
    await waitFor(() => expect(claimWithInviteCode).toHaveBeenLastCalledWith('ABCDE-12345'));
    expect(screen.queryByTestId('auth-modal')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('You are in')).toBeInTheDocument());
  });

  it('shows a message (not nothing) when the claim fails unexpectedly', async () => {
    claimWithInviteCode.mockRejectedValueOnce(new TypeError('boom'));
    render(<JoinNewStudent />);
    await screen.findByText('Join VIT');
    typeCode('ABCDE-12345');
    fireEvent.click(screen.getByRole('button', { name: /create my account/i }));
    await act(async () => { lastModal().onSuccess(); });
    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();
  });

  it('says the trial ended (not "bad code") when the college is read-only', async () => {
    const { CLAIM_REFUSAL_MESSAGES } = await import('@/modules/college/institution/lib/institutionMessages');
    claimWithInviteCode.mockRejectedValueOnce(new InstitutionApiError({ reason: 'TRIAL_ENDED', status: 403 }));
    render(<JoinNewStudent />);
    await screen.findByText('Join VIT');
    typeCode('ABCDE-12345');
    fireEvent.click(screen.getByRole('button', { name: /create my account/i }));
    await act(async () => { lastModal().onSuccess(); });
    expect(await screen.findByText(CLAIM_REFUSAL_MESSAGES.TRIAL_ENDED as string)).toBeInTheDocument();
  });
});
