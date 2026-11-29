// One video track for the whole live session. It carries whichever camera
// stream is live, so a camera retry changes the picture, not the recording:
// footage from before and after the retry ends up in one file.
// Preferred: insertable streams (Chrome, Edge) pass the camera frames through
// as they arrive, also while the tab is hidden. Otherwise a canvas is painted
// on a timer (hidden tabs throttle timers, so it updates less often there);
// while no camera is live (none open, or its track ended) it paints black.
export interface ProctoringFeed {
  stream: MediaStream;
  setSource: (source: MediaStream | null) => void;
  stop: () => void;
}

type Frame = { close: () => void };
interface InsertableStreams {
  MediaStreamTrackProcessor?: new (init: { track: MediaStreamTrack }) => { readable: ReadableStream<Frame> };
  MediaStreamTrackGenerator?: new (init: { kind: "video" }) => MediaStreamTrack & { writable: WritableStream<Frame> };
}

const FEED_FPS = 15;

function createTrackFeed(): ProctoringFeed | null {
  const { MediaStreamTrackProcessor: Processor, MediaStreamTrackGenerator: Generator } = globalThis as unknown as InsertableStreams;
  if (typeof Processor !== "function" || typeof Generator !== "function" || typeof MediaStream !== "function") return null;
  const generator = new Generator({ kind: "video" });
  const writer = generator.writable.getWriter();
  let reader: ReadableStreamDefaultReader<Frame> | null = null;
  const detach = () => {
    reader?.cancel().catch(() => {});
    reader = null;
  };
  return {
    stream: new MediaStream([generator]),
    setSource: (next) => {
      detach();
      const track = next?.getVideoTracks?.()[0];
      if (!track) return;
      const own = new Processor({ track }).readable.getReader();
      reader = own;
      void (async () => {
        for (;;) {
          const { value, done } = await own.read();
          if (done) return;
          if (reader !== own) return value.close();
          await writer.write(value); // the generator closes the frame
        }
      })().catch(() => {});
    },
    stop: () => {
      detach();
      writer.close().catch(() => {});
      generator.stop();
    },
  };
}

function createCanvasFeed(first: MediaStream): ProctoringFeed | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  if (typeof canvas.captureStream !== "function") return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // Size is fixed by the first camera; a later camera is letterboxed into it.
  const settings = first.getVideoTracks?.()[0]?.getSettings?.() ?? {};
  canvas.width = settings.width || 640;
  canvas.height = settings.height || 480;

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  let source: MediaStream | null = null;
  const paint = () => {
    const live = !!source && source.getVideoTracks?.()[0]?.readyState !== "ended";
    if (live && video.readyState < 2) return; // keep the last picture until the first frame
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!live) return;
    const scale = Math.min(canvas.width / (video.videoWidth || canvas.width), canvas.height / (video.videoHeight || canvas.height));
    const w = (video.videoWidth || canvas.width) * scale;
    const h = (video.videoHeight || canvas.height) * scale;
    ctx.drawImage(video, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  };
  paint();
  const timer = window.setInterval(paint, Math.round(1000 / FEED_FPS));
  const stream = canvas.captureStream(FEED_FPS);

  return {
    stream,
    setSource: (next) => {
      source = next;
      video.srcObject = next;
      if (next) Promise.resolve().then(() => video.play()).catch(() => {});
    },
    stop: () => {
      window.clearInterval(timer);
      source = null;
      video.srcObject = null;
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}

/** Returns null when the browser can do neither (callers then record the camera directly). */
export function createProctoringFeed(first: MediaStream): ProctoringFeed | null {
  return createTrackFeed() ?? createCanvasFeed(first);
}
