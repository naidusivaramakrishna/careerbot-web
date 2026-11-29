import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('@/modules/foundation/http/http', () => ({
  httpClient: { post: vi.fn(async () => ({ data: { session_id: 's1', sections: [] } })) },
}));

import { httpClient } from '@/modules/foundation/http/http';
import { generateMockTest, MAX_QUESTIONS_PER_GENERATE } from '@/modules/candidate-features/practice/mockTestApi';

const post = httpClient.post as unknown as ReturnType<typeof vi.fn>;

describe('generateMockTest payload', () => {
  beforeEach(() => { post.mockClear(); });

  it('sends category/subcategory as plain strings, never company_context, negative_marking, or difficulty', async () => {
    await generateMockTest('tcs', ['arithmetic'], ['number_system'], undefined, 60000, 20, 25);
    const payload = post.mock.calls[0][1];
    expect(payload.category).toBe('arithmetic');
    // Sent as the exact DB topic string (see SUBCATEGORY_TO_DB_TOPIC), not the
    // raw slug — the backend matches on this literal string.
    expect(payload.subcategory).toBe('Number System');
    expect(typeof payload.category).toBe('string');
    expect(typeof payload.subcategory).toBe('string');
    expect(payload).not.toHaveProperty('company_context');
    expect(payload).not.toHaveProperty('company_id');
    expect(payload).not.toHaveProperty('negative_marking');
    // The backend's GenerateTestRequest has no `difficulty` field — it's an
    // intentional removal, not a gap — so extra='forbid' rejects the request
    // entirely ("Invalid difficulty: Extra inputs are not permitted") if this
    // is ever sent again, regardless of value.
    expect(payload).not.toHaveProperty('difficulty');
  });

  it('caps an oversized count at the actual computed limit (the largest SECTION_CONFIG value), not just "some" lower number', async () => {
    await generateMockTest('tcs', ['arithmetic'], ['percentages'], undefined, 60000, 9999, 25);
    // 20 today (every section is uniformly 20Q) — asserted via the real
    // import, not a hardcoded guess, so this doesn't drift if SECTION_CONFIG does.
    expect(post.mock.calls[0][1].count).toBe(MAX_QUESTIONS_PER_GENERATE);
  });

  it('defaults count/time_limit from SECTION_CONFIG, not a stale hardcoded value, when omitted', async () => {
    await generateMockTest('tcs', ['arithmetic'], ['percentages']);
    const payload = post.mock.calls[0][1];
    expect(payload.count).toBe(20);
    expect(payload.time_limit).toBe(25);
  });

  it('only includes parent_session_id when one is given', async () => {
    await generateMockTest('tcs', ['arithmetic'], ['percentages'], undefined, 60000, 20, 25);
    expect(post.mock.calls[0][1]).not.toHaveProperty('parent_session_id');

    post.mockClear();
    await generateMockTest('tcs', ['arithmetic'], ['percentages'], 'parent-1', 60000, 20, 25);
    expect(post.mock.calls[0][1].parent_session_id).toBe('parent-1');
  });

  it('omits subcategory entirely when none is given (company tests: spread across every stored topic)', async () => {
    await generateMockTest('tcs', ['arithmetic'], [], undefined, 60000, 20, 25);
    expect(post.mock.calls[0][1]).not.toHaveProperty('subcategory');
  });

  // careerbot-api #727: GenerateTestRequest.company_template_id is optional,
  // max_length=50, pattern ^[A-Za-z0-9_-]+$, under extra='forbid'. The attempt
  // count is keyed by it.
  it('sends company_template_id for a company test', async () => {
    await generateMockTest('tcs', ['arithmetic'], [], 'parent-1', 60000, 20, 25);
    expect(post.mock.calls[0][1].company_template_id).toBe('tcs');
  });

  it('never sends company_template_id for a custom test', async () => {
    await generateMockTest('custom', ['arithmetic'], ['percentages'], 'parent-1', 60000, 20, 25);
    expect(post.mock.calls[0][1]).not.toHaveProperty('company_template_id');
  });

  it('leaves out an id the backend would reject, so the section still generates', async () => {
    // A hand-typed /mock-test/<id> URL reaches generate as-is; before
    // company_template_id existed such an id still started a test. A value the
    // backend's pattern/length rejects would now fail the whole request (422).
    for (const id of ['tcs.nqt', 'tcs nqt', 'tcs%20nqt', 'x'.repeat(51)]) {
      post.mockClear();
      await generateMockTest(id, ['arithmetic'], [], 'parent-1', 60000, 20, 25);
      expect(post.mock.calls[0][1]).not.toHaveProperty('company_template_id');
    }
    post.mockClear();
    await generateMockTest('x'.repeat(50), ['arithmetic'], [], 'parent-1', 60000, 20, 25);
    expect(post.mock.calls[0][1].company_template_id).toBe('x'.repeat(50));
  });

  // AI review P1 (PR #486): careerbot-api before #727 has no
  // company_template_id on GenerateTestRequest (extra='forbid') and answers
  // 422. The web must still start the test whichever side deploys first.
  // Body shape: careerbot-api platform/errors/exception_handler.py
  // validation_error_handler.
  const validation422 = (errors: { field: string; type: string; message?: string }[]) => {
    const validation_errors = errors.map((e) => ({ message: 'x', ...e }));
    return Object.assign(new Error('Request failed with status code 422'), {
      response: {
        status: 422,
        data: {
          success: false,
          error: { message: 'x', error_code: 'VALIDATION_ERROR', validation_errors, details: { validation_errors } },
        },
      },
    });
  };
  const oldApiRejection = () => validation422([
    { field: 'company_template_id', type: 'extra_forbidden', message: 'Extra inputs are not permitted' },
  ]);

  describe('older careerbot-api without company_template_id', () => {
    beforeEach(() => { post.mockReset(); });

    it('new api: one POST with company_template_id, no retry', async () => {
      post.mockResolvedValueOnce({ data: { session_id: 's-new', sections: [] } });
      const session = await generateMockTest('tcs', ['arithmetic'], [], 'parent-1', 60000, 20, 25);
      expect(post).toHaveBeenCalledTimes(1);
      expect(post.mock.calls[0][1].company_template_id).toBe('tcs');
      expect(session.session_id).toBe('s-new');
    });

    it('old api: a 422 naming only company_template_id is retried once without it and the test starts', async () => {
      post
        .mockRejectedValueOnce(oldApiRejection())
        .mockResolvedValueOnce({ data: { session_id: 's-old', sections: [] } });
      const session = await generateMockTest('tcs', ['arithmetic'], [], 'parent-1', 60000, 20, 25);
      expect(post).toHaveBeenCalledTimes(2);
      expect(post.mock.calls[0][1].company_template_id).toBe('tcs');
      const retry = post.mock.calls[1][1];
      expect(retry).not.toHaveProperty('company_template_id');
      // Everything else is sent unchanged, with the same request options.
      const rest = { ...post.mock.calls[0][1] };
      delete rest.company_template_id;
      expect(retry).toEqual(rest);
      expect(post.mock.calls[1][2]).toEqual(post.mock.calls[0][2]);
      expect(session.session_id).toBe('s-old');
    });

    it('old api: the retry happens at most once; a second failure is thrown', async () => {
      post.mockRejectedValueOnce(oldApiRejection()).mockRejectedValueOnce(oldApiRejection());
      await expect(generateMockTest('tcs', ['arithmetic'], [], 'parent-1', 60000, 20, 25)).rejects.toMatchObject({ response: { status: 422 } });
      expect(post).toHaveBeenCalledTimes(2);
    });

    it('does not retry any other 422, or a 422 that also names another field', async () => {
      for (const errors of [
        [{ field: 'count', type: 'less_than_equal' }],
        [{ field: 'company_template_id', type: 'extra_forbidden' }, { field: 'difficulty', type: 'extra_forbidden' }],
      ]) {
        post.mockReset();
        post.mockRejectedValueOnce(validation422(errors));
        await expect(generateMockTest('tcs', ['arithmetic'], [], 'parent-1', 60000, 20, 25)).rejects.toMatchObject({ response: { status: 422 } });
        expect(post).toHaveBeenCalledTimes(1);
      }
    });

    it('does not retry a non-422 error, or a custom test that never sent the field', async () => {
      post.mockRejectedValueOnce(Object.assign(new Error('boom'), { response: { status: 500, data: {} } }));
      await expect(generateMockTest('tcs', ['arithmetic'], [], 'parent-1', 60000, 20, 25)).rejects.toThrow('boom');
      expect(post).toHaveBeenCalledTimes(1);

      post.mockReset();
      post.mockRejectedValueOnce(oldApiRejection());
      await expect(generateMockTest('custom', ['arithmetic'], ['percentages'], 'parent-1', 60000, 20, 25)).rejects.toMatchObject({ response: { status: 422 } });
      expect(post).toHaveBeenCalledTimes(1);
    });
  });
});
