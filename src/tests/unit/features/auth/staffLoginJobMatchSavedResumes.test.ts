/**
 * Admin and recruiter logins hand a session to another account without going through authApi.signIn, which drops
 * Job Match's saved-resumes list (jm_savedResumes: file names + parser resume ids, not tied to an account). They must
 * drop it too, or the next person to open Job Match in this browser sees the previous user's resumes.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
vi.mock('@/lib/http', () => ({ httpClient: { post: (...args: unknown[]) => post(...args) } }));
vi.mock('@/modules/foundation/http/doors/http', () => ({ httpClient: { post: (...args: unknown[]) => post(...args) } }));

import { adminLogin } from '@/api/adminAuthApi';
import { recruiterAuthApi } from '@/modules/b2c/recruiter-legacy';
import { JOB_MATCH_SAVED_RESUMES_KEY } from '@/modules/foundation/session';

const seed = () => localStorage.setItem(JOB_MATCH_SAVED_RESUMES_KEY, JSON.stringify([{ id: 'r-prev', name: 'prev.pdf', updatedAt: null, sizeBytes: null }]));
const logins: Array<[string, () => Promise<unknown>]> = [
  ['admin login', () => adminLogin({ email: 'admin@example.com', password: 'x' } as never)],
  ['recruiter login', () => recruiterAuthApi.login({ email: 'rec@example.com', password: 'x' } as never)],
];

describe.each(logins)("%s: the previous user's Job Match saved resumes", (_name, login) => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('are removed when the login succeeds', async () => {
    seed();
    post.mockResolvedValue({ data: { access_token: 'cookie-set', expires_in: 3600, data: {} } });
    await login();
    expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).toBeNull();
  });

  it('are kept when the login fails (control)', async () => {
    seed();
    post.mockRejectedValue(Object.assign(new Error('Request failed with status code 401'), { response: { status: 401, data: {} } }));
    await expect(login()).rejects.toBeTruthy();
    expect(localStorage.getItem(JOB_MATCH_SAVED_RESUMES_KEY)).not.toBeNull();
  });
});
