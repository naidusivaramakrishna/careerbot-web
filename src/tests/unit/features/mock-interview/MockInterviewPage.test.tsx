import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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

class MockAudio {
  static instances: MockAudio[] = [];
  volume = 1;
  currentTime = 0;
  onended: null | (() => void) = null;
  onerror: null | (() => void) = null;
  play = vi.fn(() => Promise.resolve());
  pause = vi.fn();
  constructor(public src = "") { MockAudio.instances.push(this); }
}

class MockWebSocket {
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
class MockAudioContext {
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

function mediaStream() {
  return { getTracks: () => [{ stop: vi.fn() }] } as unknown as MediaStream;
}

function report(overrides = {}) {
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

const importMockSidebar = async () => (await import("@/app/(interview)/mock-interview/_components/MockSidebar")).default;
const importReadinessGate = async () => (await import("@/app/(interview)/mock-interview/_components/ReadinessGate")).default;
const importMockInterviewPage = async () => (await import("@/app/(interview)/mock-interview/page")).default;
const importLiveSetupPage = async () => (await import("@/app/(interview)/mock-interview/live/page")).default;
const importLiveStartingPage = async () => (await import("@/app/(interview)/mock-interview/live/starting/page")).default;
const importLiveSessionPage = async () => (await import("@/app/(interview)/mock-interview/live/[sessionId]/page")).default;
const importReportPage = async () => (await import("@/app/(interview)/mock-interview/report/[sessionId]/page")).default;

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

// Compile each page's import tree once, outside any single test's time limit: on a
// loaded CI runner the first test of a group otherwise spends its limit on the
// import, times out and is retried (the PR-touched chunk ran past 420 s).
beforeAll(async () => {
  await Promise.all([importMockInterviewPage(), importMockSidebar(), importReadinessGate(), importLiveSetupPage(), importLiveStartingPage(), importLiveSessionPage()]);
}, 120_000);

describe("MockInterviewPage", () => {
  it("asks unauthenticated users to sign in before starting the live interview", async () => {
    const MockInterviewPage = await importMockInterviewPage();
    render(<MockInterviewPage />);

    fireEvent.click(screen.getAllByRole("button", { name: /start mock interview/i })[0]);

    expect(mocks.push).not.toHaveBeenCalledWith("/mock-interview/live");
    expect(screen.getByRole("dialog", { name: /sign in required/i })).toHaveTextContent("signin /mock-interview/live");
  });

  it("navigates authenticated users directly to the live interview setup", async () => {
    mocks.isAuthenticated = true;
    const MockInterviewPage = await importMockInterviewPage();
    render(<MockInterviewPage />);

    fireEvent.click(screen.getAllByRole("button", { name: /start mock interview/i })[0]);

    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/live");
    expect(screen.queryByRole("dialog", { name: /sign in required/i })).not.toBeInTheDocument();
  });

  it("does not open sign-in or navigate while auth status is still loading", async () => {
    mocks.authLoading = true;
    const MockInterviewPage = await importMockInterviewPage();
    render(<MockInterviewPage />);

    const startButtons = screen.getAllByRole("button", { name: /checking sign in/i });
    expect(startButtons.length).toBeGreaterThan(0);
    expect(startButtons[0]).toBeDisabled();

    fireEvent.click(startButtons[0]);

    expect(mocks.push).not.toHaveBeenCalledWith("/mock-interview/live");
    expect(screen.queryByRole("dialog", { name: /sign in required/i })).not.toBeInTheDocument();
  });
});

describe("MockSidebar", () => {
  it("hides on the public landing route", async () => {
    mocks.pathname = "/mock-interview";
    const MockSidebar = await importMockSidebar();
    const { container } = render(<MockSidebar />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders compact rail actions and optional prep without practice gating", async () => {
    mocks.stageState = { ...mocks.stageState, history_count: 2 };
    const MockSidebar = await importMockSidebar();
    render(<MockSidebar />);
    expect(screen.getByRole("navigation", { name: /mock interview navigation/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /01 mock interview/i })).toHaveAttribute("title", "Mock Interview");
    expect(screen.getByRole("button", { name: /02 history & reports/i })).toHaveAttribute("title", "History & Reports");
    fireEvent.click(screen.getByRole("button", { name: /01 mock interview/i }));
    fireEvent.click(screen.getByRole("button", { name: /02 history & reports/i }));
    fireEvent.click(screen.getByRole("button", { name: /optional prep notes and practice/i }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/live");
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/history");
    expect(mocks.push).toHaveBeenCalledWith("/prep/notes");
  });
});

describe("ReadinessGate", () => {
  it("keeps live interview available when practice score is weak", async () => {
    const ReadinessGate = await importReadinessGate();
    const onPracticeMore = vi.fn();
    render(<ReadinessGate isReady={false} avgScore={3.2} reasons={["Needs stronger examples"]} weakQuestions={[{ question_id: "q1", question_text: "Describe a conflict.", score: 3.5 }]} onPracticeMore={onPracticeMore} />);
    expect(screen.getByText("Live Interview Is Available")).toBeInTheDocument();
    expect(screen.getByText(/practice is optional/i)).toBeInTheDocument();
    expect(screen.getByText("Describe a conflict.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /start live interview/i }));
    fireEvent.click(screen.getByRole("button", { name: /practice weak questions/i }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/live");
    expect(onPracticeMore).toHaveBeenCalledTimes(1);
  });

  it("shows strong-practice state while more practice remains optional", async () => {
    const ReadinessGate = await importReadinessGate();
    const onPracticeMore = vi.fn();
    render(<ReadinessGate isReady avgScore={8.8} reasons={[]} weakQuestions={[]} onPracticeMore={onPracticeMore} />);
    expect(screen.getByText("Practice Looks Strong")).toBeInTheDocument();
    expect(screen.getByText("Average score: 8.8/10")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /practice more \(optional\)/i }));
    expect(onPracticeMore).toHaveBeenCalledTimes(1);
  });
});

// Info screen -> role setup (role, interview type, experience level and a saved
// resume are all required) -> room check -> the interview starts. The consent
// gate from the old flow is gone entirely (POST /consent "no longer gates
// anything" per live-interview.txt) — there's no decline/cancel step anymore.
async function completeRoleSetup() {
  fireEvent.click(screen.getByRole("button", { name: /choose your role/i }));
  fireEvent.click(screen.getByRole("button", { name: "Frontend Developer" }));
  const setup = screen.getByRole("region", { name: /personalise your mock interview/i });
  fireEvent.click(within(setup).getByText("Technical", { exact: true }));
  fireEvent.click(within(setup).getByRole("button", { name: /^mid/i }));
  fireEvent.click(await within(setup).findByRole("radio", { name: /frontend resume/i }));
  fireEvent.click(within(setup).getByRole("button", { name: /continue to room check/i }));
}

async function completeRoomCheck() {
  fireEvent.click(screen.getByRole("button", { name: /test microphone/i }));
  await waitFor(() => expect(screen.getByText(/microphone is available/i)).toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: /test camera/i }));
  await waitFor(() => expect(screen.getByText(/camera preview is working/i)).toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: /test speaker/i }));
  await waitFor(() => expect(screen.getByText(/speaker test completed/i)).toBeInTheDocument());
  fireEvent.click(screen.getByLabelText(/quiet environment confirmed/i));
  fireEvent.click(screen.getByRole("button", { name: /continue to interview setup/i }));
}

describe("LiveSetupPage", () => {
  it("requires an interview type, experience level and resume before the room check", async () => {
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    expect(screen.getByRole("heading", { name: /get ready for your next interview/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /choose your role/i }));
    expect(screen.getByRole("heading", { name: "Choose your interview role" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Frontend Developer" }));

    const setup = screen.getByRole("region", { name: /personalise your mock interview/i });
    expect(setup).toHaveTextContent("Frontend Developer");
    const proceed = () => within(setup).getByRole("button", { name: /continue to room check/i });
    expect(proceed()).toBeDisabled();

    fireEvent.click(within(setup).getByText("Technical", { exact: true }));
    expect(proceed()).toBeDisabled();
    fireEvent.click(within(setup).getByRole("button", { name: /^mid/i }));
    expect(proceed()).toBeDisabled();
    fireEvent.click(await within(setup).findByRole("radio", { name: /frontend resume/i }));
    expect(proceed()).toBeEnabled();

    fireEvent.click(proceed());
    expect(screen.getByRole("button", { name: /test microphone/i })).toBeInTheDocument();
    expect(mocks.push).not.toHaveBeenCalled();
  }, 60_000);

  it("stores the single fixed interviewer identity before starting", async () => {
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    await completeRoleSetup();
    await completeRoomCheck();

    expect(mocks.createLiveSession).not.toHaveBeenCalled();
    expect(window.sessionStorage.setItem).toHaveBeenCalledWith("live_session_params", JSON.stringify({
      session_type: "technical",
      resume_id: "resume-1",
      experience_level: "mid",
      target_role: "Frontend Developer",
      voice: "nova",
      interviewer_index: 0,
      interviewer_slug: "ananya",
      interviewer_name: "Ananya",
      gender: "female",
      session_type_label: "Technical",
    }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/live/starting");
  }, 60_000);

  it("sends Technical + Coding to the backend as the technical+coding session type", async () => {
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    fireEvent.click(screen.getByRole("button", { name: /choose your role/i }));
    fireEvent.click(screen.getByRole("button", { name: "Frontend Developer" }));
    const setup = screen.getByRole("region", { name: /personalise your mock interview/i });
    fireEvent.click(within(setup).getByText("Technical + Coding", { exact: true }));
    fireEvent.click(within(setup).getByRole("button", { name: /^mid/i }));
    fireEvent.click(await within(setup).findByRole("radio", { name: /frontend resume/i }));
    fireEvent.click(within(setup).getByRole("button", { name: /continue to room check/i }));
    await completeRoomCheck();

    const stored = vi.mocked(window.sessionStorage.setItem).mock.calls.find(([key]) => key === "live_session_params")?.[1];
    expect(JSON.parse(stored as string)).toMatchObject({ session_type: "technical+coding", session_type_label: "Technical + Coding" });
  }, 60_000);

  it("goes back from the room check to step 2 with the role, type and level kept, and from step 2 to step 1", async () => {
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    await completeRoleSetup();
    expect(screen.getByRole("button", { name: /test microphone/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /back to step 2/i }));
    const setup = screen.getByRole("region", { name: /personalise your mock interview/i });
    expect(setup).toHaveTextContent("Frontend Developer");
    expect(within(setup).getByText("Technical", { exact: true }).closest("button")).toHaveAttribute("aria-pressed", "true");
    expect(within(setup).getByRole("button", { name: /^mid/i })).toHaveAttribute("aria-pressed", "true");
    expect(await within(setup).findByRole("button", { name: /continue to room check/i })).toBeEnabled();
    // "Back to step 1" is only offered on the role list, not inside a chosen role.
    expect(screen.queryByRole("button", { name: /back to step 1/i })).not.toBeInTheDocument();

    fireEvent.click(within(setup).getByRole("button", { name: /back to role selection/i }));
    fireEvent.click(screen.getByRole("button", { name: /back to step 1/i }));
    expect(screen.getByRole("heading", { name: /get ready for your next interview/i })).toBeInTheDocument();
  }, 60_000);

  it("restores a saved setup step only after hydration, so a refresh never causes a hydration mismatch", async () => {
    const { renderToString } = await import("react-dom/server");
    const { hydrateRoot } = await import("react-dom/client");
    const LiveSetupPage = await importLiveSetupPage();
    // The server has no sessionStorage: it renders step 1.
    const html = renderToString(<LiveSetupPage />);
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "mock_interview_setup_state"
      ? JSON.stringify({ phase: "preflight", sessionType: "Technical", targetRole: "Frontend Developer", selectedResumeId: "resume-1", experienceLevel: "mid" })
      : null);
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    const onRecoverableError = vi.fn();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => { root = hydrateRoot(container, <LiveSetupPage />, { onRecoverableError }); });
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(within(container).getByRole("button", { name: /test microphone/i })).toBeInTheDocument();
    } finally {
      // Not rendered through Testing Library, so cleanup() would not remove it.
      act(() => root?.unmount());
      container.remove();
    }
  }, 60_000);

  it("remembers the in-progress role, experience level and picked resume for a refresh", async () => {
    // Earlier tests leave a picked resume in localStorage, which pre-selects the radio.
    localStorage.removeItem("current_resume_id");
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    fireEvent.click(screen.getByRole("button", { name: /choose your role/i }));
    fireEvent.click(screen.getByRole("button", { name: "Frontend Developer" }));
    const setup = screen.getByRole("region", { name: /personalise your mock interview/i });
    fireEvent.click(within(setup).getByRole("button", { name: /^mid/i }));
    fireEvent.click(await within(setup).findByRole("radio", { name: /frontend resume/i }));

    const saved = vi.mocked(window.sessionStorage.setItem).mock.calls.filter(([key]) => key === "mock_interview_setup_state").at(-1)?.[1];
    expect(JSON.parse(saved as string)).toMatchObject({ phase: "pre-interview", targetRole: "Frontend Developer", experienceLevel: "mid", selectedResumeId: "resume-1" });
  }, 60_000);

  it("does not restore a saved Technical + Coding choice for a role that cannot have a coding round", async () => {
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "mock_interview_setup_state"
      ? JSON.stringify({ phase: "pre-interview", sessionType: "Technical + Coding", targetRole: "Data Analyst", selectedResumeId: "resume-1", experienceLevel: "mid" })
      : null);
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    const setup = await screen.findByRole("region", { name: /personalise your mock interview/i });
    expect(setup).toHaveTextContent("Data Analyst");
    expect(await within(setup).findByRole("radio", { name: /frontend resume/i })).toBeChecked();
    expect(within(setup).queryByText("Technical + Coding", { exact: true })).not.toBeInTheDocument();
    expect(within(setup).getByRole("button", { name: /continue to room check/i })).toBeDisabled();
  }, 60_000);

  // One render for the three exits: each extra room-check setup costs several seconds on a loaded runner.
  it("stops the camera stream on every way out of the camera check: device list failure, device list still loading, late stream", async () => {
    const LiveSetupPage = await importLiveSetupPage();
    render(<LiveSetupPage />);
    await completeRoleSetup();
    const { getUserMedia, enumerateDevices } = navigator.mediaDevices;
    const camera = () => {
      const stop = vi.fn();
      return { stop, stream: { getTracks: () => [{ stop }] } as unknown as MediaStream };
    };

    // The device list cannot be read: the check fails as before, and the camera is released.
    const failed = camera();
    vi.mocked(getUserMedia).mockResolvedValueOnce(failed.stream);
    vi.mocked(enumerateDevices).mockRejectedValueOnce(new Error("device list unavailable"));
    fireEvent.click(screen.getByRole("button", { name: /test camera/i }));
    expect(await screen.findByText("Could not access camera. Please retry.")).toBeInTheDocument();
    expect(failed.stop).toHaveBeenCalled();

    // Back to step 2 while the device list is still loading: stopped at once, not when (or if) the list answers.
    const loading = camera();
    vi.mocked(getUserMedia).mockResolvedValueOnce(loading.stream);
    let resolveDevices: (devices: MediaDeviceInfo[]) => void = () => {};
    vi.mocked(enumerateDevices).mockImplementationOnce(() => new Promise<MediaDeviceInfo[]>((resolve) => { resolveDevices = resolve; }));
    fireEvent.click(screen.getByRole("button", { name: /test camera/i }));
    await act(async () => {}); // the stream arrives; the device list is still loading
    fireEvent.click(screen.getByRole("button", { name: /back to step 2/i }));
    expect(loading.stop).toHaveBeenCalled();
    await act(async () => { resolveDevices([]); });

    // Back to step 2 before the stream arrives: stopped at once, even if the device list never answers.
    fireEvent.click(await screen.findByRole("button", { name: /continue to room check/i }));
    const late = camera();
    let resolveCamera: (stream: MediaStream) => void = () => {};
    vi.mocked(getUserMedia).mockImplementationOnce(() => new Promise<MediaStream>((resolve) => { resolveCamera = resolve; }));
    vi.mocked(enumerateDevices).mockImplementation(() => new Promise<MediaDeviceInfo[]>(() => {}));
    fireEvent.click(screen.getByRole("button", { name: /test camera/i }));
    fireEvent.click(screen.getByRole("button", { name: /back to step 2/i }));
    await act(async () => { resolveCamera(late.stream); });
    expect(late.stop).toHaveBeenCalled();
  }, 60_000);

  it("creates the live session and relays the avatar session in memory, never through storage", async () => {
    mocks.createLiveSession.mockResolvedValue({
      session_id: "created-session",
      ticket_id: "ticket-1",
      ticket_expires_at: "2026-07-17T10:00:00Z",
      ws_url: "/ws",
      avatar: { provider: "simli", session_token: "secret-token", face_id: "f1", transport: "simli-client", audio_input_format: "pcm16;rate=16000", max_session_length: 1200, max_idle_time: 300 },
    });
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "live_session_params" ? JSON.stringify({
      session_type: "technical",
      resume_id: "resume-1",
      target_role: "Frontend Developer",
      voice: "nova",
      interviewer_index: 0,
      interviewer_slug: "ananya",
      interviewer_name: "Ananya",
      gender: "female",
      session_type_label: "Technical",
    }) : null);

    const LiveStartingPage = await importLiveStartingPage();
    render(<LiveStartingPage />);

    // Only the documented fields go over the wire — enable_streaming_stt,
    // voice and use_orchestrator are retired per live-interview.txt.
    await waitFor(() => expect(mocks.createLiveSession).toHaveBeenCalledWith({
      session_type: "technical",
      resume_id: "resume-1",
      target_role: "Frontend Developer",
    }));

    // session_token is a live credential — never persisted, only relayed
    // in-memory via the context.
    expect(mocks.setPendingAvatarSession).toHaveBeenCalledWith(
      "created-session",
      { provider: "simli", session_token: "secret-token", face_id: "f1", transport: "simli-client", audio_input_format: "pcm16;rate=16000", max_session_length: 1200, max_idle_time: 300 }
    );
    const storedSessionData = vi.mocked(window.sessionStorage.setItem).mock.calls.find(([key]) => key === "live_session_data")?.[1];
    expect(storedSessionData).toBeDefined();
    expect(JSON.parse(storedSessionData as string)).not.toHaveProperty("avatar");

    expect(window.sessionStorage.setItem).toHaveBeenCalledWith("live_session_interviewer", JSON.stringify({
      session_id: "created-session",
      interviewer_index: 0,
      interviewer_name: "Ananya",
      gender: "female",
      voice: "nova",
    }));
    expect(mocks.replace).toHaveBeenCalledWith("/mock-interview/live/created-session");
  });

  it("surfaces create-session failure", async () => {
    mocks.createLiveSession.mockRejectedValue(new Error("network"));
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "live_session_params" ? JSON.stringify({
      session_type: "hr",
      interviewer_index: 0,
      interviewer_slug: "ananya",
      interviewer_name: "Ananya",
      gender: "female",
      voice: "nova",
      session_type_label: "HR",
    }) : null);

    const LiveStartingPage = await importLiveStartingPage();
    render(<LiveStartingPage />);

    expect(await screen.findByText(/could not create the live interview/i)).toBeInTheDocument();
  });
});

describe("LiveInterviewSessionPage", () => {
  it("opens websocket from stored setup data and always shows the single fixed interviewer", async () => {
    // A stale higher interviewer_index (from before interviewers collapsed to
    // one entry) must safely fall back to Ananya, not crash or show garbage.
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "live_session_data" ? JSON.stringify({ session_id: "live-session-123", ticket_id: "ticket-1", ws_url: "/live/ws-ticket" }) : key === "live_session_type" ? "HR" : key === "live_session_interviewer" ? JSON.stringify({ session_id: "live-session-123", interviewer_index: 2, interviewer_name: "Meera", gender: "female", voice: "nova" }) : null);
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    expect(MockWebSocket.instances[0].url).toBe("ws://test.local/live/ws-ticket?ticket=ticket-1");
    act(() => { MockWebSocket.instances[0].open(); MockWebSocket.instances[0].emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); });
    expect(screen.getByText(/connected/i)).toBeInTheDocument();
    // The total question count is intentionally not shown alongside the number.
    expect(screen.getByText("Question 1")).toBeInTheDocument();
    expect(screen.queryByText("1/6")).not.toBeInTheDocument();
    expect(screen.getByText("Ananya, AI Interviewer")).toBeInTheDocument();
  }, 15_000);

  it("streams the interviewer's question via transcript deltas, then enters listening on turn_complete", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
    });
    expect(screen.getByText(/ananya is asking/i)).toBeInTheDocument();

    act(() => {
      ws.emit({ type: "interviewer_transcript_delta", text: "Tell me " });
      ws.emit({ type: "interviewer_transcript_delta", text: "about a difficult project." });
      // currentQuestion (what non-streaming phases render) is only set once
      // the final frame arrives — the delta stream alone drives visibleQuestionText.
      ws.emit({ type: "interviewer_transcript_final", text: "Tell me about a difficult project." });
    });
    expect(screen.getByText("Tell me about a difficult project.")).toBeInTheDocument();

    act(() => { ws.emit({ type: "turn_complete" }); });
    expect(screen.queryByText(/ananya is asking/i)).not.toBeInTheDocument();
    expect(screen.getByText(/ananya is listening/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /done speaking/i })).not.toBeInTheDocument();
  });

  it("numbers the opening question as 1 when the backend announces it via question_next, then counts up", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 20, estimated_duration_m: 20 });
      ws.emit({ type: "question_next", question_text: "Tell me about yourself." });
    });
    expect(screen.getByText("Question 1")).toBeInTheDocument();
    expect(screen.queryByText("Question 2")).not.toBeInTheDocument();

    act(() => { ws.emit({ type: "question_next", question_text: "Why this role?" }); });
    expect(screen.getByText("Question 2")).toBeInTheDocument();
  });

  it("streams live transcript while listening and finalizes it on answer_capture_complete, without sending a retired end_answer", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "turn_complete" });
      ws.emit({ type: "candidate_turn_open" });
      ws.emit({ type: "transcript_partial", text: "I worked with a cross functional team" });
    });
    expect(screen.getByText("I worked with a cross functional team")).toBeInTheDocument();

    // candidate_turn_closed is only a VAD/mic boundary now — the candidate may
    // resume speaking (another item) before the AI decides the answer is done,
    // so it must NOT flip the phase to "processing" by itself.
    act(() => { ws.emit({ type: "candidate_turn_closed" }); });
    expect(screen.queryByText(/reviewing answer/i)).not.toBeInTheDocument();
    expect(screen.getByText("I worked with a cross functional team")).toBeInTheDocument();

    act(() => { ws.emit({ type: "answer_capture_complete", final_text: "I worked with a cross functional team" }); });
    expect(screen.getByText(/reviewing answer/i)).toBeInTheDocument();
    expect(screen.getByText("Your answer")).toBeInTheDocument();
    expect(screen.getByText("I worked with a cross functional team")).toBeInTheDocument();
    expect(ws.send).not.toHaveBeenCalledWith(JSON.stringify({ type: "end_answer" }));
  });

  it("treats partials as temporary: a closed turn does not promote one to the final answer, and it clears when no final arrives", async () => {
    vi.useFakeTimers();
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "turn_complete" });
      ws.emit({ type: "transcript_partial", item_id: "item-1", text: "I led" });
      ws.emit({ type: "transcript_partial", item_id: "item-1", text: " a small" });
      ws.emit({ type: "transcript_partial", item_id: "item-1", text: " team" });
    });
    // Each partial carries only the new piece; the caption continues from the previous one.
    expect(screen.getByText("I led a small team")).toBeInTheDocument();

    act(() => { ws.emit({ type: "candidate_turn_closed" }); });
    expect(screen.getByText("I led a small team")).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(5_100); });
    expect(screen.queryByText("I led a small team")).not.toBeInTheDocument();
  });

  it("starts a fresh caption when partials arrive for a different item_id", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "turn_complete" });
      ws.emit({ type: "transcript_partial", item_id: "item-1", text: "First part" });
      ws.emit({ type: "transcript_partial", item_id: "item-2", text: "Second" });
      ws.emit({ type: "transcript_partial", item_id: "item-2", text: " part" });
    });
    expect(screen.getByText("Second part")).toBeInTheDocument();
    expect(screen.queryByText(/First part/)).not.toBeInTheDocument();
  });

  it("replaces the partial caption with transcript_final", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "turn_complete" });
      ws.emit({ type: "transcript_partial", item_id: "item-1", text: "I led a smal" });
      ws.emit({ type: "transcript_final", item_id: "item-1", text: "I led a small team." });
    });
    expect(screen.getByText("I led a small team.")).toBeInTheDocument();
    expect(screen.queryByText("I led a smal")).not.toBeInTheDocument();
  });

  it("shows a transcription-unavailable notice on transcription_error and ignores late/ignored transcript events", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "turn_complete" });
      ws.emit({ type: "transcript_partial_ignored", text: "should not show" });
      ws.emit({ type: "transcript_late", text: "late text" });
      ws.emit({ type: "candidate_turn_late" });
    });
    expect(screen.queryByText("should not show")).not.toBeInTheDocument();
    expect(screen.queryByText("late text")).not.toBeInTheDocument();

    act(() => { ws.emit({ type: "transcription_error", message: "stt down" }); });
    expect(screen.getByText(/transcription unavailable/i)).toBeInTheDocument();

    act(() => { ws.emit({ type: "transcript_partial", text: "back again" }); });
    expect(screen.queryByText(/transcription unavailable/i)).not.toBeInTheDocument();
    expect(screen.getByText("back again")).toBeInTheDocument();
  });

  it("noise-gates mic upload (silence is sent as zeros) and sends silence while the interviewer's audio is playing", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
    });
    await waitFor(() => expect(MockAudioContext.scriptProcessors.length).toBeGreaterThan(0));
    const processor = MockAudioContext.scriptProcessors[0];

    const feed = (amplitude: number) => {
      ws.send.mockClear();
      processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(4800).fill(amplitude) } });
      const frame = ws.send.mock.calls.map(([raw]) => JSON.parse(raw as string)).find((m) => m.type === "audio_chunk");
      expect(frame).toBeDefined();
      return Buffer.from(frame.data, "base64").some((byte) => byte !== 0);
    };

    expect(feed(0.2)).toBe(true);                     // speech goes through
    for (let i = 0; i < 5; i++) feed(0.0005);         // hangover tail after speech
    expect(feed(0.0005)).toBe(false);                 // then background noise is gated to silence

    expect(feed(0.2)).toBe(true);
    act(() => { ws.emit({ type: "interviewer_audio_delta", audio_base64: "AAABAA==" }); });
    expect(feed(0.2)).toBe(false);                    // interviewer audio is still scheduled: mic sends silence
  });

  it("never mutes the mic because the avatar reports 'talking', so the interviewer can hear the answer", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      // The avatar stays "talking" until the AI hears the candidate; muting on
      // it would deadlock (silence -> answer timeout -> next question).
      ws.emit({ type: "avatar_state", state: "talking" });
    });
    await waitFor(() => expect(MockAudioContext.scriptProcessors.length).toBeGreaterThan(0));
    const processor = MockAudioContext.scriptProcessors[0];

    ws.send.mockClear();
    processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(4800).fill(0.2) } });
    const frame = ws.send.mock.calls.map(([raw]) => JSON.parse(raw as string)).find((m) => m.type === "audio_chunk");
    expect(frame).toBeDefined();
    expect(Buffer.from(frame.data, "base64").some((byte) => byte !== 0)).toBe(true);
  });

  it("does not mute the mic when the audio context is suspended (its clock never advances)", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "interviewer_audio_delta", audio_base64: "AAABAA==" });
    });
    await waitFor(() => expect(MockAudioContext.scriptProcessors.length).toBeGreaterThan(0));

    // Audio is queued, but the interviewer's context is suspended, so it is not really playing.
    MockAudioContext.contexts.forEach((c) => { c.state = "suspended"; });
    const processor = MockAudioContext.scriptProcessors[0];
    ws.send.mockClear();
    processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(4800).fill(0.2) } });
    const frame = ws.send.mock.calls.map(([raw]) => JSON.parse(raw as string)).find((m) => m.type === "audio_chunk");
    expect(Buffer.from(frame.data, "base64").some((byte) => byte !== 0)).toBe(true);
  });

  it("switches from 'speaking' to 'listening' once the interviewer's audio has finished playing, even if the server sends no turn_complete", async () => {
    vi.useFakeTimers();
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "interviewer_audio_delta", audio_base64: "AAABAA==" });
    });
    expect(screen.getByText(/ananya is asking/i)).toBeInTheDocument();

    // Still playing (the mock clock has not reached the end of the scheduled audio).
    act(() => { vi.advanceTimersByTime(3_000); });
    expect(screen.getByText(/ananya is asking/i)).toBeInTheDocument();

    // Playback ends: the audio clock passes the scheduled end and stays quiet.
    MockAudioContext.contexts.forEach((c) => { c.currentTime = 100; });
    act(() => { vi.advanceTimersByTime(3_000); });
    expect(screen.queryByText(/ananya is asking/i)).not.toBeInTheDocument();
    expect(screen.getByText(/ananya is listening/i)).toBeInTheDocument();
  });

  it("treats the candidate speaking (turn open, live transcript) as their turn, without overriding a finished interview", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
    });
    expect(screen.getByText(/ananya is asking/i)).toBeInTheDocument();

    act(() => { ws.emit({ type: "candidate_turn_open" }); });
    expect(screen.getByText(/ananya is listening/i)).toBeInTheDocument();

    // Live transcript alone is enough too (new question -> speaking -> partial).
    act(() => { ws.emit({ type: "question_next", question_text: "Why this role?" }); });
    expect(screen.getByText(/ananya is asking/i)).toBeInTheDocument();
    act(() => { ws.emit({ type: "transcript_partial", text: "Because I enjoy" }); });
    expect(screen.getByText("Because I enjoy")).toBeInTheDocument();

    act(() => { ws.emit({ type: "question_next", question_text: "Any questions for us?" }); });
    act(() => { ws.emit({ type: "candidate_turn_open" }); });
    expect(screen.getByText(/ananya is listening/i)).toBeInTheDocument();

    // A late candidate event never pulls a completed interview back into the room.
    act(() => {
      ws.emit({ type: "interview_complete", report_id: "r1", overall_score: 50 });
      ws.emit({ type: "candidate_turn_open" });
    });
    expect(screen.getByText("Interview Complete!")).toBeInTheDocument();
  });

  it("handles mic and camera failures with visible recovery", async () => {
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation((constraints) => {
      if ((constraints as MediaStreamConstraints).video) return Promise.reject(new Error("camera denied"));
      if ((constraints as MediaStreamConstraints).audio) return Promise.reject(new Error("mic denied"));
      return Promise.resolve(mediaStream());
    });
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); });
    expect(await screen.findByText(/camera unavailable/i)).toBeInTheDocument();
    expect(await screen.findByText(/microphone permission needs attention/i)).toBeInTheDocument();
    vi.mocked(navigator.mediaDevices.getUserMedia).mockResolvedValue(mediaStream());
    fireEvent.click(screen.getByRole("button", { name: /retry mic/i }));
    await waitFor(() => expect(screen.queryByText(/microphone permission needs attention/i)).not.toBeInTheDocument());
  });

  it("confirms end interview before sending end_interview, then routes to history not a report", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); });
    fireEvent.click(screen.getByRole("button", { name: "End" }));
    const dialog = screen.getByRole("dialog", { name: /end interview early/i });
    expect(dialog).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "End" }));
    expect(ws.send).toHaveBeenCalledWith(JSON.stringify({ type: "end_interview" }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/history");
  });

  it("uses backend report_id when interview completes", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    act(() => { MockWebSocket.instances[0].open(); MockWebSocket.instances[0].emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); MockWebSocket.instances[0].emit({ type: "interview_complete", report_id: "report-from-backend", overall_score: 8.4 }); });
    fireEvent.click(screen.getByRole("button", { name: /view my report/i }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/report/report-from-backend");
  });

  it("treats session_paused as purely informational — no dialog, interview_complete in the same burst lands on the completed screen", async () => {
    // live-interview-reconnect-and-simli-avatar.txt: reconnect is removed —
    // session_paused is now immediately followed by interview_complete,
    // then the socket closes for good. No "Connection Lost" dialog anymore.
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.emit({ type: "session_paused", reason: "hard_time_limit" });
    });

    expect(screen.queryByRole("dialog", { name: /connection lost/i })).not.toBeInTheDocument();

    act(() => {
      ws.emit({ type: "interview_complete", report_id: "r1", overall_score: 70 });
    });

    expect(screen.getByText("Interview Complete!")).toBeInTheDocument();
  });

  it("treats every WebSocket close during an active interview as terminal — lands on the completed screen, never a reconnect dialog", async () => {
    // Reconnect is fully removed. If the socket drops abnormally and
    // interview_complete never arrives (a true network failure), the client
    // must not show a "reconnecting" spinner or retry — it goes straight to
    // the completed/report screen using sessionId as the report fallback.
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      ws.onclose?.({ code: 1006 } as CloseEvent);
    });

    expect(screen.queryByRole("dialog", { name: /connection lost/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /try again/i })).not.toBeInTheDocument();
    expect(screen.getByText("Interview Complete!")).toBeInTheDocument();
  });

  it("sends an abnormal close that happens BEFORE session_ready back to setup — never the completed screen", async () => {
    // The socket never came up (server down / proxy reset gives a bare 1006,
    // not one of the 4001-4003 codes). No interview started, so there are no
    // saved answers and no report — claiming "Interview Complete!" here would
    // be false and "View My Report" would resolve to a sessionId with no report.
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.onclose?.({ code: 1006 } as CloseEvent);
    });

    expect(screen.queryByText("Interview Complete!")).not.toBeInTheDocument();
    expect(mocks.replace).toHaveBeenCalledWith("/mock-interview/live");
  });

  it("treats a 1011 close AFTER session_ready as a terminal drop — completed screen, not back to setup", async () => {
    // 1011 is the generic server "internal error" code. Before session_ready it
    // means the AI provider was unreachable (nothing started -> setup). After
    // session_ready the interview was under way, so it ends like any other drop.
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
    });
    act(() => { ws.onclose?.({ code: 1011 } as CloseEvent); });

    expect(mocks.replace).not.toHaveBeenCalledWith("/mock-interview/live");
    expect(screen.getByText("Interview Complete!")).toBeInTheDocument();
  });

  it("still sends a 1011 close BEFORE session_ready back to setup", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    act(() => { MockWebSocket.instances[0].onclose?.({ code: 1011 } as CloseEvent); });
    expect(mocks.replace).toHaveBeenCalledWith("/mock-interview/live");
  });

  it("keeps the backend report_id when an abnormal close lands in the same burst as interview_complete", async () => {
    // phaseRef is only synced in an effect after commit, so a close handled in
    // the same tick as interview_complete still sees a stale phase.
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
    });
    act(() => {
      ws.emit({ type: "interview_complete", report_id: "report-from-backend", overall_score: 8.4 });
      ws.onclose?.({ code: 1006 } as CloseEvent);
    });

    fireEvent.click(screen.getByRole("button", { name: /view my report/i }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/report/report-from-backend");
  });

  it("shows and dismisses backend error messages without ending the room", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    act(() => {
      MockWebSocket.instances[0].open();
      MockWebSocket.instances[0].emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      MockWebSocket.instances[0].emit({ type: "error", code: "STT_TIMEOUT", message: "Speech service timed out. Please continue." });
    });

    expect(screen.getByText("Speech service timed out. Please continue.")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Speech service timed out. Please continue.").closest("div")!.querySelector("button")!);
    expect(screen.queryByText("Speech service timed out. Please continue.")).not.toBeInTheDocument();
  });

  it("mutes and unmutes interviewer audio by adjusting the persistent player's gain, without tearing it down", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 });
      // Base64 for two Int16 PCM samples — enough to create the player.
      ws.emit({ type: "interviewer_audio_delta", audio_base64: "AAABAA==" });
    });

    const gainNode = MockAudioContext.gainInstances.at(-1)!;
    expect(gainNode.gain.value).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: /mute interviewer audio/i }));
    expect(gainNode.gain.value).toBe(0);

    fireEvent.click(screen.getByRole("button", { name: /unmute interviewer audio/i }));
    expect(gainNode.gain.value).toBe(1);
  });

  it("the control-bar End Interview asks for the same confirmation as the header End, and sends nothing until confirmed", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); });

    fireEvent.click(screen.getByRole("button", { name: /^end interview$/i }));
    const dialog = screen.getByRole("dialog", { name: /end interview early/i });
    expect(ws.send).not.toHaveBeenCalledWith(JSON.stringify({ type: "end_interview" }));
    expect(mocks.push).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: /continue interview/i }));
    expect(screen.queryByRole("dialog", { name: /end interview early/i })).not.toBeInTheDocument();
    expect(ws.send).not.toHaveBeenCalledWith(JSON.stringify({ type: "end_interview" }));
  });

  it("Mute silences the candidate's microphone (sent as zeros), not the interviewer's speaker", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); });
    await waitFor(() => expect(MockAudioContext.scriptProcessors.length).toBeGreaterThan(0));
    const processor = MockAudioContext.scriptProcessors[0];
    const feedSpeech = () => {
      ws.send.mockClear();
      processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(4800).fill(0.2) } });
      const frame = ws.send.mock.calls.map(([raw]) => JSON.parse(raw as string)).find((m) => m.type === "audio_chunk");
      expect(frame).toBeDefined(); // the stream stays continuous for the server's VAD
      return Buffer.from(frame.data, "base64").some((byte) => byte !== 0);
    };

    expect(feedSpeech()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Mute microphone" }));
    expect(feedSpeech()).toBe(false);
    // The interviewer's speaker is a separate control and stays on.
    expect(screen.getByRole("button", { name: "Mute interviewer audio" })).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(screen.getByRole("button", { name: "Unmute microphone" }));
    expect(feedSpeech()).toBe(true);
  });

  it("hiding the self-view never disables the camera track the proctoring recorder records", async () => {
    const track = { enabled: true, stop: vi.fn() };
    const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
    const recorded: MediaStream[] = [];
    vi.stubGlobal("MediaRecorder", class {
      static isTypeSupported = () => true;
      state = "inactive";
      mimeType = "video/webm";
      ondataavailable: unknown = null;
      onstop: unknown = null;
      constructor(s: MediaStream) { recorded.push(s); }
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; }
    });
    vi.mocked(navigator.mediaDevices.getUserMedia).mockResolvedValue(stream);
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123", total_questions: 6, estimated_duration_m: 20 }); });
    await waitFor(() => expect(recorded).toContain(stream));

    fireEvent.click(screen.getByRole("button", { name: /stop video|hide self-view/i }));
    expect(track.enabled).toBe(true);
    expect(screen.getByRole("button", { name: /show self-view/i })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/camera keeps recording/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /show self-view/i }));
    expect(track.enabled).toBe(true);
    expect(screen.getByRole("button", { name: /hide self-view/i })).toHaveAttribute("aria-pressed", "false");
  });

  it("an error that looks terminal BEFORE session_ready is shown as an error, never as 'Interview Complete!'", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "error", code: "SESSION_NOT_FOUND", message: "Session not found." }); });
    expect(screen.queryByText("Interview Complete!")).not.toBeInTheDocument();
    expect(screen.getByText("Session not found.")).toBeInTheDocument();
  });

  it("an error that says the interviewer connection was lost AFTER session_ready ends on the completed screen", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); });
    act(() => { ws.emit({ type: "error", code: "AI_DISCONNECTED", message: "Lost connection to the interviewer." }); });
    expect(screen.getByText("Interview Complete!")).toBeInTheDocument();
  });

  it("shows the technical + coding score breakdown from interview_complete on the completed screen", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => {
      ws.open();
      ws.emit({ type: "session_ready", session_id: "live-session-123" });
      ws.emit({ type: "interview_complete", report_id: "r-tc", overall_score: 74, score_components: { technical_score: 70, coding_score: null }, score_weight_status: "coding_unavailable_renormalized" });
    });
    expect(screen.getByText("Technical + coding score")).toBeInTheDocument();
    expect(screen.getByText("70")).toBeInTheDocument();
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
    expect(screen.getByText(/uses spoken performance only/i)).toBeInTheDocument();
  });
});

describe("LiveInterviewSessionPage session timer", () => {
  // PR #421 changed the clock to MM:SS on purpose; minutes keep counting past 59.
  it("shows the elapsed session time as MM:SS in the room header", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); });
    expect(screen.getByLabelText("Session duration 00:00")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(65_000); });
    expect(screen.getByLabelText("Session duration 01:05")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(3_600_000); });
    expect(screen.getByLabelText("Session duration 61:05")).toBeInTheDocument();
  }, 15_000);

  it("counts down from the create response's time_limit_seconds when there is one", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    vi.mocked(window.sessionStorage.getItem).mockImplementation((key: string) => key === "live_session_data" ? JSON.stringify({ session_id: "live-session-123", ticket_id: "ticket-1", ws_url: "/live/ws-ticket", time_limit_seconds: 1200 }) : null);
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); });
    expect(screen.getByLabelText("Time remaining 20:00")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(65_000); });
    expect(screen.getByLabelText("Time remaining 18:55")).toBeInTheDocument();
  }, 15_000);
});

describe("LiveInterviewSessionPage coding round (technical+coding)", () => {
  // careerbot-api develop2 mock_interview_live.py: the frame it really sends.
  const codingRoundStart = {
    type: "coding_round_start",
    problem: {
      slug: "two-sum",
      title: "Two Sum",
      difficulty: "medium",
      statement: "Return the indices of the two numbers that add up to target.",
      examples: [{ input: "[2,7,11,15], 9", output: "[0,1]" }],
      constraints: ["2 <= n <= 10^4"],
      starter_code: { python: "def two_sum(nums, target):\n    pass\n" },
    },
    instructions: "Write your solution below. You'll have follow-up questions to optimize your approach.",
  };
  const sentFrames = (ws: MockWebSocket) => ws.send.mock.calls.map(([raw]) => JSON.parse(raw as string));

  async function startCodingRound() {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); ws.emit(codingRoundStart); });
    return ws;
  }

  it("shows the api's problem and a default time limit, grades over the socket and handles code_graded / followup_graded", async () => {
    const ws = await startCodingRound();
    const avatarAudio = document.querySelector("audio");
    expect(avatarAudio).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Two Sum" })).toBeInTheDocument();
    expect(screen.getByText("30 min time limit")).toBeInTheDocument();

    const editor = await screen.findByLabelText("Code editor", {}, { timeout: 15_000 });
    expect(editor).toHaveValue("def two_sum(nums, target):\n    pass\n");
    expect(screen.getByText(/add up to target/)).toBeInTheDocument();
    // The avatar's media elements stay mounted (only hidden) so the
    // interviewer can still be heard during the coding round.
    expect(avatarAudio!.isConnected).toBe(true);

    fireEvent.change(editor, { target: { value: "def two_sum(n, t): return [0, 1]" } });
    fireEvent.click(screen.getByRole("button", { name: /grade code/i }));
    expect(sentFrames(ws)).toContainEqual({ type: "submit_code", code: "def two_sum(n, t): return [0, 1]", language: "python" });
    expect(sentFrames(ws).some((f) => f.type === "coding_answer")).toBe(false);
    expect(screen.getByRole("button", { name: "Grading…" })).toBeDisabled();

    // The technical+coding AI leg stays connected: its voice events must not swap the editor out.
    act(() => { ws.emit({ type: "turn_complete" }); });
    expect(screen.getByLabelText("Code editor")).toBeInTheDocument();

    act(() => { ws.emit({ type: "code_graded", score: 82, criteria: {}, summary: "Correct, O(n).", follow_up_count: 1 }); });
    expect(screen.getByText("Score: 82/100")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Submit follow-up 1 of 1" }));
    expect(sentFrames(ws)).toContainEqual({ type: "followup_answer", code: "def two_sum(n, t): return [0, 1]", attempt_number: 1 });

    act(() => { ws.emit({ type: "followup_graded", attempt_number: 1, score: 90, summary: "Optimal.", next_followup_available: false }); });
    expect(screen.getByText(/90\/100/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /submit follow-up/i })).not.toBeInTheDocument();

    // Finish waits for the api's interview_complete (the completed screen
    // uploads the proctoring video) instead of leaving like "End early".
    fireEvent.click(screen.getByRole("button", { name: "Finish interview" }));
    expect(sentFrames(ws)).toContainEqual({ type: "end_interview" });
    expect(mocks.push).not.toHaveBeenCalledWith("/mock-interview/history");
    act(() => { ws.emit({ type: "interview_complete", report_id: "report-coding", overall_score: 82 }); });
    fireEvent.click(screen.getByRole("button", { name: /view my report/i }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/report/report-coding");
  }, 45_000);

  it("lets the candidate submit again after a grading error frame", async () => {
    const ws = await startCodingRound();
    await screen.findByLabelText("Code editor", {}, { timeout: 15_000 });
    fireEvent.click(screen.getByRole("button", { name: /grade code/i }));
    expect(screen.getByRole("button", { name: "Grading…" })).toBeDisabled();

    // An unrelated error (e.g. from the voice leg) does not end the wait.
    act(() => { ws.emit({ type: "error", code: "STT_TIMEOUT", message: "Speech service timed out." }); });
    expect(screen.getByRole("button", { name: "Grading…" })).toBeDisabled();

    act(() => { ws.emit({ type: "error", code: "CODE_GRADING_FAILED", message: "Could not grade your code. Please try again." }); });
    expect(screen.getByText("Could not grade your code. Please try again.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /grade code/i }));
    expect(sentFrames(ws).filter((f) => f.type === "submit_code")).toHaveLength(2);

    // The grade that follows clears the grading error.
    act(() => { ws.emit({ type: "code_graded", score: 70, summary: "Works.", follow_up_count: 1 }); });
    expect(screen.getByText("Score: 70/100")).toBeInTheDocument();
    expect(screen.queryByText("Could not grade your code. Please try again.")).not.toBeInTheDocument();

    // But not an unrelated error that replaced it, even one with the same (fallback) text.
    fireEvent.click(screen.getByRole("button", { name: "Submit follow-up 1 of 1" }));
    act(() => { ws.emit({ type: "error", code: "FOLLOWUP_GRADING_FAILED" }); });
    act(() => { ws.emit({ type: "error", code: "STT_TIMEOUT" }); });
    act(() => { ws.emit({ type: "followup_graded", attempt_number: 1, score: 80, summary: "Better.", next_followup_available: false }); });
    expect(screen.getByText(/the interview service reported an issue/i)).toBeInTheDocument();
  }, 45_000);

  it("lands on the completed screen when the socket closes cleanly after Finish without interview_complete", async () => {
    const ws = await startCodingRound();
    await screen.findByLabelText("Code editor", {}, { timeout: 15_000 });
    act(() => { ws.emit({ type: "code_graded", score: 60, follow_up_count: 0 }); });
    fireEvent.click(screen.getByRole("button", { name: "Finish interview" }));
    expect(sentFrames(ws)).toContainEqual({ type: "end_interview" });
    act(() => { ws.onclose?.({ code: 1000 } as CloseEvent); });
    expect(screen.getByRole("button", { name: /view my report/i })).toBeInTheDocument();
  }, 45_000);

  it("a rejected skip_coding (error frame) ends the wait so the candidate can carry on", async () => {
    const ws = await startCodingRound();
    await screen.findByLabelText("Code editor", {}, { timeout: 15_000 });
    fireEvent.click(screen.getByRole("button", { name: /skip coding round/i }));
    expect(sentFrames(ws)).toContainEqual({ type: "skip_coding" });
    expect(screen.getByRole("button", { name: /skip coding round/i })).toBeDisabled();

    act(() => { ws.emit({ type: "error", code: "INVALID_ACTION", message: "skip_coding is only valid in technical+coding sessions." }); });
    expect(screen.getByText("skip_coding is only valid in technical+coding sessions.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /skip coding round/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /grade code/i })).toBeEnabled();
  }, 45_000);

  it("keeps the room's media mounted but hidden during coding, also after voice events move the phase", async () => {
    const ws = await startCodingRound();
    const selfViewButton = screen.getByRole("button", { name: /expand interviewee video/i });
    const avatarAudio = document.querySelector("audio");
    await screen.findByLabelText("Code editor", {}, { timeout: 15_000 });

    expect(selfViewButton.isConnected).toBe(true);
    expect(avatarAudio!.isConnected).toBe(true);
    expect(selfViewButton.closest(".mi-live-room-content")).toHaveClass("hidden");

    act(() => { ws.emit({ type: "turn_complete" }); });
    expect(screen.getByLabelText("Code editor")).toBeInTheDocument();
    expect(selfViewButton.isConnected).toBe(true);
    expect(selfViewButton.closest(".mi-live-room-content")).toHaveClass("hidden");
  }, 45_000);

  it("accepts the coding_problem frame, and ignores one without a slug", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); });

    act(() => { ws.emit({ type: "coding_problem", title: "Slugless Problem", statement: "x", examples: [], constraints: "n > 0", starter_code: {} }); });
    expect(screen.queryByText(/Slugless Problem/)).not.toBeInTheDocument();

    const { problem } = codingRoundStart;
    act(() => { ws.emit({ type: "coding_problem", ...problem, constraints: "2 <= n <= 10^4" }); });
    expect(screen.getByRole("heading", { name: "Two Sum" })).toBeInTheDocument();
    expect(screen.getByText("30 min time limit")).toBeInTheDocument();
    const editor = await screen.findByLabelText("Code editor", {}, { timeout: 15_000 });
    expect(editor).toHaveValue("def two_sum(nums, target):\n    pass\n");
    expect(screen.getByText("2 <= n <= 10^4")).toBeInTheDocument();
  }, 45_000);

  it("uses the frame's time_limit_s when the backend sends one", async () => {
    const LiveSessionPage = await importLiveSessionPage();
    render(<LiveSessionPage />);
    const ws = MockWebSocket.instances[0];
    act(() => { ws.open(); ws.emit({ type: "session_ready", session_id: "live-session-123" }); ws.emit({ ...codingRoundStart, time_limit_s: 900 }); });
    expect(screen.getByText("15 min time limit")).toBeInTheDocument();
  });
});

describe("ReportPage", () => {
  // Warm the report page's import tree once, outside any single test's time limit.
  beforeAll(async () => {
    await importReportPage();
  }, 60_000);

  it("loads completed report with summary, transcript and actions", async () => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue(report());
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    expect(await screen.findByText("Mock Interview Report")).toBeInTheDocument();
    expect(screen.getByText("Strong interview performance.")).toBeInTheDocument();
    expect(screen.getByText("Tell me about teamwork.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /download pdf/i })).toBeInTheDocument();
  }, 15_000);

  it.each([
    ["HR", "/prep/hr"],
    ["live_technical", "/prep/technical"],
    ["live_managerial", "/prep/managerial"],
    ["something_else", "/prep/notes"],
  ])("sends 'Practice Weak Questions' to the notes page matching a %s report", async (type, expectedHref) => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue(report({ type }));
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    fireEvent.click((await screen.findAllByRole("button", { name: /practice weak questions/i }))[0]);
    expect(mocks.push).toHaveBeenCalledWith(expectedHref);
  });

  it("shows low 0-100 scores below 10 as sent, and only scales the 0-10 fields", async () => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue({
      report_id: "r1",
      session_id: "report-123",
      user_id: "u1",
      type: "live_hr",
      overall_score: 8, // 0-100: a very weak interview, NOT 8/10
      scores: { hr_score: 8, communication_score: 5, confidence_score: 9 }, // 0-100
      competency_scores: { communication: 0.8 }, // report-level competencies are 0-10 -> 8
      answers: [
        {
          question_id: "q1",
          question_text: "Tell me about yourself.",
          score: 0.8,
          note: "Very brief.",
          // Per-answer competencies are 0-100, so 1.8 is 2, not 18.
          competency_scores: { confidence_articulation: 1.8 },
        },
      ],
      pressure_tag: null,
      score_source: "openai_realtime_text/turn_timeout",
      created_at: "2026-09-24T08:25:45.713000",
    });
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    await screen.findByRole("heading", { name: "Mock Interview Report" });

    // Overall score stays 8 (not 80 / "Strong").
    expect(screen.getByRole("img", { name: /overall score 8 out of 100, needs improvement/i })).toBeInTheDocument();
    // Report-level competency 0.8 on the 0-10 scale is 8.
    expect(screen.getByRole("meter", { name: "Communication" })).toHaveAttribute("aria-valuenow", "8");

    // Per-answer competency 1.8 on the 0-100 scale is 2, not 18.
    fireEvent.click(screen.getByRole("button", { name: /tell me about yourself/i }));
    expect(screen.getByRole("meter", { name: "Confidence articulation" })).toHaveAttribute("aria-valuenow", "2");
  });

  it("uses the *_score keys as 0-100 in the category fallback, and the old keys as 0-10", async () => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue({
      report_id: "r1", session_id: "report-123", user_id: "u1", type: "live_hr", overall_score: 40,
      scores: { hr_score: 6, communication: 7, confidence_score: 9 }, // 6 and 9 are 0-100, 7 is 0-10
      answers: [], pressure_tag: null, weighted_score: 40, created_at: "2026-09-24T08:25:45.713000",
    });
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    await screen.findByRole("heading", { name: "Mock Interview Report" });

    expect(screen.getByRole("meter", { name: "HR readiness" })).toHaveAttribute("aria-valuenow", "6");
    expect(screen.getByRole("meter", { name: "Communication" })).toHaveAttribute("aria-valuenow", "70");
    expect(screen.getByRole("meter", { name: "Confidence" })).toHaveAttribute("aria-valuenow", "9");
  });

  it("keeps older 0-10 reports working (overall_score 8.1 is 81)", async () => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue(report()); // scores.overall 8.1, no live markers
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    await screen.findByRole("heading", { name: "Mock Interview Report" });

    expect(screen.getByRole("img", { name: /overall score 81 out of 100, strong/i })).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "Communication" })).toHaveAttribute("aria-valuenow", "80");
  });

  it("renders the live realtime backend's real report payload accurately, without fabricated values", async () => {
    mocks.params = { sessionId: "report-123" };
    const answer = (id: string, text: string, score: number, note: string, comm: number) => ({
      question_id: id,
      question_text: text,
      score,
      competency_scores: { communication: comm, behavioral_competency: 22.0, confidence_articulation: 21.8 },
      question_competencies: [],
      performance_level: "Incomplete",
      note,
    });
    // Shape taken from a real live_hr report: duration_seconds, *_score keys
    // on a 0-100 scale, a `note` per answer, overall competency_scores on a
    // 0-10 scale, end_reason, grade and interview_readiness.
    mocks.getReport.mockResolvedValue({
      report_id: "r1",
      session_id: "report-123",
      user_id: "u1",
      type: "live_hr",
      overall_score: 21.6,
      scores: { hr_score: 21.6, communication_score: 30.0, confidence_score: 22.0 },
      answers: [
        answer("HR_OPENAI_001", "Tell me about yourself.", 1.73, "Lacked detail and connection to the role.", 20),
        answer("HR_OPENAI_002", "Which projects sparked your interest?", 6.5, "Solid motivation shared.", 27.4),
        answer("HR_OPENAI_006", "Describe a time you collaborated.", 2.35, "Minimal explanation of teamwork.", 26),
      ],
      not_scored: false,
      pressure_tag: null,
      end_reason: "max_questions_reached",
      duration_seconds: 906.1,
      competency_scores: { communication: 3.7, behavioral_competency: 3.2, confidence_articulation: 2.3 },
      performance_level: "Incomplete",
      grade: "D",
      performance_summary: "Significant areas for improvement in self-introduction and collaboration.",
      strengths: ["Showed basic communication skills."],
      improvement_areas: ["Enhance clarity and structure in self-introduction."],
      interview_readiness: { ready_for_interview: false, recommended_practice_areas: ["self-introduction", "team collaboration"] },
      created_at: "2026-09-24T08:25:45.713000",
    });
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    await screen.findByRole("heading", { name: "Mock Interview Report" });

    // Header facts come from the real fields.
    expect(screen.getAllByText("15 min").length).toBeGreaterThan(0);
    expect(screen.getByText("HR interview")).toBeInTheDocument();
    // The end-reason badge is temporarily disabled (commented out) — must not render.
    expect(screen.queryByText(/session ended:/i)).not.toBeInTheDocument();

    // Backend grade, level and written summary are shown.
    expect(screen.getByText("D")).toBeInTheDocument();
    expect(screen.getAllByText("Incomplete").length).toBeGreaterThan(0);
    expect(screen.getByText("Significant areas for improvement in self-introduction and collaboration.")).toBeInTheDocument();

    // Readiness verdict and recommended practice areas.
    expect(screen.getByText("Not yet interview-ready")).toBeInTheDocument();
    expect(screen.getByText("team collaboration")).toBeInTheDocument();

    // Competency breakdown uses the backend's competencies (0-10 scaled to 0-100), lowest flagged.
    const confidence = screen.getByRole("meter", { name: "Confidence articulation" });
    expect(confidence).toHaveAttribute("aria-valuenow", "23");
    expect(screen.getByRole("meter", { name: "Communication" })).toHaveAttribute("aria-valuenow", "37");
    expect(screen.getByText("Focus area")).toBeInTheDocument();

    // Redo list keeps each question's REAL number (Q1 and Q3, not Q1 and Q2) and its note.
    expect(screen.getByText("Q1:").parentElement).toHaveTextContent("Q1: Tell me about yourself.");
    expect(screen.getByText("Q3:").parentElement).toHaveTextContent("Q3: Describe a time you collaborated.");
    // Q2 (6.5/10) is not a redo item. Search inside the redo region, because
    // the number and the text are separate nodes there.
    const redo = screen.getByRole("region", { name: "Questions to redo" });
    expect(within(redo).getAllByRole("listitem")).toHaveLength(2);
    expect(within(redo).queryByText(/Which projects sparked your interest/)).not.toBeInTheDocument();
    expect(screen.getByText("Lacked detail and connection to the role.")).toBeInTheDocument();

    // Values the backend did not send are not invented.
    expect(screen.queryByText("0 min")).not.toBeInTheDocument();
    expect(screen.queryByText(/Interviewer.s perspective/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Pressure Handling/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Performance affected by pressure/i)).not.toBeInTheDocument();
  });

  it("falls back to category scores for the breakdown on older payloads, and shows question details only on expand", async () => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue(report({
      scores: { overall: 8.1, hr_score: 21.6, communication_score: 30.0, confidence_score: 22.0 },
    }));
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    await screen.findByRole("heading", { name: "Mock Interview Report" });

    expect(screen.getByRole("meter", { name: "Communication" })).toHaveAttribute("aria-valuenow", "30");

    const row = screen.getByRole("button", { name: /tell me about teamwork/i });
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Clear structure.")).not.toBeInTheDocument();
    fireEvent.click(row);
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Clear structure.")).toBeInTheDocument();
  });

  // PR #421 removed the report page's "Back" button on purpose (the sidebar
  // and the actions at the end of the report are the ways out now).
  it("has no 'Back' button on the report page", async () => {
    mocks.params = { sessionId: "report-123" };
    mocks.getReport.mockResolvedValue(report());
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    expect(await screen.findByText("Strong interview performance.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^back$/i })).not.toBeInTheDocument();
  });

  it("retries delayed report and then shows final not-found state", async () => {
    vi.useFakeTimers();
    mocks.params = { sessionId: "missing-report" };
    mocks.getReport.mockRejectedValue(new Error("404"));
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    expect(screen.getByText(/preparing report/i)).toBeInTheDocument();
    await act(async () => { await vi.advanceTimersByTimeAsync(7_500); });
    expect(screen.getByText("Report Not Found")).toBeInTheDocument();
    expect(mocks.getReport).toHaveBeenCalledTimes(6);
    fireEvent.click(screen.getByRole("button", { name: /view history/i }));
    expect(mocks.push).toHaveBeenCalledWith("/mock-interview/history");
  });

  it("recovers when delayed report succeeds and supports PDF download", async () => {
    mocks.params = { sessionId: "eventual-report" };
    mocks.getReport.mockRejectedValueOnce(new Error("404")).mockResolvedValueOnce(report({ report_id: "eventual-report" }));
    mocks.downloadReportPdf.mockResolvedValue(undefined);
    const ReportPage = await importReportPage();
    render(<ReportPage />);
    expect(await screen.findByText("Mock Interview Report", {}, { timeout: 2500 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /download pdf/i }));
    await waitFor(() => expect(mocks.downloadReportPdf).toHaveBeenCalledWith("eventual-report"));
  });
});
