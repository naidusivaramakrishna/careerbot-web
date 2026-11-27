/**
 * Integration of the signed-out invite page with the REAL auth modal and OTP
 * step (only the HTTP functions are mocked): sign-up -> OTP verify -> auto
 * sign-in -> claim, and sign-in -> claim. The claim must come after sign-in.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import React from 'react';

const order: string[] = [];
const signUp = vi.fn(async () => { order.push('signUp'); return { id: 'u1' }; });
const signIn = vi.fn(async () => { order.push('signIn'); return {}; });
const verifyEmail = vi.fn(async () => { order.push('verify'); return { message: 'ok' }; });
// AB#3870: the modal's OTP and sign-up forms take signIn / signUp / verifyEmail from the sessionAuth door (it wires the cleanups first)
vi.mock('@/modules/foundation/auth/doors/sessionAuth', () => ({
  signUp: (...a: unknown[]) => signUp(...(a as [])),
  signIn: (...a: unknown[]) => signIn(...(a as [])),
  verifyEmail: (...a: unknown[]) => verifyEmail(...(a as [])),
  resendVerificationEmail: vi.fn(),
}));
const claimWithInviteCode = vi.fn(async (_c: string) => { order.push('claim'); return { institution_name: 'VIT' }; });
vi.mock('@/modules/college/institution/api/institutionApi', async () => {
  const actual = await vi.importActual<typeof import('@/modules/college/institution/api/institutionApi')>('@/modules/college/institution/api/institutionApi');
  return { ...actual, claimWithInviteCode: (c: string) => claimWithInviteCode(c) };
});
vi.mock('@/modules/college/institution/public/api/institutionPublicApi', () => ({ getCollegeBranding: async () => ({ id: 'vit', name: 'VIT' }) }));
vi.mock('@/modules/b2c/app-shell/components/Header', () => ({ default: () => null }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/institution/join' }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), loading: vi.fn(), dismiss: vi.fn() } }));
vi.mock('@/modules/foundation/session-ui/SocialLoginButtons', () => ({
  default: () => React.createElement('div', { 'data-testid': 'social-login-mock' }),
}));
vi.mock('@/modules/foundation/logger/logger', () => {
  const m = { info: vi.fn(), error: vi.fn(), debug: vi.fn(), warn: vi.fn() };
  return { default: m, logger: m };
});

import JoinNewStudent from '@/app/institution/join/JoinNewStudent';

beforeEach(() => { order.length = 0; vi.clearAllMocks(); localStorage.clear(); });

async function openWithCode(button: RegExp) {
  render(<JoinNewStudent />);
  await screen.findByText('Join VIT');
  fireEvent.change(screen.getByLabelText(/invite code/i), { target: { value: 'ABCDE-12345' } });
  fireEvent.click(screen.getByRole('button', { name: button }));
}

describe('invite page with the real modal', () => {
  it('sign-up -> OTP -> auto sign-in -> claim, with no social buttons', { timeout: 200000 }, async () => {
    await openWithCode(/create my account/i);
    expect(screen.getByText('Create your account')).toBeInTheDocument();
    expect(screen.queryByTestId('social-login-mock')).not.toBeInTheDocument();

    const inputs = document.querySelectorAll('input');
    const byName = (n: string) => Array.from(inputs).find((i) => i.getAttribute('name') === n);
    for (const [n, v] of [['full_name', 'Asha Rao'], ['username', 'asha_rao'], ['email', 'asha@example.com'], ['password', 'Secret123A']]) {
      const el = byName(n);
      if (el) fireEvent.change(el, { target: { name: n, value: v } });
    }
    await act(async () => { fireEvent.click(screen.getByTestId('auth-submit-btn')); });
    await waitFor(() => expect(signUp).toHaveBeenCalled());

    // OTP step: six numeric boxes, then "Verify email"; auto sign-in runs 1.5 s later.
    const otp = await waitFor(() => {
      const els = Array.from(document.querySelectorAll('input[inputmode="numeric"]')) as HTMLInputElement[];
      expect(els.length).toBe(6);
      return els;
    });
    otp.forEach((el, i) => fireEvent.change(el, { target: { value: String(i + 1) } }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /verify email/i })); });
    await waitFor(() => expect(verifyEmail).toHaveBeenCalled());
    await waitFor(() => expect(claimWithInviteCode).toHaveBeenCalledWith('ABCDE-12345'), { timeout: 4000 });
    expect(order).toEqual(['signUp', 'verify', 'signIn', 'claim']);
  });

  it('sign-in -> claim for a student who already has an account', async () => {
    await openWithCode(/sign in/i);
    expect(screen.getByText('Welcome back')).toBeInTheDocument();
    const inputs = Array.from(document.querySelectorAll('input'));
    const email = inputs.find((i) => i.type === 'email' || i.name === 'email');
    const pw = inputs.find((i) => i.type === 'password');
    fireEvent.change(email!, { target: { name: 'email', value: 'asha@example.com' } });
    fireEvent.change(pw!, { target: { name: 'password', value: 'Secret123A' } });
    const submit = screen.getByTestId('auth-submit-btn');
    await act(async () => { fireEvent.click(submit); });
    await waitFor(() => expect(claimWithInviteCode).toHaveBeenCalledWith('ABCDE-12345'));
    expect(order).toEqual(['signIn', 'claim']);
  });
});
