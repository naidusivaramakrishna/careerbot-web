// Own 2D interviewer avatar (beta, staff/testers only — owner decision 21 Nov 2026).
//
// Everything here is opt-in and fails closed:
// - Only users the server marks as testers (/api/avatar/eligibility) ever see the choice.
// - A tester's preferred default is remembered per browser (localStorage).
// - The live page reads only a tab-scoped decision (sessionStorage) that the room-check page
//   writes after the server confirmed a tester, and re-confirms with the server before using
//   the own avatar. Everyone else has no decision, so it is today's Simli flow, unchanged.
// - If the avatar files fail to load, the interviewer voice keeps playing on its normal route.
//
// The player itself lives in /public/avatar/own2d (copied from the standalone avatar-2d-player project).

export type AvatarChoice = "classic" | "own2d";

const CHOICE_KEY = "mi_avatar_choice";          // tester's preferred default (this browser)
const SESSION_CHOICE_KEY = "mi_avatar_next_session"; // decision for the next interview (this tab only)
export const OWN_AVATAR_BASE = "/avatar/own2d/";

export function getAvatarChoice(): AvatarChoice {
  try {
    return window.localStorage.getItem(CHOICE_KEY) === "own2d" ? "own2d" : "classic";
  } catch {
    return "classic";
  }
}

export function setAvatarChoice(choice: AvatarChoice): void {
  try {
    window.localStorage.setItem(CHOICE_KEY, choice);
  } catch {
    // storage blocked (private mode): the choice simply is not remembered
  }
}

/**
 * The live page reads ONLY this. It is written on the room-check page, and only after the
 * server confirmed the user is a tester; anyone else never has it, so their interview starts
 * the classic avatar immediately, exactly as before. Tab-scoped (sessionStorage).
 */
export function getSessionAvatarChoice(): AvatarChoice {
  try {
    return window.sessionStorage.getItem(SESSION_CHOICE_KEY) === "own2d" ? "own2d" : "classic";
  } catch {
    return "classic";
  }
}

export function setSessionAvatarChoice(choice: AvatarChoice | null): void {
  try {
    if (choice === "own2d") window.sessionStorage.setItem(SESSION_CHOICE_KEY, "own2d");
    else window.sessionStorage.removeItem(SESSION_CHOICE_KEY);
  } catch {
    // storage blocked: classic avatar
  }
}

/** Not (or no longer) a tester: forget every own-avatar choice in this browser. */
export function clearAvatarChoices(): void {
  setSessionAvatarChoice(null);
  try {
    window.localStorage.removeItem(CHOICE_KEY);
  } catch {
    // storage blocked
  }
}

/** "unknown" = the check itself failed (network, 5xx): treat as not eligible, but do not forget choices. */
export type EligibilityState = "eligible" | "not-eligible" | "unknown";

export async function fetchOwnAvatarEligibilityState(): Promise<EligibilityState> {
  try {
    const res = await fetch("/api/avatar/eligibility", { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) return "unknown"; // 401 = not signed in / login expired: not a reason to forget a choice
    const body = (await res.json()) as { eligible?: unknown };
    if (body.eligible === true) return "eligible";
    return body.eligible === false ? "not-eligible" : "unknown";
  } catch {
    return "unknown";
  }
}

export async function fetchOwnAvatarEligibility(): Promise<boolean> {
  return (await fetchOwnAvatarEligibilityState()) === "eligible";
}

/**
 * Live page start decision (the branch that protects students).
 * - No own-avatar decision in this tab (every normal student): onClassic() runs synchronously,
 *   with no eligibility request, exactly like before this feature.
 * - Decision "own2d": ask the server; eligible -> onOwn(), anything else -> clear the
 *   decision and onClassic().
 * Returns a cancel function for effect cleanup (nothing runs after cancel).
 */
export function decideAvatarStart(
  onClassic: () => void,
  onOwn: () => void,
  checkEligibility: () => Promise<boolean> = fetchOwnAvatarEligibility,
): () => void {
  if (getSessionAvatarChoice() !== "own2d") {
    onClassic();
    return () => {};
  }
  let cancelled = false;
  checkEligibility().then(
    (ok) => {
      if (cancelled) return;
      if (ok) onOwn();
      else {
        setSessionAvatarChoice(null);
        onClassic();
      }
    },
    () => {
      if (cancelled) return;
      setSessionAvatarChoice(null);
      onClassic();
    },
  );
  return () => { cancelled = true; };
}

/** The player's public API (window.CareerBOTAvatar), only the parts the live page uses. */
export interface OwnAvatarApi {
  attach(context: AudioContext, sourceNode: AudioNode, opts?: { routeOwned?: boolean; analyserSource?: AudioNode }): () => void;
  destroy(): void;
  interrupt(): void;
  /** Each piece of interviewer audio and its start on the attached context's clock: drives the speech-sound model. */
  feedSpeech?(samples: Float32Array, sampleRate: number, startAt: number): void;
  setCaption(text: string): void;
  studentSpeaking(level: number): void;
  setName(name: string): void;
  getAudioInfo(): { attached: boolean; audioDelayMs: number | null };
  setPaused(on: boolean): void;
}

/**
 * True when nothing the interviewer said is still waiting to be heard: the queue has run out
 * (playAt) and, if the own avatar delays the voice, that delayed tail has played too.
 * Used to re-route audio only between sentences (attach / teardown), never mid-sentence.
 */
export function interviewerAudioIdle(player: { playAt: number; context: { currentTime: number } }, tailSec = 0): boolean {
  return player.playAt + tailSec <= player.context.currentTime;
}

/**
 * Audible delay the own avatar adds to the interviewer voice (seconds), 0 when not attached.
 * The page's "is the interviewer still audible" checks must add it (mic gate).
 */
export function ownAvatarAudioDelaySec(api: OwnAvatarApi | null, attached: boolean): number {
  if (!api || !attached) return 0;
  try {
    const ms = api.getAudioInfo().audioDelayMs;
    return typeof ms === "number" && ms > 0 ? ms / 1000 : 0;
  } catch {
    return 0;
  }
}

type AvatarWindow = Window & {
  CareerBOTAvatar?: OwnAvatarApi;
  CareerBOTAvatarConfig?: { base: string; embedded: boolean; name?: string; glanceMode?: "human" | "off" | "legacy" };
  createLipSync?: unknown;
};

const SCRIPT_ATTR = "data-own-avatar";
// Read fresh from window (the player script sets it while we await).
const readPlayerApi = (): OwnAvatarApi | null => (window as AvatarWindow).CareerBOTAvatar ?? null;
// Bumped on every mount/unmount. A load that finishes after a newer mount/unmount is
// stale: its player is destroyed at once instead of being returned (React StrictMode
// double-mount, or leaving the page while the avatar is still loading).
let mountGeneration = 0;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = false;
    s.setAttribute(SCRIPT_ATTR, "1");
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("own avatar script failed: " + src));
    document.body.appendChild(s);
  });
}

/**
 * Builds the avatar inside `container` (which React renders empty and never touches) and
 * returns its API, or null if anything failed. The player script runs once per mount
 * (it binds to the canvas that exists when it runs), so a fresh copy is loaded each time.
 */
export async function mountOwnAvatar(container: HTMLElement, name: string): Promise<OwnAvatarApi | null> {
  const w = window as AvatarWindow;
  unmountOwnAvatar(container);
  const myGeneration = ++mountGeneration;
  try {
    const fill = document.createElement("img");
    fill.id = "stageFill";
    fill.alt = "";
    fill.setAttribute("aria-hidden", "true");
    fill.style.cssText =
      "position:absolute;inset:-30px;width:calc(100% + 60px);height:calc(100% + 60px);object-fit:cover;filter:blur(16px) brightness(.92);pointer-events:none";
    const canvas = document.createElement("canvas");
    canvas.id = "face";
    canvas.setAttribute("aria-label", `${name}, AI interviewer`);
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block";
    container.append(fill, canvas);

    // glanceMode "off": the interviewer keeps looking straight at the student (no look-aside or look-down).
    w.CareerBOTAvatarConfig = { base: OWN_AVATAR_BASE, embedded: true, name: "", glanceMode: "off" };
    if (typeof w.createLipSync !== "function") await loadScript(OWN_AVATAR_BASE + "lipsync.js");
    if (myGeneration !== mountGeneration) return null;
    w.CareerBOTAvatar = undefined;
    await loadScript(`${OWN_AVATAR_BASE}player.js?mount=${Date.now()}`);
    // Scripts run in insertion order and onload fires right after, so this is our player.
    const api = readPlayerApi();
    if (myGeneration !== mountGeneration) {
      try { api?.destroy(); } catch { /* already gone */ }
      return null;
    }
    return api;
  } catch (err) {
    console.warn("Own avatar unavailable, keeping the still photo", err);
    if (myGeneration === mountGeneration) unmountOwnAvatar(container); // never tear down a newer mount
    return null;
  }
}

/** Stops drawing, releases the audio link (voice goes back to its normal route) and clears the tile. */
export function unmountOwnAvatar(container: HTMLElement | null): void {
  const w = window as AvatarWindow;
  mountGeneration++;
  try {
    w.CareerBOTAvatar?.destroy();
  } catch {
    // already gone
  }
  w.CareerBOTAvatar = undefined;
  document.querySelectorAll(`script[${SCRIPT_ATTR}][src*="player.js"]`).forEach((s) => s.remove());
  if (container) container.replaceChildren();
}

/** Mic RMS (0..1, ~0.008 = noise gate) to the player's 0..1 "student is talking" level. */
export function micRmsToLevel(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return 0;
  return Math.min(1, rms / 0.05);
}
