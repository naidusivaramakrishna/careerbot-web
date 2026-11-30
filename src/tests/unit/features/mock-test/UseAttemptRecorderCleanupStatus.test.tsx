// Bug report: cleanup() released the camera but left the recorder reporting
// "recording", so a page that stayed mounted after leaving an attempt skipped
// start() for the next section and ran with no camera.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAttemptRecorder } from '@/modules/assessment-runner/kit/useAttemptRecorder';

class FakeMediaRecorder {
  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(readonly stream: unknown, readonly opts?: unknown) {}
  static isTypeSupported() { return true; }
  start() { this.state = 'recording'; }
  stop() { this.state = 'inactive'; this.onstop?.(); }
}

const stopTrack = vi.fn();
const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop: stopTrack }] }));

describe('useAttemptRecorder: cleanup() leaves the recorder stopped, not recording', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('reports not recording after cleanup, so the next section starts the camera again', async () => {
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });

    const { result } = renderHook(() => useAttemptRecorder());
    await act(() => result.current.start());
    expect(result.current.isRecording).toBe(true);

    act(() => result.current.cleanup());

    expect(stopTrack).toHaveBeenCalled();
    expect(result.current.status).toBe('stopped');
    expect(result.current.isRecording).toBe(false);

    await act(() => result.current.start());
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(result.current.isRecording).toBe(true);
  });
});
