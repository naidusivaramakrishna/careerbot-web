/**
 * Unit tests for ForgotPasswordPage.
 *
 * Covers:
 *   Rendering
 *     - Renders email input and submit button
 *     - Renders "Back to Sign In" button
 *   Validation
 *     - Shows error for empty email
 *     - Shows error for email without @
 *   Happy path
 *     - Shows "Sending..." while in flight
 *     - Calls requestPasswordReset with the entered email
 *     - Shows success state ("Check Your Email") after request
 *     - Shows success toast
 *   Error handling
 *     - Shows mapped error message from mapAuthError on API failure
 *   Navigation
 *     - "Back to Sign In" navigates to /?showLogin=true
 *     - "Go to Sign In" on success state navigates to /?showLogin=true
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockPush = vi.fn();
// The college front door opens this page with ?return=/institution/login.
let mockSearch = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => mockSearch,
}));

const mockRequestPasswordReset = vi.fn();
vi.mock('@/modules/foundation/auth', () => ({
  requestPasswordReset: (...args: unknown[]) => mockRequestPasswordReset(...args),
}));

const mockMapAuthError = vi.fn(() => 'Something went wrong');
// useEmailForm moved to foundation/session-ui (AB#3174) and reads mapAuthError
// from the foundation/session front door, so the mock targets that path.
vi.mock('@/modules/foundation/session', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  mapAuthError: (...args: unknown[]) => mockMapAuthError(...args),
}));

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  loading: vi.fn(),
  dismiss: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: mockToast }));

vi.mock('@/modules/foundation/logger/logger', () => {
  const mock = { info: vi.fn(), error: vi.fn(), debug: vi.fn(), warn: vi.fn() };
  return { default: mock, logger: mock };
});

// ─── Component under test ─────────────────────────────────────────────────────

import ForgotPasswordPage from '@/app/forgot-password/page';

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('ForgotPasswordPage — rendering', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('renders email input and submit button', () => {
    render(<ForgotPasswordPage />);
    expect(screen.getByTestId('forgot-email-input')).toBeInTheDocument();
    expect(screen.getByTestId('send-reset-link-btn')).toHaveTextContent(/send reset link/i);
  });

  it('renders "Sign in" link to return to signin', () => {
    render(<ForgotPasswordPage />);
    expect(screen.getByTestId('remember-password-signin-btn')).toBeInTheDocument();
  });
});

describe('ForgotPasswordPage — validation', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('shows validation error when submitted with empty email', () => {
    render(<ForgotPasswordPage />);
    fireEvent.click(screen.getByTestId('send-reset-link-btn'));
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a valid email address');
  });

  it('shows validation error when email has no @', () => {
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByTestId('forgot-email-input'), { target: { value: 'notanemail' } });
    fireEvent.click(screen.getByTestId('send-reset-link-btn'));
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a valid email address');
  });
});

describe('ForgotPasswordPage — happy path', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('shows "Sending..." while the request is in flight', async () => {
    mockRequestPasswordReset.mockReturnValue(new Promise(() => {}));
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByTestId('forgot-email-input'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByTestId('send-reset-link-btn'));
    expect(await screen.findByText('Sending...')).toBeInTheDocument();
  });

  it('calls requestPasswordReset with the entered email', async () => {
    mockRequestPasswordReset.mockResolvedValue({ message: 'Reset email sent' });
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByTestId('forgot-email-input'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByTestId('send-reset-link-btn'));
    await waitFor(() => {
      expect(mockRequestPasswordReset).toHaveBeenCalledWith({ email: 'user@example.com' });
    });
  });

  it('shows success state ("Check your email") after successful request', async () => {
    mockRequestPasswordReset.mockResolvedValue({ message: 'Reset email sent' });
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByTestId('forgot-email-input'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByTestId('send-reset-link-btn'));
    await waitFor(() => {
      expect(screen.getByText(/check your email/i)).toBeInTheDocument();
      expect(screen.getByTestId('goto-signin-btn')).toBeInTheDocument();
    });
  });

  it('shows success toast after successful request', async () => {
    mockRequestPasswordReset.mockResolvedValue({ message: 'Reset email sent' });
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByTestId('forgot-email-input'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByTestId('send-reset-link-btn'));
    await waitFor(() => {
      expect(mockToast.success).toHaveBeenCalledWith('Reset email sent');
    });
  });
});

describe('ForgotPasswordPage — error handling', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('shows mapped error message on API failure', async () => {
    mockRequestPasswordReset.mockRejectedValue(new Error('Network error'));
    mockMapAuthError.mockReturnValue('Too many requests. Please try again later.');
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByTestId('forgot-email-input'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByTestId('send-reset-link-btn'));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Too many requests. Please try again later.');
    });
  });
});

describe('ForgotPasswordPage — navigation', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('"Sign in" link navigates to /?showLogin=true', () => {
    render(<ForgotPasswordPage />);
    fireEvent.click(screen.getByTestId('remember-password-signin-btn'));
    expect(mockPush).toHaveBeenCalledWith('/?showLogin=true');
  });

  it('"Go to Sign In" on success state navigates to /?showLogin=true', async () => {
    mockRequestPasswordReset.mockResolvedValue({ message: 'Reset email sent' });
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByTestId('forgot-email-input'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByTestId('send-reset-link-btn'));
    await waitFor(() => expect(screen.getByTestId('goto-signin-btn')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('goto-signin-btn'));
    expect(mockPush).toHaveBeenCalledWith('/?showLogin=true');
  });
});

describe('ForgotPasswordPage — return to the college door', () => {
  beforeEach(() => { vi.clearAllMocks(); mockSearch = new URLSearchParams(); });

  it('?return=/institution/login sends "Sign in" back to the college door', () => {
    mockSearch = new URLSearchParams({ return: '/institution/login' });
    render(<ForgotPasswordPage />);
    fireEvent.click(screen.getByTestId('remember-password-signin-btn'));
    expect(mockPush).toHaveBeenCalledWith('/institution/login');
  });

  it('?return=/institution/login also applies to "Go to Sign In" after sending', async () => {
    mockSearch = new URLSearchParams({ return: '/institution/login' });
    mockRequestPasswordReset.mockResolvedValue({ message: 'Reset email sent' });
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByTestId('forgot-email-input'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByTestId('send-reset-link-btn'));
    await waitFor(() => expect(screen.getByTestId('goto-signin-btn')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('goto-signin-btn'));
    expect(mockPush).toHaveBeenCalledWith('/institution/login');
  });

  // Only the exact college-door path is accepted. Anything else -- another
  // path, an absolute URL, a protocol-relative URL, a look-alike -- falls back
  // to the consumer sign-in, so this cannot become an open redirect.
  it.each([
    '/dashboard',
    'https://evil.example',
    '//evil.example',
    '/institution/login/../../admin',
    '/institution/login?x=1',
    '/institution/loginx',
    '',
  ])('?return=%j falls back to /?showLogin=true', (value) => {
    mockSearch = new URLSearchParams({ return: value });
    render(<ForgotPasswordPage />);
    fireEvent.click(screen.getByTestId('remember-password-signin-btn'));
    expect(mockPush).toHaveBeenCalledWith('/?showLogin=true');
  });
});
