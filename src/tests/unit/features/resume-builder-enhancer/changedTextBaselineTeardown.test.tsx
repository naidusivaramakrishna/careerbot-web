/**
 * A session teardown (sign-out, or the server ending the session) removes the stored changed-text baselines. A builder
 * page that is still open while the browser navigates away must not write the resume text back: the sweep leaves the
 * builder's in-memory copy alone, and while that copy exists the hook never writes a baseline again.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useChangedTextHighlights, resetChangedTextBaselines } from '@/modules/candidate-features/resume-builder/creation/_hooks/useChangedTextHighlights';
import { CHANGED_TEXT_STORAGE_PREFIX, clearStoredResumeTextBaselines } from '@/modules/foundation/session';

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

const originalStorage = window.localStorage;
const RESUME = { professionalSummary: { summary: 'Built data pipelines for a retail bank' }, skills: ['Python'] };

describe('changed-text baselines and a session teardown', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, value: new ListableStorage() });
    resetChangedTextBaselines();
  });

  afterEach(() => {
    resetChangedTextBaselines();
    Object.defineProperty(window, 'localStorage', { configurable: true, value: originalStorage });
  });

  it('removes the stored baselines, and an open builder that re-renders afterwards does not write them back', () => {
    const hook = renderHook((p: { data: unknown }) => useChangedTextHighlights('r1', p.data, true), { initialProps: { data: RESUME } });
    expect(window.localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}r1`)).toMatch(/^\{"v":2,/);
    expect(window.localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}r1`)).not.toContain('Built data pipelines');

    clearStoredResumeTextBaselines();
    expect(window.localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}r1`)).toBeNull();

    // an autosave or reload lands before the page has navigated away
    hook.rerender({ data: { ...RESUME, skills: ['Python', 'Spark'] } });
    expect(window.localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}r1`)).toBeNull();
    // the open page still paints its edits against the baseline it already had
    expect(hook.result.current.map((unit) => unit.text)).toEqual(['Spark']);
  });

  it('keeps keys that are not changed-text baselines', () => {
    window.localStorage.setItem(`${CHANGED_TEXT_STORAGE_PREFIX}r2`, '[]');
    window.localStorage.setItem('sectionOrder_a@b.c_r2', '["Skills"]');
    clearStoredResumeTextBaselines();
    expect(window.localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}r2`)).toBeNull();
    expect(window.localStorage.getItem('sectionOrder_a@b.c_r2')).toBe('["Skills"]');
  });
});
