/**
 * The changed-text baselines kept in the browser are bounded: each line is stored as a hash (never the resume text),
 * a resume not opened here for 30 days loses its baseline, and at most 10 resumes keep one (the least recently opened
 * other resumes go first). The resume in use is never dropped, and opening it again starts its 30 days over.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useChangedTextHighlights, resetChangedTextBaselines } from '@/modules/candidate-features/resume-builder/creation/_hooks/useChangedTextHighlights';
import {
  CHANGED_TEXT_BASELINE_TTL_MS,
  CHANGED_TEXT_STORAGE_PREFIX,
  MAX_STORED_CHANGED_TEXT_BASELINES,
  type StoredChangedTextBaseline,
} from '@/modules/candidate-features/resume-builder/creation/_utils/changedTextBaselines';
import { collectTextUnits, unitKey } from '@/modules/candidate-features/resume-builder/creation/_utils/fixedTextHighlight';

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
const NOW = Date.UTC(2026, 10, 22, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;
const RESUME = { professionalSummary: { summary: 'Built data pipelines for a retail bank' }, skills: ['Python', 'Kafka'] };
const EDITED = { ...RESUME, skills: ['Python', 'Kafka', 'Spark'] };

const stored = (id: string) => window.localStorage.getItem(`${CHANGED_TEXT_STORAGE_PREFIX}${id}`);
const open = (id: string, data: unknown) => renderHook(() => useChangedTextHighlights(id, data, true));
const texts = (units: Array<{ text: string }>) => units.map((unit) => unit.text);
/** Another resume's baseline, as the hook writes it, last opened `daysAgo` days before NOW. */
const seed = (id: string, daysAgo: number) =>
  window.localStorage.setItem(`${CHANGED_TEXT_STORAGE_PREFIX}${id}`, JSON.stringify({ v: 2, at: NOW - daysAgo * DAY, units: [['x', 1]] }));
const storedIds = () =>
  Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i) ?? '')
    .filter((key) => key.startsWith(CHANGED_TEXT_STORAGE_PREFIX))
    .map((key) => key.slice(CHANGED_TEXT_STORAGE_PREFIX.length))
    .sort();

describe('changed-text baselines kept in the browser are bounded', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    Object.defineProperty(window, 'localStorage', { configurable: true, value: new ListableStorage() });
    resetChangedTextBaselines();
  });

  afterEach(() => {
    resetChangedTextBaselines();
    vi.useRealTimers();
    Object.defineProperty(window, 'localStorage', { configurable: true, value: originalStorage });
  });

  it('stores line hashes, never the resume text', () => {
    open('r1', RESUME);
    const raw = stored('r1') ?? '';
    expect(raw).not.toBe('');
    expect(raw).not.toContain('Built data pipelines');
    expect(raw).not.toContain('Python');
    expect(JSON.parse(raw)).toMatchObject({ v: 2, at: NOW });
  });

  it('control: an edit is still painted after a reload (the baseline is read back from the browser)', () => {
    open('r1', RESUME).unmount();
    resetChangedTextBaselines({ keepStored: true });
    expect(texts(open('r1', EDITED).result.current)).toEqual(['Spark']);
  });

  it('drops another resume not opened for longer than the TTL, and keeps a recent one', () => {
    seed('old', CHANGED_TEXT_BASELINE_TTL_MS / DAY + 1);
    seed('recent', 2);
    open('r1', RESUME);
    expect(storedIds()).toEqual(['r1', 'recent']);
  });

  it('starts again when the resume in use was last opened longer ago than the TTL', () => {
    open('r1', RESUME).unmount();
    resetChangedTextBaselines({ keepStored: true });
    vi.setSystemTime(NOW + CHANGED_TEXT_BASELINE_TTL_MS + DAY);
    // the expired baseline is not used: the text opened now is the new starting point
    expect(open('r1', EDITED).result.current).toEqual([]);
    expect(JSON.parse(stored('r1') ?? '{}').at).toBe(NOW + CHANGED_TEXT_BASELINE_TTL_MS + DAY);
  });

  it('opening a resume again starts its 30 days over', () => {
    open('r1', RESUME).unmount();
    resetChangedTextBaselines({ keepStored: true });
    vi.setSystemTime(NOW + 20 * DAY);
    expect(texts(open('r1', EDITED).result.current)).toEqual(['Spark']);
    resetChangedTextBaselines({ keepStored: true });
    vi.setSystemTime(NOW + 40 * DAY);
    expect(texts(open('r1', EDITED).result.current)).toEqual(['Spark']);
  });

  it(`keeps at most ${MAX_STORED_CHANGED_TEXT_BASELINES} resumes, dropping the least recently opened others`, () => {
    for (let i = 0; i < 12; i += 1) seed(`other-${String(i).padStart(2, '0')}`, i + 1);
    open('r1', RESUME);
    const ids = storedIds();
    expect(ids).toHaveLength(MAX_STORED_CHANGED_TEXT_BASELINES);
    expect(ids).toContain('r1');
    // other-00 is the most recently opened, other-11 the least
    expect(ids).toContain('other-00');
    expect(ids).not.toContain('other-11');
    expect(ids).not.toContain('other-09');
  });

  it('rewrites a baseline left in the first, plain-text format as hashes, and keeps its highlights', () => {
    open('r1', RESUME).unmount();
    // the same baseline as the first format wrote it: the lines themselves
    const lines = (JSON.parse(stored('r1') ?? '{}') as StoredChangedTextBaseline).units.length;
    expect(lines).toBeGreaterThan(0);
    const plain = JSON.stringify(collectTextUnits(RESUME).map((unit) => [unitKey(unit), 1]));
    window.localStorage.setItem(`${CHANGED_TEXT_STORAGE_PREFIX}r1`, plain);
    window.localStorage.setItem(`${CHANGED_TEXT_STORAGE_PREFIX}other`, plain);
    resetChangedTextBaselines({ keepStored: true });

    expect(texts(open('r1', EDITED).result.current)).toEqual(['Spark']);
    for (const id of ['r1', 'other']) {
      expect(stored(id)).not.toContain('Built data pipelines');
      expect(JSON.parse(stored(id) ?? '{}')).toMatchObject({ v: 2, at: NOW });
    }
  });

  it('removes a first-format baseline of the open resume when it cannot be rewritten hashed (storage full)', () => {
    const plain = JSON.stringify(collectTextUnits(RESUME).map((unit) => [unitKey(unit), 1]));
    window.localStorage.setItem(`${CHANGED_TEXT_STORAGE_PREFIX}r1`, plain);
    const full = window.localStorage as ListableStorage;
    const setItem = full.setItem.bind(full);
    full.setItem = (key: string, value: string) => {
      if (key.startsWith(CHANGED_TEXT_STORAGE_PREFIX)) throw new DOMException('full', 'QuotaExceededError');
      setItem(key, value);
    };
    // this page still paints against it from memory
    expect(texts(open('r1', EDITED).result.current)).toEqual(['Spark']);
    expect(stored('r1')).toBeNull();
  });

  it('never prunes a resume this page still holds in memory', () => {
    open('kept-in-memory', RESUME);
    window.localStorage.setItem(`${CHANGED_TEXT_STORAGE_PREFIX}kept-in-memory`, JSON.stringify({ v: 2, at: NOW - 400 * DAY, units: [] }));
    for (let i = 0; i < 12; i += 1) seed(`other-${String(i).padStart(2, '0')}`, i + 1);
    open('r1', RESUME);
    expect(storedIds()).toContain('kept-in-memory');
  });
});
