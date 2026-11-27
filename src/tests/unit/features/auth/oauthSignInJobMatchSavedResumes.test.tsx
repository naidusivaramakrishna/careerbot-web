/**
 * Job Match's saved-resumes list (jm_savedResumes) names the files and parser resume ids of whoever used this
 * browser. It is not keyed by account, so authApi.signIn drops it (jobMatchSavedResumesSignIn.test.ts): a session
 * that ended with no page open never ran a teardown. Google and LinkedIn sign-ins do not pass through signIn(); the
 * success pages where the backend's OAuth callback lands must drop it the same way.
 *
 * Without it: account A's session expires while the browser is closed, B signs in with Google, opens Job Match and
 * sees A's saved resumes.
 */
import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';

const mockRouter = { push: vi.fn() };
vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  useSearchParams: () => new URLSearchParams(),
}));

const mockIsAuthenticated = vi.fn<[], Promise<boolean>>();
vi.mock('@/api/authApi', () => ({
  isAuthenticated: () => mockIsAuthenticated(),
}));

vi.mock('@/lib/authRedirect', () => ({
  getStoredAuthRedirect: () => '/dashboard',
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), loading: vi.fn(), dismiss: vi.fn() },
}));

import GoogleOAuthSuccess from '@/app/auth/google/success/page';
import LinkedInOAuthSuccess from '@/app/auth/linkedin/success/page';
import { OAuthSuccessPage } from '@/components/auth/OAuthSuccessPage';
import { JOB_MATCH_SAVED_RESUMES_KEY } from '@/modules/foundation/session';

const providers: Array<[string, () => React.ReactElement]> = [
  ['Google (/auth/google/success)', () => <GoogleOAuthSuccess />],
  ['LinkedIn (/auth/linkedin/success)', () => <LinkedInOAuthSuccess />],
  ['OAuthSuccessPage component', () => <OAuthSuccessPage provider="LinkedIn" />],
];

const seedPreviousAccountList = () =>
  localStorage.setItem(
    JOB_MATCH_SAVED_RESUMES_KEY,
    JSON.stringify([{ id: 'resume-of-account-a', name: 'a.pdf', updatedAt: '2026-11-01T00:00:00.000Z', sizeBytes: 1024 }]),
  );

describe.each(providers)("%s: the previous account's Job Match saved resumes", (_name, renderPage) => {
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

  it('are kept when the OAuth session could not be verified (no session was handed over)', async () => {
    seedPreviousAccountList();
    localStorage.setItem('unrelated', 'kept');
    mockIsAuthenticated.mockResolvedValue(false);
    render(renderPage());
    await waitFor(() => expect(mockIsAuthenticated).toHaveBeenCalled());
    // Let the rejected-session branch run.
    await new Promise((r) => setTimeout(r, 0));
    expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).not.toBeNull();
    expect(localStorage.getItem('unrelated')).toBe('kept');
  });
});
