/**
 * Shared harness of the mock-interview page suites (MockInterviewPage,
 * MockInterviewLiveSetupPage and MockInterviewCodingRound .test.tsx): the
 * module mocks, the browser stand-ins (Audio, WebSocket, AudioContext, media
 * devices) and the per-test reset.
 *
 * Why three files: these whole-page tests run one after another in a single
 * vitest worker, and as one file (~250 s at load 20 on 8 cores, 69 tests) they
 * alone ran the PR-touched chunk of "Unit Tests (new failures)" past its
 * 420 s limit on a loaded runner (#421: "chunk timed out after 428s", on the
 * PR head before and after its fix commit, and once on develop2). Split, the
 * files run in parallel workers.
 *
 * Import it first, before the pages: its vi.mock calls must be registered
 * before a page module is imported (every suite imports the pages lazily,
 * through the import* helpers), then call installMockInterviewPageHarness.
 */
import React from "react";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, vi } from "vitest";
import "@testing-library/jest-dom";
// Fast Testing Library selectors and a 60 s test limit for these heavy renders (see the file).
import "@/tests/shared/pageSuiteSetup";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  pathname: "/mock-interview/live",
  params: { sessionId: "live-session-123" } as Record<string, string>,
  stageState: {
    notes_generated: false,
    english_read: false,
    practice_answered: 0,
    practice_total: 0,
    readiness_passed: false,
    history_count: 0,
  },
  createLiveSession: vi.fn(),
  getAllResumesUnified: vi.fn(),
  getReport: vi.fn(),
  downloadReportPdf: vi.fn(),
  buildWsUrl: vi.fn((url: string) => `ws://test.local${url}`),
  isAuthenticated: false,
  authLoading: false,
  setPendingAvatarSession: vi.fn(),
  consumePendingAvatarSession: vi.fn(() => null as unknown),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace, prefetch: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  usePathname: () => mocks.pathname,
  useParams: () => mocks.params,
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/app/(interview)/mock-interview/_context/MockInterviewContext", () => ({
  useMockInterview: () => ({
    stageState: mocks.stageState,
    activeSession: null,
    dismissActiveSession: vi.fn(),
    userProgress: null,
    progressLoading: false,
    userId: "user-123",
    setNotesGenerated: vi.fn(),
    setEnglishRead: vi.fn(),
    setPracticeAnswered: vi.fn(),
    setPracticeTotal: vi.fn(),
    setReadinessPassed: vi.fn(),
    // Avatar (interview-avatar.txt) — in-memory relay from the "starting"
    // page to the session page. No avatar session by default in these tests.
    setPendingAvatarSession: mocks.setPendingAvatarSession,
    consumePendingAvatarSession: mocks.consumePendingAvatarSession,
  }),
}));

vi.mock("@/api/mockInterviewApi", () => ({
  createLiveSession: mocks.createLiveSession,
  getReport: mocks.getReport,
  downloadReportPdf: mocks.downloadReportPdf,
  buildWsUrl: mocks.buildWsUrl,
}));

// The role-setup screen requires a saved resume; resumeApi is otherwise real.
vi.mock("@/api/resumeApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/resumeApi")>()),
  getAllResumesUnified: mocks.getAllResumesUnified,
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    isAuthenticated: mocks.isAuthenticated,
    isLoading: mocks.authLoading,
    logout: vi.fn(),
  }),
}));

vi.mock("@/components/SignUpModal", () => ({
  default: ({ open, initialFormType, redirectTo }: { open: boolean; initialFormType?: string; redirectTo?: string }) =>
    open ? <div role="dialog" aria-label="Sign in required">Auth modal {initialFormType} {redirectTo}</div> : null,
}));

type MotionMockProps = React.HTMLAttributes<HTMLElement> & {
  children?: React.ReactNode;
  initial?: unknown;
  animate?: unknown;
  exit?: unknown;
  transition?: unknown;
  whileInView?: unknown;
  viewport?: unknown;
  whileHover?: unknown;
  variants?: unknown;
};

type ImageMockProps = React.ImgHTMLAttributes<HTMLImageElement> & {
  priority?: boolean;
  fill?: boolean;
  unoptimized?: boolean;
};

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: new Proxy({}, {
    get: (_target, tag: string) => ({ children, ...props }: MotionMockProps) => {
      const domProps = { ...props };
      delete domProps.initial;
      delete domProps.animate;
      delete domProps.exit;
      delete domProps.transition;
      delete domProps.whileInView;
      delete domProps.viewport;
      delete domProps.whileHover;
      delete domProps.variants;
      return React.createElement(tag, domProps, children);
    },
  }),
}));
// Monaco does not run in jsdom; a textarea stands in for the coding editor.
vi.mock("@/app/coding-test/_components/CodeEditor", () => ({
  default: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <textarea aria-label="Code editor" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
vi.mock("next/image", () => ({
  default: (props: ImageMockProps) => {
    const imgProps: React.ImgHTMLAttributes<HTMLImageElement> = { ...props };
    delete (imgProps as ImageMockProps).priority;
    delete (imgProps as ImageMockProps).fill;
    delete (imgProps as ImageMockProps).unoptimized;
    return React.createElement("img", imgProps);
  },
}));

export class MockAudio {
  static instances: MockAudio[] = [];
  volume = 1;
  currentTime = 0;
  onended: null | (() => void) = null;
  onerror: null | (() => void) = null;
  play = vi.fn(() => Promise.resolve());
  pause = vi.fn();
  constructor(public src = "") { MockAudio.instances.push(this); }
}

export class MockWebSocket {
  static instances: MockWebSocket[] = [];
  static OPEN = 1;
  readyState = 0;
  onopen: null | (() => void) = null;
  onmessage: null | ((event: MessageEvent) => void) = null;
  onclose: null | ((event: CloseEvent) => void) = null;
  onerror: null | (() => void) = null;
  send = vi.fn();
  close = vi.fn(() => { this.readyState = 3; this.onclose?.({ code: 1000 } as CloseEvent); });
  constructor(public url: string) { MockWebSocket.instances.push(this); }
  open() { this.readyState = MockWebSocket.OPEN; this.onopen?.(); }
  emit(data: unknown) { this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent); }
}

// Covers both the continuous mic-capture pipeline (createScriptProcessor,
// createMediaStreamSource, createAnalyser) and the PCM interviewer-audio
// streaming player (createBuffer, createBufferSource, createGain).
export class MockAudioContext {
  static gainInstances: { gain: { value: number }; connect: ReturnType<typeof vi.fn> }[] = [];
  static scriptProcessors: { onaudioprocess: null | ((event: unknown) => void) }[] = [];
  state: string = "running";
  destination = {};
  currentTime = 0;
  sampleRate: number;
  static contexts: MockAudioContext[] = [];
  constructor(options?: { sampleRate?: number }) { this.sampleRate = options?.sampleRate ?? 48000; MockAudioContext.contexts.push(this); }
  createOscillator() { return { type: "sine", frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }; }
  createGain() {
    const gainNode = { gain: { value: 1 }, connect: vi.fn() };
    MockAudioContext.gainInstances.push(gainNode);
    return gainNode;
  }
  createAnalyser() { return { fftSize: 0, smoothingTimeConstant: 0, frequencyBinCount: 32, connect: vi.fn(), getByteFrequencyData: vi.fn((data: Uint8Array) => data.fill(20)) }; }
  createMediaStreamSource() { return { connect: vi.fn() }; }
  createScriptProcessor() {
    const processor = { connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: null as ((event: unknown) => void) | null };
    MockAudioContext.scriptProcessors.push(processor);
    return processor;
  }
  createBuffer(_channels: number, length: number, sampleRate: number) {
    return { getChannelData: () => new Float32Array(length), duration: length / sampleRate };
  }
  createBufferSource() {
    return { buffer: null as unknown, connect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null as (() => void) | null };
  }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}

export function mediaStream() {
  return { getTracks: () => [{ stop: vi.fn() }] } as unknown as MediaStream;
}

export function report(overrides = {}) {
  return {
    report_id: "report-123",
    session_id: "live-session-123",
    user_id: "user-123",
    type: "HR",
    overall_score: 8.1,
    scores: { overall: 8.1, communication: 8, confidence: 7.5 },
    answers: [{ question_text: "Tell me about teamwork.", score: 8, feedback: "Clear structure.", key_points_hit: 3, key_points_total: 4, transcript: "I aligned the team.", duration_s: 64, filler_count: 1 }],
    recommendations: ["Use more metrics."],
    pressure_tag: null,
    grade: "A",
    performance_summary: "Strong interview performance.",
    strengths: ["Structured answer"],
    improvement_areas: ["Add quantified impact"],
    created_at: "2026-07-17T09:00:00Z",
    duration_min: 18,
    question_count: 1,
    action_plan: ["Practice concise openings."],
    ...overrides,
  };
}

export const importMockSidebar = async () => (await import("@/app/(interview)/mock-interview/_components/MockSidebar")).default;
export const importReadinessGate = async () => (await import("@/app/(interview)/mock-interview/_components/ReadinessGate")).default;
export const importMockInterviewPage = async () => (await import("@/app/(interview)/mock-interview/page")).default;
export const importLiveSetupPage = async () => (await import("@/app/(interview)/mock-interview/live/page")).default;
export const importLiveStartingPage = async () => (await import("@/app/(interview)/mock-interview/live/starting/page")).default;
export const importLiveSessionPage = async () => (await import("@/app/(interview)/mock-interview/live/[sessionId]/page")).default;
export const importReportPage = async () => (await import("@/app/(interview)/mock-interview/report/[sessionId]/page")).default;

export { mocks };

/**
 * Registers the per-test reset, and compiles the given pages' import trees once,
 * outside any single test's time limit: on a loaded CI runner the first test of
 * a group otherwise spends its limit on the import, times out and is retried
 * (the PR-touched chunk ran past 420 s).
 */
export function installMockInterviewPageHarness(warmImports: Array<() => Promise<unknown>>) {
  beforeAll(async () => {
    await Promise.all(warmImports.map((load) => load()));
  }, 120_000);

  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    mocks.pathname = "/mock-interview/live";
    mocks.params = { sessionId: "live-session-123" };
    mocks.isAuthenticated = false;
    mocks.authLoading = false;
    mocks.getAllResumesUnified.mockResolvedValue({
      builder_resumes: [{ resume_id: "resume-1", display_name: "Frontend Resume" }],
      enhanced_resumes: [],
    });
    mocks.stageState = { notes_generated: false, english_read: false, practice_answered: 0, practice_total: 0, readiness_passed: false, history_count: 0 };
    mocks.buildWsUrl.mockImplementation((url: string) => `ws://test.local${url}`);
    MockAudio.instances = [];
    MockWebSocket.instances = [];
    MockAudioContext.gainInstances = [];
    MockAudioContext.scriptProcessors = [];
    MockAudioContext.contexts = [];
    vi.stubGlobal("Audio", MockAudio);
    vi.stubGlobal("WebSocket", MockWebSocket);
    vi.stubGlobal("ResizeObserver", class { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); });
    vi.stubGlobal("AudioContext", MockAudioContext);
    Object.defineProperty(window, "sessionStorage", { configurable: true, value: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn() } });
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { enumerateDevices: vi.fn().mockResolvedValue([{ kind: "audioinput", deviceId: "mic-1", label: "Studio Mic" }, { kind: "videoinput", deviceId: "cam-1", label: "Webcam" }]), getUserMedia: vi.fn().mockResolvedValue(mediaStream()) } });
    Object.defineProperty(document, "fullscreenElement", { configurable: true, value: null });
    Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: vi.fn(() => Promise.resolve()) });
    Object.defineProperty(HTMLMediaElement.prototype, "srcObject", {
      configurable: true,
      get() { return (this as HTMLMediaElement & { __srcObject?: MediaStream | null }).__srcObject ?? null; },
      set(value: MediaStream | null) { (this as HTMLMediaElement & { __srcObject?: MediaStream | null }).__srcObject = value; },
    });
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:mock-audio") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
}
