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
 * files run in parallel workers. (CI's chunk limit was removed 2026-11-07;
 * chunks now run to completion.)
 *
 * Import it first, before the pages: its vi.mock calls must be registered
 * before a page module is imported (every suite imports the pages lazily,
 * through the import* helpers), then call installMockInterviewPageHarness.
 */
import React from "react";
import { cleanup, isInaccessible, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, vi } from "vitest";
import "@testing-library/jest-dom";
// Fast Testing Library selectors and a 600 s test hang guard for these heavy renders (see the file).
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
  getParsedResumes: vi.fn(),
  getReport: vi.fn(),
  downloadReportPdf: vi.fn(),
  buildWsUrl: vi.fn((url: string) => `ws://test.local${url}`),
  evaluateLiveSessionVideo: vi.fn(() => Promise.resolve()),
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

vi.mock("@/modules/candidate-features/practice/mock-interview/_context/MockInterviewContext", () => ({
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

vi.mock("@/modules/candidate-features/practice/mockInterviewApi", () => ({
  createLiveSession: mocks.createLiveSession,
  getReport: mocks.getReport,
  downloadReportPdf: mocks.downloadReportPdf,
  buildWsUrl: mocks.buildWsUrl,
  evaluateLiveSessionVideo: mocks.evaluateLiveSessionVideo,
}));

// The role-setup screen requires a saved resume; resumeApi is otherwise real.
vi.mock("@/modules/candidate-features/resume-core/resumeApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/resume-core/resumeApi")>()),
  getAllResumesUnified: mocks.getAllResumesUnified,
}));

vi.mock("@/modules/candidate-features/resume-core/parserApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/resume-core/parserApi")>()),
  getParsedResumes: mocks.getParsedResumes,
}));

vi.mock("@/modules/foundation/session-ui/useAuth", () => ({
  useAuth: () => ({
    isAuthenticated: mocks.isAuthenticated,
    isLoading: mocks.authLoading,
    logout: vi.fn(),
  }),
}));

vi.mock("@/modules/foundation/session-ui/SignUpModal", () => ({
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
vi.mock("@/modules/assessment-runner/coding/doors/CodeEditor", () => ({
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
  static bufferSources: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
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
  createAnalyser() { return { fftSize: 32, smoothingTimeConstant: 0, frequencyBinCount: 32, connect: vi.fn(), getByteFrequencyData: vi.fn((data: Uint8Array) => data.fill(20)), getFloatTimeDomainData: vi.fn((data: Float32Array) => data.fill(0.02)) }; }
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
    const source = { buffer: null as unknown, connect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null as (() => void) | null };
    MockAudioContext.bufferSources.push(source);
    return source;
  }
  resume() { return Promise.resolve(); }
  close = vi.fn(() => Promise.resolve());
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

export const importMockSidebar = async () => (await import("@/modules/candidate-features/practice/mock-interview/_components/MockSidebar")).default;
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
 * (the PR-touched chunk ran past CI's former 420 s chunk limit, removed 2026-11-07).
 */
export function installMockInterviewPageHarness(warmImports: Array<() => Promise<unknown>>) {
  beforeAll(async () => {
    await Promise.all(warmImports.map((load) => load()));
  }, 1_200_000);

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
    mocks.getParsedResumes.mockResolvedValue([]);
    mocks.stageState = { notes_generated: false, english_read: false, practice_answered: 0, practice_total: 0, readiness_passed: false, history_count: 0 };
    mocks.buildWsUrl.mockImplementation((url: string) => `ws://test.local${url}`);
    mocks.evaluateLiveSessionVideo.mockImplementation(() => Promise.resolve());
    MockAudio.instances = [];
    MockWebSocket.instances = [];
    MockAudioContext.gainInstances = [];
    MockAudioContext.scriptProcessors = [];
    MockAudioContext.bufferSources = [];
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

/**
 * Cheap stand-ins for getByRole / queryByRole / findByRole on these pages
 * (#421 "Unit Tests (new failures)": the PR chunk ran past its 438 s limit).
 * A *ByRole query takes 1.5-5 s on the setup page and the live room under CI
 * load: jsdom's getComputedStyle (its default stylesheet is matched rule by
 * rule, for the element and every ancestor, after each DOM change) costs tens
 * of ms per node, and a failed findByRole poll also lists every role on the
 * page in its error, which starves the pages' own real timers (the
 * CodingTransition countdown).
 *
 * getRole checks what getByRole checks for these four roles: the role
 * (explicit, else implicit), the accessible name (exact string or RegExp),
 * that the element is exposed to assistive tech (isExposed below, as
 * hidden: false does), and that exactly one element matches (accessibleName
 * below). Checked against Testing Library on every state these
 * suites reach (setup info / role list / role setup / room check, live room,
 * coding transition, coding step): the same elements per role, the same names
 * and the same isInaccessible answer for every element.
 */
type FastRole = "button" | "heading" | "radio" | "region";
const BUTTON_INPUT_TYPES = new Set(["button", "submit", "reset", "image"]);

// The element's role as Testing Library reads it: the first token of an
// explicit role attribute, else the implicit role of the tags these pages use.
// (Matched in JS: jsdom's selector engine takes 100+ ms per complex selector
// on these pages.)
function roleOf(el: Element): string | null {
  const explicit = el.getAttribute("role")?.trim();
  if (explicit) return explicit.split(/\s+/)[0];
  switch (el.localName) {
    case "button":
      return "button";
    case "input": {
      const type = (el.getAttribute("type") ?? "").toLowerCase();
      return type === "radio" ? "radio" : BUTTON_INPUT_TYPES.has(type) ? "button" : null;
    }
    case "h1": case "h2": case "h3": case "h4": case "h5": case "h6":
      return "heading";
    case "section":
      // A <section> is a region only when it has an accessible name.
      return el.hasAttribute("aria-label") || el.hasAttribute("aria-labelledby") ? "region" : null;
    default:
      return null;
  }
}

const normalizeName = (text: string) => text.replace(/\s+/g, " ").trim();

// jsdom's default stylesheet hides these with display: none (jsdom
// lib/jsdom/browser/default-stylesheet.js; it sets no visibility).
const DEFAULT_SHEET_HIDDEN_TAGS = new Set(["head", "meta", "title", "link", "style", "script", "datalist", "param", "noframes", "template"]);

// display: none as jsdom computes it with no stylesheet in the document: the
// inline style, else jsdom's default stylesheet (display is not inherited).
function displayIsNone(el: Element): boolean {
  const inline = (el as HTMLElement).style?.display;
  if (inline) return inline === "none";
  const tag = el.localName;
  return DEFAULT_SHEET_HIDDEN_TAGS.has(tag)
    || el.hasAttribute("hidden")
    || (tag === "input" && el.getAttribute("type") === "hidden")
    || (tag === "dialog" && !el.hasAttribute("open"))
    || (tag === "rp" && el.parentElement?.localName === "ruby");
}

// visibility as jsdom computes it with no stylesheet: the nearest inline value (it is inherited).
function visibilityIsHidden(el: Element): boolean {
  for (let node: Element | null = el; node; node = node.parentElement) {
    const value = (node as HTMLElement).style?.visibility;
    if (value && value !== "inherit" && value !== "unset") return value === "hidden";
  }
  return false;
}

// Name from content: text, an <img>'s alt, a child's own aria-label; hidden
// children are skipped (visibility is inherited, so it is carried down the
// walk instead of re-read from the ancestors). Like Testing Library's name
// computation in jsdom (no CSS, so no element is display: inline), each child
// element's text is set off by spaces.
function contentName(node: Node, parentHidden = node.parentElement ? visibilityIsHidden(node.parentElement) : false): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as Element;
  const visibility = (el as HTMLElement).style?.visibility;
  const hidden = visibility && visibility !== "inherit" && visibility !== "unset" ? visibility === "hidden" : parentHidden;
  if (hidden || el.getAttribute("aria-hidden") === "true" || displayIsNone(el)) return "";
  const label = el.getAttribute("aria-label")?.trim();
  if (label) return label;
  if (el.localName === "img") return el.getAttribute("alt") ?? "";
  let text = "";
  for (let child = el.firstChild; child; child = child.nextSibling) {
    text += child.nodeType === Node.ELEMENT_NODE ? ` ${contentName(child, hidden)} ` : contentName(child, hidden);
  }
  return text;
}

// Roles of these four that take their name from their content (region does not).
const NAME_FROM_CONTENT = new Set(["button", "heading", "radio"]);

/**
 * The accessible name, in the accname order for these roles: aria-labelledby
 * (each referenced element's aria-label or content), else a non-empty
 * aria-label, else the native name (an input button's value / default, an
 * image input's alt, another input's <label> text) or, for button, heading
 * and radio, the content; else the title attribute.
 */
export function accessibleName(el: Element): string {
  const ids = el.getAttribute("aria-labelledby")?.trim();
  if (ids) {
    const refs = ids.split(/\s+/).map((id) => el.ownerDocument.getElementById(id)).filter((ref): ref is HTMLElement => ref !== null);
    if (refs.length > 0) return normalizeName(refs.map((ref) => ref.getAttribute("aria-label")?.trim() || contentName(ref)).join(" "));
  }
  const label = el.getAttribute("aria-label")?.trim();
  if (label) return normalizeName(label);
  let native = "";
  if (el instanceof HTMLInputElement) {
    const type = (el.getAttribute("type") ?? "").toLowerCase();
    if (type === "button" || type === "submit" || type === "reset") native = el.getAttribute("value") ?? (type === "submit" ? "Submit" : type === "reset" ? "Reset" : "");
    else if (type === "image") native = el.getAttribute("alt") ?? el.getAttribute("value") ?? "Submit Query";
    else native = Array.from(el.labels ?? [], (labelEl) => contentName(labelEl)).join(" ");
  } else if (NAME_FROM_CONTENT.has(roleOf(el) ?? "")) {
    native = contentName(el);
  }
  return normalizeName(native) || normalizeName(el.getAttribute("title") ?? "");
}

// Whether a rule (or a rule nested in @media, @keyframes, ...) sets display or visibility.
function setsDisplayOrVisibility(rules: CSSRuleList): boolean {
  return Array.from(rules).some((rule) => {
    const style = (rule as CSSStyleRule).style;
    if (style && (style.getPropertyValue("display") || style.getPropertyValue("visibility"))) return true;
    const nested = (rule as CSSGroupingRule).cssRules;
    return nested ? setsDisplayOrVisibility(nested) : false;
  });
}

/**
 * Testing Library's isInaccessible (what getByRole's hidden: false applies),
 * without getComputedStyle: visibility: hidden (inherited), or the element or
 * an ancestor with the hidden property, aria-hidden="true" or display: none.
 * vitest loads no CSS here, so the computed display / visibility come only
 * from inline styles and jsdom's default stylesheet, which this reads
 * directly. If a stylesheet in the document (the live room's <style> holds
 * only @keyframes) sets display or visibility, it defers to isInaccessible.
 */
export function isExposed(el: Element): boolean {
  if (Array.from(el.ownerDocument.styleSheets).some((sheet) => setsDisplayOrVisibility(sheet.cssRules))) return !isInaccessible(el);
  if (visibilityIsHidden(el)) return false;
  for (let node: Element | null = el; node; node = node.parentElement) {
    if ((node as HTMLElement).hidden === true || node.getAttribute("aria-hidden") === "true" || displayIsNone(node)) return false;
  }
  return true;
}

// The root's descendant elements in document order, walked through the
// sibling links: indexing a jsdom HTMLCollection / NodeList (Array.from on
// getElementsByTagName("*")) takes ~1 s for the ~700 nodes of the role list.
function descendants(root: Element | Document): Element[] {
  const found: Element[] = [];
  const stack: Element[] = [];
  for (let child = root.lastElementChild; child; child = child.previousElementSibling) stack.push(child);
  while (stack.length > 0) {
    const el = stack.pop()!;
    found.push(el);
    for (let child = el.lastElementChild; child; child = child.previousElementSibling) stack.push(child);
  }
  return found;
}

export function queryRole(role: FastRole, name: string | RegExp, root: Element | Document = document.body): HTMLElement | null {
  const named = (descendants(root) as HTMLElement[]).filter((el) => {
    if (roleOf(el) !== role) return false;
    const text = accessibleName(el);
    if (typeof name === "string") return text === name;
    name.lastIndex = 0; // a global / sticky RegExp keeps its position between test() calls
    return name.test(text);
  });
  const exposed = named.filter(isExposed);
  if (exposed.length > 1) throw new Error(`Found ${exposed.length} accessible ${role}s named ${String(name)}`);
  return exposed[0] ?? null;
}

export function getRole(role: FastRole, name: string | RegExp, root?: Element | Document): HTMLElement {
  const el = queryRole(role, name, root);
  if (!el) throw new Error(`Unable to find an accessible ${role} named ${String(name)}`);
  return el;
}

// Polls getRole with Testing Library's own waitFor (its configured timeout, as findByRole uses).
export const findRole = (role: FastRole, name: string | RegExp, root?: Element | Document, options?: Parameters<typeof waitFor>[1]) =>
  waitFor(() => getRole(role, name, root), options);
