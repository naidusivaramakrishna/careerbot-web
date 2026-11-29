// Stage 3 P2a-4 S3 (AB#3154), regression note from the design (2.3): the moved
// http client imports its correlation id from the tracing door
// src/modules/foundation/tracing/doors/correlationId.ts (Stage 5 A4 rewired it
// off the old sibling bridge http/correlationId.ts). A test that wants to control
// the X-Correlation-ID header of the REAL client must mock that door path (or the
// leaf it re-exports); a vi.mock of a path that only re-exports the correlation
// helpers but is not on the client's import path does not reach the client.
// This file pins that off-path behaviour. Until Stage 5 B-final the off-path
// module was the old bridge src/lib/correlationId.ts (deleted in B-final); it is
// now the foundation/tracing front door, which re-exports the same leaf the same
// way (`export * from './correlationId'`) and which the client does not import.
import { describe, it, expect, vi } from 'vitest';

const seen = vi.hoisted(() => ({ headers: [] as Array<Record<string, unknown>> }));

vi.mock('@/modules/foundation/tracing', async (importOriginal) => {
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

import { httpClient } from '@/modules/foundation/http/http';

describe('X-Correlation-ID with vi.mock of an off-path re-export (the tracing front door)', { timeout: 300_000 }, () => {
  it('does not reach the moved http client', async () => {
    await httpClient.get('/x/ok');
    expect(seen.headers[0]?.['X-Correlation-ID']).not.toBe('MOCKED-CORRELATION-ID');
  });
});
