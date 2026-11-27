import { describe, expect, it, vi } from 'vitest';

vi.mock('@/modules/foundation/http/http', () => ({
  httpClient: { post: vi.fn() },
}));

import { httpClient } from '@/modules/foundation/http/http';
import { uploadSessionVideo } from '@/modules/candidate-features/practice/mockTestApi';

const post = httpClient.post as unknown as ReturnType<typeof vi.fn>;

// Bug report: a 103 MB recording -- well under the backend's own 1 GB cap --
// was rejected with a 413, and the frontend told the user "Maximum size is
// 1 GB" regardless. A 413 well under that limit can only mean something else
// rejected it (an infrastructure body-size cap in front of the API, unrelated
// to MOCK_TEST_VIDEO_MAX_BYTES), so claiming the 1 GB figure was simply false.
// The fix passes through whatever real detail the backend's own size check
// sent, and falls back to a number-free message when there is none.
describe('uploadSessionVideo: 413 (too large) message', () => {
  const bigEnoughBlob = () => new Blob([new Uint8Array(32 * 1024)], { type: 'video/mp4' });

  it('passes through the backend\'s own detail (with its real measured sizes) when present', async () => {
    post.mockRejectedValueOnce({
      response: { status: 413, data: { detail: 'Video is 103.0 MB — the limit is 50 MB.' } },
    });
    await expect(uploadSessionVideo('session-1', bigEnoughBlob(), 'attempt.mp4'))
      .rejects.toThrow('Video is 103.0 MB — the limit is 50 MB.');
  });

  it('does not claim "Maximum size is 1 GB" when the 413 carries no detail (e.g. an infrastructure-level rejection)', async () => {
    post.mockRejectedValueOnce({ response: { status: 413, data: {} } });
    let message = '';
    try {
      await uploadSessionVideo('session-1', bigEnoughBlob(), 'attempt.mp4');
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toMatch(/too large/i);
    expect(message).not.toMatch(/1\s*GB/i);
  });
});
