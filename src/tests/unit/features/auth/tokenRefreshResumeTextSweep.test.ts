// The background token refresh can find the session ended by itself (a 403, a definitive 401, or every retry failing):
// handleUserSessionExpired then redirects without any request going through the http.ts interceptor. It must clear the
// resume builder's changed-text baselines too, the same as sign-out and the interceptor: they are keyed by resume id,
// not by account, and would otherwise stay for the next person who signs in on this browser.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const mockRefreshUser = vi.fn();
vi.mock('@/modules/foundation/auth/authApi', () => ({ refreshAccessToken: (...a: unknown[]) => mockRefreshUser(...a) }));
vi.mock('@/api/adminAuthApi', () => ({ refreshAdminToken: vi.fn() }));
vi.mock('@/modules/foundation/logger/logger', () => {
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
  return { logger: log, default: log };
});

import { CHANGED_TEXT_STORAGE_PREFIX } from '@/modules/foundation/session';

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
const location = { href: 'http://localhost/builder', pathname: '/builder', search: '', hash: '' };

/** The module keeps a "session expired" latch, so each test gets a fresh copy of the hook. */
async function mountRefresh() {
  vi.resetModules();
  const { useTokenRefresh } = await import('@/hooks/useTokenRefresh');
  return renderHook(() => useTokenRefresh(true, undefined, '/builder'));
}

describe('useTokenRefresh session end clears the resume text baselines', () => {
  beforeEach(() => {
    mockRefreshUser.mockReset();
    vi.useFakeTimers();
    Object.defineProperty(window, 'localStorage', { configurable: true, value: new ListableStorage() });
    Object.defineProperty(window, 'location', { configurable: true, writable: true, value: location });
    location.href = 'http://localhost/builder';
    // Due for a refresh on mount: refreshed an hour ago with a 30-minute token.
    localStorage.setItem('token_last_refreshed_at', String(Date.now() - 60 * 60 * 1000));
    localStorage.setItem(`${CHANGED_TEXT_STORAGE_PREFIX}resume-1`, '{"v":2,"at":1,"units":[["abc",1]]}');
    localStorage.setItem('unrelated_key', 'kept');
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(window, 'location', { configurable: true, writable: true, value: originalLocation });
    Object.defineProperty(window, 'localStorage', { configurable: true, value: originalStorage });
  });

  it('removes them when the refresh is forbidden (403), and keeps unrelated keys', async () => {
    mockRefreshUser.mockRejectedValue(Object.assign(new Error('403'), { response: { status: 403 } }));
    const { unmount } = await mountRefresh();
    await act(async () => { await Promise.resolve(); });
    expect(location.href).toContain('showLogin=true');
    expect(localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}resume-1`)).toBeNull();
    expect(localStorage.getItem('unrelated_key')).toBe('kept');
    unmount();
  });

  it('removes them when every retry fails', async () => {
    mockRefreshUser.mockRejectedValue(new Error('network'));
    const { unmount } = await mountRefresh();
    await act(async () => { await Promise.resolve(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(2 * 60 * 1000); });
    expect(location.href).toContain('showLogin=true');
    expect(localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}resume-1`)).toBeNull();
    unmount();
  });

  // The sidebar's ATS Scan / Resume restore (resumeNavMemory.ts) keeps the last report and editor path in this tab's
  // sessionStorage. sign-out and the http.ts interceptor (sessionStorage.clear()) remove it; an idle session end must
  // too, or the next account to sign in here is sent to the previous account's report / resume.
  it('forgets the ATS report and resume page the user was on', async () => {
    sessionStorage.setItem('last_ats_path', '/atslogin/report?resume_id=account-A-resume');
    sessionStorage.setItem('last_resume_path', '/builder/creation/account-A-resume');
    sessionStorage.setItem('unrelated_session_key', 'kept');
    mockRefreshUser.mockRejectedValue(Object.assign(new Error('403'), { response: { status: 403 } }));
    const { unmount } = await mountRefresh();
    await act(async () => { await Promise.resolve(); });
    expect(location.href).toContain('showLogin=true');
    expect(sessionStorage.getItem('last_ats_path')).toBeNull();
    expect(sessionStorage.getItem('last_resume_path')).toBeNull();
    expect(sessionStorage.getItem('unrelated_session_key')).toBe('kept');
    unmount();
  });

  it('keeps the ATS report and resume page while the refresh succeeds (control)', async () => {
    sessionStorage.setItem('last_ats_path', '/atslogin/report?resume_id=r1');
    sessionStorage.setItem('last_resume_path', '/builder/start/list');
    mockRefreshUser.mockResolvedValue({});
    const { unmount } = await mountRefresh();
    await act(async () => { await Promise.resolve(); });
    expect(sessionStorage.getItem('last_ats_path')).toBe('/atslogin/report?resume_id=r1');
    expect(sessionStorage.getItem('last_resume_path')).toBe('/builder/start/list');
    unmount();
  });

  it('keeps them while the refresh succeeds (control)', async () => {
    mockRefreshUser.mockResolvedValue({});
    const { unmount } = await mountRefresh();
    await act(async () => { await Promise.resolve(); });
    expect(location.href).not.toContain('showLogin=true');
    expect(localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}resume-1`)).not.toBeNull();
    unmount();
  });

  // Job Match's saved-resumes list names this account's files and parser resume ids under one browser-wide key.
  it('removes the Job Match saved-resumes list when the refresh is forbidden (403)', async () => {
    localStorage.setItem('jm_savedResumes', '[{"id":"r1","name":"Account_A.pdf"}]');
    mockRefreshUser.mockRejectedValue(Object.assign(new Error('403'), { response: { status: 403 } }));
    const { unmount } = await mountRefresh();
    await act(async () => { await Promise.resolve(); });
    expect(location.href).toContain('showLogin=true');
    expect(localStorage.getItem('jm_savedResumes')).toBeNull();
    expect(localStorage.getItem('unrelated_key')).toBe('kept');
    unmount();
  });

  it('keeps the Job Match saved-resumes list while the refresh succeeds (control)', async () => {
    localStorage.setItem('jm_savedResumes', '[{"id":"r1","name":"Account_A.pdf"}]');
    mockRefreshUser.mockResolvedValue({});
    const { unmount } = await mountRefresh();
    await act(async () => { await Promise.resolve(); });
    expect(localStorage.getItem('jm_savedResumes')).not.toBeNull();
    unmount();
  });
});
