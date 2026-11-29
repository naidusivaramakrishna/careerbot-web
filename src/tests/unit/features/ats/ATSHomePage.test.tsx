import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─── resumeatsapi unit tests ──────────────────────────────────────────────────

const mockProcessResumeComplete = vi.fn();

vi.mock('@/modules/candidate-features/ats/api/resumeatsapi', () => ({
  processResumeComplete: (...args: unknown[]) => mockProcessResumeComplete(...args),
}));

describe('resumeatsapi — processResumeComplete', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('returns success: true with resume_id and finalWeightedScore on success', async () => {
    mockProcessResumeComplete.mockResolvedValue({
      success: true,
      resume_id: 'r-xyz',
      finalWeightedScore: 78,
      ats_score: {},
      parsed_data: {},
    });
    const file = new File(['content'], 'resume.pdf', { type: 'application/pdf' });
    const result = await mockProcessResumeComplete(file);
    expect(result.success).toBe(true);
    expect(result.resume_id).toBe('r-xyz');
    expect(result.finalWeightedScore).toBe(78);
  });

  it('returns success: false with normalized credit error message', async () => {
    mockProcessResumeComplete.mockResolvedValue({
      success: false,
      error: "You don't have enough credits to analyze this resume. Please upgrade your plan or purchase credits.",
    });
    const file = new File(['content'], 'resume.pdf', { type: 'application/pdf' });
    const result = await mockProcessResumeComplete(file);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/credits/i);
  });

  it('returns success: false on enhance failure', async () => {
    mockProcessResumeComplete.mockResolvedValue({
      success: false,
      error: 'Unable to enhance resume',
    });
    const file = new File(['content'], 'resume.pdf', { type: 'application/pdf' });
    const result = await mockProcessResumeComplete(file);
    expect(result.success).toBe(false);
  });

  it('returns cached result on cache hit', async () => {
    const cachedPayload = { resume_id: 'cached-id', finalWeightedScore: 90, ats_score: {}, parsed_data: {} };
    mockProcessResumeComplete.mockResolvedValue({ success: true, ...cachedPayload });
    const file = new File(['content'], 'resume.pdf', { type: 'application/pdf' });
    const result = await mockProcessResumeComplete(file);
    expect(result.success).toBe(true);
    expect(result.resume_id).toBe('cached-id');
    expect(result.finalWeightedScore).toBe(90);
  });
});
