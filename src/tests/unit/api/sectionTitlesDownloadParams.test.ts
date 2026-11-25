/**
 * A section the user renamed prints under its new name in the downloaded PDF / Word file, as in the preview: the download
 * request carries the names as `section_titles` (a JSON object keyed by the section's own name), for a builder resume and
 * for an enhanced one. Nothing is sent when no section was renamed. The real axios instance runs; only the transport is stubbed.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import httpClient from '@/lib/http';
import { downloadEnhancedResume } from '@/api/enhancerApi';
import { downloadResume } from '@/api/resumeApi';
import { appendSectionTitles } from '@/api/layoutOptions';

const calls: InternalAxiosRequestConfig[] = [];
const originalAdapter = httpClient.defaults.adapter;
const fakeAdapter: AxiosAdapter = async (config) => {
  calls.push(config);
  return { data: new Blob(['%PDF']), status: 200, statusText: 'OK', headers: {}, config };
};
const queryOf = (config: InternalAxiosRequestConfig): URLSearchParams =>
  new URL(axios.getUri(config), 'http://localhost').searchParams;

beforeEach(() => {
  calls.length = 0;
  httpClient.defaults.adapter = fakeAdapter;
});
afterEach(() => {
  httpClient.defaults.adapter = originalAdapter;
});

describe('appendSectionTitles', () => {
  it('adds the names as one JSON object', () => {
    const params = new URLSearchParams();
    appendSectionTitles(params, { 'Work Experience': 'Career History', Education: 'Studies' });
    expect(JSON.parse(params.get('section_titles') ?? 'null')).toEqual({ 'Work Experience': 'Career History', Education: 'Studies' });
  });

  it.each([undefined, {}, { Skills: '' }, { Skills: '   ' }, { '': 'Tools' }])('adds nothing for %j', (titles) => {
    const params = new URLSearchParams();
    appendSectionTitles(params, titles as Record<string, string> | undefined);
    expect(params.has('section_titles')).toBe(false);
  });

  it('keeps only the usable names', () => {
    const params = new URLSearchParams();
    appendSectionTitles(params, { Skills: 'Tools', Education: ' ' });
    expect(JSON.parse(params.get('section_titles') ?? 'null')).toEqual({ Skills: 'Tools' });
  });

  it('encodes names with special characters so the server reads them back unchanged', () => {
    const params = new URLSearchParams();
    appendSectionTitles(params, { Skills: 'Tools & "Tech" / R&D 100%' });
    const query = new URLSearchParams(`?${params.toString()}`);
    expect(JSON.parse(query.get('section_titles') ?? 'null')).toEqual({ Skills: 'Tools & "Tech" / R&D 100%' });
  });
});

describe('downloadResume (builder resume)', () => {
  const download = (titles?: Record<string, string>) =>
    downloadResume('r1', 'pdf', 'cat', 'dom', '#fff', '#000', ['Work Experience'], 'Arial', '1.2', 'Mid-Level', undefined, 'us', titles);

  it('sends the section names next to the section order', async () => {
    await download({ 'Work Experience': 'Career History' });
    const q = queryOf(calls[0]);
    expect(JSON.parse(q.get('section_order') ?? 'null')).toEqual(['Work Experience']);
    expect(JSON.parse(q.get('section_titles') ?? 'null')).toEqual({ 'Work Experience': 'Career History' });
  });

  it('sends nothing when no section was renamed, and the other parameters are unchanged', async () => {
    await download();
    const q = queryOf(calls[0]);
    expect(q.has('section_titles')).toBe(false);
    expect(q.get('format')).toBe('pdf');
    expect(q.get('catalogue_template_id')).toBe('cat');
    expect(q.get('template_id')).toBe('dom');
    expect(q.get('career_level')).toBe('Mid-Level');
  });
});

describe('downloadEnhancedResume (resume from an ATS scan)', () => {
  it('sends the section names too', async () => {
    await downloadEnhancedResume('enh-1', 'docx', 'cat', 'dom', undefined, undefined, ['Education'], undefined, undefined, undefined, undefined, 'india', { Education: 'Studies' });
    const q = queryOf(calls[0]);
    expect(q.get('format')).toBe('docx');
    expect(JSON.parse(q.get('section_titles') ?? 'null')).toEqual({ Education: 'Studies' });
  });

  it('sends nothing when no section was renamed', async () => {
    await downloadEnhancedResume('enh-1', 'pdf');
    expect(queryOf(calls[0]).has('section_titles')).toBe(false);
  });
});
