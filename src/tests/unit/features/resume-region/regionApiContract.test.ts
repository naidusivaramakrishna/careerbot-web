/**
 * PR #519 ai-review (carried P2, enhancerApi.ts:398): the region requests must
 * match careerbot-api develop2 (feat/region-level-templates, careerbot-api #714,
 * merged 2026-11-17; checked at develop2 37416868):
 *   - PATCH /resume/enhance/{enhanced_id}/region, body { region } with
 *     region in us | uk | india
 *     (app/api/v1/endpoints/resume_enhancer.py:1324-1346, EnhancedRegionRequest).
 *   - ResumeIn.region / ResumeOut.region accept only us | uk | india
 *     (app/services/resume_builder_service/schemas.py:3394, :3817).
 *   - GET /templates/?region= and GET /templates/{id}?region= rebuild the
 *     previews for the region (app/api/v1/endpoints/templates.py:135, :467).
 *   - Downloads ignore ?region= and export the region saved on the resume
 *     (resume/export_download.py:152, :1295; resume_enhancer.py:1632, :2570).
 * These tests pin the frontend side of that contract.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockPatch } = vi.hoisted(() => ({ mockPatch: vi.fn() }));
vi.mock('@/modules/foundation/http/http', () => {
  const client = {
    patch: (...args: unknown[]) => mockPatch(...args),
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
    defaults: { baseURL: '' },
  };
  return { default: client, httpClient: client };
});
vi.mock('@/modules/foundation/tracing', () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock('@/modules/foundation/logger/logger', () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { setEnhancedResumeRegion } from '@/modules/candidate-features/enhancer/enhancerApi';
import { RESUME_REGIONS } from '@/modules/candidate-features/resume-core/resumeRegion';

// The values careerbot-api accepts (Literal["us", "uk", "india"]).
const API_REGIONS = ['us', 'uk', 'india'];

describe('region API contract with careerbot-api develop2', () => {
  beforeEach(() => {
    mockPatch.mockReset();
    mockPatch.mockResolvedValue({ status: 200, headers: {}, data: { enhanced_id: 'e1', region: 'uk' } });
  });

  it('offers exactly the regions the API accepts', () => {
    expect(RESUME_REGIONS.map((r) => r.value).sort()).toEqual([...API_REGIONS].sort());
  });

  it.each(API_REGIONS)('setEnhancedResumeRegion PATCHes /resume/enhance/{id}/region with { region: %s }', async (region) => {
    await setEnhancedResumeRegion('e1', region as 'us' | 'uk' | 'india');
    expect(mockPatch).toHaveBeenCalledTimes(1);
    const [url, body] = mockPatch.mock.calls[0];
    expect(url).toBe('/resume/enhance/e1/region');
    expect(body).toEqual({ region });
  });

  it('surfaces a failed save, so the region select can roll back', async () => {
    mockPatch.mockRejectedValueOnce(new Error('404'));
    await expect(setEnhancedResumeRegion('e1', 'uk')).rejects.toThrow();
  });
});
