// A session the server ends (the refresh token is rejected) must clear the resume builder's changed-text baselines,
// the same as an explicit sign-out: each is the full text of a resume as it was first opened in this browser, keyed by
// resume id only (not by account), so the next person to sign in on this browser could read them.
//
// Real lib/http.ts client; only the transport is replaced (same method as httpCrashReplaySkip.test.ts).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const transport = vi.hoisted(() => ({ calls: [] as string[] }));

vi.mock('axios', async (importOriginal) => {
  const mod = await importOriginal<typeof import('axios')>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (mod.default.defaults as any).adapter = (config: any) => {
    const url = String(config.url ?? '');
    transport.calls.push(`${String(config.method).toUpperCase()} ${url}`);
    const fail = (status: number, data: unknown) => Promise.reject(
      Object.assign(new Error(`Request failed with status code ${status}`), {
        isAxiosError: true, config, response: { status, statusText: 'x', data, headers: {}, config },
      })
    );
    if (url.includes('/auth/refresh')) return fail(401, { detail: 'Refresh token revoked. Please sign in again.' });
    if (url.includes('/x/expired')) return fail(401, { error: { error_code: 'UNAUTHORIZED' } });
    return Promise.resolve({ data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config });
  };
  return mod;
});

import { httpClient } from '@/modules/foundation/http/http';
import { CHANGED_TEXT_STORAGE_PREFIX } from '@/modules/candidate-features/resume-builder/creation/_utils/changedTextBaselines';

/** A Storage that can be listed (the shared test setup's mock has no length/key, so a prefix sweep cannot run on it). */
class ListableStorage implements Storage {
  private data = new Map<string, string>();
  get length() { return this.data.size; }
  key(index: number) { return Array.from(this.data.keys())[index] ?? null; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, String(value)); }
  removeItem(key: string) { this.data.delete(key); }
  clear() { this.data.clear(); }
}

const originalLocation = window.location;
const originalStorage = window.localStorage;

describe('lib/http session expiry clears the resume text baselines', { timeout: 300_000 }, () => {
  beforeEach(() => {
    transport.calls.length = 0;
    Object.defineProperty(window, 'location', { configurable: true, writable: true, value: { href: '', pathname: '/builder', search: '' } });
    Object.defineProperty(window, 'localStorage', { configurable: true, value: new ListableStorage() });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
    Object.defineProperty(window, 'localStorage', { configurable: true, value: originalStorage });
  });

  it('removes every changed-text baseline when the refresh token is rejected, and keeps unrelated keys', async () => {
    localStorage.setItem(`${CHANGED_TEXT_STORAGE_PREFIX}resume-1`, '[["summary\\u0000Built pipelines",1]]');
    localStorage.setItem(`${CHANGED_TEXT_STORAGE_PREFIX}resume-2`, '[]');
    localStorage.setItem('unrelated_key', 'kept');

    await expect(httpClient.get('/x/expired')).rejects.toBeTruthy();

    expect(transport.calls.some(call => call.includes('/auth/refresh'))).toBe(true);
    expect(localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}resume-1`)).toBeNull();
    expect(localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}resume-2`)).toBeNull();
    expect(localStorage.getItem('unrelated_key')).toBe('kept');
  });

  // Job Match's saved-resumes list (file names and parser resume ids) is one browser-wide key, not per account.
  it('removes the Job Match saved-resumes list when the refresh token is rejected', async () => {
    localStorage.setItem('jm_savedResumes', '[{"id":"r1","name":"Account_A.pdf"}]');
    localStorage.setItem('unrelated_key', 'kept');

    await expect(httpClient.get('/x/expired')).rejects.toBeTruthy();

    expect(localStorage.getItem('jm_savedResumes')).toBeNull();
    expect(localStorage.getItem('unrelated_key')).toBe('kept');
  });
});
