/**
 * Job Match's saved-resumes list (file names and parser resume ids under one browser-wide key) must not reach the
 * next account. Sign-out, the 401 interceptor and the token refresh clear it while a page is open; a session that
 * ended with no page open is caught at the next successful sign-in. The real authApi runs; only the transport is stubbed.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { AxiosAdapter, AxiosResponse } from 'axios';
import { AxiosError } from 'axios';
import { httpClient } from '@/lib/http';
import { signIn } from '@/api/authApi';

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
