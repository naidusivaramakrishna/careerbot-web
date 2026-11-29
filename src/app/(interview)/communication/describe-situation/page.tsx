'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { useVideoRecording } from '@/modules/assessment-runner/kit/VideoRecordingContext';
import {
  submitVideoEvaluation,
  getCurrentQuestion,
  uploadAudio,
  evaluateAudio,
  completeSession,
  evaluateMcq,
  waitForAudioTranscriptions,
  countUnusableAudioAnswers,
  countFinalFailedAudioAnswers,
  countNotArrivedAudioAnswers,
  audioNotArrivedMessage,
  incompleteAudioMessage,
  AUDIO_STILL_PROCESSING_MESSAGE,
  audioStatusQuestionKey,
  isOnlyUnusableAnswer,
  RERECORD_ANSWER_MESSAGE,
} from '@/modules/candidate-features/practice/communicationApi';
import type { AudioStatusResponse, CurrentQuestionResponse } from '@/modules/candidate-features/practice/communicationApi';
import { getProfile } from '@/modules/candidate-features/profile/userApi';
import logger from '@/modules/foundation/logger/logger';
import { validateAudioBlob, formatDuration, formatFileSize } from '@/modules/assessment-runner/kit/audioUtils';
import { shouldShowSectionStartModal, useSectionQuestionNumber } from '@/modules/candidate-features/practice/communication/components/sectionResume';

const AudioRecorder = dynamic(() => import('@/modules/candidate-features/practice/communication/components/AudioRecorder'), { loading: () => <div className="flex items-center justify-center p-8"><div className="animate-pulse">Loading...</div></div>, ssr: false });
const AssessmentSidebar = dynamic(() => import('@/modules/candidate-features/practice/communication/components/AssessmentSidebar'), { loading: () => <div className="hidden h-full w-56 shrink-0 bg-gray-100 animate-pulse lg:block xl:w-60" /> });
const SectionStartModal = dynamic(() => import('@/modules/candidate-features/practice/communication/components/SectionStartModal'), { loading: () => null });
const AssessmentSummaryPanel = dynamic(() => import('@/modules/candidate-features/practice/communication/components/AssessmentSummaryPanel'), { loading: () => null, ssr: false });
const QuestionProgressBar = dynamic(() => import('@/modules/candidate-features/practice/communication/components/QuestionProgressBar'), { loading: () => <div className="mb-3 h-12 shrink-0 rounded-xl border border-gray-200 bg-white animate-pulse" /> });

// Times this page's own answer may be recorded again after the server could not transcribe it.
const MAX_ANSWER_RERECORDS = 2;
// Finish clicks that may wait again for answers with no status yet before the final stop.
const MAX_NOT_ARRIVED_RETRIES = 3;
// /audio/status always reports the describe-situation answer as Q44 (careerbot-api), like q_44_completed below.
const OWN_ANSWER_STATUS_KEY = audioStatusQuestionKey(44);

export default function SituationExplainingPage() {
  const router = useRouter();
  const [showModal, setShowModal] = useState(shouldShowSectionStartModal);
  const [resumeOnReload] = useState(() => !shouldShowSectionStartModal());
  const [currentQuestion, setCurrentQuestion] = useState<CurrentQuestionResponse | null>(null);
  const [recordedAudio, setRecordedAudio] = useState<Blob | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [, setValidationWarning] = useState('');
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [answerRerecords, setAnswerRerecords] = useState(0);
  const [notArrivedRetries, setNotArrivedRetries] = useState(0);
  // The recording already uploaded: reopening the closed panel must not send it again.
  const [uploadedAudio, setUploadedAudio] = useState<Blob | null>(null);
  const { stopRecording } = useVideoRecording();

  // ✅ Track section-specific question number for display only (1 of 1 for "Situation Explaining")
  // Note: currentQuestion.question_number remains global for backend upload API
  const [sectionQuestionNumber] = useSectionQuestionNumber('describe-situation', resumeOnReload);
  const SECTION_TOTAL_QUESTIONS = 1; // Total questions in this section

  // Fetch current question from API
  const fetchCurrentQuestion = async () => {
    setLoading(true);
    setError('');
    setCurrentQuestion(null);
    setRecordedAudio(null);

    try {
      const sessionId = localStorage.getItem('session_id');
      if (!sessionId) throw new Error('Session ID not found');

      const response = await getCurrentQuestion(sessionId);
      // ✅ Normalize section name to match backend's naming
      setCurrentQuestion({
        ...response,
        section_name: 'Describe Situation', // Backend uses this name
      });
      logger.info('Situation Explaining - Loaded question:', response.question_id);
      logger.info('Question text:', response.question_text);
    } catch (err) {
      logger.error('Failed to fetch question:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch question');
    } finally {
      setLoading(false);
    }
  };

  const handleStartSection = async () => {
    setShowModal(false);
    await fetchCurrentQuestion();
  };

  useEffect(() => {
    if (resumeOnReload && !showModal && localStorage.getItem('test_start_date')) void fetchCurrentQuestion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeOnReload, showModal]);

  const handleRecordingComplete = async (audioBlob: Blob) => {
    // ✅ Validate audio before saving
    logger.info('🔍 Validating audio recording...');
    const validation = await validateAudioBlob(audioBlob);

    logger.info('📊 Audio validation result:', {
      isValid: validation.isValid,
      duration: formatDuration(validation.duration),
      hasSound: validation.hasSound,
      size: formatFileSize(audioBlob.size),
      error: validation.error,
      warning: validation.warning,
    });

    // Show error if audio is invalid
    if (!validation.isValid) {
      setError('');
      setValidationWarning('');
      alert(`⚠️ Invalid Recording!\n\n${validation.error}\n\nPlease record again.`);
      return; // Don't save invalid audio
    }

    // Show warning if audio is valid but concerning
    if (validation.warning) {
      setValidationWarning(validation.warning);
      logger.warn('⚠️', validation.warning);
    } else {
      setValidationWarning('');
    }

    // Clear any previous errors
    setError('');

    setRecordedAudio(audioBlob);
    logger.info(`✅ Valid audio saved (${formatDuration(validation.duration)}, ${formatFileSize(audioBlob.size)})`);

    // IMPORTANT: Don't save to sessionStorage to avoid quota exceeded error
    // Real audio recordings are large (~88KB WebM) and will fill up sessionStorage quickly
    // We only need to keep in state for immediate upload via progressive API
  };

  const handleRecordingError = (message: string) => {
    alert(message);
  };

  // Step 1: Upload current question audio and open summary panel
  const handleUploadCurrentAudio = async () => {
    if (!recordedAudio) {
      alert('Please record your answer before finishing.');
      return;
    }
    if (recordedAudio === uploadedAudio) {
      setIsPanelOpen(true);
      return;
    }

    setIsSubmitting(true);

    try {
      const testId = localStorage.getItem('test_id');
      const sessionId = localStorage.getItem('session_id');

      if (!testId || !sessionId) {
        logger.error('Missing test_id or session_id');
        alert('Missing required information. Please start the assessment again.');
        setIsSubmitting(false);
        return;
      }

      if (!currentQuestion?.question_id || !recordedAudio) {
        logger.error('Missing question_id or recordedAudio');
        alert('Cannot submit: Missing audio recording or question information.');
        setIsSubmitting(false);
        return;
      }

      // ==================== Upload Audio Only ====================
      logger.info('📤 Uploading audio for final question...');

      if (recordedAudio.size === 0 || recordedAudio.size < 100) {
        const errorMsg = `Audio recording is empty or too small (${recordedAudio.size} bytes). Please record your answer again.`;
        logger.error(errorMsg);
        alert(errorMsg);
        setIsSubmitting(false);
        return;
      }

      const uploadResponse = await uploadAudio({
        session_id: sessionId,
        question_id: currentQuestion.question_id,
        test_id: testId,
        audio_file: recordedAudio,
        return_next_question: false,
        question_number: currentQuestion.question_number,
      });

      logger.info('✅ Audio uploaded successfully');

      if (!uploadResponse || !uploadResponse.success) {
        const errorMsg = `Audio upload failed. Response: ${JSON.stringify(uploadResponse)}`;
        logger.error(errorMsg);
        alert(errorMsg);
        setIsSubmitting(false);
        return;
      }

      // Mark question as completed in sessionStorage for Assessment Summary Panel
      sessionStorage.setItem(`q_44_completed`, 'true');
      setUploadedAudio(recordedAudio);
      logger.info('✅ Marked question 44 as completed');

      // Stop the timer as soon as the panel opens — assessment questions are all done
      const startDate = localStorage.getItem('test_start_date');
      if (startDate) localStorage.setItem('assessment_start_time', startDate);
      localStorage.removeItem('test_start_date');

      // Open the summary panel
      setIsSubmitting(false);
      setIsPanelOpen(true);
      logger.info('✅ Audio uploaded. Opening assessment summary panel...');

    } catch (error) {
      logger.error('❌ Error uploading audio:', error);
      alert('Failed to upload audio. Please try again.');
      setIsSubmitting(false);
    }
  };

  // Step 2: Complete session and run evaluations (called from panel)
  const handleFinalSubmit = async () => {
    setIsSubmitting(true);

    try {
      const profile = await getProfile();
      const emailId = profile?.email;
      const testId = localStorage.getItem('test_id');
      const sessionId = localStorage.getItem('session_id');

      if (!emailId || !testId || !sessionId) {
        logger.error('Missing email, test_id, or session_id');
        alert('Missing required information. Please start the assessment again.');
        setIsSubmitting(false);
        return;
      }

      // ==================== STEP 0: Audio transcriptions ====================
      // Before any submission: wait for the transcriptions (the panel's last poll
      // can be stale), and stop when an answer failed or never arrived. The
      // evaluation would refuse it, and session completion, MCQ and the long
      // video analysis would run again on every retry.
      const ownAnswerKey = currentQuestion ? OWN_ANSWER_STATUS_KEY : null;
      let audioStatus: AudioStatusResponse | null;
      try {
        audioStatus = await waitForAudioTranscriptions(sessionId, {
          reuploaded: ownAnswerKey && answerRerecords > 0 ? [ownAnswerKey] : [],
        });
      } catch (statusError) {
        alert(statusError instanceof Error ? statusError.message : AUDIO_STILL_PROCESSING_MESSAGE);
        setIsSubmitting(false);
        return;
      }
      const unusableAudio = audioStatus ? countUnusableAudioAnswers(audioStatus) : 0;
      if (audioStatus && unusableAudio > 0) {
        const canRerecord = !!ownAnswerKey && answerRerecords < MAX_ANSWER_RERECORDS;
        const notArrived = countNotArrivedAudioAnswers(audioStatus);
        if (
          notArrived > 0 &&
          notArrivedRetries < MAX_NOT_ARRIVED_RETRIES &&
          countFinalFailedAudioAnswers(audioStatus, canRerecord ? ownAnswerKey : null) === 0
        ) {
          // No answer failed for good; some have no status yet and may still
          // arrive. Retryable (bounded), like a processing answer: the camera
          // keeps recording and the panel stays open for another Finish.
          setNotArrivedRetries((n) => n + 1);
          alert(audioNotArrivedMessage(notArrived, audioStatus.total_expected));
          setIsSubmitting(false);
          return;
        }
        if (canRerecord && ownAnswerKey && isOnlyUnusableAnswer(audioStatus, ownAnswerKey)) {
          // Only this page's answer is unusable: record it again here (the
          // assessment goes on, so the camera keeps recording).
          setAnswerRerecords((n) => n + 1);
          setNotArrivedRetries(0); // the new upload gets its own waits
          setRecordedAudio(null);
          sessionStorage.removeItem('q_44_completed');
          setIsPanelOpen(false);
          alert(RERECORD_ANSWER_MESSAGE);
          setIsSubmitting(false);
          return;
        }
        // Final: release the camera, mic and recorder before stopping here.
        try {
          await stopRecording();
        } catch (stopError) {
          logger.warn('⚠️ Could not stop video recording:', stopError);
        }
        const blockedMessage = incompleteAudioMessage(unusableAudio, audioStatus.total_expected);
        alert(blockedMessage);
        // No partial submission (allow_partial stays false): close the panel and
        // show the reason in place of the recorder, whose recording has ended.
        setIsPanelOpen(false);
        setError(blockedMessage);
        setIsSubmitting(false);
        return;
      }

      // ==================== STEP 1: Complete Session ====================
      logger.info('📋 STEP 1: Completing session...');

      try {
        const completeResponse = await completeSession(sessionId);
        logger.info('✅ STEP 1 Complete: Session completed successfully:', completeResponse);
      } catch (completeError) {
        logger.error('❌ STEP 1 Failed: Complete session error:', completeError);
        // Continue anyway - session might already be complete
        logger.warn('⚠️ Continuing despite complete session error...');
      }

      // ==================== STEP 1.5: MCQ Evaluation ====================
      logger.info('📊 STEP 1.5: Evaluating MCQ answers (Jumbled Sentences, Sentence Completion, Story Listen Facts)...');

      try {
        // Collect MCQ answers from sessionStorage
        const textAnswersStr = sessionStorage.getItem('text_answers');

        if (textAnswersStr) {
          const textAnswers = JSON.parse(textAnswersStr);
          const totalAnswers = Object.keys(textAnswers).length;

          logger.info(`📝 Found ${totalAnswers} MCQ answers in sessionStorage`);

          // Filter to only include JUM, SCM, and SLF sections
          const mcqAnswers: { [key: string]: string } = {};
          Object.entries(textAnswers).forEach(([questionId, answer]) => {
            // Check if question ID contains JUM, SCM, or SLF section codes
            if (questionId.includes('-JUM-') || questionId.includes('-SCM-') || questionId.includes('-SLF-')) {
              mcqAnswers[questionId] = answer as string;
            }
          });

          const mcqCount = Object.keys(mcqAnswers).length;
          logger.info(`📝 Filtered ${mcqCount} MCQ answers for evaluation (JUM + SCM + SLF)`);

          if (mcqCount > 0) {
            // Call MCQ evaluation API
            const mcqEvalResponse = await evaluateMcq({
              test_id: testId,
              email_id: emailId,
              answers: mcqAnswers,
            });

            logger.info('✅ STEP 1.5 Complete: MCQ evaluation successful:', mcqEvalResponse);

            const r = mcqEvalResponse as Record<string, unknown>;
            const mcqEvalId =
              mcqEvalResponse.mcq_evaluation_id ||
              (r.data as Record<string, unknown>)?.mcq_evaluation_id as string |undefined ||
              r.evaluation_id as string | undefined;
            if (mcqEvalId) {
              localStorage.setItem('mcq_evaluation_id', mcqEvalId);
              logger.info('✅ Stored mcq_evaluation_id:', mcqEvalId);
            } else {
              logger.warn('⚠️ mcq_evaluation_id not found in response:', mcqEvalResponse);
            }
          } else {
            logger.warn('⚠️ No MCQ answers found for JUM, SCM, or SLF sections');
          }
        } else {
          logger.warn('⚠️ No text_answers found in sessionStorage');
        }
      } catch (mcqError) {
        logger.error('❌ STEP 1.5 Failed: MCQ evaluation error:', mcqError);
        // MCQ evaluation failure should not block the rest of the flow
        logger.warn('⚠️ Continuing despite MCQ evaluation error...');
      }

      // ==================== Prepare Video Blob ====================
      logger.info('🎥 Stopping video recording...');
      const videoBlob = await stopRecording();

      if (!videoBlob) {
        logger.warn('No video recording found - will skip video evaluation');
      } else {
        logger.info(`Video blob retrieved: ${(videoBlob.size / 1024 / 1024).toFixed(2)} MB`);
      }

      // ==================== STEP 2: Parallel Evaluations ====================
      logger.info('📊 STEP 2: Running audio and video evaluations in parallel...');

      const evaluationPromises = [];

      // Audio evaluation with 2 retries — getAudioStatus confirmed 25/25 but the evaluate
      // endpoint reads from a different data source that may lag by a few seconds.
      const audioEvalPromise = (async () => {
        const MAX_RETRIES = 2;
        const RETRY_DELAY_MS = 3000;

        // Too few recordings for an evaluation: final, so not retried as "still processing".
        class InsufficientAudioError extends Error {}

        const isIncompleteError = (err: unknown): boolean => {
          if (err instanceof InsufficientAudioError) return false;
          const e = err as { response?: { data?: { error?: string } }; message?: string };
          const msg = (e?.message || '').toLowerCase();
          return (
            e?.response?.data?.error === 'Incomplete submission' ||
            msg.includes('complete all') ||
            msg.includes('audio questions') ||
            msg.includes('progressive audio')
          );
        };

        for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
          try {
            const audioEvalResponse = await evaluateAudio({
              session_id: sessionId,
              email_id: emailId,
              test_id: testId,
              // A final assessment requires every expected transcription.
              allow_partial: false,
            });

            logger.info('✅ Audio evaluation completed:', audioEvalResponse.status);

            if (audioEvalResponse.status === 'insufficient' || audioEvalResponse.status === 'partial') {
              const missing = audioEvalResponse.missing_sections?.length || 0;
              throw new InsufficientAudioError(`Missing ${missing} audio recordings. Please complete all sections.`);
            }

            if (audioEvalResponse.audio_evaluation_id) {
              localStorage.setItem('audio_evaluation_id', audioEvalResponse.audio_evaluation_id);
              logger.info('✅ Stored audio_evaluation_id:', audioEvalResponse.audio_evaluation_id);
            }

            return { type: 'audio' as const, success: true, data: audioEvalResponse };
          } catch (audioError: unknown) {
            if (isIncompleteError(audioError) && attempt < MAX_RETRIES) {
              logger.warn(`⚠️ Evaluate endpoint not yet consistent (attempt ${attempt + 1}/${MAX_RETRIES + 1}), retrying in ${RETRY_DELAY_MS / 1000}s...`);
              await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
              continue;
            }

            logger.error('❌ Audio evaluation failed:', audioError);

            if (isIncompleteError(audioError)) {
              // STEP 0 saw every transcript (or could not read the status), so
              // this is usually the evaluate endpoint lagging behind.
              throw new Error(
                `Not every audio answer has a transcript on the server yet.\n\nPlease wait a moment and click "Finish Assessment" again. If this message repeats, a recording could not be processed.`
              );
            }

            const e = audioError as { message?: string };
            return { type: 'audio' as const, success: false, error: e.message || 'Audio evaluation failed' };
          }
        }
        return { type: 'audio' as const, success: false, error: 'Audio evaluation failed after retries' };
      })();

      evaluationPromises.push(audioEvalPromise);

      // Video evaluation promise (only if we have video)
      if (videoBlob && videoBlob.size > 0) {
        const videoEvalPromise = submitVideoEvaluation({
          email_id: emailId,
          test_id: testId,
          file: videoBlob,
        })
          .then((videoEvalResponse) => {
            logger.info('✅ Video evaluation completed');

            const videoEvalId = videoEvalResponse.data?.video_evaluation_id || videoEvalResponse.evaluation_id;
            if (videoEvalId) {
              localStorage.setItem('video_evaluation_id', videoEvalId);
              logger.info('✅ Stored video_evaluation_id:', videoEvalId);
            }

            return { type: 'video', success: true, data: videoEvalResponse };
          })
          .catch((videoError) => {
            logger.error('❌ Video evaluation failed:', videoError);
            return { type: 'video', success: false, error: videoError.message || 'Video evaluation failed' };
          });

        evaluationPromises.push(videoEvalPromise);
      } else {
        logger.warn('⚠️ Skipping video evaluation - no valid video blob');
      }

      // Wait for all evaluations to complete
      try {
        const results = await Promise.all(evaluationPromises);
        logger.info('✅ STEP 2 Complete: All evaluations finished');

        // Check if audio evaluation failed critically
        const audioResult = results.find(r => r.type === 'audio');
        if (audioResult && !audioResult.success) {
          const errorMsg = 'error' in audioResult ? audioResult.error : 'Audio evaluation failed';
          alert(errorMsg);
          setIsSubmitting(false);
          return;
        }

        // Video failure is non-critical
        const videoResult = results.find(r => r.type === 'video');
        if (videoResult && !videoResult.success) {
          const errorMsg = 'error' in videoResult ? videoResult.error : 'Video evaluation failed';
          logger.warn('⚠️ Video evaluation failed but continuing:', errorMsg);
        }

      } catch (evalError) {
        logger.error('❌ STEP 2 Failed: Evaluation error:', evalError);
        alert(evalError instanceof Error ? evalError.message : 'Evaluation failed');
        setIsSubmitting(false);
        return;
      }

      // Navigate to feedback page
      logger.info('✅ All steps complete! Navigating to feedback page...');
      router.push('/communication/feedback');

    } catch (error) {
      logger.error('❌ Error during final submission:', error);
      alert('Failed to submit. Please try again.');
      setIsSubmitting(false);
    }
  };

  // Default guidelines for situation explaining
  const guidelines = [
    'You have 60 seconds to record your response',
    'Describe the situation clearly',
    'Explain what the challenge was',
    'Describe the actions you took',
    'Explain the outcome or result',
    'Reflect on what you learned',
  ];

  return (
    <>
      {/* START MODAL */}
      <SectionStartModal
        open={showModal}
        onStart={handleStartSection}
        title="Section 7: Describe Situation"
        subtitle="Explain the given situation clearly and comprehensively"
        questions={1}
        // duration="1 min"
        instructions={[
          'Read the situation prompt carefully',
          'Think about your response before recording',
          'Click "Start Recording" when ready',
          'Explain the situation clearly within 1 minute',
          'Click "Finish Assessment" when done',
        ]}
      />

      <div className="flex h-full min-h-0 overflow-hidden bg-gray-50">
        <AssessmentSidebar currentSectionId={7} />

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-4 py-3 lg:px-6 lg:py-4">

          {/* Section Header */}
          <div className="mb-2 shrink-0">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Section 7 of 7</p>
            <h1 className="text-lg font-bold text-gray-900">
              {currentQuestion?.section_name || 'Describe Situation'}
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Explain the given situation clearly and comprehensively.
            </p>
          </div>

          <QuestionProgressBar
            currentQuestion={sectionQuestionNumber}
            totalQuestions={SECTION_TOTAL_QUESTIONS}
            className="mb-3 shrink-0"
          />

          {error ? (
            <div className="px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
              {error}
            </div>
          ) : loading || !currentQuestion ? (
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden lg:grid-cols-2">
              <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div className="h-3 w-24 animate-pulse rounded bg-gray-100" />
                  <div className="h-6 w-14 animate-pulse rounded-full bg-gray-100" />
                </div>
                <div className="space-y-2">
                  <div className="h-4 w-full animate-pulse rounded bg-gray-100" />
                  <div className="h-4 w-5/6 animate-pulse rounded bg-gray-100" />
                  <div className="h-4 w-3/4 animate-pulse rounded bg-gray-100" />
                </div>
              </div>
              <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                <div className="h-full min-h-48 animate-pulse rounded-xl bg-gray-100" />
              </div>
            </div>
          ) : (
            <>
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 assessment-scroll lg:grid-cols-2">
                {/* Situation Card */}
                <div className="min-h-0 overflow-y-auto assessment-scroll rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Situation</p>
                    <span className="text-xs font-semibold text-[#2557a7] bg-[#2557a7]/8 px-2.5 py-0.5 rounded-full">
                      1 / 1
                    </span>
                  </div>

                  <p className="mb-3 text-base font-medium leading-relaxed text-gray-900">
                    {currentQuestion.question_text}
                  </p>

                  <div className="rounded-xl border border-[#2557a7]/15 bg-[#2557a7]/4 p-3">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2.5">Response Guidelines</p>
                    <ul className="space-y-1.5">
                      {guidelines.map((point, index) => (
                        <li key={index} className="flex items-start gap-2 text-xs font-medium text-gray-700">
                          <span className="w-4 h-4 bg-[#2557a7] text-white rounded flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                            {index + 1}
                          </span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Recorder Card */}
                <div className="flex min-h-0 items-center justify-center overflow-y-auto assessment-scroll rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
                  <AudioRecorder
                    key={`${currentQuestion.question_id}-${answerRerecords}`}
                    onRecordingComplete={handleRecordingComplete}
                    onRecordingError={handleRecordingError}
                    maxDuration={currentQuestion.time_limit || 60}
                    disabled={!!recordedAudio}
                  />
                </div>
              </div>

              <div className="mt-3 flex shrink-0 justify-end">
                <button
                  type="button"
                  onClick={handleUploadCurrentAudio}
                  disabled={!recordedAudio || isSubmitting}
                  className={`px-8 py-3 rounded-xl font-semibold text-sm transition-colors flex items-center gap-2 ${
                    recordedAudio && !isSubmitting
                      ? 'bg-[#2557a7] hover:bg-[#1e4a94] text-white'
                      : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Uploading…
                    </>
                  ) : (
                    'Finish →'
                  )}
                </button>
              </div>
            </>
          )}
        </main>
      </div>

      {/* Assessment Summary Panel */}
      <AssessmentSummaryPanel
        isOpen={isPanelOpen}
        onFinish={handleFinalSubmit}
        onClose={() => setIsPanelOpen(false)}
        isSubmitting={isSubmitting}
      />
    </>
  );
}
