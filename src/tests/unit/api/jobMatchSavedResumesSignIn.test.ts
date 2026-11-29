/**
 * Job Match's saved-resumes list (file names and parser resume ids under one browser-wide key) must not reach the
 * next account. Sign-out, the 401 interceptor and the token refresh clear it while a page is open; a session that
 * ended with no page open is caught at the next successful sign-in. The real authApi runs; only the transport is stubbed.
 * Every other sign-in that hands a session over does the same: the Google / LinkedIn success pages (and the shared
 * OAuthSuccessPage), admin login and the recruiter auth page.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createElement, type ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AxiosAdapter, AxiosResponse } from 'axios';
import { AxiosError } from 'axios';
import { httpClient } from '@/modules/foundation/http/http';
import { signIn } from '@/modules/foundation/auth/doors/sessionAuth';
import { adminLogin } from '@/api/adminAuthApi';
import GoogleOAuthSuccess from '@/app/auth/google/success/page';
import LinkedInOAuthSuccess from '@/app/auth/linkedin/success/page';
import { OAuthSuccessPage } from '@/components/auth/OAuthSuccessPage';
import RecruiterAuthPage from '@/app/(employer)/recruiter/auth/page';
import { JOB_MATCH_SAVED_RESUMES_KEY } from '@/modules/foundation/session';

const mockRouter = { push: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => mockRouter, useSearchParams: () => new URLSearchParams() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), loading: vi.fn(), dismiss: vi.fn() } }));
vi.mock('@/modules/foundation/session/authRedirect', () => ({ getStoredAuthRedirect: () => '/dashboard' }));
// The OAuth pages verify the cookie session with isAuthenticated; signIn above stays real.
const mockIsAuthenticated = vi.fn<[], Promise<boolean>>();
vi.mock('@/modules/foundation/auth/doors/isAuthenticated', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/foundation/auth/doors/isAuthenticated')>()),
  isAuthenticated: () => mockIsAuthenticated(),
}));
const recruiterLogin = vi.fn();
vi.mock('@/modules/b2c/recruiter-legacy/api/recruiterAuthApiMain', () => ({ recruiterAuthApi: { login: (...args: unknown[]) => recruiterLogin(...args), signup: vi.fn() } }));

const originalAdapter = httpClient.defaults.adapter;
let signinStatus = 200;

const fakeAdapter: AxiosAdapter = async (config) => {
  const response: AxiosResponse = {
    data: signinStatus === 200 ? { access_token: 'a', refresh_token: 'r', token_type: 'bearer', expires_in: 1800 } : { detail: 'Invalid credentials' },
    status: signinStatus, statusText: String(signinStatus), headers: {}, config,
  };
  if (signinStatus === 200) return response;
  throw new AxiosError(`Request failed with status code ${signinStatus}`, AxiosError.ERR_BAD_REQUEST, config, null, response);
};

describe('Job Match saved resumes at sign-in', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    signinStatus = 200;
    httpClient.defaults.adapter = fakeAdapter;
    localStorage.setItem('jm_savedResumes', '[{"id":"r1","name":"Previous_Account.pdf"}]');
  });
  afterEach(() => { httpClient.defaults.adapter = originalAdapter; vi.unstubAllGlobals(); });

  it('a successful sign-in removes the previous session\'s list', async () => {
    await signIn({ email: 'me@example.com', password: 'pw' });
    expect(localStorage.getItem('jm_savedResumes')).toBeNull();
  });

  it('a failed sign-in leaves it alone (control)', async () => {
    signinStatus = 401;
    await expect(signIn({ email: 'me@example.com', password: 'pw' })).rejects.toBeTruthy();
    expect(localStorage.getItem('jm_savedResumes')).not.toBeNull();
  });
});

// The list of the account that used this browser before, for the cases below.
const seedPreviousAccountList = () =>
  localStorage.setItem(JOB_MATCH_SAVED_RESUMES_KEY, JSON.stringify([{ id: 'resume-of-account-a', name: 'a.pdf', updatedAt: null, sizeBytes: null }]));

// Google and LinkedIn land on these pages with the session already set as cookies; they never call signIn().
const oauthPages: Array<[string, () => ReactElement]> = [
  ['Google (/auth/google/success)', () => createElement(GoogleOAuthSuccess)],
  ['LinkedIn (/auth/linkedin/success)', () => createElement(LinkedInOAuthSuccess)],
  ['OAuthSuccessPage component', () => createElement(OAuthSuccessPage, { provider: 'LinkedIn' })],
];

describe.each(oauthPages)("%s: the previous account's Job Match saved resumes", (_name, renderPage) => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('are removed once the OAuth session is verified', async () => {
    seedPreviousAccountList();
    mockIsAuthenticated.mockResolvedValue(true);
    render(renderPage());
    await waitFor(() => expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).toBeNull());
  });

  it('are kept when the OAuth session could not be verified (control)', async () => {
    seedPreviousAccountList();
    mockIsAuthenticated.mockResolvedValue(false);
    render(renderPage());
    await waitFor(() => expect(mockIsAuthenticated).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).not.toBeNull();
  });
});

// The new account's cookies are already set; leaving the page while they are verified must not skip the clear.
describe.each(oauthPages.slice(0, 2))('%s: left before the session was verified', (_name, renderPage) => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const leaveThenVerify = async (authed: boolean) => {
    let verify!: (value: boolean) => void;
    mockIsAuthenticated.mockReturnValue(new Promise<boolean>((resolve) => { verify = resolve; }));
    const { unmount } = render(renderPage());
    await waitFor(() => expect(mockIsAuthenticated).toHaveBeenCalled());
    unmount();
    verify(authed);
    await new Promise((r) => setTimeout(r, 0));
  };

  it("still removes the previous account's list once the session is verified", async () => {
    seedPreviousAccountList();
    await leaveThenVerify(true);
    await waitFor(() => expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).toBeNull());
  });

  it('keeps it when that session could not be verified (control)', async () => {
    seedPreviousAccountList();
    await leaveThenVerify(false);
    expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).not.toBeNull();
  });
});

describe("admin login: the previous user's Job Match saved resumes", () => {
  beforeEach(() => {
    localStorage.clear();
    signinStatus = 200;
    httpClient.defaults.adapter = fakeAdapter;
    seedPreviousAccountList();
  });
  afterEach(() => { httpClient.defaults.adapter = originalAdapter; });

  it('are removed when the login succeeds', async () => {
    await adminLogin({ email: 'admin@example.com', password: 'pw' } as never);
    expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).toBeNull();
  });

  it('are kept when the login fails (control)', async () => {
    signinStatus = 401;
    await expect(adminLogin({ email: 'admin@example.com', password: 'pw' } as never)).rejects.toBeTruthy();
    expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).not.toBeNull();
  });
});

describe("recruiter auth page: the previous user's Job Match saved resumes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    seedPreviousAccountList();
  });

  const signInAsRecruiter = () => {
    render(createElement(RecruiterAuthPage));
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    fireEvent.change(screen.getByPlaceholderText('Email or Username'), { target: { value: 'rec@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'pw' } });
    fireEvent.submit(screen.getByPlaceholderText('Password').closest('form') as HTMLFormElement);
  };

  it('are removed when the sign-in succeeds', async () => {
    recruiterLogin.mockResolvedValue({ data: {} });
    signInAsRecruiter();
    await waitFor(() => expect(recruiterLogin).toHaveBeenCalled());
    await waitFor(() => expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).toBeNull());
  });

  it('are kept when the sign-in fails (control)', async () => {
    recruiterLogin.mockRejectedValue(new Error('Login failed'));
    signInAsRecruiter();
    await waitFor(() => expect(recruiterLogin).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).not.toBeNull();
  });
});
