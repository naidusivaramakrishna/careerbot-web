// Stage 3 move AB#3291: correlationId.ts now lives in
// src/modules/foundation/tracing/. A vi.mock of that NEW path reaches every
// consumer: the http client (through the foundation/http bridge it imports),
// the trace logger (sibling import) and the foundation/tracing correlationId door
// (an `export *` of the leaf, as the old @/lib bridge was until Stage 5 B-final deleted it).
import { describe, it, expect, vi } from 'vitest';

const seen = vi.hoisted(() => ({ headers: [] as Array<Record<string, unknown>> }));

vi.mock('@/modules/foundation/tracing/correlationId', async (importOriginal) => {
  const mod = await importOriginal<Record<string, unknown>>();
  return { ...mod, getCorrelationId: () => 'MOCKED-CORRELATION-ID' };
});

vi.mock('axios', async (importOriginal) => {
  const mod = await importOriginal<typeof import('axios')>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (mod.default.defaults as any).adapter = (config: any) => {
    seen.headers.push({ ...(config.headers ?? {}) });
    return Promise.resolve({ data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config });
  };
  return mod;
});

import { httpClient } from '@/modules/foundation/http/http'; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf client
import { createApiLogger } from '@/modules/foundation/tracing/tracing';
import { getCorrelationId } from '@/modules/foundation/tracing/doors/correlationId';

describe('vi.mock of the new foundation/tracing/correlationId path', { timeout: 300_000 }, () => {
  it('reaches the http client X-Correlation-ID header', async () => {
    await httpClient.get('/x/ok');
    expect(seen.headers[0]?.['X-Correlation-ID']).toBe('MOCKED-CORRELATION-ID');
  });

  it('reaches the trace logger context', () => {
    expect(createApiLogger('/x', 'GET').getContext().correlationId).toBe('MOCKED-CORRELATION-ID');
  });

  it('reaches the correlationId door (an export * of the leaf)', () => {
    expect(getCorrelationId()).toBe('MOCKED-CORRELATION-ID');
  });
});
