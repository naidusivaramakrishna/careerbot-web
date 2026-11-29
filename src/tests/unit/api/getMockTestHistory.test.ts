import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('@/modules/foundation/http/http', () => ({
  httpClient: { get: vi.fn() },
}));

import { httpClient } from '@/modules/foundation/http/http';
import { getMockTestHistory } from '@/modules/candidate-features/practice/mockTestApi';

const get = httpClient.get as unknown as ReturnType<typeof vi.fn>;

describe('getMockTestHistory company_name fallback', () => {
  beforeEach(() => { get.mockClear(); });

  // Bug report: a Custom Builder attempt (company_id AND company_name both
  // null -- it was never a company test) showed "Unknown" on the History
  // page, which read as an error and gave the "search by test name or
  // company..." box nothing to match. "Custom Test" is the same name the
  // runner itself already shows for this exact case.
  it('labels a Custom Builder attempt (no company_id, no company_name) "Custom Test", not "Unknown"', async () => {
    get.mockResolvedValue({ data: { tests: [{ session_id: 's1', company_id: null, company_name: null, score: 0, total: 80, accuracy: 0, submitted_at: '2026-01-01T00:00:00Z' }] } });
    const [record] = await getMockTestHistory();
    expect(record.company_name).toBe('Custom Test');
    expect(record.company_name).not.toBe('Unknown');
  });

  it('still derives a name from company_id when company_name is absent (a real company test)', async () => {
    get.mockResolvedValue({ data: { tests: [{ session_id: 's2', company_id: 'tcs', company_name: null, score: 10, total: 20, accuracy: 50, submitted_at: '2026-01-01T00:00:00Z' }] } });
    const [record] = await getMockTestHistory();
    expect(record.company_name).toBe('Tcs');
  });

  it('prefers the backend-provided company_name when present', async () => {
    get.mockResolvedValue({ data: { tests: [{ session_id: 's3', company_id: 'tcs', company_name: 'TCS NQT', score: 10, total: 20, accuracy: 50, submitted_at: '2026-01-01T00:00:00Z' }] } });
    const [record] = await getMockTestHistory();
    expect(record.company_name).toBe('TCS NQT');
  });
});
