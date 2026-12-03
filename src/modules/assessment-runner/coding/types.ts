export type CodingTestDifficulty = 'easy' | 'medium' | 'hard';

export interface TopicInfo {
  name: string;
  is_starred: boolean;
}

export interface TopicCategory {
  category: string;
  topics: TopicInfo[];
}
export type CodingTestLanguage = 'python' | 'java' | 'cpp' | 'c';

export interface CodingProblemSummary {
  slug: string;
  title: string;
  difficulty: CodingTestDifficulty;
  tag: string;
}

export interface CodingProblemListResponse {
  problems: CodingProblemSummary[];
  total: number;
}

export interface CodingProblemExample {
  input: string;
  output: string;
  explanation?: string;
}

export interface CodingProblemDetail {
  slug: string;
  title: string;
  difficulty: CodingTestDifficulty;
  tag: string;
  statement: string;
  examples: CodingProblemExample[];
  constraints: string[];
  starter_code: Record<CodingTestLanguage, string>;
  expected_time_complexity: string;
  expected_space_complexity: string;
  /** "learning_path" = single-language LP problem; "advanced_practice" = all-language AP problem */
  practice_track?: 'learning_path' | 'advanced_practice';
  /** Owning language for LP problems; null for AP problems */
  owning_language?: CodingTestLanguage | null;
  /** "coding" = code editor; "mcq" = radio-button options */
  question_type?: 'coding' | 'mcq';
  /** Populated for MCQ problems, null for coding problems */
  options?: string[] | null;
  /** All languages this problem supports (always all 4 for AP) */
  supported_languages?: CodingTestLanguage[];
}

export interface CodingProblemListFilters {
  language?: CodingTestLanguage;
  difficulty?: CodingTestDifficulty;
  tag?: string;
}

// ---- Grading (submit + history) -------------------------------------------
// Shapes mirror careerbot-ai's GradingResult, passed through by the
// careerbot-api gateway (POST /api/v1/coding-test/mock-grade).

export interface GradingCriterion {
  name: string;
  weight: number;
  score: number;
  feedback: string;
  suggestions: string[];
}

export interface ScoreBreakdown {
  correctness: GradingCriterion;
  efficiency: GradingCriterion;
  code_quality: GradingCriterion;
  edge_cases: GradingCriterion;
}

export interface GradingResult {
  total_score: number;
  breakdown: ScoreBreakdown;
  summary: string;
  suggestions: string[];
  grading_model?: string;
}

export interface SubmitSolutionResponse {
  submission_id: string;
  problem_slug: string;
  language: CodingTestLanguage;
  score: number | null;
  grading_result: GradingResult | null;
  error: string | null;
  submitted_at: string;
}

export interface HistoryEntry {
  submission_id: string;
  problem_slug: string;
  problem_title: string | null;
  language: CodingTestLanguage;
  score: number | null;
  grading_result: GradingResult | null;
  error: string | null;
  submitted_at: string;
}

export interface HistoryResponse {
  entries: HistoryEntry[];
  total: number;
  page: number;
  page_size: number;
}

// Ordered criteria for stable rendering of the breakdown.
export const CRITERION_ORDER: (keyof ScoreBreakdown)[] = [
  'correctness',
  'efficiency',
  'code_quality',
  'edge_cases',
];

// ---- Quota (authenticated) -------------------------------------------------

export interface QuotaResponse {
  credits_remaining: number;
  cost_per_submission: number;
  submissions_remaining: number;
  plan: string;
  /** True when the user's current context is practice mode — Run/Submit cost zero credits. */
  practice_mode_free?: boolean;
}

// ---- Annotated problem list (GET /coding-test/problems/annotated) ----------

export type UserProblemStatusAnnotated = 'attempted' | 'accepted';

export interface ProblemWithStatus extends CodingProblemSummary {
  user_status: UserProblemStatusAnnotated | null;
}

// ---- Per-user progress (GET /coding-test/progress) -------------------------

export type UserProblemStatus = 'attempted' | 'accepted';

export interface UserProgressEntry {
  problem_slug: string;
  status: UserProblemStatus;
  attempts: number;
  accepted_at: string | null;
  last_run_at: string;
}

export interface UserProgressSummary {
  problems_attempted: number;
  problems_accepted: number;
}

export interface UserProgressResponse {
  summary: UserProgressSummary;
  entries: UserProgressEntry[];
}

// ---- Judge results (backend /run and /submit) --------------------------------

export type JudgeStatus =
  | 'passed'
  | 'wrong_answer'
  | 'runtime_error'
  | 'time_limit_exceeded'
  | 'memory_limit_exceeded';

export type JudgeVerdict =
  | 'accepted'
  | 'wrong_answer'
  | 'runtime_error'
  | 'time_limit_exceeded'
  | 'memory_limit_exceeded'
  | 'no_test_cases'
  | 'compile_error'
  | 'time_limit_compile'
  | 'execution_unavailable';

export interface JudgeTestCaseResult {
  index: number;
  passed: boolean;
  status: JudgeStatus;
  stdout: string;
  expected_output: string;
  stderr: string;
  wall_time_ms: number;
  /** Human-readable explanation from the backend (e.g. "No output produced — your program printed nothing.") */
  message?: string | null;
}

export interface JudgeResponse {
  verdict: JudgeVerdict;
  passed: number;
  total: number;
  results: JudgeTestCaseResult[];
  /** False for Run (sample only); true when a Submit attempt was consumed. */
  attempt_consumed?: boolean;
  /** e.g. "Python 3.12.0" — shown for informational purposes. */
  language_version_string?: string;
}

// ---- Async code execution (POST /execute → queue + stream) -----------------

export interface ExecuteJobQueued {
  job_id: string;
  status: 'queued';
  poll_url: string;
  stream_url: string;
}

// ---- Poll result for free-form execute jobs (GET poll_url) ------------------

export type ExecuteJobStatus = 'queued' | 'running' | 'done' | 'error';

export interface ExecuteJobRecord {
  job_id: string;
  status: ExecuteJobStatus;
  exit_code?: number;
  wall_time_ms?: number;
  stdout?: string;
  stderr?: string;
  error?: string;
}

// ---- Code execution (legacy — kept for reference) ---------------------------

export interface RunResult {
  stdout: string;
  stderr: string;
  exit_code: number;
}

// ---- Per-test-case execution results (parsed from Python harness output) ---

export interface TestCaseResult {
  index: number;      // 1-based
  input: string;
  expected: string;
  actual: string;
  status: 'pass' | 'fail' | 'error';
}

export interface ParsedTestResults {
  results: TestCaseResult[];
  passed: number;
  failed: number;
  total: number;
}

// ---- Submission verdict (derived client-side from SubmitSolutionResponse) --

export type SubmitVerdict =
  | 'Accepted'
  | 'Partial'
  | 'Wrong Answer'
  | 'Runtime Error'
  | 'Compilation Error';

export interface SubmissionResult {
  verdict: SubmitVerdict;
  score: number;
  hiddenPassed: number;
  hiddenTotal: number;
  samplePassed: number;
  sampleTotal: number;
  summary: string;
  suggestions: string[];
  submittedAt: string;
  submissionId: string;
}

// ---- Coding Practice types (Phases 1–8) ------------------------------------

export type ProblemStatus = 'solved' | 'attempted' | 'not_started';

export interface Topic {
  slug: string;         // URL-safe, e.g. 'strings'
  name: string;         // display + backend tag value, e.g. 'Strings'
  category: string;     // matches LanguageConfig.filterCategories entry
  problemCount: number;
  completionPct: number;
  status: ProblemStatus;
}

export interface LanguageStats {
  totalProblems: number;
  topicCount: number;
  // challengeCount omitted — absent from /api/v1/coding-test/languages/{language} (§15 item 23)
  streak: number;
  solvedCount: number;
  completionPct: number;
}

export interface TopicProgressSummary {
  total: number;
  completed: number;
  inProgress: number;
  notStarted: number;
}

export interface Question {
  id: string;
  slug: string;
  title: string;
  difficulty: CodingTestDifficulty;
  status: ProblemStatus;
}

export interface PaginatedQuestions {
  items: Question[];
  total: number;
  page: number;
  pageSize: number;
  hasNext: boolean;
  hasPrevious: boolean;
  difficultyCounts?: { all: number; easy: number; medium: number; hard: number };
}

export interface TopicConfig {
  slug: string;        // URL-safe segment, e.g. 'strings'
  displayName: string; // must match backend canonical tag exactly, e.g. 'Strings'
  category: string;    // matches LanguageConfig.filterCategories entry
  order: number;
}

export interface LanguageConfig {
  slug: 'python' | 'java' | 'cpp' | 'c';
  displayName: string;
  monacoLanguage: string;
  logoSrc: string;
  description: string;
  starterTemplate: string;
  topics: TopicConfig[];
  filterCategories: string[];
  compilationModel: 'interpreted' | 'compiled';
  hasLearningPath: boolean;
}

// ---- Backend response shapes for Coding Practice API (Phase 8 wires these) --

export interface DashboardLanguageCard {
  language: CodingTestLanguage;
  display_name: string;
  total_problems: number;
  user_problems_solved: number;
  completion_pct: number;
}

export interface DashboardOverallStats {
  problems_solved: number;
  topics_covered: number;
  streak_days: number;
}

export interface DashboardResponse {
  languages: DashboardLanguageCard[];
  overall_stats: DashboardOverallStats;
}

export interface LanguageTopicOverview {
  name: string;
  problem_count: number;
  completion_pct: number;
}

export interface RecentProblem {
  slug: string;
  title: string;
  difficulty: CodingTestDifficulty;
  tag: string;
  last_run_at: string;
  status: 'attempted' | 'accepted';
}

export interface LanguageHomeResponse {
  language: CodingTestLanguage;
  display_name: string;
  total_problems: number;
  total_topics: number;
  streak_days: number;
  completion_pct: number;
  problems_solved: number;
  top_topics: LanguageTopicOverview[];
  continue_practice: RecentProblem[];
}

export interface TopicProgressItem {
  name: string;
  category: string;
  problem_count: number;
  completed_count: number;
  completion_pct: number;
  status: 'completed' | 'in_progress' | 'not_started';
}

export interface TopicsProgressSummary {
  total_topics: number;
  completed: number;
  in_progress: number;
  not_started: number;
}

export interface TopicsWithProgressResponse {
  language: CodingTestLanguage;
  summary: TopicsProgressSummary;
  topics: TopicProgressItem[];
  total: number;
}

// ---- Async submit job (POST /coding-test/submit-async) ----------------------

export interface SubmitAsyncQueued {
  job_id: string;
  attempt_id: string;
  poll_url: string;
}

// ---- Judge job record (GET /coding-test/submit-result/{job_id}) -------------

/** `complete` is the backend's production spelling; `completed` kept for backwards compat. */
export type JudgeJobStatus = 'queued' | 'pending' | 'running' | 'complete' | 'completed' | 'failed';

export interface JudgeJobRecord {
  job_id: string;
  status: JudgeJobStatus;
  verdict?: JudgeVerdict;
  passed?: number;
  total?: number;
  score?: number;
  error?: string;
  results?: JudgeTestCaseResult[];
}

// ---- Advanced Practice types ------------------------------------------------

export interface AdvancedPracticeTopic {
  name: string;
  category: string;
  problem_count: number;
  completed_count: number;
  completion_pct: number;
  status: 'completed' | 'in_progress' | 'not_started';
}

export interface AdvancedPracticeTopicsResponse {
  language: string;
  summary: TopicsProgressSummary;
  topics: AdvancedPracticeTopic[];
  total: number;
}

export interface AdvancedPracticeProblem {
  slug: string;
  title: string;
  difficulty: CodingTestDifficulty;
  tag: string;
  supported_languages: CodingTestLanguage[];
  user_status: 'attempted' | 'accepted' | null;
}

export interface AdvancedPracticeProblemsResponse {
  problems: AdvancedPracticeProblem[];
  total: number;
  page: number;
  page_size: number;
  has_next: boolean;
  has_previous: boolean;
}
