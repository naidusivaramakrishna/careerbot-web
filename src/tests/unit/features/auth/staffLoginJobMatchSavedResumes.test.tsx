/**
 * Admin and recruiter logins hand a session to another account without going through authApi.signIn, which drops
 * Job Match's saved-resumes list (jm_savedResumes: file names + parser resume ids, not tied to an account). They must
 * drop it too, or the next person to open Job Match in this browser sees the previous user's resumes.
 */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const post = vi.fn();
vi.mock('@/lib/http', () => ({ httpClient: { post: (...args: unknown[]) => post(...args) } }));
const recruiterLogin = vi.fn();
vi.mock('@/api/recruiterAuthApiMain', () => ({ recruiterAuthApi: { login: (...args: unknown[]) => recruiterLogin(...args), signup: vi.fn() } }));

import { adminLogin } from '@/api/adminAuthApi';
import RecruiterAuthPage from '@/app/(employer)/recruiter/auth/page';
import { JOB_MATCH_SAVED_RESUMES_KEY } from '@/modules/foundation/session';

const seed = () => localStorage.setItem(JOB_MATCH_SAVED_RESUMES_KEY, JSON.stringify([{ id: 'r-prev', name: 'prev.pdf', updatedAt: null, sizeBytes: null }]));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("admin login: the previous user's Job Match saved resumes", () => {
  it('are removed when the login succeeds', async () => {
    seed();
    post.mockResolvedValue({ data: { access_token: 'cookie-set', expires_in: 3600 } });
    await adminLogin({ email: 'admin@example.com', password: 'x' } as never);
    expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).toBeNull();
  });

  it('are kept when the login fails (control)', async () => {
    seed();
    post.mockRejectedValue(Object.assign(new Error('Request failed with status code 401'), { response: { status: 401, data: {} } }));
    await expect(adminLogin({ email: 'admin@example.com', password: 'x' } as never)).rejects.toBeTruthy();
    expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).not.toBeNull();
  });
});

describe("recruiter sign-in page: the previous user's Job Match saved resumes", () => {
  const signIn = () => {
    render(<RecruiterAuthPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    fireEvent.change(screen.getByPlaceholderText('Email or Username'), { target: { value: 'rec@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'x' } });
    fireEvent.submit(screen.getByPlaceholderText('Password').closest('form') as HTMLFormElement);
  };

  it('are removed when the sign-in succeeds', async () => {
    seed();
    recruiterLogin.mockResolvedValue({ data: {} });
    signIn();
    await waitFor(() => expect(recruiterLogin).toHaveBeenCalled());
    await waitFor(() => expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).toBeNull());
  });

  it('are kept when the sign-in fails (control)', async () => {
    seed();
    recruiterLogin.mockRejectedValue(new Error('Login failed'));
    signIn();
    await waitFor(() => expect(recruiterLogin).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).not.toBeNull();
  });
});
