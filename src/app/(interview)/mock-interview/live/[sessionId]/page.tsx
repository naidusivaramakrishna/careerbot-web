"use client";

import Image from "next/image";
import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useRouter, useParams } from "next/navigation";
import {
  buildWsUrl,
  evaluateLiveSessionVideo,
  WsServerMessage,
  WsClientMessage,
  LiveCodingProblem,
  LiveCreateResponse,
  SimliAvatarSession,
} from "@/modules/candidate-features/practice/mockInterviewApi";
// Type-only — the actual simli-client module (a full WebRTC SDK) is loaded
// dynamically inside joinAvatar() below, only when an avatar session exists.
// avatar: null is the common case (feature off by default per environment),
// so this keeps that SDK out of the bundle everyone pays for by default.
import type { SimliClient } from "simli-client";
import { MOCK_INTERVIEWERS, isValidInterviewerIndex, pickInterviewerIndex } from "@/modules/candidate-features/practice/mock-interview/_lib/interviewers";
import type { MockInterviewer } from "@/modules/candidate-features/practice/mock-interview/_lib/interviewers";
import { useMockInterview } from "@/modules/candidate-features/practice/mock-interview/_context/MockInterviewContext";
import { decideAvatarStart, interviewerAudioIdle, mountOwnAvatar, unmountOwnAvatar, micRmsToLevel, ownAvatarAudioDelaySec, type OwnAvatarApi } from "@/modules/candidate-features/practice/mock-interview/_lib/ownAvatar";
import { createProctoringFeed, type ProctoringFeed } from "@/modules/candidate-features/practice/mock-interview/_lib/proctoringFeed";
import { CodingTransition } from "@/modules/assessment-runner/kit/CodingTransition";
import { CodingStep, type CodeGraded, type FollowupGraded } from "@/modules/assessment-runner/kit/CodingStep";
import {
  Mic,
  Video,
  VideoOff,
  Clock,
  PhoneOff,
  Loader2,
  Volume2,
  VolumeX,
  MicOff,
  Bot,
  UserRound,
  Settings,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Maximize2,
  X,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type InterviewPhase =
  | "connecting"    // WebSocket connecting
  | "ai-talking"    // Interviewer is speaking (streaming audio deltas)
  | "listening"     // Candidate's turn — mic streaming, AI doing turn detection
  | "processing"    // Candidate's turn closed, waiting on scoring / next question
  | "coding"        // Coding round of a "technical+coding" session
  | "completed";    // All questions done

interface CodingRoundState {
  problem: LiveCodingProblem;
  instructions?: string;
  timeLimitS: number;
}

// careerbot-api's coding_round_start carries no time limit (yet); this is
// the web-side default for the coding round's countdown.
const DEFAULT_CODING_ROUND_TIME_LIMIT_S = 30 * 60;
// The api's `error` codes that answer (and drop) a submit_code /
// followup_answer frame — only these end the "grading…" wait.
const CODING_REPLY_ERROR_CODES = new Set([
  "CODE_GRADING_FAILED", "EMPTY_CODE", "NO_PROBLEM_LOADED", "INVALID_ACTION",
  "INVALID_FOLLOWUP", "FOLLOWUP_GRADING_FAILED", "EVENT_RATE_LIMITED",
]);

interface Question {
  number: number;
  text: string;
}

interface ScoreToast {
  questionNumber: number;
  score: number;
}

interface HybridScoreSummary {
  components?: { technical_score: number | null; coding_score: number | null };
  weights?: { technical: number; coding: number };
  weightStatus?: string;
  technicalStatus?: string;
  codingStatus?: string;
}

function formatSessionDuration(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return [minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
}

interface StoredInterviewerSelection {
  session_id?: string;
  interviewer_index?: number;
  interviewer_name?: string;
  gender?: string;
}

function readStoredInterviewerIndex(sessionId: string) {
  if (typeof window === "undefined") return null;

  try {
    const rawSelection = sessionStorage.getItem("live_session_interviewer");
    if (!rawSelection) return null;

    const selection = JSON.parse(rawSelection) as StoredInterviewerSelection;
    if (selection.session_id && selection.session_id !== sessionId) return null;
    if (!isValidInterviewerIndex(selection.interviewer_index)) return null;

    return selection.interviewer_index;
  } catch {
    return null;
  }
}
// ─── Animated waveform for AI talking ────────────────────────────────────────

const AI_WAVE_BARS = [18, 30, 24, 38, 22, 34, 28, 20, 36, 26, 32, 22];

function AIWaveform({ barClassName = "bg-[#2557a7]" }: { barClassName?: string } = {}) {
  return (
    <div className="flex h-12 items-center justify-center gap-1" aria-hidden="true">
      {AI_WAVE_BARS.map((height, i) => (
        <div
          key={i}
          className={`waveBar-bar w-1.5 ${barClassName} rounded-full`}
          style={{
            height: `${height}px`,
            animationName: "waveBar",
            animationDuration: `${0.55 + (i % 4) * 0.12}s`,
            animationIterationCount: "infinite",
            animationTimingFunction: "ease-in-out",
            animationDelay: `${i * 0.08}s`,
            animationDirection: "alternate",
          }}
        />
      ))}
      <style>{`
        @keyframes waveBar {
          from { transform: scaleY(0.3); opacity: 0.5; }
          to { transform: scaleY(1); opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .waveBar-bar { animation: none !important; opacity: 0.7; }
        }
      `}</style>
    </div>
  );
}

function getInterviewerStatus(phase: InterviewPhase, isSessionClosing = false) {
  if (isSessionClosing) return "Wrapping up the interview";
  if (phase === "connecting") return "Joining the room";
  if (phase === "ai-talking") return "Asking the next question";
  if (phase === "listening") return "Listening to your answer";
  if (phase === "processing") return "Reviewing your response";
  if (phase === "coding") return "Live coding round";
  return "Session complete";
}

function MicLevelMeter({ level }: { level: number }) {
  const bars = [12, 24, 36, 48, 60, 72, 84, 96];
  return (
    <div className="flex items-end gap-1" aria-hidden="true">
      {bars.map((threshold, index) => (
        <span
          key={threshold}
          className={`w-1.5 rounded-full transition-colors ${level >= threshold ? "bg-[#2557a7]" : "bg-gray-200"}`}
          style={{ height: `${8 + index * 2}px` }}
        />
      ))}
    </div>
  );
}


// ─── End Early modal ──────────────────────────────────────────────────────────

function EndEarlyModal({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="end-modal-title"
    >
      <div className="mx-4 w-full max-w-sm rounded-lg border border-gray-200 bg-white p-6 shadow-[0_24px_64px_rgba(0,0,0,0.18)]">
        <div className="flex items-center justify-between mb-4">
          <h2 id="end-modal-title" className="text-base font-bold text-gray-900">End Interview Early?</h2>
          <button type="button" onClick={onCancel} className="text-gray-400 hover:text-gray-600 transition-colors">
            <X size={18} />
          </button>
        </div>
        <p className="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 mb-6">
          Ending early will generate a partial report. Your scores for completed questions will still be saved.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-lg bg-[#2557a7] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1e4a8f]"
          >
            Continue Interview
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 rounded-lg border border-gray-200 bg-gray-100 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-200"
          >
            End
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Completed screen ─────────────────────────────────────────────────────────

function CompletedScreen({ sessionId, reportId, hybridScore }: { sessionId: string; reportId?: string | null; hybridScore?: HybridScoreSummary | null }) {
  const router = useRouter();
  const steps = ["Answers saved", "Transcript reviewed", reportId ? "Report ready" : "Report being prepared"];
  const reportTargetId = reportId || sessionId;
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-lg bg-[#2557a7]/10">
        <CheckCircle2 size={40} className="text-[#2557a7]" />
      </div>
      {hybridScore?.components && (
        <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4 text-left shadow-sm">
          <p className="mb-3 text-sm font-bold text-gray-900">Technical + coding score</p>
          {hybridScore.weightStatus === "not_scored" ? <p className="text-xs text-gray-500">Session could not be scored.</p> : <div className="grid grid-cols-2 gap-2 text-xs"><div className="rounded-md bg-gray-50 p-2"><span className="block text-gray-500">Spoken technical</span><strong>{hybridScore.components.technical_score ?? "Unavailable"}</strong></div><div className="rounded-md bg-gray-50 p-2"><span className="block text-gray-500">Coding</span><strong>{hybridScore.components.coding_score ?? "Unavailable"}</strong></div></div>}
          {hybridScore.weightStatus === "coding_unavailable_renormalized" && <p className="mt-3 text-xs text-amber-700">Coding score was unavailable; the final score uses spoken performance only.</p>}
          {hybridScore.weightStatus === "technical_unavailable_renormalized" && <p className="mt-3 text-xs text-amber-700">Spoken score was unavailable; the final score uses coding only.</p>}
        </div>
      )}
      <h2 className="text-2xl font-bold text-gray-900 mb-2">Interview Complete!</h2>
      <p className="text-gray-500 text-sm mb-5">
        Great effort. Your completed answers are saved and the report is being prepared.
      </p>
      <div className="mb-6 space-y-2 rounded-lg border border-gray-200 bg-white p-4 text-left shadow-sm">
        {steps.map((step, index) => (
          <div key={step} className="flex items-center gap-2 text-xs text-gray-600">
            <span className={`flex h-5 w-5 items-center justify-center rounded-full ${index < 2 ? "bg-[#2557a7]/10 text-[#2557a7]" : "bg-gray-100 text-gray-500"}`}>{index < 2 ? <CheckCircle2 size={12} /> : <Loader2 size={12} className="animate-spin" />}</span>
            {step}
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => router.push(`/mock-interview/report/${reportTargetId}`)}
        className="mx-auto flex items-center gap-2 rounded-lg bg-[#2557a7] px-6 py-3 font-semibold text-white shadow-sm transition-all hover:bg-[#1e4a8f]"
      >
        View My Report <ChevronRight size={16} />
      </button>
    </div>
  );
}

// ─── Interviewer audio playback (streamed PCM16 24 kHz deltas) ──────────────
// live-interview.txt section 4 "Server → speaker": interviewer_audio_delta
// carries raw PCM16 mono @ 24 kHz, base64-encoded, arriving in bursts faster
// than real time — deltas are scheduled back-to-back on one persistent
// AudioContext rather than played one at a time.

// Decode URL-safe or standard base64 into a Uint8Array.
function decodeBase64(b64: string): Uint8Array {
  const normalized = b64
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(b64.length / 4) * 4, "=");
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const INTERVIEWER_AUDIO_SAMPLE_RATE = 24000;

// mock-interview-simli-avatar.txt §5: Simli has no ready-made resampler and
// expects a different rate (currently 16 kHz) than interviewer_audio_delta's
// fixed 24 kHz. Linear interpolation is what the doc calls for — good enough
// for speech, and avoids the aliasing a naive decimation would produce.
// Operates directly on Int16 PCM since the delta arrives that way already
// (see decodeBase64 / scheduleInterviewerAudioDelta above).
function resamplePcm16(input: Int16Array, fromRate: number, toRate: number): Int16Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLen = Math.floor(input.length / ratio);
  const output = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const lo = Math.floor(pos);
    const hi = Math.min(lo + 1, input.length - 1);
    output[i] = input[lo] + (input[hi] - input[lo]) * (pos - lo);
  }
  return output;
}

// mock-interview-simli-avatar.txt §3: audio_input_format is currently always
// "pcm16;rate=16000" — parse the rate rather than hardcoding it, since a
// future Simli account/config could change it.
function parseSimliTargetRate(audioInputFormat: string): number {
  const match = /rate=(\d+)/.exec(audioInputFormat);
  return match ? parseInt(match[1], 10) : 16000;
}

// Candidate partial captions with no transcript_final after this long are dropped.
const PARTIAL_STALE_MS = 5000;

type SavedDeviceSelection = { microphoneId?: string; cameraId?: string };
const DEVICE_SELECTION_KEY = "mock_interview_device_selection";
const INTERVIEW_AUDIO_CONSTRAINTS = {
  channelCount: 1,
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
} satisfies MediaTrackConstraints;

// getUserMedia rejects an `exact` deviceId that no longer exists (unplugged,
// or the browser reset its device IDs) with one of these names.
function isMissingDeviceError(err: unknown): boolean {
  const name = (err as { name?: unknown } | null)?.name;
  return name === "OverconstrainedError" || name === "NotFoundError";
}

function readSavedDeviceSelection(): SavedDeviceSelection {
  try {
    const saved = sessionStorage.getItem(DEVICE_SELECTION_KEY);
    return saved ? (JSON.parse(saved) as SavedDeviceSelection) : {};
  } catch {
    return {};
  }
}

interface InterviewerAudioPlayer {
  context: AudioContext;
  gainNode: GainNode;
  playAt: number;
  activeSources: Set<AudioBufferSourceNode>;
  // Own avatar (testers only): a listen-only copy of the voice taken BEFORE the
  // mute gain, so muting does not freeze the avatar's mouth. Unset otherwise.
  avatarTap?: GainNode;
  // Own avatar: told about each piece of voice and when it will play, so it can
  // time mouth shapes to the speech sounds. Unset otherwise.
  onSpeech?: (samples: Float32Array, startAt: number) => void;
}

function createInterviewerAudioPlayer(): InterviewerAudioPlayer | null {
  const AudioContextCtor = window.AudioContext || (window as Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return null;
  const context = new AudioContextCtor({ sampleRate: INTERVIEWER_AUDIO_SAMPLE_RATE });
  const gainNode = context.createGain();
  gainNode.connect(context.destination);
  return { context, gainNode, playAt: 0, activeSources: new Set() };
}

function scheduleInterviewerAudioDelta(player: InterviewerAudioPlayer, audioBase64: string) {
  let bytes: Uint8Array;
  try {
    bytes = decodeBase64(audioBase64);
  } catch {
    return;
  }
  const sampleCount = bytes.byteLength >> 1;
  if (sampleCount <= 0) return;

  const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, sampleCount);
  const buffer = player.context.createBuffer(1, sampleCount, INTERVIEWER_AUDIO_SAMPLE_RATE);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) channel[i] = pcm[i] / 0x8000;

  const source = player.context.createBufferSource();
  source.buffer = buffer;
  source.connect(player.gainNode);
  if (player.avatarTap) source.connect(player.avatarTap); // listen-only, never reaches the speakers
  source.onended = () => player.activeSources.delete(source);

  const startAt = Math.max(player.playAt, player.context.currentTime);
  source.start(startAt);
  player.playAt = startAt + buffer.duration;
  player.activeSources.add(source);
  player.onSpeech?.(channel, startAt);
}

// interviewer_interrupted: "stop scheduled sources and reset playAt = 0."
function stopInterviewerAudio(player: InterviewerAudioPlayer) {
  player.activeSources.forEach((source) => {
    try { source.stop(); } catch { /* already stopped/ended */ }
  });
  player.activeSources.clear();
  player.playAt = 0;
}
export default function LiveInterviewSessionPage() {
  const params = useParams();
  const router = useRouter();
  const sessionId = params.sessionId as string;
  const selectedDevices = useMemo(readSavedDeviceSelection, [sessionId]);
  const interviewer = useMemo<MockInterviewer>(() => MOCK_INTERVIEWERS[readStoredInterviewerIndex(sessionId) ?? pickInterviewerIndex(sessionId)], [sessionId]);
  const sessionStartedAtRef = useRef(Date.now());
  const [sessionDuration, setSessionDuration] = useState(0);
  // Total interview limit from the create response; null falls back to a count-up clock.
  const [timeLimitS, setTimeLimitS] = useState<number | null>(null);

  const [phase, setPhase] = useState<InterviewPhase>("connecting");
  const phaseRef = useRef<InterviewPhase>("connecting");
  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => {
    if (phase === "completed") return;
    const updateDuration = () => {
      setSessionDuration(Math.max(0, Math.floor((Date.now() - sessionStartedAtRef.current) / 1000)));
    };
    updateDuration();
    const timerId = window.setInterval(updateDuration, 1000);
    return () => window.clearInterval(timerId);
  }, [phase]);
  const [sessionType, setSessionType] = useState("Live");
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [visibleQuestionText, setVisibleQuestionText] = useState("");
  // question_next sets the full question text eagerly (a fallback for
  // sessions without transcript-delta streaming). If
  // interviewer_transcript_delta then re-streams the same question from
  // scratch, appending onto that eager full text produces "old text + new
  // fragment" until transcript_final replaces it. This flag makes the first
  // delta after a fresh question REPLACE instead of append, so streaming
  // starts clean while sessions with no deltas at all keep the eager text.
  const questionTextStreamStartedRef = useRef(false);
  const [questionNumber, setQuestionNumber] = useState(1);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const isAudioMutedRef = useRef(false); // handleWsMessage reads this, not the state, to stay dependency-free
  // The candidate's own microphone (control bar "Mute"), separate from the
  // interviewer's speaker above. The mic pipeline reads the ref.
  const [isMicMuted, setIsMicMuted] = useState(false);
  const isMicMutedRef = useRef(false);
  const toggleMicMuted = useCallback(() => {
    isMicMutedRef.current = !isMicMutedRef.current;
    setIsMicMuted(isMicMutedRef.current);
  }, []);
  const interviewerAudioPlayerRef = useRef<InterviewerAudioPlayer | null>(null);
  const stopInterviewerPlayback = useCallback(() => {
    const player = interviewerAudioPlayerRef.current;
    interviewerAudioPlayerRef.current = null;
    if (!player) return;
    stopInterviewerAudio(player);
    player.context.close().catch(() => {});
  }, []);
  const [isCandidateSpeaking, setIsCandidateSpeaking] = useState(false);
  const [isSessionClosing, setIsSessionClosing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [partialTranscript, setPartialTranscript] = useState("");
  const [transcriptionError, setTranscriptionError] = useState(false);
  // What the candidate sees: the finalized segments of this answer, then the
  // item still streaming. Showing the partial OR the finals hid everything
  // already said whenever the candidate paused and carried on (ADO 3014).
  const liveCaption = [transcript, partialTranscript].filter(Boolean).join(" ");
  // Partials are temporary UI only: dropped if no transcript_final follows
  // within PARTIAL_STALE_MS.
  const partialStaleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const partialItemIdRef = useRef<string | null>(null);
  const clearPartialTranscript = useCallback(() => {
    if (partialStaleTimerRef.current) clearTimeout(partialStaleTimerRef.current);
    partialStaleTimerRef.current = null;
    partialItemIdRef.current = null;
    setPartialTranscript("");
  }, []);
  useEffect(() => () => { if (partialStaleTimerRef.current) clearTimeout(partialStaleTimerRef.current); }, []);

  // ─── answer_capture_complete fallback ────────────────────────────────────
  // The AI's own silence finalizer (currently 3s, server-configured) is the
  // primary signal for "the full answer is done." This timer is only a safety
  // net against a dropped WS message or a stalled finalizer — it must stay
  // comfortably above the server's own window or it will fire while the
  // candidate is still legitimately mid-answer across a pause.
  const ANSWER_CAPTURE_FALLBACK_MS = 6000;
  const answerCaptureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isAnswerCaptureFallback, setIsAnswerCaptureFallbackState] = useState(false);
  // Mirrored into a ref so handleWsMessage (a stable useCallback) can read the
  // current value without it being a dependency — same pattern as
  // avatarAudioLiveRef / isAudioMutedRef elsewhere in this file.
  const isAnswerCaptureFallbackRef = useRef(false);
  const setIsAnswerCaptureFallback = useCallback((value: boolean) => {
    isAnswerCaptureFallbackRef.current = value;
    setIsAnswerCaptureFallbackState(value);
  }, []);
  const clearAnswerCaptureTimer = useCallback(() => {
    if (answerCaptureTimerRef.current) clearTimeout(answerCaptureTimerRef.current);
    answerCaptureTimerRef.current = null;
  }, []);
  const scheduleAnswerCaptureFallback = useCallback(() => {
    clearAnswerCaptureTimer();
    answerCaptureTimerRef.current = setTimeout(() => {
      answerCaptureTimerRef.current = null;
      // Defensive root-cause guard: only force "processing" if we're still
      // genuinely mid-answer. The session may have completed, paused, or
      // moved on for reasons unrelated to this specific answer while the
      // timer was ticking (interview_complete, session_paused, a fresh
      // question) — this must never override any of those states.
      if (phaseRef.current !== "listening") return;
      setIsAnswerCaptureFallback(true);
      setPhase("processing");
    }, ANSWER_CAPTURE_FALLBACK_MS);
  }, [clearAnswerCaptureTimer, setIsAnswerCaptureFallback]);
  useEffect(() => () => clearAnswerCaptureTimer(), [clearAnswerCaptureTimer]);
  const [wsConnected, setWsConnected] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [micInputStatus, setMicInputStatus] = useState<"capturing" | "muted" | "playback-suppressed">("capturing");
  const [micRetryKey, setMicRetryKey] = useState(0);
  // Set when the saved microphone is missing: from the next Retry mic on, this
  // session uses the browser's default microphone instead of failing on the
  // same exact ID (the saved one is gone; asking for it again only fails).
  const micUseDefaultRef = useRef(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [completedReportId, setCompletedReportId] = useState<string | null>(null);
  const sessionEndedRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const connectionGenerationRef = useRef(0);
  const activeConnectionRef = useRef<{
    sessionId: string;
    generation: number;
    socket: WebSocket;
  } | null>(null);

  // ─── Avatar (mock-interview-simli-avatar.txt) ───────────────────────────
  // Optional talking-face layer on top of the same interviewer_audio_delta
  // stream. avatar: null (the default) is normal — this whole subsystem then
  // stays in "fallback" and the interview behaves exactly as without it.
  // Simli is the only avatar vendor (LiveAvatar/HeyGen has been removed).
  type AvatarConnection = "connecting" | "live" | "fallback";
  const [avatarConnection, setAvatarConnection] = useState<AvatarConnection>("fallback");
  const [, setAvatarActivity] = useState<"idle" | "listening" | "talking">("idle");
  const avatarVideoElRef = useRef<HTMLVideoElement | null>(null);

  // Simli has no server-side audio bridge — the browser feeds the
  // interviewer's audio into it directly so it can render a lip-synced
  // audio+video stream. Same "one audio rule" the HeyGen/LiveAvatar
  // integration used: once the avatar's own rendered audio is live, it is
  // the single audible source and playDelta is skipped; before that (or if
  // the avatar errors out) playDelta is the audible source. Tracked via ref,
  // not avatarConnection state, to stay dependency-free (same reasoning as
  // isAudioMutedRef elsewhere in this file).
  const simliAudioLiveRef = useRef(false);
  const simliClientRef = useRef<SimliClient | null>(null);
  const simliAudioElRef = useRef<HTMLAudioElement | null>(null);
  const simliVolumeListenerRef = useRef<{ element: HTMLAudioElement; listener: () => void } | null>(null);
  const avatarGenerationRef = useRef(0);
  const simliTargetRateRef = useRef(16000); // overwritten from avatar.audio_input_format

  const { consumePendingAvatarSession } = useMockInterview();

  // ─── Own 2D avatar (beta, staff/testers only; see _lib/ownAvatar.ts) ─────
  // Off unless the tester picked it on the room-check page AND the server still
  // says this user is a tester. When on, Simli is not started for this session
  // and the avatar listens to the same interviewer voice (playDelta stays the
  // only audible source). Any failure leaves the classic still photo + voice.
  const [ownAvatarOn, setOwnAvatarOn] = useState(false);
  const ownAvatarRef = useRef<OwnAvatarApi | null>(null);
  const ownAvatarAttachedRef = useRef(false);
  const ownAvatarContainerRef = useRef<HTMLDivElement | null>(null);
  const ownAvatarHiddenRef = useRef(false); // tile hidden (coding round): pause drawing
  // Called when the avatar finishes loading and before every interviewer
  // delta is scheduled. Refs only, so it is safe inside any callback.
  // gainNode is already wired to the speakers; attach moves that one route
  // behind a short delay so the lips lead the voice (mute keeps working).
  // Only while nothing is queued: re-routing mid-sentence would drop the
  // audio already on the old route and leave a ~110 ms gap. If she is
  // talking when the avatar finishes loading, it attaches at the next turn.
  const attachOwnAvatarIfReady = () => {
    const api = ownAvatarRef.current, player = interviewerAudioPlayerRef.current;
    if (!api || !player || ownAvatarAttachedRef.current) return;
    if (!interviewerAudioIdle(player)) return;
    ownAvatarAttachedRef.current = true;
    player.avatarTap = player.context.createGain();
    api.attach(player.context, player.gainNode, { analyserSource: player.avatarTap });
    player.onSpeech = (samples, startAt) => api.feedSpeech?.(samples, INTERVIEWER_AUDIO_SAMPLE_RATE, startAt);
    api.setPaused(ownAvatarHiddenRef.current);
  };
  const attachOwnAvatarRef = useRef(attachOwnAvatarIfReady);
  attachOwnAvatarRef.current = attachOwnAvatarIfReady;

  // There is no backend stop endpoint for Simli (mock-interview-simli-avatar.txt
  // §9) — the browser closing the connection is the only thing that ends it.
  const disconnectAvatar = useCallback(() => {
    avatarGenerationRef.current += 1;
    const volumeListener = simliVolumeListenerRef.current;
    if (volumeListener) {
      volumeListener.element.removeEventListener("volumechange", volumeListener.listener);
      simliVolumeListenerRef.current = null;
    }
    if (simliAudioElRef.current) simliAudioElRef.current.muted = true;
    simliClientRef.current?.stop().catch(() => {});
    simliClientRef.current = null;
    simliAudioLiveRef.current = false;
  }, []);

  const joinAvatar = useCallback(async (avatar: SimliAvatarSession) => {
    const avatarGeneration = ++avatarGenerationRef.current;
    setAvatarConnection("connecting");
    simliTargetRateRef.current = parseSimliTargetRate(avatar.audio_input_format);

    let SimliClientCtor: typeof import("simli-client").SimliClient;
    let LogLevel: typeof import("simli-client").LogLevel;
    try {
      ({ SimliClient: SimliClientCtor, LogLevel } = await import("simli-client"));
    } catch {
      if (avatarGeneration !== avatarGenerationRef.current) return;
      // Chunk failed to load (offline, blocked, etc.) — same silent fallback
      // as any other avatar-unavailable path.
      setAvatarConnection("fallback");
      return;
    }

    const videoEl = avatarVideoElRef.current;
    const audioEl = simliAudioElRef.current;
    if (avatarGeneration !== avatarGenerationRef.current) return;
    if (!videoEl || !audioEl) {
      setAvatarConnection("fallback");
      return;
    }

    // Muted by default until "start" fires — before that, playDelta is the
    // audible source and Simli's own rendered audio must stay silent.
    // simli-client's LiveKit transport attaches the incoming audio track via
    // livekit-client's attachToElement(), which unconditionally sets
    // `element.muted = false` whenever the stream has an audio track (to make
    // autoplay work) — that would make both sources audible at once in the
    // window before "start". Re-assert muted on every change until Simli's own
    // audio becomes the single audible source.
    audioEl.muted = true;
    // After "start" the same applies to the candidate's own mute toggle: a
    // later re-attach (renegotiation) would otherwise un-mute a muted candidate.
    const previousVolumeListener = simliVolumeListenerRef.current;
    if (previousVolumeListener) {
      previousVolumeListener.element.removeEventListener("volumechange", previousVolumeListener.listener);
    }
    const volumeListener = () => {
      if (avatarGeneration !== avatarGenerationRef.current) return;
      const wanted = simliAudioLiveRef.current ? isAudioMutedRef.current : true;
      if (audioEl.muted !== wanted) audioEl.muted = wanted;
    };
    simliVolumeListenerRef.current = { element: audioEl, listener: volumeListener };
    audioEl.addEventListener("volumechange", volumeListener);

    const client = new SimliClientCtor(
      avatar.session_token,
      videoEl,
      audioEl,
      null, // iceServers — null selects the LiveKit transport internally
      LogLevel.ERROR,
      "livekit",
    );
    simliClientRef.current = client;

    client.on("start", () => {
      if (avatarGeneration !== avatarGenerationRef.current || simliClientRef.current !== client) return;
      setAvatarConnection((s) => (s === "connecting" ? "live" : s));
      // Simli's rendered output becomes the single audible source — unmute
      // it (respecting the candidate's own mute toggle) and stop feeding
      // playDelta from here on (same "one audio rule" as HeyGen/LiveAvatar).
      simliAudioLiveRef.current = true;
      // Drop whatever playDelta already queued: if "start" lands
      // mid-utterance those buffers would keep playing under Simli's voice.
      const player = interviewerAudioPlayerRef.current;
      if (player) stopInterviewerAudio(player);
      audioEl.muted = isAudioMutedRef.current;
    });
    client.on("speaking", () => {
      if (avatarGeneration === avatarGenerationRef.current && simliClientRef.current === client) setAvatarActivity("talking");
    });
    client.on("silent", () => {
      if (avatarGeneration === avatarGenerationRef.current && simliClientRef.current === client) setAvatarActivity("idle");
    });
    client.on("error", (detail: string) => {
      if (avatarGeneration !== avatarGenerationRef.current || simliClientRef.current !== client) return;
      console.warn("Simli avatar error, continuing audio-only", detail);
      avatarGenerationRef.current += 1;
      // No reconnect path for Simli (mock-interview-simli-avatar.txt §6/§9) —
      // treat it as gone for the rest of this session. Fall back to playDelta
      // and make sure Simli's own output can't still be heard. Accepted gap:
      // audio already sent to Simli but not yet played is lost, so a sentence
      // in flight at the moment of the error is cut off; playDelta resumes
      // with the next delta.
      simliAudioLiveRef.current = false;
      audioEl.muted = true;
      audioEl.removeEventListener("volumechange", volumeListener);
      if (simliVolumeListenerRef.current?.listener === volumeListener) simliVolumeListenerRef.current = null;
      // Close Simli's LiveKit connection too -- dropping the ref alone leaves
      // it open until the page unmounts.
      client.stop().catch(() => {});
      simliClientRef.current = null;
      setAvatarConnection("fallback");
    });

    try {
      await client.start();
    } catch (err) {
      if (avatarGeneration !== avatarGenerationRef.current || simliClientRef.current !== client) {
        client.stop().catch(() => {});
        return;
      }
      console.warn("Simli avatar failed to connect, continuing audio-only", err);
      avatarGenerationRef.current += 1;
      // Same silent fallback as the "error" path: playDelta stays the audible
      // source, Simli's element stays muted, the half-open client is closed,
      // and the "Connecting avatar…" overlay is cleared (it otherwise stayed
      // up for the rest of the session).
      simliAudioLiveRef.current = false;
      audioEl.muted = true;
      audioEl.removeEventListener("volumechange", volumeListener);
      if (simliVolumeListenerRef.current?.listener === volumeListener) simliVolumeListenerRef.current = null;
      client.stop().catch(() => {});
      simliClientRef.current = null;
      setAvatarConnection("fallback");
    }
  }, []);

  // Consume the avatar session handed off from the "starting" page, once.
  // Separately guards joinAvatar() itself (not just the consume-from-context
  // step above) — without this, StrictMode's double-invoke can construct a
  // second SimliClient while the first is still mid-connect, and the
  // synthetic cleanup's disconnectAvatar() calling .stop() on a client still
  // inside room.connect() surfaces as an unhandled "Client initiated
  // disconnect" ConnectionError from inside livekit-client (which Simli's
  // transport uses internally) — not something our own try/catch around
  // client.start() is positioned to catch, since it rejects LiveKit's own
  // internal connect-future, not the promise we're awaiting.
  const avatarJoinStartedRef = useRef(false);
  // Cached in a ref (not just re-read from context) so a React StrictMode
  // double-mount doesn't lose it — same pattern as initialWsUrlRef below.
  const consumedAvatarRef = useRef<{ sessionId: string | null; done: boolean; avatar: SimliAvatarSession | null }>({ sessionId: null, done: false, avatar: null });
  useEffect(() => {
    if (!sessionId) return;
    if (consumedAvatarRef.current.sessionId !== sessionId) {
      disconnectAvatar();
      avatarJoinStartedRef.current = false;
      consumedAvatarRef.current = { sessionId, done: false, avatar: null };
    }
    if (!consumedAvatarRef.current.done) {
      consumedAvatarRef.current = { sessionId, done: true, avatar: consumePendingAvatarSession(sessionId) };
    }
    const avatar = consumedAvatarRef.current.avatar;
    const startClassicAvatar = () => {
      if (avatar) {
        if (!avatarJoinStartedRef.current) {
          avatarJoinStartedRef.current = true;
          joinAvatar(avatar);
        }
      } else {
        setAvatarConnection("fallback");
      }
    };
    // Normal students (no own-avatar decision in this tab): startClassicAvatar
    // runs right now, no extra request -- the previous flow. A tester who
    // picked the own avatar is re-confirmed by the server first; not a tester
    // or any error -> classic. (Branch unit-tested in ownAvatarLib.test.ts.)
    return decideAvatarStart(startClassicAvatar, () => {
      setAvatarConnection("fallback"); // Simli is not started for this session
      setOwnAvatarOn(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, consumePendingAvatarSession, disconnectAvatar, joinAvatar]);

  // Own avatar: build it in its tile, link it to the interviewer voice, and
  // tear it down on leave (destroy() puts the voice back on its direct route).
  useEffect(() => {
    if (!ownAvatarOn) return;
    const container = ownAvatarContainerRef.current;
    if (!container) return;
    let alive = true;
    mountOwnAvatar(container, interviewer.name).then((api) => {
      if (!alive) return;
      ownAvatarRef.current = api;
      api?.setPaused(ownAvatarHiddenRef.current);
      attachOwnAvatarRef.current();
    });
    return () => {
      alive = false;
      ownAvatarRef.current = null;
      ownAvatarAttachedRef.current = false;
      unmountOwnAvatar(container); // destroy(): voice back on its direct route
      const player = interviewerAudioPlayerRef.current;
      if (player) { player.avatarTap = undefined; player.onSpeech = undefined; }
    };
  }, [ownAvatarOn, interviewer.name]);

  // Interview finished (any completion path): the room is replaced by the
  // completed screen while this page stays mounted, so remove the own avatar --
  // but only once the closing words (incl. the avatar's short delay) have been
  // heard; re-routing earlier would cut them off. Gives up waiting after 30 s.
  useEffect(() => {
    if (phase !== "completed" || !ownAvatarOn) return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const player = interviewerAudioPlayerRef.current;
      const tail = ownAvatarAudioDelaySec(ownAvatarRef.current, ownAvatarAttachedRef.current);
      if (!player || interviewerAudioIdle(player, tail) || Date.now() - startedAt > 30000) {
        window.clearInterval(timer);
        setOwnAvatarOn(false);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [phase, ownAvatarOn]);

  // Disconnect on unmount (leaving the page) — interview_complete disconnects
  // it explicitly from handleWsMessage.
  useEffect(() => () => disconnectAvatar(), [disconnectAvatar]);

  useEffect(() => { isAudioMutedRef.current = isAudioMuted; }, [isAudioMuted]);

  // Toggling mute adjusts the persistent player's gain directly — no need to
  // tear down or re-decode anything already scheduled.
  useEffect(() => {
    if (interviewerAudioPlayerRef.current) {
      interviewerAudioPlayerRef.current.gainNode.gain.value = isAudioMuted ? 0 : 1;
    }
  }, [isAudioMuted]);

  // Mirror the same toggle onto Simli's own audio element once it's the
  // active audible source — avatarConnection === "live" is set at the exact
  // same moment simliAudioLiveRef flips (the "start" event in joinAvatar).
  // While not live, leave the element's muted state alone — joinAvatar/error
  // already manage it directly for that case.
  useEffect(() => {
    if (avatarConnection === "live" && simliAudioElRef.current) {
      // Update the ref first: the element's volumechange listener (joinAvatar)
      // re-applies isAudioMutedRef, and must never see the previous value.
      isAudioMutedRef.current = isAudioMuted;
      simliAudioElRef.current.muted = isAudioMuted;
    }
  }, [isAudioMuted, avatarConnection]);

  useEffect(() => {
    const storedType = sessionStorage.getItem("live_session_type");
    if (storedType) setSessionType(storedType);
  }, []);

  // Tear down the audio player on unmount.
  useEffect(() => () => stopInterviewerPlayback(), [stopInterviewerPlayback]);

  // ─── Camera self-view + fullscreen ─────────────────────────────────────────
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [cameraRetryKey, setCameraRetryKey] = useState(0);
  const [cameraMissing, setCameraMissing] = useState(false);
  // Same as micUseDefaultRef, for the camera.
  const cameraUseDefaultRef = useRef(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Proctoring video recording — captured throughout the session, submitted on completion
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  // The recorder records this feed, so a camera retry keeps the same recording.
  const proctoringFeedRef = useRef<ProctoringFeed | null>(null);
  // One entry per recorder. Normally there is one; a browser that cannot record
  // a canvas starts a new recording after a camera retry, and two recordings
  // joined byte by byte do not decode as one file.
  const videoSegmentsRef = useRef<Array<{ mimeType: string; chunks: Blob[] }>>([]);
  const videoSubmitStartedRef = useRef(false);

  // Turn the webcam on automatically when the live interview opens, and start proctoring recording
  useEffect(() => {
    let cancelled = false;
    let localStream: MediaStream | null = null;
    const cameraId = cameraUseDefaultRef.current ? undefined : selectedDevices.cameraId;
    navigator.mediaDevices
      .getUserMedia({
        video: cameraId ? { deviceId: { exact: cameraId } } : true,
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStream = stream;
        const videoTrack = stream.getVideoTracks?.()[0];
        const actualSettings = videoTrack?.getSettings?.();
        if (cameraId && actualSettings?.deviceId && actualSettings.deviceId !== cameraId) {
          stream.getTracks().forEach((track) => track.stop());
          setCameraError(true);
          return;
        }
        videoTrack?.addEventListener?.("ended", () => {
          if (!cancelled) setCameraError(true);
        }, { once: true });
        setCameraStream(stream);
        setCameraError(false);
        setCameraMissing(false);

        // Start proctoring recorder — prefer MP4 so the evaluator can decode it reliably
        const mimeType = MediaRecorder.isTypeSupported("video/mp4")
          ? "video/mp4"
          : MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
          ? "video/webm;codecs=vp9"
          : "video/webm";
        // A camera retry feeds the running recorder instead of starting a new
        // recording, so the footage from before the camera dropped is kept.
        let feed: ProctoringFeed | null = null;
        try {
          feed = proctoringFeedRef.current ?? (proctoringFeedRef.current = createProctoringFeed(stream));
        } catch {
          // No feed: record the camera directly, as before.
        }
        feed?.setSource(stream);
        if (feed && videoRecorderRef.current && videoRecorderRef.current.state !== "inactive") return;
        const startRecorder = (source: MediaStream) => {
          const recorder = new MediaRecorder(source, { mimeType });
          // Earlier segments are kept: after a camera retry the footage recorded
          // before the camera dropped can still be submitted on completion.
          const segment = { mimeType: recorder.mimeType || mimeType, chunks: [] as Blob[] };
          videoSegmentsRef.current.push(segment);
          recorder.ondataavailable = (e) => {
            if (e.data.size > 0) segment.chunks.push(e.data);
          };
          recorder.onstop = () => {
            // Actual submission is triggered by the completion effect; nothing to do here
          };
          recorder.start(5000); // flush a chunk every 5 s so partial data survives tab crashes
          videoRecorderRef.current = recorder;
        };
        try {
          startRecorder(feed?.stream ?? stream);
        } catch {
          // Recording failed to start — non-fatal; the interview continues without proctoring.
          // A browser that will not record the feed may still record the camera itself.
          if (!feed) return;
          feed.stop();
          proctoringFeedRef.current = null;
          try { startRecorder(stream); } catch { /* non-fatal */ }
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const missingSelected = !!cameraId && isMissingDeviceError(err);
        if (missingSelected) cameraUseDefaultRef.current = true;
        setCameraMissing(missingSelected);
        setCameraError(true);
      });
    return () => {
      cancelled = true;
      if (proctoringFeedRef.current) {
        // Keep recording until the camera is back (the canvas feed paints black
        // meanwhile; the insertable-streams feed sends no frames, so the last
        // picture holds); the unmount effect below stops the recorder and the feed.
        proctoringFeedRef.current.setSource(null);
      } else if (videoRecorderRef.current) {
        // Null out the onstop handler so cleanup stop doesn't race with completion submission
        videoRecorderRef.current.onstop = null;
        if (videoRecorderRef.current.state !== "inactive") {
          videoRecorderRef.current.stop();
        }
        videoRecorderRef.current = null;
      }
      localStream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraRetryKey, selectedDevices.cameraId]);

  // Leaving the room: stop the proctoring recorder and its feed.
  useEffect(() => () => {
    const recorder = videoRecorderRef.current;
    if (recorder) {
      recorder.onstop = null;
      if (recorder.state !== "inactive") recorder.stop();
      videoRecorderRef.current = null;
    }
    proctoringFeedRef.current?.stop();
    proctoringFeedRef.current = null;
  }, []);

  // Attach the stream to the <video> element once both are available
  useEffect(() => {
    if (videoRef.current && cameraStream) {
      videoRef.current.srcObject = cameraStream;
    }
  }, [cameraStream]);

  // Hides only the self-view. The same stream feeds the proctoring recorder,
  // so its tracks are never disabled here (that would record black frames).
  const toggleVideo = useCallback(() => setIsVideoMuted((hidden) => !hidden), []);

  // Track fullscreen and guide recovery if the user exits mid-interview
  useEffect(() => {
    const sync = () => {
      const inFullscreen = !!document.fullscreenElement;
      setIsFullscreen(inFullscreen);
      if (!inFullscreen && phaseRef.current !== "completed") {
        if (fullscreenWarningTimerRef.current) clearTimeout(fullscreenWarningTimerRef.current);
        setShowFullscreenWarning(true);
        fullscreenWarningTimerRef.current = setTimeout(() => setShowFullscreenWarning(false), 3000);
      }
    };
    document.addEventListener("fullscreenchange", sync);
    sync();
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);

  // When the interview finishes: stop the proctoring recorder, submit the video, release camera
  useEffect(() => {
    if (phase !== "completed") return;

    const recorder = videoRecorderRef.current;
    const submit = () => {
      // There is normally one recording, covering the whole session including
      // any camera retry. Without the feed, each camera opened is a separate
      // recording that cannot be joined into one file, so every recording is
      // sent, oldest first, one upload after the other (numbered parts), and
      // no footage from either side of a retry is dropped.
      const segments = videoSegmentsRef.current.filter((s) => s.chunks.length > 0);
      void (async () => {
        for (const [i, segment] of segments.entries()) {
          const mt = (segment.mimeType || "video/mp4").split(";")[0];
          const blob = new Blob(segment.chunks, { type: mt });
          const part = segments.length > 1 ? i + 1 : undefined;
          await evaluateLiveSessionVideo(sessionId, blob, part).catch(() => {}); // fire-and-forget
        }
      })();
    };

    if (videoSubmitStartedRef.current) {
      // Already submitting (this effect ran again while a stop was pending).
    } else if (recorder && recorder.state !== "inactive") {
      videoSubmitStartedRef.current = true;
      recorder.onstop = submit;
      recorder.stop();
    } else {
      videoSubmitStartedRef.current = true;
      // Recorder already stopped (e.g. stream was cut mid-session), or a camera
      // retry failed and left no recorder, but earlier chunks are buffered.
      // A recorder stopped just now still delivers its last chunk in a later
      // task, so wait briefly for it.
      window.setTimeout(submit, 250);
    }
    videoRecorderRef.current = null;
    proctoringFeedRef.current?.stop();
    proctoringFeedRef.current = null;

    cameraStream?.getTracks().forEach((t) => t.stop());
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, [phase, cameraStream, sessionId]);

  // Leave fullscreen if the user navigates away mid-interview
  useEffect(() => {
    return () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  const [showFullscreenWarning, setShowFullscreenWarning] = useState(false);
  const fullscreenWarningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ─── Coding round state ────────────────────────────────────────────────────
  const [codingRound, setCodingRound] = useState<CodingRoundState | null>(null);
  const [showCodingTransition, setShowCodingTransition] = useState(false);
  // Separate from `phase`: the technical+coding AI leg stays connected during
  // the coding round, and its voice events still move `phase`; the editor
  // must stay on screen regardless.
  const [codingActive, setCodingActive] = useState(false);
  const codingActiveRef = useRef(false);
  // Own avatar (testers only): its tile is hidden during the coding round -> pause drawing.
  const ownAvatarHidden = codingActive && !!codingRound;
  useEffect(() => {
    ownAvatarHiddenRef.current = ownAvatarHidden;
    ownAvatarRef.current?.setPaused(ownAvatarHidden);
  }, [ownAvatarHidden]);
  const [codeGrade, setCodeGrade] = useState<CodeGraded | null>(null);
  const [followupGrades, setFollowupGrades] = useState<FollowupGraded[]>([]);
  const [codingPending, setCodingPending] = useState(false);
  const [hybridScore, setHybridScore] = useState<HybridScoreSummary | null>(null);
  const finishRequestedRef = useRef(false);   // "Finish interview" sent end_interview
  const codingErrorRef = useRef<string | null>(null); // banner text of the last coding error frame

  const [showEndModal, setShowEndModal] = useState(false);
  const lastEventIdRef = useRef<number>(0);                // event dedup baseline

  const [scoreToast, setScoreToast] = useState<ScoreToast | null>(null);
  const scoreToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showInactivityBanner, setShowInactivityBanner] = useState(false);
  const inactivityRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastMicActiveRef = useRef<number>(Date.now());

  // ─── Microphone → raw PCM16 @ 24 kHz → WebSocket audio_chunk ────────────
  // The live realtime backend expects PCM16 mono at 24 kHz exactly — it does
  // not validate the sample rate, so sending 16 kHz (or any other rate) is
  // silently accepted and misheard. MediaRecorder produces WebM/Opus, which
  // this pipeline can't emit; ScriptProcessorNode gives raw Int16 PCM instead.
  //
  // Streams continuously throughout the spoken interview — not gated to a
  // "listening" phase. The AI owns VAD, so spoken phases need a continuous
  // stream; the capture graph is stopped only at the coding handoff or end.
  const audioContextRef = useRef<AudioContext | null>(null);
  const micCaptureStreamRef = useRef<MediaStream | null>(null);
  const micProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const micLevelFrameRef = useRef<number | null>(null);
  const audioSeqRef = useRef(0);

  const stopCandidateAudioCapture = useCallback(() => {
    const processor = micProcessorRef.current;
    micProcessorRef.current = null;
    if (processor) {
      processor.onaudioprocess = null;
      processor.disconnect();
    }

    const stream = micCaptureStreamRef.current;
    micCaptureStreamRef.current = null;
    stream?.getTracks().forEach((track) => track.stop());

    if (micLevelFrameRef.current !== null) {
      cancelAnimationFrame(micLevelFrameRef.current);
      micLevelFrameRef.current = null;
    }

    const context = audioContextRef.current;
    audioContextRef.current = null;
    context?.close().catch(() => {});
  }, []);

  const stopCandidateAudioForCoding = useCallback(() => {
    // Guard first: a browser callback already queued for this tick must not
    // leak one final audio_chunk while the capture graph is being torn down.
    codingActiveRef.current = true;
    stopCandidateAudioCapture();
    setMicError(null);
    setMicLevel(0);
  }, [stopCandidateAudioCapture]);

  useEffect(() => {
    // Deliberately NOT keyed on `phase` — phase changes constantly through a
    // normal interview (ai-talking/listening/processing cycling every turn),
    // and re-running this effect tears down + rebuilds the whole getUserMedia
    // + AudioContext pipeline every time. That was the actual bug behind
    // "Too many events. Slow down." (restart bursts tripped the server's
    // 60 frames/s cap), missing live transcripts (audio to STT kept getting
    // cut mid-stream), and the AI moving on without waiting (its own VAD saw
    // discontinuous audio, not silence-that-means-still-thinking). The
    // pipeline is built once on connect and torn down at coding handoff or
    // disconnect; the refs below prevent stale callbacks from sending later.
    if (!wsConnected || codingActiveRef.current) {
      setMicLevel(0);
      return;
    }

    let localStream: MediaStream | null = null;
    let processor: ScriptProcessorNode | null = null;
    const captureGeneration = activeConnectionRef.current?.generation ?? null;
    setMicError(null);
    audioSeqRef.current = 0;
    const microphoneId = micUseDefaultRef.current ? undefined : selectedDevices.microphoneId;

    navigator.mediaDevices
      .getUserMedia({
        audio: microphoneId
          ? { ...INTERVIEW_AUDIO_CONSTRAINTS, deviceId: { exact: microphoneId } }
          : INTERVIEW_AUDIO_CONSTRAINTS,
        video: false,
      })
      .then((stream) => {
        const active = activeConnectionRef.current;
        // The handoff can arrive while browser permission is still pending.
        // Dispose that late stream instead of attaching it to a replacement
        // socket or rebuilding capture during coding.
        if (codingActiveRef.current || captureGeneration === null || active?.generation !== captureGeneration) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        localStream = stream;
        micCaptureStreamRef.current = stream;
        const audioTrack = stream.getAudioTracks?.()[0];
        const actualSettings = audioTrack?.getSettings?.();
        if (microphoneId && actualSettings?.deviceId && actualSettings.deviceId !== microphoneId) {
          stream.getTracks().forEach((track) => track.stop());
          micCaptureStreamRef.current = null;
          setMicError("The browser could not open the selected microphone. Return to the room check to select another microphone.");
          return;
        }
        audioTrack?.addEventListener?.("ended", () => {
          const current = activeConnectionRef.current;
          if (!codingActiveRef.current && current?.generation === captureGeneration) {
            setMicLevel(0);
            setMicError("The selected microphone disconnected. Reconnect it or return to the room check to select another microphone.");
          }
        }, { once: true });

        const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextCtor) return;

        // Do NOT pass { sampleRate: 16000 } — browsers silently ignore it and stay at
        // hardware rate (48 kHz on most devices). Capture at native rate and downsample.
        const ctx = new AudioContextCtor();
        audioContextRef.current = ctx;
        ctx.resume().catch(() => {});

        const NATIVE_RATE = ctx.sampleRate;   // actual rate: 48000, 44100, etc.
        const TARGET_RATE = 24000;
        const RATIO = NATIVE_RATE / TARGET_RATE; // 2.0 for 48 kHz, 1.8375 for 44.1 kHz

        console.warn('[STT DEBUG] AudioContext sampleRate:', NATIVE_RATE, '| ratio:', RATIO.toFixed(4), '| target:', TARGET_RATE);

        const source = ctx.createMediaStreamSource(stream);

        // Native buffer sized so each chunk yields ~100 ms at 24 kHz after downsampling
        // (2400 samples) — the documented sweet spot: ~10 frames/s, well under the
        // server's 60 frames/s cap. ScriptProcessorNode requires a power-of-2 buffer size.
        const nativeBufSize = Math.pow(2, Math.round(Math.log2(RATIO * 2400))) as 256 | 512 | 1024 | 2048 | 4096 | 8192 | 16384;
        processor = ctx.createScriptProcessor(nativeBufSize, 1, 1);
        micProcessorRef.current = processor;
        processor.onaudioprocess = (event) => {
          if (codingActiveRef.current) return;
          const active = activeConnectionRef.current;
          if (captureGeneration === null || active?.generation !== captureGeneration || active.socket !== wsRef.current) return;
          const float32 = event.inputBuffer.getChannelData(0);

          // Linear-interpolation downsample: native rate → 24 kHz.
          // Handles integer ratios (48k→24k = 2×) and fractional ones (44.1k→24k = 1.8375×).
          const outLen = Math.floor(float32.length / RATIO);
          const resampled = new Float32Array(outLen);
          for (let i = 0; i < outLen; i++) {
            const pos = i * RATIO;
            const lo  = Math.floor(pos);
            const hi  = Math.min(lo + 1, float32.length - 1);
            resampled[i] = float32[lo] + (float32[hi] - float32[lo]) * (pos - lo);
          }

          // Mute only while interviewer audio is genuinely playing through this
          // page's own player: the context must be running (a suspended one
          // never advances currentTime, which would mute the mic forever) and
          // audio must still be scheduled ahead. Deliberately NOT keyed on
          // `phase` or avatar_state: the avatar stays "talking" until the AI
          // hears the candidate, so muting on it deadlocks — the AI hears
          // silence, times the answer out and moves to the next question.
          const player = interviewerAudioPlayerRef.current;
          // The own avatar (testers only) plays the voice slightly later; keep
          // the mic gated until that delayed tail has finished too.
          const audibleTail = ownAvatarAudioDelaySec(ownAvatarRef.current, ownAvatarAttachedRef.current);
          const interviewerAudible =
            !!player &&
            player.context.state === "running" &&
            player.playAt + audibleTail > player.context.currentTime;
          // A muted mic is sent as silence too, never dropped: the server's VAD
          // expects a continuous stream.
          // There is deliberately no fixed RMS noise gate any more (the base's
          // MIC_GATE_* constants were removed in #657): it zeroed quiet speech.
          // Room noise is left to the browser's noiseSuppression (see
          // INTERVIEW_AUDIO_CONSTRAINTS) and the server's VAD.
          const suppressInput = isMicMutedRef.current || interviewerAudible;
          setMicInputStatus(isMicMutedRef.current ? "muted" : interviewerAudible ? "playback-suppressed" : "capturing");

          // This meter represents the samples that are actually uploaded. A
          // muted/playback-suppressed frame therefore reads zero, while quiet
          // speech remains visible and is preserved for backend VAD/STT.
          let sumSquares = 0;
          for (let i = 0; i < resampled.length; i++) sumSquares += resampled[i] * resampled[i];
          const rawRms = resampled.length ? Math.sqrt(sumSquares / resampled.length) : 0;
          const transmittedRms = suppressInput ? 0 : rawRms;
          ownAvatarRef.current?.studentSpeaking(micRmsToLevel(transmittedRms)); // own avatar: listening nods
          setMicLevel(Math.min(100, Math.round(Math.sqrt(transmittedRms) * 140)));

          // Float32 → signed Int16 PCM (little-endian, as expected by backend)
          const int16 = new Int16Array(resampled.length);
          if (!suppressInput) {
            for (let i = 0; i < resampled.length; i++) {
              int16[i] = Math.max(-32768, Math.min(32767, Math.round(resampled[i] * 32767)));
            }
          }

          // Uint8Array view of the Int16 buffer → base64 (loop avoids spread stack overflow on large buffers)
          const bytes = new Uint8Array(int16.buffer);
          let binary = "";
          for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);

          if (wsRef.current?.readyState === WebSocket.OPEN && phaseRef.current !== "completed") {
            const seq = audioSeqRef.current++;
            // Log first chunk and every 10th to confirm audio is flowing without console spam
            if (seq === 0 || seq % 10 === 0) {
              console.warn(`[STT DEBUG] audio_chunk seq=${seq} | samples=${resampled.length} | bytes=${bytes.byteLength} | nativeRate=${NATIVE_RATE}`);
            }
            // Field is "data" only — the documented protocol has no sequence field.
            wsRef.current.send(JSON.stringify({ type: "audio_chunk", data: btoa(binary) }));
          }
        };

        source.connect(processor);
        // Keep the ScriptProcessor connected so onaudioprocess continues to
        // fire, but never route the microphone signal to the speakers. Routing
        // it directly to ctx.destination creates a second, local mic voice.
        const silentMonitor = ctx.createGain();
        silentMonitor.gain.value = 0;
        processor.connect(silentMonitor);
        silentMonitor.connect(ctx.destination);
      })
      .catch((err: unknown) => {
        const active = activeConnectionRef.current;
        if (!codingActiveRef.current && captureGeneration !== null && active?.generation === captureGeneration) {
          if (microphoneId && isMissingDeviceError(err)) {
            micUseDefaultRef.current = true;
            setMicError("The selected microphone is not available. Retry mic to use your browser's default microphone, or return to the room check to select another microphone.");
          } else {
            setMicError("Microphone access is unavailable. Allow microphone permission in your browser, then retry.");
          }
        }
      });

    return () => {
      if (processor) { processor.disconnect(); processor.onaudioprocess = null; }
      localStream?.getTracks().forEach((t) => t.stop());
      if (micProcessorRef.current === processor) micProcessorRef.current = null;
      if (micCaptureStreamRef.current === localStream) micCaptureStreamRef.current = null;
      if (micLevelFrameRef.current) cancelAnimationFrame(micLevelFrameRef.current);
      audioContextRef.current?.close().catch(() => {});
      audioContextRef.current = null;
      setMicLevel(0);
    };
  }, [wsConnected, micRetryKey, selectedDevices.microphoneId]);

  const wsSend = useCallback((msg: WsClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }, []);

  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (wsConnected && phase !== "completed") {
      heartbeatRef.current = setInterval(() => {
        wsSend({ type: "ping" });
      }, 30_000);
    } else {
      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    }
    return () => { if (heartbeatRef.current) clearInterval(heartbeatRef.current); };
  }, [wsConnected, phase, wsSend]);

  // handleWsMessage is a useCallback with a stable, mostly-empty dependency
  // list (see below) — it must not read frequently-changing state directly,
  // since openWebSocket depends on it and the connect effect depends on
  // openWebSocket, so a changing identity would reopen the socket on every
  // message. Read current values through refs instead.
  const questionNumberRef = useRef(1);
  useEffect(() => { questionNumberRef.current = questionNumber; }, [questionNumber]);
  // Count of question_next frames received; after a resume it is re-seeded to
  // the question the candidate is currently on.
  const questionsAnnouncedRef = useRef(0);

  // The server tells us when the interviewer finishes (turn_complete), but that
  // can be late or missing, which left the UI on "Interviewer speaking" long
  // after the voice stopped and hid the live-transcript panel. So also switch
  // to "listening" once the interviewer's audio has actually finished playing.
  // The clock restarts on session_ready / each audio delta / each new question
  // so a gap before the next question's audio is not mistaken for the end.
  const lastInterviewerActivityRef = useRef(0);
  useEffect(() => {
    if (phase !== "ai-talking") return;
    const timer = setInterval(() => {
      const player = interviewerAudioPlayerRef.current;
      if (!player) return; // avatar audio: not observable here, rely on server events
      const stillPlaying = player.context.state === "running" && player.playAt > player.context.currentTime;
      const quietFor = Date.now() - lastInterviewerActivityRef.current;
      if (!stillPlaying && quietFor > 1500) {
        setPhase((p) => (p === "ai-talking" ? "listening" : p));
      }
    }, 300);
    return () => clearInterval(timer);
  }, [phase]);

  // Track last mic activity so the inactivity banner uses real silence,
  // not transcript updates (STT latency can exceed 30s so transcript is
  // a lagged and unreliable proxy for whether the user is speaking).
  useEffect(() => {
    if (micLevel > 8) lastMicActiveRef.current = Date.now();
  }, [micLevel]);

  useEffect(() => {
    if (phase !== "listening") {
      setShowInactivityBanner(false);
      if (inactivityRef.current) clearTimeout(inactivityRef.current);
      return;
    }

    setShowInactivityBanner(false);
    lastMicActiveRef.current = Date.now();

    const SILENCE_THRESHOLD_MS = 30_000;

    const schedule = () => {
      const silentFor = Date.now() - lastMicActiveRef.current;
      const remaining = SILENCE_THRESHOLD_MS - silentFor;
      if (remaining <= 0) {
        setShowInactivityBanner(true);
      } else {
        inactivityRef.current = setTimeout(schedule, remaining);
      }
    };

    inactivityRef.current = setTimeout(schedule, SILENCE_THRESHOLD_MS);

    return () => { if (inactivityRef.current) clearTimeout(inactivityRef.current); };
  }, [phase]);

  const showScoreToast = useCallback((questionNum: number, score: number) => {
    if (scoreToastTimerRef.current) clearTimeout(scoreToastTimerRef.current);
    setScoreToast({ questionNumber: questionNum, score });
    scoreToastTimerRef.current = setTimeout(() => setScoreToast(null), 4000);
  }, []);

  // Tracks whether session_ready was ever received — used to distinguish
  // an initial-connection failure (ticket expired) from a mid-session drop.
  const sessionReadyRef = useRef(false);

  // Stable router ref so the onclose callback never captures a stale router.
  const routerRef = useRef(router);
  useEffect(() => { routerRef.current = router; }, [router]);

  // Survives React StrictMode double-mount: stores the authenticated WS URL so
  // the second mount uses the ticket even after sessionStorage was cleared.
  const initialWsUrlRef = useRef<{ sessionId: string; url: string } | null>(null);

  const clearSessionTimers = useCallback(() => {
    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    heartbeatRef.current = null;
    if (partialStaleTimerRef.current) clearTimeout(partialStaleTimerRef.current);
    partialStaleTimerRef.current = null;
    partialItemIdRef.current = null;
    if (answerCaptureTimerRef.current) clearTimeout(answerCaptureTimerRef.current);
    answerCaptureTimerRef.current = null;
    if (scoreToastTimerRef.current) clearTimeout(scoreToastTimerRef.current);
    scoreToastTimerRef.current = null;
    if (inactivityRef.current) clearTimeout(inactivityRef.current);
    inactivityRef.current = null;
    if (fullscreenWarningTimerRef.current) clearTimeout(fullscreenWarningTimerRef.current);
    fullscreenWarningTimerRef.current = null;
  }, []);

  const stopSessionMedia = useCallback(() => {
    stopCandidateAudioCapture();
    stopInterviewerPlayback();
    disconnectAvatar();
    clearSessionTimers();
  }, [clearSessionTimers, disconnectAvatar, stopCandidateAudioCapture, stopInterviewerPlayback]);

  const closeActiveSocket = useCallback((socket?: WebSocket) => {
    const active = activeConnectionRef.current;
    const target = socket ?? active?.socket ?? wsRef.current;
    if (!target) return;

    // Invalidate before close: browser callbacks already queued for this tick
    // must not mutate the new/current session.
    connectionGenerationRef.current += 1;
    target.onopen = null;
    target.onmessage = null;
    target.onclose = null;
    target.onerror = null;
    if (active?.socket === target) activeConnectionRef.current = null;
    if (wsRef.current === target) wsRef.current = null;
    if (target.readyState === 0 || target.readyState === WebSocket.OPEN) {
      target.close();
    }
  }, []);

  // A grade answers the coding error before it: drop that banner, but not a later, unrelated error.
  const clearCodingError = useCallback(() => {
    const text = codingErrorRef.current;
    codingErrorRef.current = null;
    if (text !== null) setServerError((current) => (current === text ? null : current));
  }, []);

  const handleWsMessage = useCallback((msg: WsServerMessage) => {
    switch (msg.type) {
      case "coding_round_start":
        if (!msg.problem?.slug) return;
        stopCandidateAudioForCoding();
        setServerError(null);
        setCodingRound({
          problem: msg.problem,
          instructions: msg.instructions,
          timeLimitS: typeof msg.time_limit_s === "number" && msg.time_limit_s > 0
            ? msg.time_limit_s : DEFAULT_CODING_ROUND_TIME_LIMIT_S,
        });
        setCodeGrade(null);
        setFollowupGrades([]);
        setCodingPending(false);
        setShowCodingTransition(true);
        return;
      case "coding_problem": {
        // Same guard as coding_round_start; the problem's fields are picked so
        // the frame's own `type` never ends up in LiveCodingProblem.
        if (!msg.slug) return;
        stopCandidateAudioForCoding();
        setServerError(null);
        const { slug, title, difficulty, statement, examples, constraints, starter_code } = msg;
        setCodingRound({
          problem: {
            slug, title, difficulty, statement,
            examples: Array.isArray(examples) ? examples : [],
            constraints: Array.isArray(constraints) ? constraints : typeof constraints === "string" ? [constraints] : [],
            starter_code: starter_code ?? {},
          },
          timeLimitS: DEFAULT_CODING_ROUND_TIME_LIMIT_S,
        });
        setCodeGrade(null);
        setFollowupGrades([]);
        setCodingPending(false);
        setShowCodingTransition(true);
        return;
      }
      case "coding_started":
        stopCandidateAudioForCoding();
        setCodingActive(true);
        return;
      case "code_graded":
        setCodeGrade(msg);
        setCodingPending(false);
        clearCodingError();
        return;
      case "followup_graded":
        setFollowupGrades((prev) => [...prev.filter((f) => f.attempt_number !== msg.attempt_number), msg]);
        setCodingPending(false);
        clearCodingError();
        return;
      case "session_ready":
        sessionReadyRef.current = true;
        setServerError(null);
        setWsConnected(true);
        setVisibleQuestionText("");
        questionTextStreamStartedRef.current = false;
        lastInterviewerActivityRef.current = Date.now();
        setPhase("ai-talking");
        break;
      case "interviewer_audio_delta": {
        lastInterviewerActivityRef.current = Date.now();
        setPhase("ai-talking");
        // The server always sends these whether or not the avatar is up, so
        // it can switch instantly if the avatar drops. Once Simli's own
        // rendered audio is live, it IS this same voice — playing both would
        // double it, slightly out of step (same "one audio rule" as the old
        // HeyGen/LiveAvatar integration, just with Simli in its place).
        if (!simliAudioLiveRef.current) {
          if (!interviewerAudioPlayerRef.current) {
            interviewerAudioPlayerRef.current = createInterviewerAudioPlayer();
            if (interviewerAudioPlayerRef.current) {
              interviewerAudioPlayerRef.current.gainNode.gain.value = isAudioMutedRef.current ? 0 : 1;
            }
          }
          const player = interviewerAudioPlayerRef.current;
          attachOwnAvatarRef.current(); // before scheduling: only re-routes while nothing is queued
          if (player) scheduleInterviewerAudioDelta(player, msg.audio_base64);
        }

        // Simli has no server-side audio bridge (mock-interview-simli-avatar.txt
        // §2/§5) — forward the same delta into it regardless, so it can
        // render the lip-synced audio+video it needs to produce once live.
        if (simliClientRef.current) {
          const pcm24k = decodeBase64(msg.audio_base64);
          const samples = new Int16Array(pcm24k.buffer, pcm24k.byteOffset, pcm24k.byteLength >> 1);
          const pcm16k = resamplePcm16(samples, INTERVIEWER_AUDIO_SAMPLE_RATE, simliTargetRateRef.current);
          simliClientRef.current.sendAudioData(new Uint8Array(pcm16k.buffer));
        }
        break;
      }
      case "interviewer_transcript_delta":
        setServerError(null);
        // The first delta for a question REPLACES whatever question_next
        // eagerly pre-filled (its full text was only a fallback for sessions
        // without delta streaming) — appending onto it here would show
        // "old text" + "new fragment" concatenated together.
        // Subsequent deltas for the same question append normally.
        if (!questionTextStreamStartedRef.current) {
          questionTextStreamStartedRef.current = true;
          setVisibleQuestionText(msg.text);
        } else {
          setVisibleQuestionText((prev) => prev + msg.text);
        }
        break;
      case "interviewer_transcript_final":
        setServerError(null);
        setVisibleQuestionText(msg.text);
        setCurrentQuestion((q) => (q ? { ...q, text: msg.text } : { number: questionNumberRef.current, text: msg.text }));
        ownAvatarRef.current?.setCaption(msg.text); // a question lifts the own avatar's eyebrows
        break;
      case "interviewer_generation_complete":
      case "turn_complete":
        setPhase("listening");
        break;
      case "interviewer_interrupted": {
        const player = interviewerAudioPlayerRef.current;
        if (player) stopInterviewerAudio(player);
        // Once Simli is live its own rendered audio is what the candidate
        // hears (the local queue is empty -- flushed at "start"), so the
        // interruption has to cut Simli's buffered speech too.
        if (simliAudioLiveRef.current) simliClientRef.current?.ClearBuffer();
        ownAvatarRef.current?.interrupt();
        break;
      }
      case "question_next": {
        const text = msg.question_text ?? msg.text ?? msg.question?.question_text ?? "";
        setServerError(null);
        // The backend announces every question, including the first, via
        // question_next — so the Nth frame is question N. Incrementing from the
        // initial value of 1 would show the opening question as "2".
        const announced = ++questionsAnnouncedRef.current;
        setQuestionNumber(announced);
        setCurrentQuestion({ number: announced, text });
        setTranscript("");
        clearPartialTranscript();
        setTranscriptionError(false);
        setVisibleQuestionText(text);
        // text is a fallback for sessions without delta streaming — if
        // interviewer_transcript_delta re-streams this same question from
        // scratch, its first chunk must replace this, not append to it.
        questionTextStreamStartedRef.current = false;
        lastInterviewerActivityRef.current = Date.now();
        clearAnswerCaptureTimer();
        setIsAnswerCaptureFallback(false);
        setPhase("ai-talking");
        break;
      }
      case "candidate_turn_open":
        setIsCandidateSpeaking(true);
        // The candidate is speaking, so it is their turn even if the server
        // never sent turn_complete. Safe to pull back from "ai-talking" always;
        // only pull back from "processing" when that state was forced by OUR
        // fallback timer (isAnswerCaptureFallbackRef) — a legitimate
        // answer_capture_complete must never be undone by a stray/late event.
        setPhase((p) => (p === "ai-talking" || (p === "processing" && isAnswerCaptureFallbackRef.current) ? "listening" : p));
        if (isAnswerCaptureFallbackRef.current) setIsAnswerCaptureFallback(false);
        // The candidate is demonstrably still active — postpone the fallback
        // deadline exactly like transcript_final/candidate_turn_closed do.
        scheduleAnswerCaptureFallback();
        break;
      case "candidate_turn_closed":
        setIsCandidateSpeaking(false);
        // This is only a per-item VAD boundary, not "answer ready for review" —
        // the candidate may resume speaking (another item) before the AI's
        // silence finalizer decides the full answer is done. Do NOT change
        // phase here; wait for answer_capture_complete (or the fallback below).
        // Do NOT promote the partial to the final answer: a partial is
        // temporary UI only. It stays visible until transcript_final replaces
        // it or the stale timer drops it.
        scheduleAnswerCaptureFallback();
        break;
      case "transcript_partial": {
        setServerError(null);
        setTranscriptionError(false);
        // A live transcript piece means the candidate is answering (see candidate_turn_open).
        // Same fallback-only recovery rule as candidate_turn_open above.
        setPhase((p) => (p === "ai-talking" || (p === "processing" && isAnswerCaptureFallbackRef.current) ? "listening" : p));
        if (isAnswerCaptureFallbackRef.current) setIsAnswerCaptureFallback(false);
        // Still-arriving partials prove the candidate hasn't gone silent —
        // postpone the fallback deadline the same way finals/turn-closed do.
        scheduleAnswerCaptureFallback();
        // The backend sends only the NEW piece in each partial, so pieces of the
        // same item_id are appended. A different item_id starts a fresh caption.
        const itemId = msg.item_id ?? null;
        const startsNewItem = itemId !== null && partialItemIdRef.current !== null && itemId !== partialItemIdRef.current;
        if (itemId !== null) partialItemIdRef.current = itemId;
        setPartialTranscript((prev) => (startsNewItem ? msg.text : prev + msg.text));
        if (partialStaleTimerRef.current) clearTimeout(partialStaleTimerRef.current);
        partialStaleTimerRef.current = setTimeout(clearPartialTranscript, PARTIAL_STALE_MS);
        break;
      }
      case "transcript_final":
        setServerError(null);
        setTranscriptionError(false);
        // transcript_final is final for ONE committed VAD item only — a full
        // answer can span several items if the candidate pauses mid-thought.
        // Append, don't replace, or an earlier item's text is lost the moment
        // the candidate speaks again after a pause.
        setTranscript((prev) => (prev ? `${prev} ${msg.text}` : msg.text));
        // Clear the partial only when this final is for the item that is
        // streaming (or the partial has no item id to compare). A late final
        // for an EARLIER item -- or a final without an item id while an
        // identified item streams -- must not drop the words still being
        // spoken; the stale timer drops that partial if no final follows.
        if (partialItemIdRef.current === null || msg.item_id === partialItemIdRef.current) clearPartialTranscript();
        // Each accepted final segment restarts the AI's own silence window —
        // mirror that on the fallback timer so it doesn't fire mid-answer.
        scheduleAnswerCaptureFallback();
        break;
      case "answer_capture_complete":
        clearAnswerCaptureTimer();
        setIsAnswerCaptureFallback(false);
        // Server's concatenation is authoritative — overrides local accumulation,
        // which is only ever a best-effort live-display reconstruction.
        if (msg.final_text) setTranscript(msg.final_text);
        clearPartialTranscript();
        setPhase("processing");
        break;
      case "transcription_error":
        console.warn("[STT] transcription_error", msg.message ?? "");
        clearPartialTranscript();
        setTranscriptionError(true);
        break;
      // Never shown as captions.
      case "transcript_partial_ignored":
      case "transcript_late":
      case "candidate_turn_late":
        break;
      case "turn_timeout":
        setTranscript("");
        clearPartialTranscript();
        clearAnswerCaptureTimer();
        setIsAnswerCaptureFallback(false);
        break;
      case "answer_scored": {
        const { evaluation } = msg;
        if (!evaluation.scoring_skipped && !evaluation.excluded_from_scoring) {
          showScoreToast(questionNumberRef.current, evaluation.weighted_score);
        }
        setPhase("processing");
        break;
      }
      case "session_closing":
        setIsSessionClosing(true);
        break;
      case "interview_complete":
        sessionEndedRef.current = true;
        setWsConnected(false);
        setServerError(null);
        stopSessionMedia();
        closeActiveSocket();
        disconnectAvatar();
        ownAvatarRef.current?.interrupt();
        // The session can end mid-answer (early ending, no answer_capture_complete
        // in between) with a fallback timer still ticking — clear it so it can't
        // fire later and overwrite the completed screen with "processing".
        clearAnswerCaptureTimer();
        setCompletedReportId(msg.report_id);
        if (msg.score_components) setHybridScore({ components: msg.score_components, weights: msg.score_weights, weightStatus: msg.score_weight_status, technicalStatus: msg.technical_status, codingStatus: msg.coding_status });
        setPhase("completed");
        break;
      // Informational only now — reconnect is removed
      // (live-interview-reconnect-and-simli-avatar.txt). interview_complete
      // always follows within the same message burst, then the socket
      // closes for good; just stop a fallback timer that can no longer matter.
      case "session_paused":
        clearAnswerCaptureTimer();
        break;
      case "heartbeat":
        break;
      case "error":
        {
          const message = msg.message || "The interview service reported an issue. You can retry or end for a partial report.";
          // A frame already in flight at the exact handoff can still produce
          // this response. Capture is now stopped, so it is not actionable.
          if (codingActiveRef.current && /audio is not expected during the coding round/i.test(message)) break;
          const isCodingReply = CODING_REPLY_ERROR_CODES.has(msg.code);
          // Only once the interview is under way: before session_ready nothing
          // was saved, so "Interview Complete!" would be false (same rule as
          // onclose, which sends that case back to setup).
          const isTerminalSessionMessage = sessionReadyRef.current && !isCodingReply &&
            /openai realtime.*(?:not found|already ended|closed)|session.*(?:not found|already ended|closed)|lost connection to the interviewer/i.test(message);
          if (isTerminalSessionMessage) {
            sessionEndedRef.current = true;
            setWsConnected(false);
            setServerError(null);
            clearAnswerCaptureTimer();
            stopSessionMedia();
            closeActiveSocket();
            if (phaseRef.current !== "completed") setPhase("completed");
            break;
          }
          if (sessionEndedRef.current) break;
          setServerError(message);
          // An unrelated error replaces the coding error's banner; a grade must not clear it.
          codingErrorRef.current = isCodingReply ? message : null;
          // A rejected submit_code or followup_answer ends the "grading…" wait.
          if (isCodingReply) setCodingPending(false);
        }
        break;
      default:
        break;
    }
  }, [showScoreToast, clearPartialTranscript, clearAnswerCaptureTimer, scheduleAnswerCaptureFallback, setIsAnswerCaptureFallback, clearCodingError, stopCandidateAudioForCoding, stopSessionMedia, closeActiveSocket]);

  const openWebSocket = useCallback((wsUrl: string) => {
    const existing = activeConnectionRef.current;
    if (existing?.sessionId === sessionId &&
        (existing.socket.readyState === 0 || existing.socket.readyState === WebSocket.OPEN)) {
      return;
    }
    if (existing || wsRef.current) {
      closeActiveSocket(existing?.socket ?? wsRef.current ?? undefined);
      stopSessionMedia();
    }

    const generation = ++connectionGenerationRef.current;
    const ws = new WebSocket(buildWsUrl(wsUrl));
    wsRef.current = ws;
    activeConnectionRef.current = { sessionId, generation, socket: ws };
    sessionEndedRef.current = false;
    lastEventIdRef.current = 0;

    const isCurrentConnection = () => {
      const active = activeConnectionRef.current;
      return !sessionEndedRef.current && active?.sessionId === sessionId &&
        active.generation === generation && active.socket === ws &&
        connectionGenerationRef.current === generation;
    };

    ws.onopen = () => {
      if (!isCurrentConnection()) return;
      setWsConnected(true);
    };

    ws.onmessage = (event) => {
      if (!isCurrentConnection()) return;
      try {
        const raw = JSON.parse(event.data) as WsServerMessage & { event_id?: number; total_questions?: number };
        // Defensive dedup in case the server ever redelivers a frame (event_id
        // is monotonic) — not reconnect-specific, just general WS hygiene.
        if (raw.event_id !== undefined) {
          if (raw.event_id <= lastEventIdRef.current) return;
          lastEventIdRef.current = raw.event_id;
        }
        // Not documented on session_ready anymore, but read it defensively if
        // the backend still sends it — the question-progress bar just shows
        // no "of N" when it's absent.
        if (typeof raw.total_questions === "number") setTotalQuestions(raw.total_questions);
        handleWsMessage(raw);
      } catch { /* ignore malformed frames */ }
    };

    ws.onclose = (event) => {
      if (!isCurrentConnection()) return;
      activeConnectionRef.current = null;
      wsRef.current = null;
      connectionGenerationRef.current += 1;
      setWsConnected(false);
      stopSessionMedia();

      // Clean close — interview ended normally; nothing more to do, unless
      // the candidate pressed Finish and is still waiting on interview_complete.
      if (event.code === 1000 || event.code === 1001) {
        if (finishRequestedRef.current && phaseRef.current !== "completed") {
          setPhase("completed");
        }
        return;
      }

      // AI_SESSION_UNAVAILABLE: the AI provider itself was unreachable when
      // the server tried to connect — no interview ever started, nothing to
      // report. Go straight back to set up a fresh one.
      // Only before session_ready: 1011 is also the generic server "internal
      // error" code, and after session_ready it is a mid-interview drop that
      // ends like any other (terminal path below).
      if (event.code === 1011 && !sessionReadyRef.current) {
        routerRef.current.replace('/mock-interview/live');
        return;
      }

      // Terminal server codes before session_ready — an initial-connection
      // failure (e.g. ticket expired during StrictMode remount or slow
      // navigation), not a mid-interview drop. Same "nothing started yet"
      // case as above: redirect to setup for a fresh ticket.
      // Any abnormal close before session_ready (4001/4002/4003, but also a
      // bare 1006 when the socket never came up at all — server down, network
      // blocked, proxy reset). No interview started, so there is nothing to
      // report: sending the candidate to the "Interview Complete!" screen
      // would claim saved answers that do not exist. Back to setup instead.
      if (!sessionReadyRef.current) {
        routerRef.current.replace('/mock-interview/live');
        return;
      }

      // Every other disconnect during an active interview is now terminal —
      // reconnect is removed (live-interview-reconnect-and-simli-avatar.txt).
      // The backend has already ended the session and built a report from
      // whatever was captured; interview_complete should have arrived just
      // before this fires and already driven the UI to "completed". If it
      // somehow didn't (a true network failure, nothing received at all),
      // land on the same completed screen directly — CompletedScreen falls
      // back to sessionId when reportId is null.
      // interview_complete normally stops the avatar; on a bare drop it never
      // arrived, so stop it here or Simli keeps streaming on the completed screen.
      // Never reset completedReportId here: it starts null and only
      // interview_complete sets it. phaseRef syncs in an effect after commit,
      // so a close handled in the same burst as interview_complete still sees
      // a stale phase and would otherwise wipe the real report_id.
      if (phaseRef.current !== "completed") {
        setPhase("completed");
      }
    };

    ws.onerror = () => {
      if (!isCurrentConnection()) return;
      setWsConnected(false);
      stopSessionMedia();
      closeActiveSocket(ws);
      if (sessionReadyRef.current) {
        sessionEndedRef.current = true;
        if (phaseRef.current !== "completed") setPhase("completed");
      } else {
        routerRef.current.replace('/mock-interview/live');
      }
    };
  }, [sessionId, handleWsMessage, closeActiveSocket, stopSessionMedia]);

  // On mount: read session data from sessionStorage and open WebSocket.
  // initialWsUrlRef survives StrictMode double-mount: the first mount reads and
  // removes sessionStorage, saves the ticket URL to the ref, then opens the WS.
  // The second mount (StrictMode remount) skips sessionStorage and reuses the ref.
  useEffect(() => {
    if (!sessionId) return;

    if (initialWsUrlRef.current?.sessionId !== sessionId) {
      try {
        const raw = sessionStorage.getItem("live_session_data");
        if (raw) {
          const data = JSON.parse(raw) as LiveCreateResponse;
          if (data.session_id === sessionId) {
            sessionStorage.removeItem("live_session_data");
            if (data.time_limit_seconds > 0) setTimeLimitS(data.time_limit_seconds);
            const wsUrl = data.ticket_id && !data.ws_url.includes('ticket=')
              ? `${data.ws_url}${data.ws_url.includes('?') ? '&' : '?'}ticket=${data.ticket_id}`
              : data.ws_url;
            initialWsUrlRef.current = { sessionId, url: wsUrl };
          }
        }
      } catch { /* ignore parse error */ }
    }

    const wsUrl = initialWsUrlRef.current?.sessionId === sessionId
      ? initialWsUrlRef.current.url
      : `/api/v1/mock-interview/live/${sessionId}`;
    openWebSocket(wsUrl);
  }, [sessionId, openWebSocket]);

  useEffect(() => {
    return () => {
      stopSessionMedia();
      closeActiveSocket();
    };
  }, [closeActiveSocket, stopSessionMedia]);

  const handleEndInterview = useCallback(() => {
    setShowEndModal(false);
    wsSend({ type: "end_interview" });
    sessionEndedRef.current = true;
    stopSessionMedia();
    closeActiveSocket();
    router.push("/mock-interview/history");
  }, [wsSend, stopSessionMedia, closeActiveSocket, router]);

  const isQuestionBeingSpoken = phase === "ai-talking";
  const questionTextForDisplay = currentQuestion
    ? isQuestionBeingSpoken
      ? visibleQuestionText
      : currentQuestion.text
    : "Your interviewer is preparing the first question.";

  const handleSubmitCode = useCallback((code: string, language: string) => {
    if (wsSend({ type: "submit_code", code, language })) setCodingPending(true);
  }, [wsSend]);

  const handleSubmitFollowup = useCallback((code: string, attemptNumber: number) => {
    if (wsSend({ type: "followup_answer", code, attempt_number: attemptNumber })) setCodingPending(true);
  }, [wsSend]);

  // The normal end of a technical+coding interview: unlike "End early", stay
  // in the room until the api's interview_complete (or the socket closing)
  // moves to the completed screen, which also uploads the proctoring video.
  const handleFinishCoding = useCallback(() => {
    finishRequestedRef.current = true;
    if (wsSend({ type: "end_interview" })) {
      setCodingPending(true);
    } else {
      disconnectAvatar();
      setPhase("completed");
    }
  }, [wsSend, disconnectAvatar]);

  if (phase === "completed") {
    return <CompletedScreen sessionId={sessionId} reportId={completedReportId} hybridScore={hybridScore} />;
  }

  return (
    <>
      {showEndModal && (
        <EndEarlyModal
          onConfirm={handleEndInterview}
          onCancel={() => setShowEndModal(false)}
        />
      )}

      {showCodingTransition && codingRound && (
        <CodingTransition
          problemTitle={codingRound.problem.title}
          timeLimitMin={Math.ceil(codingRound.timeLimitS / 60)}
          onDone={() => {
            setShowCodingTransition(false);
            setCodingActive(true);
            setPhase("coding");
          }}
        />
      )}

      <div className="mi-room mi-live-room mi-live-session-room">

        {/* Score toast */}
        {showFullscreenWarning && (
          <div className="fixed left-1/2 top-4 z-50 flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-center justify-between gap-3 rounded-lg bg-gray-900 px-4 py-2.5 text-white shadow-[0_4px_24px_rgba(0,0,0,0.30)]">
            <p className="flex items-center gap-2 text-xs font-semibold">
              <AlertCircle size={14} className="shrink-0 text-yellow-400" />
              Fullscreen helps simulate the interview environment.
            </p>
            <button type="button" onClick={toggleFullscreen} className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20">
              Enter fullscreen
            </button>
          </div>
        )}


        {/* Status bar */}
        <header className="mi-room-header mi-live-room-header flex-wrap">
          <div className="mi-live-header-brand flex items-center gap-3">
            <div className="hidden items-center gap-2.5 md:flex">
              <Image src="/assets/icons/Logo.png" alt="CareerBOT" width={30} height={30} className="rounded-full" />
              <span className="text-base font-bold tracking-tight text-slate-900">Career<span className="text-[#2557a7]">BOT</span></span>
              <span className="h-6 w-px bg-slate-200" aria-hidden="true" />
              <span className="text-sm font-medium text-slate-500">AI Mock Interview</span>
              <ChevronRight size={15} className="text-slate-300" aria-hidden="true" />
            </div>
            <span className="mi-live-header-type text-sm font-semibold text-[#102350]">{sessionType} Interview</span>
          </div>
          <div className="mi-live-header-actions flex flex-wrap items-center justify-end gap-2">
            <span
              className="mi-session-timer flex items-center gap-2 rounded-lg border border-[#dbe5f5] bg-[#f8fbff] px-3 py-1.5 text-[#172b57]"
              aria-label={timeLimitS ? `Time remaining ${formatSessionDuration(Math.max(0, timeLimitS - sessionDuration))}` : `Session duration ${formatSessionDuration(sessionDuration)}`}
            >
              <Clock size={18} aria-hidden="true" className="text-[#0d6efd]" />
              <span className="flex flex-col leading-none">
                <strong className="text-sm font-bold tabular-nums">{formatSessionDuration(timeLimitS ? Math.max(0, timeLimitS - sessionDuration) : sessionDuration)}</strong>
                <small className="mt-0.5 text-[9px] font-medium text-slate-500">{timeLimitS ? "Time remaining" : "Session duration"}</small>
              </span>
            </span>
            {!isFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                className="mi-live-fullscreen-button flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/10 text-white/70 transition-colors hover:bg-white/15"
                aria-label="Enter full screen"
              >
                <Maximize2 size={13} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowEndModal(true)}
              className="mi-live-header-end flex items-center gap-2 rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-600"
              aria-label="End interview from header"
            >
              <PhoneOff size={17} /> End Interview
            </button>
          </div>
        </header>

        {serverError && (
          <div className="bg-gray-900 border-b border-gray-800 px-4 py-2.5 flex items-center justify-between gap-3">
            <p className="text-xs text-white flex items-center gap-2">
              <AlertCircle size={13} className="text-yellow-300 shrink-0" />
              {serverError}
            </p>
            <button type="button" onClick={() => setServerError(null)} className="text-white/70 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {micError && (
          <div className="border-b border-gray-200 bg-white px-4 py-3">
            <div className="mx-auto flex max-w-3xl flex-col gap-2 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <Mic size={15} className="mt-0.5 shrink-0 text-gray-500" />
                <div>
                  <p className="text-xs font-semibold text-gray-800">Microphone permission needs attention</p>
                  <p className="mt-0.5 text-xs text-gray-500">{micError} Your completed answers remain saved.</p>
                </div>
              </div>
              <button type="button" onClick={() => setMicRetryKey((key) => key + 1)} className="shrink-0 rounded-lg bg-[#2557a7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e4a8f]">
                Retry mic
              </button>
            </div>
          </div>
        )}

        {cameraError && (
          <div className="border-b border-gray-200 bg-white px-4 py-2.5">
            <div className="mx-auto flex max-w-3xl items-start justify-between gap-3 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
              <div className="flex items-start gap-2.5"><VideoOff size={15} className="mt-0.5 shrink-0 text-gray-500" />
              <div>
                <p className="text-xs font-semibold text-gray-800">Camera preview is unavailable</p>
                <p className="mt-0.5 text-xs text-gray-500">{cameraMissing
                  ? "The selected camera is not available. Retry camera to use your browser's default camera, or return to the room check to select another device."
                  : "Reconnect the selected camera or return to the room check to select another device."}</p>
              </div>
              </div>
              <button type="button" onClick={() => setCameraRetryKey((key) => key + 1)} className="shrink-0 rounded-lg bg-[#2557a7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e4a8f]">Retry camera</button>
            </div>
          </div>
        )}

        {/* Inactivity banner */}
        {showInactivityBanner && !codingActive && (
          <div className="bg-[#2557a7]/20 border-b border-[#2557a7]/40 px-4 py-2.5 flex items-center justify-between">
            <p className="text-xs text-[#2557a7] flex items-center gap-2">
              <AlertCircle size={13} className="shrink-0" />
              Are you still there? Keep speaking — the interview will continue automatically.
            </p>
            <button type="button" onClick={() => setShowInactivityBanner(false)} className="text-[#2557a7] hover:text-[#1e4a8f]">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Coding phase — full-height editor */}
        {codingActive && codingRound && (
          <div className="flex-1 overflow-hidden">
            <CodingStep
              key={codingRound.problem.slug}
              problem={codingRound.problem}
              instructions={codingRound.instructions}
              timeLimitS={codingRound.timeLimitS}
              grade={codeGrade}
              followups={followupGrades}
              pending={codingPending}
              onSubmitCode={handleSubmitCode}
              onSubmitFollowup={handleSubmitFollowup}
              onFinish={handleFinishCoding}
            />
          </div>
        )}

        {/* Main content — verbal interview phases. Hidden, never unmounted,
            during the coding round: it holds the avatar's <video>/<audio> and
            the self-view, and the interviewer keeps talking while coding. */}
        <div className={`mi-live-room-content min-h-0 flex-1 overflow-hidden ${codingActive && codingRound ? "hidden" : ""}`}>
          <div className="mi-live-room-grid">
            <div className="mi-live-stage-column">
              {/* Interviewer */}
              <section
                className="mi-live-room-stage relative overflow-hidden bg-gray-950"
              >
                {/* Live avatar (mock-interview-simli-avatar.txt). Element stays
                    mounted the whole time so Simli has a target to attach the
                    track to before it arrives; only shown once video is
                    actually live. object-top: Simli's face_id output frames
                    the subject with headroom above, so a centered crop leaves
                    the face too low — bias the crop upward, same convention
                    as the static fallback photo below. */}
                <video
                  ref={avatarVideoElRef}
                  autoPlay
                  playsInline
                  muted
                  className={`mi-live-avatar-media absolute inset-0 h-full w-full object-contain ${
                    avatarConnection === "live" ? "block" : "hidden"
                  }`}
                />
                {/* Simli's constructor requires a real, already-mounted <audio>
                    element to render into (mock-interview-simli-avatar.txt §4).
                    Starts muted (playDelta is the audible source until the
                    avatar is live); joinAvatar unmutes it once Simli's own
                    rendered audio becomes the active source — see the "start"
                    event handler and the mute-toggle effect above. */}
                <audio ref={simliAudioElRef} autoPlay muted className="hidden" />

                {/* Fallback shown when there's no avatar at all, or while it's
                    connecting / down. */}
                {avatarConnection !== "live" && (
                  <div className="absolute inset-0 bg-gray-900">
                    <Image
                      src={interviewer.src}
                      alt={`${interviewer.name}, AI interviewer`}
                      fill
                      priority
                      sizes="(min-width: 1051px) 66vw, 100vw"
                      className="mi-live-avatar-media object-contain"
                    />
                  </div>
                )}
                {/* Own 2D avatar (beta, testers only). React renders this box
                    empty; mountOwnAvatar fills it. If loading fails it stays
                    empty and the still photo above shows through.
                    z-index 1: globals.css gives the still photo (.mi-live-avatar-media)
                    z-index 1 in the live room; at the same level this box, later in the
                    page, draws on top of it, and stays under the shade and badges (z 2). */}
                {ownAvatarOn && (
                  <div ref={ownAvatarContainerRef} className="absolute inset-0 overflow-hidden" style={{ zIndex: 1 }} data-testid="own-avatar-stage" />
                )}
                <div className="mi-live-stage-shade absolute inset-0 bg-linear-to-t from-black/45 via-transparent to-transparent" aria-hidden="true" />
                <div className="mi-live-interviewer-identity absolute left-5 top-5 flex items-center gap-3 rounded-2xl bg-[#0b162a]/80 p-3 text-white backdrop-blur-md">
                  <span className="mi-live-robot-icon flex items-center justify-center rounded-full bg-[#0866e9]"><Bot size={25} aria-hidden="true" /></span>
                  <span><strong className="block text-sm leading-tight">{interviewer.name}</strong><small className="block text-xs text-white/75">AI Interviewer</small></span>
                </div>
                <div className="mi-live-speaking-badge absolute right-5 top-5 flex items-center gap-2 rounded-xl bg-[#0b162a]/85 px-3 py-2 text-xs font-semibold text-white backdrop-blur-md" role="status">
                  <span className={`h-2.5 w-2.5 rounded-full ${wsConnected ? "bg-emerald-400" : "bg-white/50"}`} aria-hidden="true" />
                  {wsConnected ? phase === "ai-talking" ? "Speaking" : phase === "processing" ? "Reviewing" : "Listening" : "Connecting"}
                </div>

                {avatarConnection === "connecting" && (
                  <div className="absolute left-1/2 top-14 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-white/20 bg-black/45 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md sm:flex">
                    <Loader2 size={11} className="animate-spin" />
                    Connecting avatar…
                  </div>
                )}



                {currentQuestion?.text && (
                  <div className="mi-live-stage-caption absolute bottom-4 left-5 flex max-w-[min(570px,calc(100%-2.5rem))] items-center gap-3 rounded-xl border border-white/20 bg-[#0b162a]/70 px-4 py-3 text-white backdrop-blur-md">
                    <AIWaveform barClassName="bg-[#1680ff]" />
                    <p className="text-sm leading-relaxed">{questionTextForDisplay}</p>
                  </div>
                )}
              </section>

              <div className="mi-live-room-controls" aria-label="Interview controls">
                <div className="mi-live-controls-list">
                  <button type="button" onClick={toggleMicMuted} className="mi-live-control-button mi-live-control-vertical" aria-pressed={isMicMuted} aria-label={isMicMuted ? "Unmute microphone" : "Mute microphone"}>
                    <span className="mi-live-control-icon">{isMicMuted ? <MicOff size={20} /> : <Mic size={20} />}</span>
                    <span>{isMicMuted ? "Unmute" : "Mute"}</span>
                  </button>
                  <button type="button" onClick={toggleVideo} className="mi-live-control-button mi-live-control-vertical" aria-pressed={isVideoMuted} title="Your camera keeps recording for the interview">
                    <span className="mi-live-control-icon">{isVideoMuted ? <VideoOff size={20} /> : <Video size={20} />}</span>
                    <span>{isVideoMuted ? "Show self-view" : "Hide self-view"}</span>
                  </button>
                  <button type="button" onClick={() => setIsAudioMuted((muted) => !muted)} className="mi-live-control-button mi-live-control-vertical" aria-pressed={isAudioMuted} aria-label={isAudioMuted ? "Unmute interviewer audio" : "Mute interviewer audio"}>
                    <span className="mi-live-control-icon">{isAudioMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}</span>
                    <span>Audio</span>
                  </button>
                  <button type="button" disabled className="mi-live-control-button mi-live-control-vertical" aria-label="Interview settings unavailable during the live session">
                    <span className="mi-live-control-icon"><Settings size={20} /></span>
                    <span>Settings</span>
                  </button>
                  <button type="button" onClick={() => setShowEndModal(true)} className="mi-live-control-button mi-live-control-vertical mi-live-control-end">
                    <span className="mi-live-control-icon"><PhoneOff size={20} /></span>
                    <span>End Interview</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="mi-live-side-column">
              {/* Question and transcript */}
              <section className="mi-live-room-conversation flex min-h-0 flex-col" aria-label="Interview conversation">
                <div className="mi-live-question-card shrink-0">
                  <div className="mi-live-question-meta flex items-center justify-between gap-3">
                    <span>Question {questionNumber}{totalQuestions > 0 ? ` of ${totalQuestions}` : ""}</span>
                    <span className="mi-live-type-pill">{sessionType} Interview</span>
                  </div>
                  <div className="mi-live-question-text overflow-y-auto">
                    <p className="font-semibold leading-snug text-[#0e1d48]">
                      {questionTextForDisplay}
                      {isQuestionBeingSpoken && visibleQuestionText !== currentQuestion?.text && (
                        <span className="ml-1 inline-block h-4 w-0.5 animate-pulse bg-[#2557a7] align-[-2px]" aria-hidden="true" />
                      )}
                    </p>
                  </div>
                </div>

                <div className="mi-live-voice-status shrink-0 rounded-xl bg-[#eff5ff] px-4 py-3">
                  {phase === "connecting" && (
                    <p className="flex items-center gap-3 text-sm font-semibold text-[#0a3a97]">
                      <span className="mi-live-voice-orb"><Loader2 size={20} className="animate-spin" /></span>
                      Connecting to {interviewer.name}
                    </p>
                  )}
                  {phase === "ai-talking" && (
                    <div className="flex items-center gap-3">
                      <span className="mi-live-voice-orb"><Bot size={21} aria-hidden="true" /></span>
                      <p className="mi-live-voice-label">{interviewer.name} is asking...</p>
                      <AIWaveform />
                    </div>
                  )}
                  {phase === "listening" && (
                    <div className="flex items-center gap-3">
                      <span className="mi-live-voice-orb"><Mic size={21} aria-hidden="true" /></span>
                      <p className="mi-live-voice-label">{interviewer.name} is listening...</p>
                      <AIWaveform />
                    </div>
                  )}
                  {phase === "processing" && (
                    <p className="flex items-center gap-3 text-sm font-semibold text-[#0a3a97]">
                      <span className="mi-live-voice-orb"><Loader2 size={20} className="animate-spin" /></span>
                      {isAnswerCaptureFallback ? "Still finishing up" : "Reviewing answer"}
                    </p>
                  )}
                </div>

                <div className="mi-live-transcript-card flex min-h-0 flex-1 flex-col">
                  <div className="mi-live-transcript-heading flex items-center justify-between gap-3">
                    <h2>Live Transcript</h2>
                    {phase === "listening" && !micError && (
                      <div className="mi-live-input-level flex items-center gap-2" role="status" aria-label={`Microphone input level ${micLevel} percent`}>
                        <MicLevelMeter level={micLevel} />
                        <span>{micInputStatus === "muted" ? "Muted" : micInputStatus === "playback-suppressed" ? "Interviewer speaking" : isCandidateSpeaking || micLevel > 0 ? "Hearing you" : "Waiting"}</span>
                      </div>
                    )}
                  </div>
                  <div className="mi-live-transcript-scroll min-h-0 flex-1 overflow-y-auto" role="log" aria-live="polite" aria-label="Live transcript">
                    {currentQuestion?.text && (
                      <div className="mi-live-transcript-entry">
                        <span className="mi-live-transcript-person mi-live-transcript-person-ai"><Bot size={20} aria-hidden="true" /></span>
                        <div><strong>{interviewer.name}</strong><p>{questionTextForDisplay}</p></div>
                      </div>
                    )}
                    {(liveCaption || phase === "listening") && (
                      <div className="mi-live-transcript-entry">
                        <span className="mi-live-transcript-person mi-live-transcript-person-you"><UserRound size={19} aria-hidden="true" /></span>
                        <div>
                          <strong>You</strong>
                          {micError ? <p>Microphone is unavailable. Use Retry mic above.</p>
                            : liveCaption ? <p>{liveCaption}<span className="mi-cursor" aria-hidden="true" /></p>
                            : transcriptionError ? <p>Transcription unavailable right now. You can keep answering.</p>
                            : <p className="italic text-slate-400">{micLevel > 8 ? "Transcribing your speech..." : "Start speaking... transcript will appear here."}</p>}
                        </div>
                      </div>
                    )}
                    {!currentQuestion?.text && !liveCaption && phase !== "listening" && (
                      <p className="mi-live-transcript-placeholder">Transcript appears here when it is your turn to answer.</p>
                    )}
                  </div>
                </div>
              </section>

              {/* Interviewee */}
              <aside className="mi-live-interviewee-panel" aria-label="Your camera preview">
                <div className="mi-live-interviewee-video relative overflow-hidden rounded-xl bg-gray-950">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`h-full w-full scale-x-[-1] object-cover transition-opacity ${
                        !cameraError && !isVideoMuted ? "opacity-100" : "opacity-0"
                      }`}
                    />
                    {isVideoMuted && !cameraError && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-gray-300">
                        <VideoOff size={24} />
                        <span className="text-xs font-medium">Self-view hidden. Your camera keeps recording for the interview.</span>
                      </div>
                    )}
                    {cameraError && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-gray-300">
                        <VideoOff size={24} />
                        <span className="text-xs font-medium">Camera unavailable</span>
                      </div>
                    )}
                    <span className="absolute left-3 top-3 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                      You
                    </span>
                    <button type="button" onClick={toggleFullscreen} className="absolute right-3 top-3 rounded-lg bg-black/55 p-2 text-white backdrop-blur-sm transition hover:bg-black/75" aria-label="Expand interviewee video">
                      <Maximize2 size={15} />
                    </button>
                </div>
              </aside>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
