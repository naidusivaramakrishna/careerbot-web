import { httpClient } from '@/modules/foundation/http/doors/http';
import logger from '@/modules/foundation/logger';

// ==================== INTERFACES ====================
export interface GenerateTestRequest {
  email_id: string;
  difficulty: string;
  do_not_repeat_list?: string[];
}

export interface GenerateTestResponse {
  test_id: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  questions: any[];
  message?: string;
  // Add other response fields as per your API response
}

export interface StartSessionRequest {
  test_id: string;
}

export interface StartSessionResponse {
  session_id: string;
  message?: string;
  started_at?: string;
  // Add other response fields as per your API response
}

export interface CurrentQuestionResponse {
  question_id: string;
  question_text: string;
  question_type: string;
  section_name: string;
  section_id?: number;
  question_number?: number;
  total_questions?: number;
  options?: string[];
  audio_url?: string;
  time_limit?: number;
  is_last_question?: boolean;
  is_last_section?: boolean;
  story_text?: string; // For story listening section
  expected_text?: string; // Expected answer for generating MCQ options
  // Add other response fields as per your API response
}

export interface NextQuestionRequest {
  session_id: string;
  question_id: string;  // Previous question ID required by API
}

export interface NextQuestionResponse {
  question_id: string;
  question_text: string;
  question_type: string;
  section_name: string;
  section_id?: number;
  question_number?: number;
  total_questions?: number;
  options?: string[];
  audio_url?: string;
  time_limit?: number;
  is_last_question?: boolean;
  is_last_section?: boolean;
  completed?: boolean;
  message?: string;
  story_text?: string; // For story listening section
  expected_text?: string; // Expected answer for generating MCQ options
  // Add other response fields as per your API response
}

export interface VideoEvaluationRequest {
  email_id: string;
  test_id: string;
  file: File | Blob;
}

export interface VideoEvaluationResponse {
  evaluation_id: string;
  status: string;
  message?: string;
  data?: {
    video_evaluation_id?: string;
    [key: string]: unknown;
  };
  // Add other response fields as per your API response
}

export interface FinalReportRequest {
  email_id: string;
  test_id: string;
  video_evaluation_id?: string;
  audio_evaluation_id?: string;
  mcq_evaluation_id?: string;
  sample_report: boolean;
}

export interface FinalReportResponse {
  report_id?: string;
  status: string;
  message?: string;
  // Add other response fields as per your API response
}

// ==================== COMMUNICATION API FUNCTIONS ====================

/**
 * Generate AI assessment test
 */
export const generateTest = async (data: GenerateTestRequest): Promise<GenerateTestResponse> => {
  try {
    const response = await httpClient.post<GenerateTestResponse>('/ai-assessment/generate-test', data);
    return response.data;
  } catch (error) {
    logger.error('Error generating test:', error);
    throw error;
  }
};

/**
 * Start AI assessment session
 */
export const startSession = async (data: StartSessionRequest): Promise<StartSessionResponse> => {
  try {
    logger.debug('📤 Calling startSession API with test_id:', data.test_id);
    logger.debug('📤 Full URL:', `/ai-assessment/sessions/start?test_id=${data.test_id}`);

    const response = await httpClient.post<StartSessionResponse>(
      `/ai-assessment/sessions/start?test_id=${data.test_id}`,
      {}
    );

    logger.debug('🔍 ===== RAW API RESPONSE =====');
    logger.debug('🔍 Full response object:', JSON.stringify(response, null, 2));
    logger.debug('🔍 response.status:', response.status);
    logger.debug('🔍 response.statusText:', response.statusText);
    logger.debug('🔍 response.data:', response.data);
    logger.debug('🔍 response.data (stringified):', JSON.stringify(response.data, null, 2));
    logger.debug('🔍 Response data type:', typeof response.data);
    logger.debug('🔍 Response data keys:', response.data ? Object.keys(response.data) : 'null/undefined');
    logger.debug('🔍 ===== END RAW RESPONSE =====');

    // Check for different possible response structures
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const responseData: any = response.data;

    // Try to find session_id in different possible locations
    const sessionId = responseData?.session_id ||
                    responseData?.sessionId ||
                    responseData?.session?.session_id ||  // API returns it here!
                    responseData?.session?.sessionId ||
                    responseData?.session?.id ||
                    responseData?.data?.session_id ||
                    responseData?.data?.sessionId ||
                    responseData?.id;

    logger.debug('🔍 Extracted session_id:', sessionId);
    logger.debug('🔍 All possible session_id locations checked:', {
      'responseData.session_id': responseData?.session_id,
      'responseData.sessionId': responseData?.sessionId,
      'responseData.session.session_id': responseData?.session?.session_id,
      'responseData.session.sessionId': responseData?.session?.sessionId,
      'responseData.session.id': responseData?.session?.id,
      'responseData.data.session_id': responseData?.data?.session_id,
      'responseData.data.sessionId': responseData?.data?.sessionId,
      'responseData.id': responseData?.id
    });

    if (sessionId) {
      return {
        session_id: sessionId,
        message: responseData?.message,
        started_at: responseData?.started_at || responseData?.startedAt || responseData?.session?.started_at
      };
    }

    // If still no session_id found, return the original response data
    logger.warn('⚠️ No session_id found, returning original response.data');
    return response.data;
  } catch (error) {
    logger.error('❌ Error starting session:', error);
    throw error;
  }
};

/**
 * Get current question for the session
 */
export const getCurrentQuestion = async (sessionId: string): Promise<CurrentQuestionResponse> => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = await httpClient.get<any>(`/ai-assessment/sessions/${sessionId}/current-question`);
    logger.debug('🔍 getCurrentQuestion response:', response.data);

    // The API returns the question nested in current_question
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const responseData: any = response.data;

    if (responseData?.current_question) {
      logger.debug('✅ Extracting current_question from response');

      // ✅ Calculate global question_number from progress.questions_completed
      const questionsCompleted = responseData?.progress?.questions_completed || 0;
      const globalQuestionNumber = questionsCompleted + 1; // Current question = completed + 1

      logger.debug(`📊 Global question number calculated: ${globalQuestionNumber} (from questions_completed: ${questionsCompleted})`);

      return {
        ...responseData.current_question,
        question_number: globalQuestionNumber, // ✅ Add global question number
        total_questions: responseData?.progress?.total_questions || responseData.current_question.total_questions,
        completed: responseData.completed,
        session_id: responseData.session_id
      };
    }

    // Fallback to returning the entire response if structure is different
    logger.warn('⚠️ current_question not found in expected location, returning full response.data');
    return response.data;
  } catch (error) {
    logger.error('Error getting current question:', error);
    throw error;
  }
};

/**
 * Complete the assessment session
 * Marks the session as complete after all questions are answered
 */
export const completeSession = async (sessionId: string): Promise<{ status: string; message?: string }> => {
  try {
    logger.debug('✅ Completing session:', sessionId);

    const response = await httpClient.post<{ status: string; message?: string }>(
      `/ai-assessment/sessions/${sessionId}/complete`,
      {}
    );

    logger.info('✅ Session completed successfully:', response.data);
    return response.data;
  } catch (error) {
    logger.error('❌ Error completing session:', error);
    throw error;
  }
};

/**
 * Get next question for the session
 */

export const getNextQuestion = async (data: NextQuestionRequest) => {
  try {
    logger.debug('📤 Calling next-question API');
    logger.debug('session_id:', data.session_id);
    logger.debug('previous question_id:', data.question_id);

    // const response = await httpClient.post<any>(
    //   `/ai-assessment/sessions/${data.session_id}/next-question?question_id=${data.question_id}`,
    //   {}  // question_id passed as query parameter
    // );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = await httpClient.post<any>(
      `/ai-assessment/sessions/${data.session_id}/next-question?completed_question_id=${data.question_id}`,
      {}  // question_id passed as query parameter
    );

    logger.debug('🔍 RAW next-question response:', response.data);

    const responseData = response.data;

    // If assessment is completed, return completion status
    if (responseData.completed === true) {
      logger.info('✅ Assessment completed!');
      return {
        completed: true,
        message: responseData.message || 'All questions completed',
        progress: responseData.progress,
      } as unknown as CurrentQuestionResponse;
    }

    // Otherwise, expect current_question
    if (!responseData?.current_question) {
      throw new Error('current_question missing in next-question response');
    }

    // ✅ FLATTEN THE RESPONSE (THIS IS THE KEY FIX)
    return {
      ...responseData.current_question,
      completed: responseData.completed,
      is_last_question:
        responseData.current_question.is_last_question ??
        responseData.is_last_question,
      is_last_section:
        responseData.current_question.is_last_section ??
        responseData.is_last_section,
    };
  } catch (error) {
    logger.error('❌ getNextQuestion failed:', error);
    throw error;
  }
};



// Backend video-analysis limit (10 min) plus upload/network headroom (2 min).
export const VIDEO_EVALUATION_TIMEOUT_MS = 12 * 60 * 1000;

/**
 * Submit video for evaluation
 * - email_id, test_id, and file are all sent as multipart/form-data fields
 * - video file is sent as-is (no conversion)
 * - Uses httpClient for automatic correlation ID tracking
 */
export const submitVideoEvaluation = async (data: VideoEvaluationRequest): Promise<VideoEvaluationResponse> => {
  try {
    logger.debug('🎬 Processing video for submission...');
    logger.debug(`📊 Video size: ${(data.file.size / 1024 / 1024).toFixed(2)} MB`);
    logger.debug(`📊 Video type: ${data.file.type}`);
    logger.debug(`📊 Email ID: ${data.email_id}`);
    logger.debug(`📊 Test ID: ${data.test_id}`);

    // ✅ Clean MIME type - remove codecs specification that backend might reject
    // e.g., "video/webm;codecs=vp8,opus" → "video/webm"
    let cleanMimeType = data.file.type;
    let filename = 'video.webm';

    if (cleanMimeType.includes(';')) {
      cleanMimeType = cleanMimeType.split(';')[0];
      logger.debug(`🧹 Cleaned video MIME type: "${data.file.type}" → "${cleanMimeType}"`);
    }

    // Determine filename based on clean MIME type
    if (cleanMimeType.includes('mp4')) {
      filename = 'video.mp4';
    } else if (cleanMimeType.includes('webm')) {
      filename = 'video.webm';
    }

    // ✅ Create new blob with clean MIME type (without codecs)
    const cleanBlob = new Blob([data.file], { type: cleanMimeType });
    logger.debug(`📋 Created clean video blob: type="${cleanBlob.type}", size=${(cleanBlob.size / 1024 / 1024).toFixed(2)} MB`);

    const formData = new FormData();
    formData.append('email_id', data.email_id);
    formData.append('test_id', data.test_id);
    formData.append('file', cleanBlob, filename); // ✅ Use clean blob instead of original
    logger.debug(`📹 FormData prepared with email_id, test_id, and file (${filename})`, `(${(cleanBlob.size / 1024 / 1024).toFixed(2)} MB)`);

    // Use httpClient for automatic correlation ID and cookie handling
    // Note: Must explicitly set Content-Type to undefined to let axios handle FormData
    const response = await httpClient.post<VideoEvaluationResponse>(
      '/ai-assessment/video-evaluation',
      formData,
      {
        headers: {
          'Content-Type': undefined
        },
        // Video analysis is synchronous and the backend allows up to 10 minutes.
        // The shared client timeout is 120 seconds, which aborts this request
        // while the server is still processing and leaves the browser with no
        // HTTP response/status to display. This timer also covers the upload,
        // so it allows 2 minutes on top of the backend's 10-minute limit.
        timeout: VIDEO_EVALUATION_TIMEOUT_MS,
      }
    );

    logger.info('✅ Video evaluation submitted successfully:', response.data);
    return response.data;
  } catch (error) {
    logger.error('Error submitting video evaluation:', error);
    throw error;
  }
};

/**
 * Submit final report with evaluations
 */
export const submitFinalReport = async (data: FinalReportRequest): Promise<FinalReportResponse> => {
  try {
    const response = await httpClient.post<FinalReportResponse>('/ai-assessment/final-report', data);
    return response.data;
  } catch (error) {
    logger.error('Error submitting final report:', error);
    throw error;
  }
};

// ==================== PROGRESSIVE AUDIO UPLOAD API ====================

/**
 * Helper function to extract simple question ID format from full question ID
 * Converts "SEC-2DE0-SAR-20260128174856-Q01" to "Q1"
 */
const extractSimpleQuestionId = (fullQuestionId: string): string => {
  // Extract the last part after the last hyphen
  const parts = fullQuestionId.split('-');
  const lastPart = parts[parts.length - 1]; // "Q01"

  // If it starts with Q, remove leading zeros from the number part
  if (lastPart.startsWith('Q')) {
    const numberPart = lastPart.substring(1); // "01"
    const normalizedNumber = Number.parseInt(numberPart, 10); // 1
    return `Q${normalizedNumber}`; // "Q1"
  }

  // If format doesn't match expected pattern, return as-is
  return lastPart;
};

export interface AudioUploadRequest {
  session_id: string;
  question_id: string;
  test_id: string;
  audio_file: File | Blob;
  return_next_question?: boolean; // If true, backend returns next question in response
  question_number?: number; // Global question number (Q1, Q2, ..., Q44)
}

export interface AudioUploadResponse {
  success: boolean;
  session_id: string;
  question_id: string;
  full_question_id?: string;
  status: string;
  message: string;
  converted: boolean;
  upload_id?: string;
  response_time_seconds?: string;
  next_question?: {
    question: {
      question_id: string;
      section_id: string;
      section_name: string;
      question_text: string;
      question_type?: string;
      expected_text?: string;
      difficulty?: string;
      time_limit?: number;
      requires_audio?: boolean;
      requires_video?: boolean;
      options?: string[];
      audio_url?: string;
      story_text?: string;
      is_last_question?: boolean;
      is_last_section?: boolean;
    };
    section: {
      section_id: string;
      section_name: string;
      instructions?: string;
      total_questions?: number;
      time_limit?: number;
    };
  };
}

/**
 * Upload audio file progressively for a specific question
 * Called after user records audio and clicks "Next Question"
 * Audio is uploaded before fetching the next question
 * Uses httpClient for automatic correlation ID tracking and cookie handling
 */
export const uploadAudio = async (data: AudioUploadRequest): Promise<AudioUploadResponse> => {
  try {
    logger.debug('🎙️ Uploading audio for question:', data.question_id);
    logger.debug(`📊 Audio file size: ${(data.audio_file.size / 1024).toFixed(2)} KB`);
    logger.debug(`📝 Audio file type: ${data.audio_file.type}`);
    if (data.return_next_question) {
      logger.debug('📋 return_next_question: true - Next question will be included in response');
    }

    // Use global question_number if provided, otherwise extract from question_id
    const simpleQuestionId = data.question_number
      ? `Q${data.question_number}`
      : extractSimpleQuestionId(data.question_id);

    if (data.question_number) {
      logger.debug(`📋 Using global question_number: ${data.question_number} → "${simpleQuestionId}"`);
    } else {
      logger.debug(`📋 Converting question_id: "${data.question_id}" → "${simpleQuestionId}"`);
    }

    // ✅ Clean MIME type - remove codecs specification that backend might reject
    // e.g., "audio/webm;codecs=opus" → "audio/webm"
    let cleanMimeType = data.audio_file.type;
    let filename = 'audio.webm';

    if (cleanMimeType.includes(';')) {
      cleanMimeType = cleanMimeType.split(';')[0];
      logger.debug(`🧹 Cleaned MIME type: "${data.audio_file.type}" → "${cleanMimeType}"`);
    }

    // Determine filename based on clean MIME type
    if (cleanMimeType.includes('wav')) {
      filename = 'audio.wav';
    } else if (cleanMimeType.includes('mp3')) {
      filename = 'audio.mp3';
    } else if (cleanMimeType.includes('webm')) {
      filename = 'audio.webm';
    }

    // ✅ Create new blob with clean MIME type (without codecs)
    const cleanBlob = new Blob([data.audio_file], { type: cleanMimeType });
    logger.debug(`📋 Created clean blob: type="${cleanBlob.type}", size=${(cleanBlob.size / 1024).toFixed(2)} KB`);

    const formData = new FormData();
    formData.append('session_id', data.session_id);
    formData.append('question_id', simpleQuestionId); // Use simple format
    formData.append('test_id', data.test_id);
    formData.append('audio_file', cleanBlob, filename); // ✅ Use clean blob instead of original

    // Add return_next_question parameter if provided
    if (data.return_next_question !== undefined) {
      formData.append('return_next_question', String(data.return_next_question));
    }

    logger.debug(`📋 Form data prepared with session_id, question_id (${simpleQuestionId}), test_id, audio_file (${filename})${data.return_next_question ? ', and return_next_question' : ''}`);

    // Use httpClient for automatic correlation ID and cookie handling
    // Note: Must explicitly set Content-Type to undefined to let axios handle FormData
    const response = await httpClient.post<AudioUploadResponse>(
      '/ai-assessment/audio/upload-progressive',
      formData,
      {
        headers: {
          'Content-Type': undefined
        }
      }
    );

    logger.info('✅ Audio uploaded successfully:', response.data);

    // Log if next question was included in response
    if (response.data.next_question) {
      logger.debug('📬 Next question received in response:', response.data.next_question.question.question_id);
    }

    return response.data;
  } catch (error) {
    logger.error('❌ Error uploading audio:', error);
    throw error;
  }
};

// ==================== AUDIO STATUS API ====================

export interface AudioStatusResponse {
  session_id: string;
  total_expected: number;
  completed: number;
  processing: number;
  failed: number;
  // Values the backend sends (careerbot-api english_assessment.py, get_audio_status).
  overall_status: 'completed' | 'partial' | 'not_started';
  questions: {
    [key: string]: 'completed' | 'processing' | 'pending' | 'failed';
  };
  missing: string[];
}

/**
 * Get audio processing status for a session
 * Checks how many audio files have been transcribed
 */
export const getAudioStatus = async (sessionId: string): Promise<AudioStatusResponse> => {
  try {
    logger.debug('📊 Checking audio status for session:', sessionId);

    const response = await httpClient.get<AudioStatusResponse>(
      `/ai-assessment/audio/status/${sessionId}`
    );

    logger.info(`✅ Audio status: ${response.data.completed}/${response.data.total_expected} complete (${response.data.processing} processing)`);
    return response.data;
  } catch (error) {
    logger.error('❌ Error getting audio status:', error);
    throw error;
  }
};

/**
 * True once no transcription is in flight and every expected question has a
 * final status (completed or failed). waitForAudioTranscriptions waits for
 * this before the evaluation, so an upload that is still arriving gets time.
 */
export const isAudioStatusSettled = (status: AudioStatusResponse): boolean =>
  status.total_expected > 0 &&
  status.processing === 0 &&
  status.completed + status.failed >= status.total_expected;

/**
 * Whether the summary panel may enable "Finish Assessment": nothing is being
 * transcribed. A failed or never-received answer does not change by waiting,
 * so it must not keep Finish disabled; the click path then reports it
 * (incompleteAudioMessage) instead of submitting. careerbot-api's evaluation
 * currently requires every transcript (allow_partial is reserved there).
 */
export const isAudioStatusFinishable = (status: AudioStatusResponse): boolean =>
  status.processing === 0;

export const AUDIO_STILL_PROCESSING_MESSAGE =
  'Audio transcriptions are still processing on the server. Please wait a moment and try again.';
export const AUDIO_TRANSCRIPTIONS_INCOMPLETE_MESSAGE =
  'Some audio transcriptions failed or are missing. Please record the affected answers again before finishing.';
export const AUDIO_STATUS_UNAVAILABLE_MESSAGE =
  'Unable to verify all audio transcriptions. Please check your connection and try again.';

/**
 * Answers without a usable transcript (failed or never received) once nothing
 * is processing; 0 while anything is still processing.
 */
export const countUnusableAudioAnswers = (status: AudioStatusResponse): number =>
  status.processing > 0 ? 0 : Math.max(0, status.total_expected - status.completed);

/** The key /audio/status uses for a global question number (careerbot-api: `Q{n:02d}`). */
export const audioStatusQuestionKey = (questionNumber: number): string =>
  `Q${String(questionNumber).padStart(2, '0')}`;

/**
 * True when the one unusable answer is `questionKey`, so the page that asks
 * that question can let the user record it again: /audio/upload-progressive
 * accepts the same question again and marks it completed once transcribed.
 */
export const isOnlyUnusableAnswer = (status: AudioStatusResponse, questionKey: string): boolean =>
  countUnusableAudioAnswers(status) === 1 &&
  (status.missing.includes(questionKey) || status.questions?.[questionKey] === 'failed') &&
  status.missing.every((key) => key === questionKey);

export const RERECORD_ANSWER_MESSAGE =
  'Your answer to this question could not be processed. Please record it again and click "Finish" to upload it.';

/**
 * Unusable answers that can no longer change: "failed" ones, except
 * `recoverableKey` (an answer the page can still have recorded again). An
 * answer with no status yet (careerbot-api "pending") is not final: it may
 * still arrive after waitForAudioTranscriptions' short grace.
 */
export const countFinalFailedAudioAnswers = (status: AudioStatusResponse, recoverableKey?: string | null): number =>
  countUnusableAudioAnswers(status) === 0
    ? 0
    : Math.max(0, status.failed - (recoverableKey && status.questions?.[recoverableKey] === 'failed' ? 1 : 0));

/** Unusable answers with no final status yet (not "failed"): they may still arrive. */
export const countNotArrivedAudioAnswers = (status: AudioStatusResponse): number =>
  Math.max(0, countUnusableAudioAnswers(status) - status.failed);

export const audioNotArrivedMessage = (notArrived: number, total: number): string =>
  `${notArrived} of ${total} audio answer${notArrived === 1 ? ' has' : 's have'} not reached the server yet, so nothing was submitted. ` +
  'Please wait a moment and click "Finish Assessment" again. If this keeps happening, please contact support.';

export const incompleteAudioMessage = (unusable: number, total: number): string =>
  `${unusable} of ${total} audio answer${unusable === 1 ? '' : 's'} could not be transcribed or did not reach the server. ` +
  'The evaluation needs every answer, so the assessment cannot be submitted. ' +
  'These answers cannot be recorded again from this page. Please contact support.';

/**
 * Before the audio evaluation, wait until the server's transcriptions settle
 * (the summary panel's last poll can be stale when the user clicks Finish).
 * Returns the last verified status. An answer that is not processing and has
 * no status yet gets a short grace
 * (missingGraceAttempts polls that see it, failed status calls in between do
 * not reset it) to arrive, not the whole wait. Processing and unverifiable
 * status both fail closed; failed or missing answers are returned to the
 * caller, which blocks submission before any evaluation work begins.
 * `reuploaded` lists answers sent again: the server keeps their old "failed"
 * status until the new transcription finishes, so "failed" is waited on (up
 * to `attempts`) for them.
 */
export const waitForAudioTranscriptions = async (
  sessionId: string,
  { attempts = 20, delayMs = 3000, missingGraceAttempts = 3, reuploaded = [] }:
    { attempts?: number; delayMs?: number; missingGraceAttempts?: number; reuploaded?: string[] } = {},
): Promise<AudioStatusResponse> => {
  let lastStatus: AudioStatusResponse | null = null;
  let idleMissingPolls = 0;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const status = await getAudioStatus(sessionId);
      lastStatus = status;
      const awaitingReupload = reuploaded.some((key) => status.questions?.[key] === 'failed');
      if (isAudioStatusSettled(status) && !awaitingReupload) {
        logger.info(`✅ Audio transcriptions settled: ${status.completed}/${status.total_expected} completed, ${status.failed} failed`);
        return status;
      }
      idleMissingPolls = status.processing === 0 && !awaitingReupload ? idleMissingPolls + 1 : 0;
      if (idleMissingPolls >= missingGraceAttempts) break;
      logger.info(
        `⏳ Waiting for audio transcriptions (${status.completed}/${status.total_expected} complete, ${status.processing} processing)`
      );
    } catch (statusError) {
      lastStatus = null; // an older "processing" result is no longer evidence
      logger.warn('⚠️ Audio status check failed; retrying:', statusError);
    }
    if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  if (lastStatus && lastStatus.processing > 0) throw new Error(AUDIO_STILL_PROCESSING_MESSAGE);
  if (!lastStatus) throw new Error(AUDIO_STATUS_UNAVAILABLE_MESSAGE);
  logger.warn('⚠️ Audio transcriptions did not all complete');
  return lastStatus;
};

// ==================== AUDIO EVALUATION API ====================

export interface AudioEvaluationRequest {
  session_id: string;
  email_id: string;
  test_id: string;
  allow_partial?: boolean; // Allow partial evaluation even if some audio files are missing
}

export interface AudioEvaluationResponse {
  status: string;
  message?: string;
  audio_evaluation_id?: string;
  evaluation?: {
    [key: string]: unknown;
  };
  missing_sections?: string[];
}

/**
 * Evaluate audio for a session
 * Called after uploading audio to evaluate transcripts from cache
 * Passes session_id, email_id, test_id in request body
 * Uses httpClient for automatic correlation ID tracking and cookie handling
 */
export const evaluateAudio = async (data: AudioEvaluationRequest): Promise<AudioEvaluationResponse> => {
  try {
    logger.debug('📊 Evaluating audio for session:', data.session_id);
    logger.debug('📊 Email ID:', data.email_id);
    logger.debug('📊 Test ID:', data.test_id);

    // Use httpClient for automatic correlation ID and cookie handling
    const response = await httpClient.post<AudioEvaluationResponse>(
      '/ai-assessment/audio/evaluate',
      {
        session_id: data.session_id,
        email_id: data.email_id,
        test_id: data.test_id,
        allow_partial: data.allow_partial ?? false,
      }
    );

    logger.info('✅ Audio evaluation completed:', response.data);
    return response.data;
  } catch (error) {
    logger.error('❌ Error evaluating audio:', error);
    throw error;
  }
};

// ==================== DOWNLOAD PDF REPORT API ====================

/**
 * Download assessment report as PDF
 * @param testId - The test ID to download the report for
 * @returns Blob of the PDF file
 */
export interface EvaluateMcqRequest {
  test_id: string;
  email_id: string;
  answers: Record<string, string>;
}

export interface EvaluateMcqResponse {
  mcq_evaluation_id?: string;
  [key: string]: unknown;
}

export const evaluateMcq = async (data: EvaluateMcqRequest): Promise<EvaluateMcqResponse> => {
  try {
    const response = await httpClient.post<EvaluateMcqResponse>('/ai-assessment/mcq-evaluation', data);
    return response.data;
  } catch (error) {
    logger.error('❌ Error evaluating MCQ:', error);
    throw error;
  }
};

export const downloadReportPdf = async (testId: string): Promise<Blob> => {
  try {
    logger.debug('📥 Downloading PDF report for test_id:', testId);

    const response = await httpClient.get<Blob>(`/ai-assessment/reports/${testId}/download-pdf`, {
      responseType: 'blob',
    });

    logger.info('✅ PDF download successful');
    return response.data;
  } catch (error) {
    logger.error('❌ Error downloading PDF report:', error);
    throw error;
  }
};
