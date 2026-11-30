/**
 * PR #96 — TemplatesTab imports getTemplateById from @/api/resumeApi, which
 * did not exist on the PR head (cc916e25). It must call the backend's
 * GET /api/v1/templates/{template_id} (careerbot-api
 * app/api/v1/endpoints/templates.py `get_template`), whose TemplateOut
 * response carries preview_html / preview_css.
 *
 * PR #519: the request also carries the region picked on the templates page
 * (`?region=`, careerbot-api templates.py `get_template` region query; India
 * when nothing is saved), so the preview shows that region's headings.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGet = vi.fn();
vi.mock('@/modules/foundation/http/doors/http', () => ({
  httpClient: { get: (...args: unknown[]) => mockGet(...args) },
  default: { get: (...args: unknown[]) => mockGet(...args) },
}));
vi.mock('@/modules/candidate-features/profile/doors/userApi', () => ({ getProfile: vi.fn() }));
vi.mock('@/modules/foundation/logger/logger', () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import * as resumeApi from '@/modules/candidate-features/resume-core/resumeApi';

describe('getTemplateById', () => {
  beforeEach(() => {
    mockGet.mockClear();
    window.localStorage.clear();
  });

  it('GETs /templates/{id} and returns the template with preview html/css', async () => {
    mockGet.mockResolvedValue({
      data: { id: '691343f036780d3128eec4a9', name: 'SE - Early Career', preview_html: '<p>x</p>', preview_css: 'p{}' },
    });
    expect(typeof resumeApi.getTemplateById).toBe('function');
    const tpl = await resumeApi.getTemplateById('691343f036780d3128eec4a9');
    expect(mockGet).toHaveBeenCalledWith('/templates/691343f036780d3128eec4a9?region=india');
    expect(tpl.preview_html).toBe('<p>x</p>');
    expect(tpl.preview_css).toBe('p{}');
  });

  it('encodes the id into the path', async () => {
    mockGet.mockResolvedValue({ data: { id: 'a/b', name: 'n' } });
    await resumeApi.getTemplateById('a/b');
    expect(mockGet).toHaveBeenCalledWith('/templates/a%2Fb?region=india');
  });

  it('sends the region saved on the templates page', async () => {
    window.localStorage.setItem('resume_region', 'uk');
    mockGet.mockResolvedValue({ data: { id: 't1', name: 'n' } });
    await resumeApi.getTemplateById('t1');
    expect(mockGet).toHaveBeenCalledWith('/templates/t1?region=uk');
  });
});
