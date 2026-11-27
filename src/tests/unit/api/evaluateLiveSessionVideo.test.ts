import { describe, expect, it, vi, beforeEach } from 'vitest';

// The moved client (src/modules/candidate-features/practice/mockInterviewApi.ts)
// imports the http door, so the mock targets that path; a mock of the old
// '@/lib/http' bridge would not reach it.
vi.mock('@/modules/foundation/http/doors/http', () => ({
  httpClient: { post: vi.fn(() => Promise.resolve({ data: {} })) },
}));

import { httpClient } from '@/modules/foundation/http/doors/http';
import { evaluateLiveSessionVideo } from '@/modules/candidate-features/practice/mockInterviewApi';

const post = httpClient.post as unknown as ReturnType<typeof vi.fn>;

// Only the existing contract fields are sent (session_id, file); a numbered
// part shows only in the file name, so the backend sees one upload per file.
async function sent(part?: number) {
  await evaluateLiveSessionVideo('s1', new Blob(['x'], { type: 'video/webm;codecs=vp9' }), part);
  const form = post.mock.calls.at(-1)?.[1] as FormData;
  const file = form.get('file') as File;
  return { keys: [...form.keys()], name: file.name, type: file.type };
}

describe('evaluateLiveSessionVideo', () => {
  beforeEach(() => { post.mockClear(); });

  it('one recording keeps the plain file name', async () => {
    expect(await sent()).toEqual({ keys: ['session_id', 'file'], name: 'session-s1.webm', type: 'video/webm' });
  });

  it('numbers the file name of each recording when a session sends several', async () => {
    expect((await sent(1)).name).toBe('session-s1-part1.webm');
    expect(await sent(2)).toEqual({ keys: ['session_id', 'file'], name: 'session-s1-part2.webm', type: 'video/webm' });
  });
});
