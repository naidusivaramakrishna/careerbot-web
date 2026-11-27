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

// ✅ Lazy load heavy components for faster initial page load
const AudioRecorder = dynamic(() => import('@/modules/candidate-features/practice/communication/components/AudioRecorder'), {
  loading: () => <div className="flex items-center justify-center p-8"><div className="animate-pulse">Loading recorder...</div></div>,
  ssr: false, // Disable SSR for media recorder
});

const AssessmentSidebar = dynamic(() => import('@/modules/candidate-features/practice/communication/components/AssessmentSidebar'), {
  loading: () => <div className="hidden h-full w-56 shrink-0 bg-gray-100 animate-pulse lg:block xl:w-60" />,
});

const TextToSpeechPlayer = dynamic(() => import('@/modules/candidate-features/practice/communication/components/TextToSpeechPlayer'), {
  loading: () => <div className="animate-pulse p-4">Loading audio...</div>,
  ssr: false,
});

const SectionStartModal = dynamic(() => import('@/modules/candidate-features/practice/communication/components/SectionStartModal'), {
  loading: () => null,
});

const QuestionProgressBar = dynamic(() => import('@/modules/candidate-features/practice/communication/components/QuestionProgressBar'), { loading: () => <div className="mb-3 h-12 shrink-0 rounded-xl border border-gray-200 bg-white animate-pulse" /> });

export default function ListenAndRepeatPage() {
  const router = useRouter();
  const [showModal, setShowModal] = useState(shouldShowSectionStartModal);
  const [resumeOnReload] = useState(() => !shouldShowSectionStartModal());
  const [currentQuestion, setCurrentQuestion] =
    useState<CurrentQuestionResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [validationWarning, setValidationWarning] = useState('');
  const [audioCompleted, setAudioCompleted] = useState(false); // Track if audio has finished playing

  // ✅ Track section-specific question number for display only (1-8 for "Listen and Repeat")
  // Note: currentQuestion.question_number remains global for backend upload API
  const [sectionQuestionNumber, setSectionQuestionNumber] = useSectionQuestionNumber('listen-and-repeat', resumeOnReload);
  const SECTION_TOTAL_QUESTIONS = 8; // Total questions in this section

  // recordings mapped by question_id
  const [audioRecordings, setAudioRecordings] = useState<{
    [questionId: string]: Blob;
  }>({});

  // Fetch current question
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
    setSectionQuestionNumber(1); // ✅ Start at question 1 for this section
    setAudioCompleted(false); // Reset audio completion state
    await fetchCurrentQuestion();
  };

  useEffect(() => {
    if (resumeOnReload && !showModal && localStorage.getItem('test_start_date')) void fetchCurrentQuestion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeOnReload, showModal]);

  // Handler for when audio finishes playing
  const handleAudioEnd = () => {
    setAudioCompleted(true);
    logger.info('✅ Audio playback completed - recording now enabled');
  };

  // Record audio
  const handleRecordingComplete = async (blob: Blob) => {
    if (!currentQuestion?.question_id) return;

    // ✅ Validate audio before saving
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

    setAudioRecordings((prev) => ({
      ...prev,
      [currentQuestion.question_id]: blob,
    }));

    // IMPORTANT: Don't save to sessionStorage to avoid quota exceeded error
    // Real audio recordings are large (~88KB WebM) and will fill up sessionStorage quickly
    // We only need to keep in state for immediate upload via progressive API
    logger.info(`✅ Valid audio saved (${formatDuration(validation.duration)}, ${formatFileSize(blob.size)})`);
  };

  const handleRecordingError = (message: string) => {
    alert(message);
  };

  // Next question
  const handleNext = async () => {
    if (!currentQuestion?.question_id) return;

    setLoading(true);
    setError('');

    try {
      const sessionId = localStorage.getItem('session_id');
      const testId = localStorage.getItem('test_id');

      if (!sessionId) throw new Error('Session ID not found');
      if (!testId) throw new Error('Test ID not found');

      // Get the audio blob for current question
      const audioBlob = audioRecordings[currentQuestion.question_id];

      // ✅ Enhanced validation and logging
      if (!audioBlob) {
        const errorMsg = `❌ No audio recording found for question: ${currentQuestion.question_id}`;
        logger.error(errorMsg);
        logger.error('Available recordings:', Object.keys(audioRecordings));
        throw new Error('Please record your audio before clicking Next');
      }

      // ✅ Log audio blob details
      logger.info('🎙️ Audio blob details:', {
        question_id: currentQuestion.question_id,
        size: `${(audioBlob.size / 1024).toFixed(2)} KB`,
        type: audioBlob.type,
      });

      // ✅ Upload audio with return_next_question=true
      logger.info('📤 Uploading audio with return_next_question=true for question:', currentQuestion.question_id);

      const uploadResponse = await uploadAudio({
        session_id: sessionId,
        question_id: currentQuestion.question_id,
        test_id: testId,
        audio_file: audioBlob,
        return_next_question: true, // ✅ Request next question in response
        question_number: currentQuestion.question_number, // ✅ Global question number
      });

      logger.info('✅ Audio uploaded successfully:', uploadResponse);
      logger.info(`✅ Upload confirmed for ${currentQuestion.question_id} - Size: ${(audioBlob.size / 1024).toFixed(2)} KB`);

      // ✅ Mark question as completed in sessionStorage for Assessment Summary Panel
      if (currentQuestion.question_number) {
        sessionStorage.setItem(`q_${currentQuestion.question_number}_completed`, 'true');
        logger.info(`✅ Marked question ${currentQuestion.question_number} as completed`);
      }

      // ✅ Check if next question was included in upload response
      if (uploadResponse.next_question) {
        logger.info('📬 Next question received from upload response:', uploadResponse.next_question.question.question_id);

        const nextQuestion = uploadResponse.next_question.question;

        // Check if section changed to next section
        if (nextQuestion.section_name !== currentQuestion.section_name) {
          logger.info('✅ Section changed from', currentQuestion.section_name, 'to:', nextQuestion.section_name);
          router.push('/communication/jumbled-sentences');
          return;
        }

        // Update current question with the next question from upload response
        setCurrentQuestion({
          question_id: nextQuestion.question_id,
          question_text: nextQuestion.question_text,
          question_type: nextQuestion.question_type || 'VOICE',
          section_name: nextQuestion.section_name,
          section_id: undefined,
          question_number: currentQuestion.question_number ? currentQuestion.question_number + 1 : 1, // ✅ Keep global for backend
          total_questions: uploadResponse.next_question.section.total_questions,
          options: nextQuestion.options,
          audio_url: nextQuestion.audio_url,
          time_limit: nextQuestion.time_limit,
          is_last_question: nextQuestion.is_last_question,
          is_last_section: nextQuestion.is_last_section,
          story_text: nextQuestion.story_text,
          expected_text: nextQuestion.expected_text,
        });

        // ✅ Increment section-specific question number for display
        setSectionQuestionNumber((prev) => prev + 1);

        // Reset audio completion for new question
        setAudioCompleted(false);
      } else {
        // Fallback: If next_question not in response, fetch it separately
        logger.warn('⚠️ Next question not in upload response, fetching separately...');
        const response = await getNextQuestion({
          session_id: sessionId,
          question_id: currentQuestion.question_id,
        });

        if (response.completed) {
          router.push('/communication/feedback');
          return;
        }

        // Check if section changed to next section
        if (response.section_name !== currentQuestion.section_name) {
          logger.info('✅ Section changed from', currentQuestion.section_name, 'to:', response.section_name);
          router.push('/communication/jumbled-sentences');
          return;
        }

        setCurrentQuestion(response);

        // ✅ Increment section-specific question number for display
        setSectionQuestionNumber((prev) => prev + 1);

        // Reset audio completion for new question
        setAudioCompleted(false);
      }
      setLoading(false);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to upload audio or fetch next question');
      const errorMessage = error.message;
      logger.error('❌ Error in handleSubmit:', errorMessage);
      logger.error('❌ Full error:', err);

      setError('');
      alert(`⚠️ Upload Failed!\n\n${errorMessage}\n\nPlease try recording again.`);
      setLoading(false);
    }
  };

  const hasRecording =
    currentQuestion?.question_id &&
    audioRecordings[currentQuestion.question_id];

  return (
    <>
      <SectionStartModal
        open={showModal}
        onStart={handleStartSection}
        title="Section 2: Listen and Repeat"
        subtitle="Listen carefully and repeat what you hear"
        questions={8}
        instructions={[
          'Click "Play Audio" button to listen to the question',
          'You can play the audio ONLY ONCE - listen carefully!',
          'You CANNOT replay the audio after playing it once',
          'Click "Start Recording" when ready to record your answer',
          'You have 15 seconds for each recording',
        ]}
      />

      <div className="flex h-full min-h-0 overflow-hidden bg-gray-50">
        <AssessmentSidebar currentSectionId={2} />

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-4 py-3 lg:px-6 lg:py-4">

          {/* Section Header */}
          <div className="mb-2 shrink-0">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-0.5">Section 2 of 7</p>
            <h1 className="text-lg font-bold text-gray-900">
              {currentQuestion?.section_name || 'Listen & Repeat'}
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Listen carefully and repeat what you hear.
            </p>
          </div>

          <QuestionProgressBar
            currentQuestion={sectionQuestionNumber}
            totalQuestions={SECTION_TOTAL_QUESTIONS}
            className="mb-3 shrink-0"
          />

          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 assessment-scroll lg:grid-cols-2">
            {/* Audio Card */}
            <div className="min-h-0 overflow-y-auto assessment-scroll rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Listen</p>
                <span className="text-xs font-semibold text-[#2557a7] bg-[#2557a7]/8 px-2.5 py-0.5 rounded-full">
                  {sectionQuestionNumber} / {SECTION_TOTAL_QUESTIONS}
                </span>
              </div>

              {error ? (
                <div className="px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
                  {error}
                </div>
              ) : (
                <>
                  {currentQuestion?.question_text && (
                    <TextToSpeechPlayer
                      text={currentQuestion.question_text}
                      autoPlay={true}
                      onAudioEnd={handleAudioEnd}
                    />
                  )}

                  {validationWarning && hasRecording && (
                    <div className="mt-4 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-sm font-medium text-amber-800">
                      {validationWarning}
                    </div>
                  )}

                </>
              )}
            </div>

            {/* Recorder Card */}
            <div className="flex min-h-0 flex-col items-center justify-center overflow-y-auto assessment-scroll rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
              {!audioCompleted && (
                <div className="mb-5 px-4 py-3 bg-[#2557a7]/5 border-l-4 border-[#2557a7] rounded-r-xl w-full">
                  <p className="text-sm font-medium text-[#2557a7]">
                    Play and listen to the audio first before recording.
                  </p>
                </div>
              )}
              <AudioRecorder
                key={currentQuestion?.question_id}
                maxDuration={15}
                onRecordingComplete={handleRecordingComplete}
                onRecordingError={handleRecordingError}
                disabled={!audioCompleted || !!hasRecording}
                captured={!!hasRecording}
              />
            </div>
          </div>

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
