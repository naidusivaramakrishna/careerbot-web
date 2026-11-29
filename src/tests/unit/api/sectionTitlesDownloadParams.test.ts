/**
 * A section the user renamed prints under its new name in the downloaded PDF / Word file, as in the preview: the download
 * request carries the names as `section_titles` (a JSON object keyed by the section's own name), for a builder resume and
 * for an enhanced one. Nothing is sent when no section was renamed. The real axios instance runs; only the transport is stubbed.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import httpClient from '@/modules/foundation/http/http';
import { downloadEnhancedResume } from '@/modules/candidate-features/enhancer/enhancerApi';
import { downloadResume } from '@/modules/candidate-features/resume-core/resumeApi';
import { appendSectionTitles, cleanSectionTitle, MAX_SECTION_TITLE_LENGTH, MAX_SECTION_TITLES } from '@/modules/candidate-features/resume-core/layoutOptions';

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

/**
 * What careerbot-api reads from section_titles (careerbot-api #898, parse_section_titles): a JSON object, at most 40
 * entries, each title plain text of at most 60 characters (control characters, "<" and ">" dropped, white space
 * collapsed). The request is cleaned the same way here, so a long or hand-edited record in this browser is bounded and
 * the file prints what the preview shows.
 */
describe('appendSectionTitles: only what the server accepts', () => {
  const sent = (titles: Record<string, string>, options?: Parameters<typeof appendSectionTitles>[2]) => {
    const params = new URLSearchParams();
    appendSectionTitles(params, titles, options);
    return params.has('section_titles') ? (JSON.parse(params.get('section_titles') as string) as Record<string, string>) : null;
  };

  it('cuts a title to 60 characters (an edited record can hold any length)', () => {
    expect(sent({ Skills: 'x'.repeat(5000) })).toEqual({ Skills: 'x'.repeat(MAX_SECTION_TITLE_LENGTH) });
    expect(MAX_SECTION_TITLE_LENGTH).toBe(60);
  });

  it('cuts by characters, never in the middle of an emoji', () => {
    const title = sent({ Skills: `${'a'.repeat(59)}😀😀` })?.Skills ?? '';
    expect(Array.from(title)).toHaveLength(60);
    expect(title.endsWith('😀')).toBe(true);
  });

  it('drops markup and control characters and collapses white space, as the server does', () => {
    expect(sent({ Skills: ' <b>Tools</b>\u0000\n\tand   more ' })).toEqual({ Skills: 'b Tools /b and more' });
    expect(sent({ Skills: '<<>>' })).toBeNull();
  });

  it('sends at most 40 names', () => {
    const many = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`Section ${i}`, `Name ${i}`]));
    expect(Object.keys(sent(many) ?? {})).toHaveLength(MAX_SECTION_TITLES);
    expect(MAX_SECTION_TITLES).toBe(40);
  });

  it('leaves out a key that is not a section name (too long)', () => {
    expect(sent({ ['k'.repeat(101)]: 'X', Skills: 'Tools' })).toEqual({ Skills: 'Tools' });
  });

  it('with the printed sections given, sends only their names', () => {
    expect(sent({ Skills: 'Tools', Hobbies: 'Pastimes' }, { listed: ['Skills', 'Education'] })).toEqual({ Skills: 'Tools' });
  });

  it('with no printed list (no section_order is sent: the template decides), keeps every name', () => {
    expect(sent({ Skills: 'Tools', Hobbies: 'Pastimes' }, { listed: [] })).toEqual({ Skills: 'Tools', Hobbies: 'Pastimes' });
  });

  it('keeps a section named "__proto__" as a name like any other', () => {
    const titles = JSON.parse('{"__proto__":"Odd","Skills":"Tools"}') as Record<string, string>;
    expect(sent(titles)).toEqual(JSON.parse('{"__proto__":"Odd","Skills":"Tools"}'));
  });

  it('sends {} when the order is complete and nothing was renamed, and nothing otherwise', () => {
    expect(sent({}, { complete: true })).toEqual({});
    expect(sent({})).toBeNull();
  });

  it('cleanSectionTitle: a non-text value is no title', () => {
    expect(cleanSectionTitle(42)).toBe('');
    expect(cleanSectionTitle('  Studies ')).toBe('Studies');
  });
});

describe('downloadEnhancedResume: a hidden section is not printed', () => {
  // The enhanced route prints a section the order leaves out after the listed ones unless section_titles comes too, and
  // draws a request with section_titles with the standard renderer (careerbot-api #898): so it is sent for a rename (as
  // before) or a hidden section, and never for a request with neither.
  const enhanced = (titles?: Record<string, string>, leavesOutHidden?: boolean, order: string[] | undefined = ['Education']) =>
    downloadEnhancedResume('enh-1', 'pdf', 'cat', undefined, undefined, undefined, order, undefined, undefined, undefined, undefined, undefined, titles, leavesOutHidden);

  it('sends section_titles {} with an order that leaves a hidden section out, so only the listed ones print', async () => {
    await enhanced({}, true);
    const q = queryOf(calls[0]);
    expect(JSON.parse(q.get('section_order') ?? 'null')).toEqual(['Education']);
    expect(JSON.parse(q.get('section_titles') ?? 'null')).toEqual({});
  });

  it('sends no section_titles when nothing is hidden or renamed (the request is drawn as before)', async () => {
    await enhanced({}, false);
    expect(queryOf(calls[0]).has('section_titles')).toBe(false);
  });

  it('a rename of a section that is not printed still marks the order complete, as before: {}', async () => {
    await enhanced({ Hobbies: 'Pastimes' }, false);
    expect(JSON.parse(queryOf(calls[0]).get('section_titles') ?? 'null')).toEqual({});
  });

  it('without an order there is nothing to complete: no {} (the template decides)', async () => {
    await enhanced({}, true, []);
    expect(queryOf(calls[0]).has('section_titles')).toBe(false);
  });

  it('a renamed section that is not printed is not sent (builder resume)', async () => {
    await downloadResume('r1', 'pdf', 'cat', 'dom', undefined, undefined, ['Education'], undefined, undefined, undefined, undefined, undefined, { Education: 'Studies', Hobbies: 'Pastimes' });
    expect(JSON.parse(queryOf(calls[0]).get('section_titles') ?? 'null')).toEqual({ Education: 'Studies' });
  });
});

/**
 * Contract with careerbot-api #898, merged into its develop2 as 036dfe34 (section_titles.parse_section_titles, which
 * applies the same limits on the server): its test vectors, run through the client. What the client sends is what that
 * parser keeps. A backend deployed without #898 ignores section_titles (an unknown query parameter).
 */
describe('section_titles contract: careerbot-api #898 parse_section_titles vectors', () => {
  const sent = (titles: Record<string, unknown>) => {
    const params = new URLSearchParams();
    appendSectionTitles(params, titles as Record<string, string>);
    return params.has('section_titles') ? (JSON.parse(params.get('section_titles') as string) as Record<string, string>) : {};
  };

  it.each([
    [{ 'Work Experience': 'Career History' }, { 'Work Experience': 'Career History' }],
    [{ Skills: 7, Education: null, Projects: ['x'], Awards: 'Honours' }, { Awards: 'Honours' }],
    [{ Skills: '  Core \n\t Tools\u0000  ' }, { Skills: 'Core Tools' }],
    [{ Skills: '   ', Education: '\u0007' }, {}],
    [{ Skills: 'Skills <b>bold' }, { Skills: 'Skills b bold' }],
    [{ Skills: '<font color=red>x' }, { Skills: 'font color=red x' }],
    [{ Skills: 'A < B > C' }, { Skills: 'A B C' }],
  ])('%j is sent as the server keeps it: %j', (input, kept) => {
    expect(sent(input)).toEqual(kept);
  });

  it('a long title is cut to the server limit, and at most its entry limit is sent', () => {
    expect(sent({ Skills: 'x'.repeat(500) }).Skills).toHaveLength(60);
    expect(Object.keys(sent(Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`Section ${i}`, `Title ${i}`]))))).toHaveLength(40);
  });

  // The one white-space character the server collapses that JavaScript's \s does not match
  it('sends U+0085 (next line) as a space, as the server reads it', () => {
    expect(sent({ Skills: 'Core\u0085Tools' })).toEqual({ Skills: 'Core Tools' });
    expect(sent({ Skills: '\u0085' })).toEqual({});
  });

  // The server keeps these, but its Word renderer cannot write them: the download would fail
  it.each(['\ud800', '\udfff', '\ufffe', '\uffff'])('does not send %j, which a Word file cannot hold', (character) => {
    expect(sent({ Skills: `Core${character}Tools` })).toEqual({ Skills: 'Core Tools' });
    expect(sent({ Skills: character })).toEqual({});
  });

  it('keeps a character made of a surrogate pair', () => {
    expect(sent({ Skills: 'Tools \ud83d\ude00 \udbff\udfff' })).toEqual({ Skills: 'Tools \ud83d\ude00 \udbff\udfff' });
  });

  it('what is sent comes back unchanged through the same cleaning (the server has nothing left to change)', () => {
    const once = sent({ Skills: ' <i>Tools</i>\u007f and\u0000more ', Education: `${'é'.repeat(70)}` });
    expect(sent(once)).toEqual(once);
  });
});
