// Stage 3 move AB#3291 - pins the ONE mock-reachability change of the move.
// src/modules/foundation/http/correlationId.ts is now a bridge. A vi.mock of
// that old path reached the http client while http.ts imported that bridge;
// Stage 5 A4 repointed http.ts to the tracing door (see src/tests/unit/lib/httpCorrelationMockNewPath.test.ts), so it no
// longer reaches the http client, and it never reached the trace logger: tracing.ts moved with correlationId.ts and
// imports its sibling foundation/tracing/correlationId.ts. To mock the
// correlation id everywhere, mock '@/modules/foundation/tracing/correlationId'
// (tracingCorrelationMockNewPath.test.ts). No production code mocks modules.
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/modules/foundation/http/correlationId', async (importOriginal) => {
  const mod = await importOriginal<Record<string, unknown>>();
  return { ...mod, getCorrelationId: () => 'MOCKED-CORRELATION-ID' };
});

import { createApiLogger } from oldSpec("lib", "tracing");
import { oldSpec } from "./stage5Deleted";

describe('vi.mock of the old foundation/http/correlationId path', () => {
  it('does not reach the moved trace logger', () => {
    const id = createApiLogger('/x', 'GET').getContext().correlationId;
    // The logger gets the REAL id (session_<12 chars> from sessionStorage), not the mock.
    expect(id).not.toBe('MOCKED-CORRELATION-ID');
    expect(id).toMatch(/^session_.{12}$/);
  });
});
