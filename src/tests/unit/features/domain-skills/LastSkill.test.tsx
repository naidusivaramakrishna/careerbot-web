/**
 * The resume keeps at least one skill (SECTION_POLICIES: skills min_required 1): the same rule, and the same design,
 * as the last Education entry (AB#3240). With one skill left its remove "x" is disabled with the reason, the
 * category that holds it cannot be removed, a note says why, and nothing is sent to the server.
 *
 * Mounts the real Skills editor with the real chip input.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import React from 'react';

type AnyData = Record<string, unknown> & { resume_id?: string; categorizedSkills?: Record<string, unknown> };
const ctx: { value: unknown } = { value: null };

vi.mock('@/modules/candidate-features/resume-builder/creation/_context/ResumeContext', () => ({ useResume: () => ctx.value }));
vi.mock('@/modules/candidate-features/resume-builder/creation/_hooks/useValidation', () => ({ useValidation: () => ({ errors: {} }) }));

const search: { source: string | null } = { source: null };
vi.mock('next/navigation', () => ({
  useSearchParams: () => ({ get: (key: string) => (key === 'source' ? search.source : null) }),
}));
vi.mock('@/modules/candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel', () => ({ default: () => null }));

const mockDeleteSkillById = vi.fn().mockResolvedValue(undefined);
const mockDeleteCategory = vi.fn().mockResolvedValue(undefined);
vi.mock('@/modules/candidate-features/resume-core/resumeApi', () => ({
  addSkillToCategory: vi.fn().mockResolvedValue({ id: 'new-id' }),
  deleteSkillCategory: (...args: unknown[]) => mockDeleteCategory(...args),
  renameSkillCategory: vi.fn().mockResolvedValue(undefined),
  deleteSkillById: (...args: unknown[]) => mockDeleteSkillById(...args),
}));
const mockDeleteFromEnhanced = vi.fn().mockResolvedValue(undefined);
vi.mock('@/modules/candidate-features/enhancer/enhancerApi', () => ({
  addSkillToEnhancedResume: vi.fn(),
  deleteSkillFromEnhancedResume: (...args: unknown[]) => mockDeleteFromEnhanced(...args),
  deleteSkillCategoryFromEnhancedResume: vi.fn().mockResolvedValue(undefined),
  renameSkillCategoryInEnhancedResume: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/modules/candidate-features/profile/userApi', () => ({ getProfile: vi.fn().mockResolvedValue({ email: 'user@example.com' }) }));
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@/modules/foundation/logger/logger', () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import Skills from '@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Skills';

function Harness({ initial }: { initial: AnyData }) {
  const [resumeData, setResumeData] = React.useState<AnyData>(initial);
  ctx.value = { resumeData, setResumeData, bumpResumeSavedVersion: vi.fn(), resolveSkillRemovedSuggestions: vi.fn() };
  return <Skills />;
}

const REASON = /at least one skill is required/i;
const empty = () => ({
  programming_languages: [] as string[], frameworks: [] as string[], soft_skills: [] as string[],
  project_management: [] as string[], marketing_sales: [] as string[],
  custom_categories: [] as Array<{ id: string; name: string; skills: string[] }>,
  skill_id_map: {} as Record<string, string>,
});

/** The remove "x" buttons of the chips: their accessible name is `Remove <skill>`, or the reason when blocked. */
const chipButtons = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('button')).filter((b) => {
    const name = b.getAttribute('aria-label') ?? '';
    // a chip's "x" is `Remove <skill>` or the reason; a category's trash is `Remove <category> category` or its own reason
    return (/^remove\s/i.test(name) && !/\scategory$/i.test(name)) || (REASON.test(name) && !/category/i.test(name));
  }) as HTMLButtonElement[];

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  search.source = null;
});

describe('exactly one skill in the resume', () => {
  const one = () => ({ ...empty(), programming_languages: ['Python'], skill_id_map: { 'programming_languages:Python': 'id-py' } });

  it('disables the skill\'s remove "x" and gives the reason as its title and name', () => {
    const { container } = render(<Harness initial={{ resume_id: 'r1', categorizedSkills: one() }} />);
    const [button] = chipButtons(container).filter((b) => REASON.test(b.getAttribute('aria-label') ?? ''));
    expect(button).toBeTruthy();
    expect(button).toBeDisabled();
    expect(button.getAttribute('title')).toMatch(REASON);
  });

  it('shows the rule as visible text', () => {
    render(<Harness initial={{ resume_id: 'r1', categorizedSkills: one() }} />);
    expect(screen.getAllByRole('note').some((n) => REASON.test(n.textContent ?? ''))).toBe(true);
  });

  it('sends no request when the disabled "x" is clicked', async () => {
    const { container } = render(<Harness initial={{ resume_id: 'r1', categorizedSkills: one() }} />);
    fireEvent.click(chipButtons(container).find((b) => REASON.test(b.getAttribute('aria-label') ?? ''))!);
    await Promise.resolve();
    expect(mockDeleteSkillById).not.toHaveBeenCalled();
    expect(mockDeleteFromEnhanced).not.toHaveBeenCalled();
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it('keeps the skill on screen', () => {
    render(<Harness initial={{ resume_id: 'r1', categorizedSkills: one() }} />);
    expect(screen.getByText('Python')).toBeTruthy();
  });

  it('disables the category that holds it as well', () => {
    render(<Harness initial={{ resume_id: 'r1', categorizedSkills: one() }} />);
    const trash = screen.getByTitle(/category that holds your last skills can't be removed/i);
    expect(trash).toBeDisabled();
    fireEvent.click(trash);
    expect(mockDeleteCategory).not.toHaveBeenCalled();
  });

  it('is blocked for an enhanced resume too (which shows custom categories)', () => {
    search.source = 'enhanced';
    const custom = { ...empty(), custom_categories: [{ id: 'c1', name: 'DevOps Tools', skills: ['Docker'] }], skill_id_map: { 'DevOps Tools:Docker': 'id-d' } };
    const { container } = render(<Harness initial={{ resume_id: 'r1', categorizedSkills: custom }} />);
    const blocked = chipButtons(container).filter((b) => REASON.test(b.getAttribute('aria-label') ?? ''));
    expect(blocked.length).toBeGreaterThan(0);
    blocked.forEach((b) => expect(b).toBeDisabled());
  });

  it('is blocked when the one skill is in a custom category', () => {
    const custom = { ...empty(), custom_categories: [{ id: 'c1', name: 'DevOps Tools', skills: ['Docker'] }], skill_id_map: { 'DevOps Tools:Docker': 'id-d' } };
    const { container } = render(<Harness initial={{ resume_id: 'r1', categorizedSkills: custom }} />);
    const blocked = chipButtons(container).filter((b) => REASON.test(b.getAttribute('aria-label') ?? ''));
    expect(blocked.length).toBeGreaterThan(0);
    expect(screen.getByTitle(/category that holds your last skills can't be removed/i)).toBeDisabled();
  });
});

describe('more than one skill', () => {
  const two = () => ({ ...empty(), programming_languages: ['Python', 'Go'], skill_id_map: { 'programming_languages:Python': 'id-py', 'programming_languages:Go': 'id-go' } });

  it('leaves the remove "x" of every skill available and hides the note', () => {
    const { container } = render(<Harness initial={{ resume_id: 'r1', categorizedSkills: two() }} />);
    const buttons = chipButtons(container);
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(expect.arrayContaining(['Remove Python', 'Remove Go']));
    buttons.forEach((b) => expect(b).toBeEnabled());
    expect(screen.queryAllByRole('note')).toHaveLength(0);
  });

  it('removes the clicked skill through the builder API', async () => {
    const { container } = render(<Harness initial={{ resume_id: 'r1', categorizedSkills: two() }} />);
    fireEvent.click(chipButtons(container).find((b) => b.getAttribute('aria-label') === 'Remove Python')!);
    await waitFor(() => expect(mockDeleteSkillById).toHaveBeenCalled());
    expect(mockDeleteSkillById.mock.calls[0][2]).toBe('id-py');
  });

  it('removes through the enhanced API for an enhanced resume', async () => {
    search.source = 'enhanced';
    const custom = { ...empty(), custom_categories: [{ id: 'c1', name: 'DevOps Tools', skills: ['Docker', 'Helm'] }],
      skill_id_map: { 'DevOps Tools:Docker': 'id-d', 'DevOps Tools:Helm': 'id-h' } };
    const { container } = render(<Harness initial={{ resume_id: 'r1', categorizedSkills: custom }} />);
    fireEvent.click(chipButtons(container).find((b) => b.getAttribute('aria-label') === 'Remove Helm')!);
    await waitFor(() => expect(mockDeleteFromEnhanced).toHaveBeenCalled());
  });

  it('lets a category go while another category still holds a skill', () => {
    const split = { ...empty(), programming_languages: ['Python'], frameworks: ['React'] };
    render(<Harness initial={{ resume_id: 'r1', categorizedSkills: split }} />);
    // each category holds one of two skills: removing either leaves one
    expect(screen.getByTitle('Remove Programming Languages category')).toBeEnabled();
    expect(screen.getByTitle('Remove Frameworks & Libraries category')).toBeEnabled();
  });

  it('blocks the category that holds ALL the skills', () => {
    render(<Harness initial={{ resume_id: 'r1', categorizedSkills: two() }} />);
    expect(screen.getByTitle(/category that holds your last skills can't be removed/i)).toBeDisabled();
  });

  it('counts skills kept in state for other domains, which the server counts too', () => {
    // one visible skill, one kept for another domain (not displayed): the visible one may be removed
    const withHidden = { ...empty(), programming_languages: ['Python'], clinical_skills: ['Triage'], skill_id_map: { 'programming_languages:Python': 'id-py' } };
    const { container } = render(<Harness initial={{ resume_id: 'r1', categorizedSkills: withHidden }} />);
    const buttons = chipButtons(container);
    expect(buttons.find((b) => b.getAttribute('aria-label') === 'Remove Python')).toBeEnabled();
  });
});

describe('when the server still refuses', () => {
  it('shows the clear sentence for a 400 from the skills API, not the raw axios text', async () => {
    const two = { ...empty(), programming_languages: ['Python', 'Go'], skill_id_map: { 'programming_languages:Python': 'id-py', 'programming_languages:Go': 'id-go' } };
    mockDeleteSkillById.mockRejectedValueOnce(Object.assign(new Error('Request failed with status code 400'), {
      response: { status: 400, data: { error: { message: 'Cannot delete the last skill: at least 1 skill(s) required across the entire skills section. Current total: 1' } } },
    }));
    const { container } = render(<Harness initial={{ resume_id: 'r1', categorizedSkills: two }} />);
    fireEvent.click(chipButtons(container).find((b) => b.getAttribute('aria-label') === 'Remove Python')!);
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith("At least one skill is required, so the last one can't be deleted."));
    expect(toastMock.error).not.toHaveBeenCalledWith('Request failed with status code 400');
    cleanup();
  });
});
