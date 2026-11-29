import { afterEach, describe, expect, it, vi } from "vitest";
import { createProctoringFeed } from "@/modules/candidate-features/practice/mock-interview/_lib/proctoringFeed";

const camera = (state: "live" | "ended" = "live") => {
  const track = { readyState: state, getSettings: () => ({ width: 320, height: 240 }) };
  return { getVideoTracks: () => [track], getTracks: () => [track] } as unknown as MediaStream;
};

function installCanvas() {
  const feedTrack = { stop: vi.fn() };
  const ctx = { drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: "" };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  Object.defineProperty(HTMLMediaElement.prototype, "readyState", { configurable: true, get: () => 4 });
  Object.defineProperty(HTMLCanvasElement.prototype, "captureStream", {
    configurable: true,
    value: vi.fn(() => ({ getTracks: () => [feedTrack] })),
  });
  return { ctx, feedTrack };
}

describe("createProctoringFeed", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete (HTMLCanvasElement.prototype as { captureStream?: unknown }).captureStream;
    delete (HTMLMediaElement.prototype as { readyState?: unknown }).readyState;
  });

  it("returns null without insertable streams or canvas recording", () => {
    expect(createProctoringFeed(camera())).toBeNull();
  });

  it("passes camera frames through when insertable streams exist, and switches source on a retry", async () => {
    const written: string[] = [];
    const closed: string[] = [];
    const generator = { stop: vi.fn(), writable: { getWriter: () => ({ write: vi.fn(async (f: { id: string }) => { written.push(f.id); }), close: vi.fn(async () => {}) }) } };
    // Each camera yields its frames one by one; a cancelled reader ends.
    const camFrames = (ids: string[]) => {
      const track = { kind: "video" };
      return { track, ids, stream: { getVideoTracks: () => [track] } as unknown as MediaStream };
    };
    const cams = [camFrames(["a1", "a2"]), camFrames(["b1"])];
    let releaseA!: () => void;
    const gateA = new Promise<void>((r) => { releaseA = r; });
    vi.stubGlobal("MediaStreamTrackGenerator", vi.fn(() => generator));
    vi.stubGlobal("MediaStream", vi.fn((tracks: unknown[]) => ({ getTracks: () => tracks })));
    vi.stubGlobal("MediaStreamTrackProcessor", vi.fn(({ track }: { track: unknown }) => {
      const cam = cams.find((c) => c.track === track)!;
      let i = 0;
      return { readable: { getReader: () => ({
        cancel: vi.fn(async () => {}),
        read: async () => {
          if (cam === cams[0] && i === 1) await gateA; // a2 arrives after the retry
          if (i >= cam.ids.length) return { done: true, value: undefined };
          const id = cam.ids[i++];
          return { done: false, value: { id, close: () => closed.push(id) } };
        },
      }) } };
    }));

    const feed = createProctoringFeed(cams[0].stream)!;
    expect(feed.stream.getTracks()).toEqual([generator]);
    feed.setSource(cams[0].stream);
    await vi.waitFor(() => expect(written).toEqual(["a1"]));
    feed.setSource(cams[1].stream);
    releaseA();
    await vi.waitFor(() => expect(written).toEqual(["a1", "b1"]));
    await vi.waitFor(() => expect(closed).toEqual(["a2"]));
    feed.stop();
    expect(generator.stop).toHaveBeenCalled();
  });

  it("paints the live camera, black once its track ended or it is removed, and stops cleanly", () => {
    vi.useFakeTimers();
    const { ctx, feedTrack } = installCanvas();
    const feed = createProctoringFeed(camera())!;
    expect(feed).not.toBeNull();

    feed.setSource(camera());
    ctx.drawImage.mockClear();
    vi.advanceTimersByTime(100);
    expect(ctx.drawImage).toHaveBeenCalled();

    feed.setSource(camera("ended"));
    ctx.drawImage.mockClear();
    ctx.fillRect.mockClear();
    vi.advanceTimersByTime(100);
    expect(ctx.drawImage).not.toHaveBeenCalled();
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 320, 240);

    feed.setSource(null);
    ctx.fillRect.mockClear();
    vi.advanceTimersByTime(100);
    expect(ctx.fillRect).toHaveBeenCalled();

    feed.stop();
    expect(feedTrack.stop).toHaveBeenCalled();
    ctx.fillRect.mockClear();
    vi.advanceTimersByTime(1000);
    expect(ctx.fillRect).not.toHaveBeenCalled();
  });
});
