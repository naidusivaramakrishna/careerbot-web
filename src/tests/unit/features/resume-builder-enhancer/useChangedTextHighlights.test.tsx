/**
 * Any change to the resume text is painted green, with or without a suggestion. The baseline is the resume as it
 * was when it finished loading; a bullet with one word changed is a new line, so the whole bullet is painted.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useChangedTextHighlights, resetChangedTextBaselines, forgetChangedTextFor } from '@/modules/candidate-features/resume-builder/creation/_hooks/useChangedTextHighlights';
import { collectTextUnits, displayVariants, findHighlightRanges } from '@/modules/candidate-features/resume-builder/creation/_utils/fixedTextHighlight';

type Props = { data: unknown; ready?: boolean };
const mount = (data: unknown, ready = true) =>
  renderHook((p: Props) => useChangedTextHighlights('r1', p.data, p.ready ?? true), { initialProps: { data, ready } as Props });
const texts = (units: { text: string }[]) => units.map((unit) => unit.text).sort();

const RESUME = {
  personalInfo: { fullname: 'Asha Rao', location: 'Pune' },
  skills: ['React'],
  workExperience: [{
    company: 'Acme', role: 'Engineer', startDate: '2019-01', endDate: '2021-06', currentlyWorking: false,
    description: '<ul><li>Built the quiz platform for 10k students</li><li>Cut load time by 40%</li></ul>',
  }],
};

beforeEach(() => {
  resetChangedTextBaselines();
  // the test setup's localStorage cannot be listed, so the reset above cannot clear the kept baselines
  window.localStorage.clear();
});

describe('useChangedTextHighlights', () => {
  it('paints nothing for the resume as it was opened', () => {
    expect(mount(RESUME).result.current).toEqual([]);
  });

  it('paints text that was added', () => {
    const hook = mount(RESUME);
    hook.rerender({ data: { ...RESUME, skills: ['React', 'Docker'] } });
    expect(texts(hook.result.current)).toEqual(['Docker']);
  });

  it('paints the whole bullet when one word in it changes, and only that bullet', () => {
    const hook = mount(RESUME);
    const edited = {
      ...RESUME,
      workExperience: [{ ...RESUME.workExperience[0], description: '<ul><li>Built the quiz platform for 20k students</li><li>Cut load time by 40%</li></ul>' }],
    };
    hook.rerender({ data: edited });
    expect(texts(hook.result.current)).toEqual(['Built the quiz platform for 20k students']);
  });

  it('paints a changed date, even when another entry already has that date', () => {
    const second = { company: 'Beta', role: 'Lead', startDate: '2021-06', endDate: '2023-02', currentlyWorking: false, description: '' };
    const base = { workExperience: [RESUME.workExperience[0], second] };
    const hook = mount(base);
    // the first job now ends 2023-02, the same month the second one ends
    hook.rerender({ data: { workExperience: [{ ...RESUME.workExperience[0], endDate: '2023-02' }, second] } });
    expect(texts(hook.result.current)).toEqual(['2023-02']);
  });

  it('paints "Present" when "currently working" is ticked', () => {
    const hook = mount(RESUME);
    hook.rerender({ data: { ...RESUME, workExperience: [{ ...RESUME.workExperience[0], currentlyWorking: true }] } });
    expect(texts(hook.result.current)).toEqual(['Present']);
  });

  it('takes the highlight off when the text is put back as it was', () => {
    const hook = mount(RESUME);
    hook.rerender({ data: { ...RESUME, skills: ['React', 'Docker'] } });
    hook.rerender({ data: RESUME });
    expect(hook.result.current).toEqual([]);
  });

  it('keeps the baseline when the preview unmounts and mounts again', () => {
    const first = mount(RESUME);
    first.rerender({ data: { ...RESUME, skills: ['React', 'Docker'] } });
    first.unmount();
    const second = mount({ ...RESUME, skills: ['React', 'Docker'] });
    expect(texts(second.result.current)).toEqual(['Docker']);
  });

  it('waits for the resume to load before taking the baseline', () => {
    // the page starts with an empty placeholder: it must not become the baseline
    const hook = mount({ skills: [] }, false);
    expect(hook.result.current).toEqual([]);
    hook.rerender({ data: RESUME, ready: true });
    expect(hook.result.current).toEqual([]);
    hook.rerender({ data: { ...RESUME, skills: ['React', 'Docker'] }, ready: true });
    expect(texts(hook.result.current)).toEqual(['Docker']);
  });

  it('does not count skill ids or other bookkeeping as text', () => {
    const hook = mount({ ...RESUME, categorizedSkills: { frameworks: ['React'], skill_id_map: {} } });
    hook.rerender({ data: { ...RESUME, categorizedSkills: { frameworks: ['React'], skill_id_map: { 'frameworks:React': 'uuid-1' } } } });
    expect(hook.result.current).toEqual([]);
  });
});

describe('after a page reload', () => {
  const EDITED = { ...RESUME, skills: ['React', 'Docker'] };
  const mountKey = (key: string, data: unknown) =>
    renderHook((p: Props) => useChangedTextHighlights(key, p.data, true), { initialProps: { data } as Props });

  it('keeps the changed text green: the saved resume already has it, the baseline is what the browser kept', () => {
    const first = mount(RESUME);
    first.rerender({ data: EDITED });
    expect(texts(first.result.current)).toEqual(['Docker']);
    first.unmount();

    // reload: memory is gone, the browser's copy stays, and the resume now loads with the edit saved in it
    resetChangedTextBaselines({ keepStored: true });
    const reloaded = mount(EDITED);
    expect(texts(reloaded.result.current)).toEqual(['Docker']);
  });

  it('still takes the highlight off after a reload when the text is put back', () => {
    const first = mount(RESUME);
    first.rerender({ data: EDITED });
    first.unmount();
    resetChangedTextBaselines({ keepStored: true });
    const reloaded = mount(EDITED);
    reloaded.rerender({ data: RESUME });
    expect(reloaded.result.current).toEqual([]);
  });

  it('keeps each resume separate', () => {
    mountKey('a', RESUME).unmount();
    mountKey('b', EDITED).unmount();
    resetChangedTextBaselines({ keepStored: true });
    expect(mountKey('a', EDITED).result.current.map((unit) => unit.text)).toEqual(['Docker']);
    expect(mountKey('b', EDITED).result.current).toEqual([]);
  });

  it('keeps nothing for resumes opened without an id, which share one key', () => {
    mountKey('current', RESUME).unmount();
    resetChangedTextBaselines({ keepStored: true });
    expect(mountKey('current', EDITED).result.current).toEqual([]);
  });

  it('ignores corrupt stored data', () => {
    window.localStorage.setItem('ats-changed-text-baseline:r1', '{not json');
    expect(mount(RESUME).result.current).toEqual([]);
    window.localStorage.setItem('ats-changed-text-baseline:r2', '"oops"');
    expect(mountKey('r2', RESUME).result.current).toEqual([]);
  });

  it('forgets the baseline when a new upload or scan replaces the resume', () => {
    mount(RESUME).unmount();
    forgetChangedTextFor('r1');
    resetChangedTextBaselines({ keepStored: true });
    // the replaced resume is the new starting point, not a pile of changes
    expect(mount(EDITED).result.current).toEqual([]);
  });
});

describe('dates and "Present" in the preview', () => {
  it('counts "currently working" as a "Present" line only when it is ticked', () => {
    const present = (currentlyWorking: boolean) =>
      collectTextUnits({ workExperience: [{ company: 'Acme', currentlyWorking }] }).filter((unit) => unit.text === 'Present');
    expect(present(true)).toEqual([{ key: 'workExperience', text: 'Present' }]);
    expect(present(false)).toEqual([]);
  });

  it('knows the other ways a date or "Present" is printed', () => {
    expect(displayVariants('Present')).toEqual(['Current']);
    expect(displayVariants('Aug 18')).toEqual(['Aug 2018']);
    expect(displayVariants('Mar 71')).toEqual(['Mar 1971']);
    expect(displayVariants('2018-08')).toContain('Aug 2018');
  });

  it('finds a changed date, a short-month date and "Present" where the template prints them', () => {
    const root = document.createElement('div');
    root.innerHTML = '<div data-section="work-experience">Acme | Jan 2019 — Present</div><div data-section="education">B.Tech Aug 2018 — Current</div>';
    const found = (unit: { key: string; text: string }) => findHighlightRanges(root, [unit]).map((range) => range.toString());
    expect(found({ key: 'workExperience', text: '2019-01' })).toEqual(['Jan 2019']);
    expect(found({ key: 'workExperience', text: 'Present' })).toEqual(['Present']);
    expect(found({ key: 'education', text: 'Aug 18' })).toEqual(['Aug 2018']);
    expect(found({ key: 'education', text: 'Present' })).toEqual(['Current']);
  });
});

describe('useChangedTextHighlights: a load that gave no text', () => {
  it('takes no baseline from an empty resume (a failed load), so the real resume opened next is not painted green', () => {
    const hook = mount({ personalInfo: { fullname: '' }, skills: [] });
    expect(hook.result.current).toEqual([]);
    expect(window.localStorage.getItem('ats-changed-text-baseline:r1')).toBeNull();

    // the real resume arrives: it is the baseline now, so nothing is changed
    hook.rerender({ data: RESUME });
    expect(hook.result.current).toEqual([]);
    expect(window.localStorage.getItem('ats-changed-text-baseline:r1')).not.toBeNull();

    // and an edit after that is still painted
    hook.rerender({ data: { ...RESUME, skills: ['React', 'Docker'] } });
    expect(texts(hook.result.current)).toEqual(['Docker']);
  });
});
