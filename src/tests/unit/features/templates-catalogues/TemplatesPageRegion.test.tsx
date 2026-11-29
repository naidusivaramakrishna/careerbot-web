/**
 * PR #519 ai-review (8808f413) P2s on the templates-page region picker:
 *  - the region state was initialised from localStorage, which the server render
 *    does not have, so a saved US/UK pick rendered differently on the server and
 *    on the client (hydration mismatch). It is now read after mount.
 *  - every region click starts a template fetch; an older fetch that finished
 *    last replaced the newer region's previews. Stale fetches are now ignored.
 * The harness mocks are the ones TemplatesPageCatalogueSelect.test.tsx uses.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';

const { params } = vi.hoisted(() => ({ params: { value: new URLSearchParams() } }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => params.value,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
const { mockApply, mockApplyEnhanced, mockGetTemplates, mockGetByCategory } = vi.hoisted(() => ({
  mockApply: vi.fn(), mockApplyEnhanced: vi.fn(), mockGetTemplates: vi.fn(), mockGetByCategory: vi.fn(),
}));
vi.mock('@/modules/candidate-features/resume-core/resumeApi', () => ({
  // Kept separate so the tests catch the page going back to the storage-region fetch.
  getTemplatesByCategory: (...args: unknown[]) => mockGetByCategory(...args),
  // The page fetches with its own region state (page.tsx: getTemplatesForRegion(resumeRegion)).
  getTemplatesForRegion: (...args: unknown[]) => mockGetTemplates(...args),
  getTemplateCategories: vi.fn().mockResolvedValue([]),
  applyCatalogueToResume: (...args: unknown[]) => mockApply(...args),
  applyCatalogueToEnhancedResume: (...args: unknown[]) => mockApplyEnhanced(...args),
}));
vi.mock('@/modules/candidate-features/resume-core/hooks/useCatalogues', () => ({
  useCatalogues: () => ({ catalogues: [], loading: false, error: null, getCatalogue: vi.fn(), getCataloguesMap: () => ({}) }),
}));
vi.mock('@/modules/candidate-features/resume-builder/creation/_utils/templateStyles', () => ({
  STYLE_CATALOGUES: {
    galaxy: { label: 'Galaxy', description: 'g', swatches: ['#111'], style: { fontFamily: 'arial' }, template_id: 'clean_simple' },
    ocean: { label: 'Ocean', description: 'o', swatches: ['#222'], style: { fontFamily: 'arial' }, template_id: 'clean_simple' },
    slate: { label: 'Slate', description: 's', swatches: ['#333'], style: { fontFamily: 'arial' }, template_id: 'clean_simple' },
    eclipse: { label: 'Eclipse', description: 'e', swatches: ['#444'], style: { fontFamily: 'arial' }, template_id: 'clean_simple' },
  },
  CATALOGUE_LAYOUT_MAP: {},
}));
vi.mock('@/modules/candidate-features/resume-builder/browse-templates/_components/CatalogueThumbnail', () => ({
  default: () => null,
  CATALOGUE_PALETTES: { eclipse: { palette: ['#aaa111', '#bbb222'], defaultColor: '#aaa111' } },
  CODE_THUMBNAIL_CATALOGUES: new Set<string>(['eclipse']),
}));
vi.mock('@/modules/candidate-features/resume-builder/templates/_components/CategorySidebar', () => ({
  default: ({ onSelectCategory }: { onSelectCategory: (c: string) => void }) => (
    <div>
      <button data-testid="sidebar-Catalogues" onClick={() => onSelectCategory('Catalogues')} />
      <button data-testid="sidebar-All" onClick={() => onSelectCategory('All')} />
    </div>
  ),
}));
vi.mock('@/modules/candidate-features/resume-builder/templates/_components/DomainTemplatesModal', () => ({
  default: ({ templates }: { templates: unknown[] }) => <div data-testid="domain-modal">{templates.length}</div>,
}));
vi.mock('@/modules/candidate-features/resume-builder/templates/_components/DomainCard', () => ({
  default: ({ domainName, templateCount, onClick }: { domainName: string; templateCount: number; onClick: () => void }) => (
    <button data-testid={`domain-card-${domainName}`} onClick={onClick}>{templateCount}</button>
  ),
}));
vi.mock('@/modules/candidate-features/resume-builder/templates/Template1', () => ({ default: () => null }));
vi.mock('@/modules/foundation/logger/logger', () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { renderToString } from 'react-dom/server';
import TemplatesPage from '@/app/(resume)/templates/page';

const tpl = (id: string, domain: string) => ({
  template_id: id, name: `${domain} ${id}`, domain_family: 'software_engineering', applicable_domains: [domain],
});

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  params.value = new URLSearchParams();
  mockGetTemplates.mockResolvedValue([]);
});

describe('/templates region picker', () => {
  it('renders the default region first, so server and client HTML match', () => {
    window.localStorage.setItem('resume_region', 'uk');
    const html = renderToString(<TemplatesPage />);
    const ukButton = html.match(/<button[^>]*data-testid="region-uk"[^>]*>/)?.[0] ?? '';
    const indiaButton = html.match(/<button[^>]*data-testid="region-india"[^>]*>/)?.[0] ?? '';
    expect(indiaButton).toContain('bg-[#2257a7] text-white');
    expect(ukButton).not.toContain('bg-[#2257a7] text-white');
  });

  it('shows the saved region after mount and fetches once for it', async () => {
    window.localStorage.setItem('resume_region', 'uk');
    render(<TemplatesPage />);
    fireEvent.click(screen.getByTestId('sidebar-All'));
    await waitFor(() => expect(screen.getByTestId('region-note')).toHaveTextContent(/UK CVs/));
    await waitFor(() => expect(mockGetTemplates).toHaveBeenCalledTimes(1));
    expect(mockGetTemplates).toHaveBeenCalledWith('uk');
    expect(mockGetByCategory).not.toHaveBeenCalled();
  });

  it('ignores an older region fetch that finishes after the newer one', async () => {
    const pending: Array<(v: unknown) => void> = [];
    mockGetTemplates.mockImplementation(() => new Promise((r) => pending.push(r)));
    render(<TemplatesPage />);
    fireEvent.click(screen.getByTestId('sidebar-All'));
    await waitFor(() => expect(pending).toHaveLength(1));
    fireEvent.click(screen.getByTestId('region-uk'));
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(mockGetTemplates.mock.calls.map((c) => c[0])).toEqual(['india', 'uk']);
    // The UK fetch answers first, then the older India fetch.
    await act(async () => { pending[1]([tpl('u1', 'uk-domain')]); });
    await act(async () => { pending[0]([tpl('i1', 'india-domain')]); });
    expect(screen.getByTestId('domain-card-uk-domain')).toBeTruthy();
    expect(screen.queryByTestId('domain-card-india-domain')).toBeNull();
  });
});
