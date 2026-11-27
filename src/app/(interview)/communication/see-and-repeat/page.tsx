'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  getCurrentQuestion,
  getNextQuestion,
  uploadAudio,
  CurrentQuestionResponse,
} from '@/modules/candidate-features/practice/communicationApi';
import logger from '@/modules/foundation/logger/logger';
import { validateAudioBlob, formatDuration, formatFileSize } from '@/modules/assessment-runner/kit/audioUtils';
import { shouldShowSectionStartModal, useSectionQuestionNumber } from '@/modules/candidate-features/practice/communication/components/sectionResume';

// ✅ Lazy load heavy components for faster route transitions
const AudioRecorder = dynamic(() => import('@/modules/candidate-features/practice/communication/components/AudioRecorder'), {
  loading: () => (
    <div className="flex items-center justify-center p-8">
      <div className="w-5 h-5 border-2 border-[#2557a7] border-t-transparent rounded-full animate-spin" />
    </div>
  ),
  ssr: false,
});

const AssessmentSidebar = dynamic(() => import('@/modules/candidate-features/practice/communication/components/AssessmentSidebar'), {
  loading: () => <div className="hidden h-full w-56 shrink-0 border-r border-gray-200 bg-white animate-pulse lg:block xl:w-60" />,
});

const SectionStartModal = dynamic(() => import('@/modules/candidate-features/practice/communication/components/SectionStartModal'), {
  loading: () => null,
});

const QuestionProgressBar = dynamic(() => import('@/modules/candidate-features/practice/communication/components/QuestionProgressBar'), {
  loading: () => <div className="mb-3 h-12 shrink-0 rounded-xl border border-gray-200 bg-white animate-pulse" />,
});

export default function AssessmentMain() {
  const router = useRouter();

  const [showModal, setShowModal] = useState(shouldShowSectionStartModal);
  const [resumeOnReload] = useState(() => !shouldShowSectionStartModal());
  const [currentQuestion, setCurrentQuestion] = useState<CurrentQuestionResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [, setValidationWarning] = useState('');

  const [sectionQuestionNumber, setSectionQuestionNumber] = useSectionQuestionNumber('see-and-repeat', resumeOnReload);
  const SECTION_TOTAL_QUESTIONS = 8;

  const [audioRecordings, setAudioRecordings] = useState<{ [questionId: string]: Blob }>({});

  // ================= FIRST QUESTION =================
  const fetchCurrentQuestion = async () => {
    setLoading(true);
    setError('');

    try {
      const sessionId = localStorage.getItem('session_id');
      if (!sessionId) throw new Error('Session ID not found');

      const response = await getCurrentQuestion(sessionId);
      setCurrentQuestion(response);
      logger.info('➡️ Now showing question:', response.question_id);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to fetch question');
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStartSection = async () => {
    setShowModal(false);
    setSectionQuestionNumber(1);
    await fetchCurrentQuestion();
  };

  useEffect(() => {
    if (resumeOnReload && !showModal && localStorage.getItem('test_start_date')) {
      void fetchCurrentQuestion();
    }
    // Resume only after a reload has initialized the page without the modal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeOnReload, showModal]);

  // ================= RECORD AUDIO =================
  const handleRecordingComplete = async (blob: Blob) => {
    if (!currentQuestion?.question_id) return;

    logger.info('🔍 Validating audio recording...');
    const validation = await validateAudioBlob(blob);

    logger.info('📊 Audio validation result:', {
      isValid: validation.isValid,
      duration: formatDuration(validation.duration),
      hasSound: validation.hasSound,
      size: formatFileSize(blob.size),
      error: validation.error,
      warning: validation.warning,
    });

    if (!validation.isValid) {
      setError('');
      setValidationWarning('');
      alert(`⚠️ Invalid Recording!\n\n${validation.error}\n\nPlease record again.`);
      return;
    }

    if (validation.warning) {
      setValidationWarning(validation.warning);
      logger.warn('⚠️', validation.warning);
    } else {
      setValidationWarning('');
    }

    setError('');
    setAudioRecordings((prev) => ({
      ...prev,
      [currentQuestion.question_id]: blob,
    }));

    logger.info(`✅ Valid audio saved (${formatDuration(validation.duration)}, ${formatFileSize(blob.size)})`);
  };

  const handleRecordingError = (message: string) => {
    alert(message);
  };

  // ================= NEXT QUESTION =================
  const handleNext = async () => {
    if (!currentQuestion?.question_id) {
      logger.warn('⚠️ No current question, cannot proceed');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const sessionId = localStorage.getItem('session_id');
      const testId = localStorage.getItem('test_id');

      logger.info('🔍 ===== Preparing to upload audio =====');
      logger.info('  📋 session_id:', sessionId || 'MISSING');
      logger.info('  📋 test_id:', testId || 'MISSING');
      logger.info('  📋 question_id:', currentQuestion.question_id);
      logger.info('  📋 question_number:', currentQuestion.question_number || 'MISSING');

      if (!sessionId) throw new Error('Session ID not found. Please restart the assessment.');
      if (!testId) throw new Error('Test ID not found. Please restart the assessment.');

      const audioBlob = audioRecordings[currentQuestion.question_id];

      if (!audioBlob) {
        logger.error('❌ No audio recording found for question:', currentQuestion.question_id);
        throw new Error('No audio recording found. Please record your answer first.');
      }

      logger.info('  📋 audio_file size:', `${(audioBlob.size / 1024).toFixed(2)} KB`);
      logger.info('  📋 audio_file type:', audioBlob.type);
      logger.info('🔍 ===== All parameters validated, calling API =====');

      const uploadResponse = await uploadAudio({
        session_id: sessionId,
        question_id: currentQuestion.question_id,
        test_id: testId,
        audio_file: audioBlob,
        return_next_question: true,
        question_number: currentQuestion.question_number,
      });
      logger.info('✅ Audio uploaded successfully:', uploadResponse);

      if (currentQuestion.question_number) {
        sessionStorage.setItem(`q_${currentQuestion.question_number}_completed`, 'true');
        logger.info(`✅ Marked question ${currentQuestion.question_number} as completed`);
      }

      if (uploadResponse.next_question) {
        logger.info('📬 Next question received from upload response:', uploadResponse.next_question.question.question_id);

        const nextQuestion = uploadResponse.next_question.question;

        if (nextQuestion.section_name !== currentQuestion.section_name) {
          logger.info('✅ Section changed from', currentQuestion.section_name, 'to:', nextQuestion.section_name);
          router.push('/communication/listen-and-repeat');
          return;
        }

        setCurrentQuestion({
          question_id: nextQuestion.question_id,
          question_text: nextQuestion.question_text,
          question_type: nextQuestion.question_type || 'VOICE',
          section_name: nextQuestion.section_name,
          section_id: undefined,
          question_number: currentQuestion.question_number ? currentQuestion.question_number + 1 : 1,
          total_questions: uploadResponse.next_question.section.total_questions,
          options: nextQuestion.options,
          audio_url: nextQuestion.audio_url,
          time_limit: nextQuestion.time_limit,
          is_last_question: nextQuestion.is_last_question,
          is_last_section: nextQuestion.is_last_section,
          story_text: nextQuestion.story_text,
          expected_text: nextQuestion.expected_text,
        });

        setSectionQuestionNumber((prev) => prev + 1);
      } else {
        logger.warn('⚠️ Next question not in upload response, fetching separately...');
        const response = await getNextQuestion({
          session_id: sessionId,
          question_id: currentQuestion.question_id,
        });

        if (response.completed) {
          router.push('/communication/feedback');
          return;
        }

        if (response.section_name !== currentQuestion.section_name) {
          logger.info('✅ Section changed from', currentQuestion.section_name, 'to:', response.section_name);
          router.push('/communication/listen-and-repeat');
          return;
        }

        setCurrentQuestion(response);
        setSectionQuestionNumber((prev) => prev + 1);
      }
      setLoading(false);
    } catch (err) {
      logger.error('❌ Error in handleNext:', err);
      const error = err as { message?: string; response?: { data?: { message?: string; error?: string }; status?: number } };

      const errorMessage =
        error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        'Failed to upload audio or fetch next question';

      setError(errorMessage);
      logger.error('❌ Showing error to user:', errorMessage);
      setLoading(false);
    }
  };

  const hasRecording =
    currentQuestion?.question_id && audioRecordings[currentQuestion.question_id];

  return (
    <>
      <SectionStartModal
        open={showModal}
        onStart={handleStartSection}
        title="Section 1: See and Repeat"
        subtitle="Read the sentence displayed on screen and repeat it clearly"
        questions={8}
        instructions={[
          'Read the sentence displayed on screen',
          'Read the entire sentence clearly',
          'Click "Start Recording" when ready',
          'Speak the full sentence naturally and clearly',
          'You have 15 seconds for each recording',
        ]}
      />

      <div className="flex h-full min-h-0 overflow-hidden bg-gray-50">
        <AssessmentSidebar currentSectionId={1} />

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-4 py-3 lg:px-6 lg:py-4">

          {/* Section Header */}
          <div className="mb-2 shrink-0">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Section 1 of 7</p>
            <h1 className="text-lg font-bold text-gray-900">
              {currentQuestion?.section_name || 'See & Repeat'}
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Read the sentence displayed on screen and repeat it clearly.
            </p>
          </div>

          {/* Progress Bar */}
          <QuestionProgressBar
            currentQuestion={sectionQuestionNumber}
            totalQuestions={SECTION_TOTAL_QUESTIONS}
            className="mb-3 shrink-0"
          />

          {/* Content Cards */}
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 assessment-scroll lg:grid-cols-2">

            {/* Question Card */}
            <div className="min-h-0 overflow-y-auto assessment-scroll rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Question</p>
                <span className="text-xs font-semibold text-[#2557a7] bg-[#2557a7]/8 px-2.5 py-0.5 rounded-full">
                  {sectionQuestionNumber} / {SECTION_TOTAL_QUESTIONS}
                </span>
              </div>

              {loading && !currentQuestion ? (
                <div className="space-y-1.5">
                  <div className="h-4 bg-gray-100 rounded animate-pulse w-3/4" />
                  <div className="h-4 bg-gray-100 rounded animate-pulse w-full" />
                  <div className="h-4 bg-gray-100 rounded animate-pulse w-1/2" />
                </div>
              ) : (
                <p className="text-base font-medium leading-relaxed text-gray-900">
                  {currentQuestion?.question_text}
                </p>
              )}
              {error && (
                <div role="alert" className="mt-4 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
                  {error}
                </div>
              )}
            </div>

            {/* Recorder Card */}
            <div className="flex min-h-0 flex-col items-center justify-center overflow-y-auto assessment-scroll rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
              <AudioRecorder
                key={currentQuestion?.question_id}
                maxDuration={15}
                onRecordingComplete={handleRecordingComplete}
                onRecordingError={handleRecordingError}
                disabled={!!hasRecording}
              />
            </div>
          </div>

          {/* Footer: nav */}
          <div className="mt-3 flex shrink-0 items-center justify-between">
            <p className="text-xs text-gray-400">
              Question {sectionQuestionNumber} of {SECTION_TOTAL_QUESTIONS}
            </p>

            <button
              type="button"
              onClick={handleNext}
              disabled={!hasRecording || loading}
              className={`px-6 py-2.5 rounded-xl font-semibold text-sm transition-colors ${
                hasRecording && !loading
                  ? 'bg-[#2557a7] hover:bg-[#1e4a94] text-white'
                  : 'bg-gray-100 text-gray-400 cursor-not-allowed'
              }`}
            >
              {loading ? 'Uploading…' : 'Next Question →'}
            </button>
          </div>

        </main>
      </div>
    </>
  );
}
