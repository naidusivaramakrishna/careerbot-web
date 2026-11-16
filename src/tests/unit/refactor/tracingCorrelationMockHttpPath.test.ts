// Stage 3 move AB#3291 - pins the ONE mock-reachability change of the move.
// src/modules/foundation/http/correlationId.ts is now a bridge. A vi.mock of
// that old path still reaches the http client (http.ts imports exactly that
// bridge; see src/tests/unit/lib/httpCorrelationMockNewPath.test.ts), but no
// longer reaches the trace logger: tracing.ts moved with correlationId.ts and
// imports its sibling foundation/tracing/correlationId.ts. To mock the
// correlation id everywhere, mock '@/modules/foundation/tracing/correlationId'
// (tracingCorrelationMockNewPath.test.ts). No production code mocks modules.
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/modules/foundation/http/correlationId', async (importOriginal) => {
  const mod = await importOriginal<Record<string, unknown>>();
  return { ...mod, getCorrelationId: () => 'MOCKED-CORRELATION-ID' };
});

import { createApiLogger } from '@/lib/tracing';

describe('vi.mock of the old foundation/http/correlationId path', () => {
  it('does not reach the moved trace logger', () => {
    expect(createApiLogger('/x', 'GET').getContext().correlationId).not.toBe('MOCKED-CORRELATION-ID');
  });
});
