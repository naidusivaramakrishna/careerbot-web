import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { signOut } from '@/modules/foundation/auth/doors/sessionAuth';
import { CHANGED_TEXT_STORAGE_PREFIX } from '@/modules/candidate-features/resume-builder/creation/_utils/changedTextBaselines';
import { SAVED_RESUMES_KEY } from '@/modules/b2c/jobmatch/wizard/savedResumes';

/**
 * signOut() must not leave the preview's "changed text" baselines behind. Each one is the full text of a resume as it
 * was first opened in this browser (useChangedTextHighlights keeps it so the highlights survive a reload), and the
 * keys carry only the resume id, not the account: the next person to sign in on this browser could read them.
 */
const originalLocation = window.location;
const originalStorage = window.localStorage;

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

describe('signOut clears the resume text baselines', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true } as Response);
    Object.defineProperty(window, 'location', { configurable: true, writable: true, value: { href: '' } });
    Object.defineProperty(window, 'localStorage', { configurable: true, value: new ListableStorage() });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
    Object.defineProperty(window, 'localStorage', { configurable: true, value: originalStorage });
  });

  it('removes every changed-text baseline and keeps unrelated keys', async () => {
    localStorage.setItem(`${CHANGED_TEXT_STORAGE_PREFIX}resume-1`, '[["summary\\u0000Built pipelines",1]]');
    localStorage.setItem(`${CHANGED_TEXT_STORAGE_PREFIX}resume-2`, '[]');
    localStorage.setItem('tenant_id', 't1');

    await signOut();

    expect(localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}resume-1`)).toBeNull();
    expect(localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}resume-2`)).toBeNull();
    expect(localStorage.getItem('tenant_id')).toBe('t1');
  });

  it('removes the Job Match saved-resumes list, the same key savedResumes.ts writes', async () => {
    localStorage.setItem(SAVED_RESUMES_KEY, '[{"id":"r1","name":"Account_A.pdf"}]');
    await signOut();
    expect(localStorage.getItem(SAVED_RESUMES_KEY)).toBeNull();
    expect(SAVED_RESUMES_KEY).toBe('jm_savedResumes');
  });
});
