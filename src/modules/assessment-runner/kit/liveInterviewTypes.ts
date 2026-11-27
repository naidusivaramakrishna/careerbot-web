// Live mock interview WebSocket shapes that the coding round (./CodingStep.tsx) reads: the coding_round_start problem and the
// server frames (CodingStep picks code_graded / followup_graded from WsServerMessage). Moved here type-only from
// candidate-features/practice/mockInterviewApi.ts (AB#3542; declarations unchanged), so the kit does not import practice
// (wall W2). That file re-exports them, so every existing import keeps working; the protocol notes and WsClientMessage stay there.

export interface LiveCodingProblem {
  slug: string;
  title: string;
  difficulty: string;
  statement: string;
  examples: { input: string; output: string; explanation?: string | null }[];
  constraints: string[];
  starter_code: Partial<Record<'python' | 'java' | 'cpp' | 'c', string>>;
}

export interface AnswerEvaluation {
  weighted_score: number;
  confidence?: number;
  score_source?: string;
  scoring_skipped?: boolean;
  excluded_from_scoring?: boolean;
  one_line_observation?: string;
}

export type WsServerMessage =
  | { type: 'session_ready' }
  | { type: 'interviewer_audio_delta'; audio_base64: string; mime_type: string }
  | { type: 'interviewer_transcript_delta'; text: string }
  | { type: 'interviewer_transcript_final'; text: string }
  | { type: 'interviewer_generation_complete' }
  | { type: 'turn_complete' }
  | { type: 'interviewer_interrupted' }
  // Doc: "question text in question_text, text or question.question_text" — all three optional, checked in that order.
  | { type: 'question_next'; question_text?: string; text?: string; question?: { question_text?: string } }
  | { type: 'candidate_turn_open' }
  | { type: 'candidate_turn_closed' }
  // item_id groups the partials of one spoken item; a transcript_final replaces them.
  | { type: 'transcript_partial'; text: string; item_id?: string }
  | { type: 'transcript_final'; text: string; item_id?: string }
  // Fired once per answer, after the AI's silence finalizer decides no further
  // speech is coming (currently a 3s idle window, server-configured). Distinct
  // from candidate_turn_closed, which is only a per-item VAD boundary and can
  // fire multiple times within one answer if the candidate pauses mid-thought.
  // final_text, when present, is the server's authoritative concatenation of
  // all committed items for this answer — preferred over local accumulation.
  | { type: 'answer_capture_complete'; final_text?: string }
  | { type: 'transcription_error'; message?: string }
  // Never shown as captions — ignored on purpose.
  | { type: 'transcript_partial_ignored' }
  | { type: 'transcript_late' }
  | { type: 'candidate_turn_late' }
  | { type: 'turn_timeout' }
  | { type: 'answer_scored'; question_id: string; evaluation: AnswerEvaluation }
  | { type: 'session_closing' }
  | { type: 'interview_complete'; report_id: string; overall_score: number | null; score_components?: { technical_score: number | null; coding_score: number | null }; score_weights?: { technical: number; coding: number }; score_source?: string; score_weight_status?: 'full' | 'coding_unavailable_renormalized' | 'technical_unavailable_renormalized' | 'not_scored'; technical_status?: 'completed' | 'unavailable'; coding_status?: 'completed' | 'skipped' | 'unavailable' }
  // live-interview-reconnect-and-simli-avatar.txt: reconnect is removed —
  // this is informational only now. interview_complete always follows
  // within the same message burst, then the socket closes for good.
  | { type: 'session_paused'; reason: string }
  | { type: 'heartbeat'; ts_ms?: number }
  | { type: 'error'; code: string; message: string; recoverable?: boolean }
  | { type: 'pong' }
  // time_limit_s is not sent today; read it if a later backend adds it.
  | { type: 'coding_round_start'; problem: LiveCodingProblem; instructions?: string; time_limit_s?: number }
  | { type: 'coding_problem'; slug: string; title: string; difficulty: string; statement: string; examples: { input: string; output: string; explanation?: string | null }[]; constraints: string | string[]; starter_code: Partial<Record<'python' | 'java' | 'cpp' | 'c', string>> }
  | { type: 'coding_started'; session_id?: string }
  | { type: 'code_graded'; score: number; criteria?: Record<string, unknown>; summary?: string; follow_up_count: number }
  | { type: 'followup_graded'; attempt_number: number; score: number; summary?: string; next_followup_available: boolean };
