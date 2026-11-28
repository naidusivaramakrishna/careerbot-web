// Centralized API type definitions for CareerBOT

// ============ ERROR TYPES ============
export interface ApiError {
  message: string;
  status?: number;
  code?: string;
  details?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  error: string;
  detail?: string | ApiErrorDetail;
  status?: number;
}

export interface ApiErrorDetail {
  error: string;
  message?: string;
  existing_id?: string;
}

// ============ CONTACT TYPES ============
export interface ResumeContact {
  name?: string;
  full_name?: string;
  email?: string;
  phone?: string;
  phone_number?: string;
  location?: string;
  address?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  website?: string;
}

// ============ EXPERIENCE TYPES ============
export interface ResumeExperience {
  company?: string;
  organization?: string;
  title?: string;
  role?: string;
  position?: string;
  location?: string;
  start_date?: string;
  end_date?: string;
  from?: string;
  to?: string;
  is_current?: boolean;
  currently_working?: boolean;
  contributions?: string[];
  description?: string;
  responsibilities?: string[];
  key_contributions?: string[];
}

// ============ EDUCATION TYPES ============
export interface ResumeEducation {
  institution?: string;
  school?: string;
  university?: string;
  college?: string;
  degree?: string;
  qualification?: string;
  program?: string;
  field_of_study?: string;
  branch?: string;
  specialization?: string;
  start_date?: string;
  end_date?: string;
  from?: string;
  to?: string;
  graduation_year?: string;
  passed_out?: string;
  year?: string;
  gpa?: string;
  grade?: string;
  percentage?: string;
  achievements?: string[];
}

// ============ PROJECT TYPES ============
export interface ResumeProject {
  name?: string;
  title?: string;
  projectName?: string;
  description?: string;
  summary?: string;
  technologies?: string[];
  techStack?: string[];
  tools?: string[];
  url?: string;
  link?: string;
  start_date?: string;
  end_date?: string;
  date?: string;
  period?: string;
  responsibilities?: string[];
  key_contributions?: string[];
  contributions?: string[];
}

// ============ CERTIFICATION TYPES ============
export interface ResumeCertification {
  name?: string;
  title?: string;
  certification?: string;
  issuer?: string;
  issued_by?: string;
  issuedBy?: string;
  date?: string;
  year?: string;
  url?: string;
  link?: string;
  credential_id?: string;
  credentialId?: string;
  expiry_date?: string;
  expiryDate?: string;
}

// ============ ACHIEVEMENT TYPES ============
export interface ResumeAchievement {
  name?: string;
  title?: string;
  description?: string;
  date?: string;
}

// ============ AWARD TYPES ============
export interface ResumeAward {
  name?: string;
  title?: string;
  organization?: string;
  issued_by?: string;
  issuedBy?: string;
  date?: string;
  year?: string;
}

// ============ SKILL TYPES ============
export interface SkillItem {
  skill?: string;
  name?: string;
}

// ============ LANGUAGE TYPES ============
export interface ResumeLanguage {
  language?: string;
  name?: string;
  proficiency?: string;
  level?: string;
}

// ============ RESUME DATA TYPES ============
export interface ResumeData {
  resume_id?: string;
  _id?: string;
  id?: string;
  parser_schema_version?: "2.0" | "2.5" | string;
  parser_mode?: string;
  metadata?: {
    parser_version?: string;
    parser_schema_version?: string;
    prompt_fingerprint?: string;
    parse_time_ms?: number;
    parsed_at?: string;
    [key: string]: unknown;
  };
  quality?: {
    overall_quality_score?: number;
    status?: "high" | "medium" | "low_confidence" | string;
    components?: Record<string, unknown>;
    trigger_reasons?: string[];
    version?: string;
    [key: string]: unknown;
  };
  field_sources?: Record<string, unknown>;
  section_metadata?: unknown[];
  additional_sections?: Record<string, unknown>[] | Record<string, unknown>;
  parsing_summary?: Record<string, unknown>;
  parser_diagnostics_summary?: Record<string, unknown>;
  developer_diagnostics?: Record<string, unknown>;
  error?: unknown;
  ocr_needed?: boolean;
  contact?: ResumeContact;
  personal_info?: ResumeContact;
  personalInfo?: ResumeContact;
  summary?: string;
  professional_summary?: string;
  professionalSummary?: string;
  career_objective?: string;
  objective?: string;
  experience?: ResumeExperience[];
  work_experience?: ResumeExperience[];
  workExperience?: ResumeExperience[];
  professional_experience?: ResumeExperience[];
  education?: ResumeEducation[];
  educational_qualifications?: ResumeEducation[];
  skills?: string[] | SkillItem[];
  technical_skills?: string[] | SkillItem[];
  soft_skills?: string[] | SkillItem[];
  projects?: ResumeProject[];
  project_details?: ResumeProject[];
  certifications?: ResumeCertification[];
  certificates?: ResumeCertification[];
  achievements?: ResumeAchievement[];
  awards?: ResumeAward[];
  languages?: ResumeLanguage[] | string[];
  languages_known?: ResumeLanguage[] | string[];
  internships?: ResumeExperience[];
  volunteering?: ResumeExperience[];
  hobbies?: string[] | Record<string, unknown>[];
  interests?: string[] | Record<string, unknown>[];
  publications?: Record<string, unknown>[];
  references?: Record<string, unknown>[];
  extracurricular_activities?: Record<string, unknown>[];
  certificate_of_participation?: Record<string, unknown>[];
  activities?: Record<string, unknown>[];
  personal_details?: Record<string, unknown>;
  parsed_data?: Record<string, unknown>;
  llm_data?: Record<string, unknown>;
  newly_added_skills?: string[];
  newly_added_soft_skills?: string[];
  social_links?: Record<string, string>;
  file_name?: string;
  success?: boolean;
  summary_variants?: Record<string, unknown>[];
}

// ============ JOB DESCRIPTION TYPES ============
export interface JobDescription {
  jd_id?: string;
  id?: string;
  existing_id?: string;
  title?: string;
  company?: string;
  location?: string;
  description?: string;
  requirements?: string[];
  skills_required?: string[];
  experience_required?: string;
  salary_range?: string;
}

export interface ParseJDResponse {
  raw: Record<string, unknown>;
  jd_id: string | null;
  jd_text?: string | null;
  duplicate: boolean;
}

// ============ MATCH TYPES ============
export interface MatchResult {
  match_id: string;
  resume_id: string;
  jd_id: string;
  job_description_id?: string;
  overall_score: number;
  ats_score?: number;
  skill_match_score?: number;
  experience_match_score?: number;
  education_match_score?: number;
  matched_skills?: string[];
  missing_skills?: string[];
  recommendations?: string[];
  duplicate?: boolean;
  data?: Record<string, unknown>;
}

// ============ ATS TYPES ============

export interface ATSSectionDeduction {
  id: string;
  penalty: number;
  message?: string;
  after_example?: string;
  before_example?: string;
  /** The ATS service may expose this on deduction fallbacks when no top-level suggestions array is present. */
  fix_type?: "manual" | "auto";
}

export interface ATSSectionScore {
  raw_score: number;
  max_raw_score: number;
  percentage: number;
  weight: number;
  weighted_contribution: number;
  deductions: ATSSectionDeduction[];
  details?: Record<string, unknown>;
}

export interface ATSIntelligencePenalty {
  id: string;
  penalty: number;
  message?: string;
  after_example?: string;
  before_example?: string;
  missing_languages?: string[];
}

export interface ATSScore {
  // Actual response fields:
  FinalScore?: number;
  MaxScore?: number;
  SectionBreakdown?: Record<string, ATSSectionScore>;
  WeightageSummary?: Record<string, unknown>;
  Suggestions?: EnhancedSuggestion[];
  Domain?: string;
  Profile?: string;
  YearsOfExperience?: number;
  IntelligencePenalties?: ATSIntelligencePenalty[];
  final_score?: number;
  max_score?: number;
  Percentage?: number;
  /** Alias of the display score, written by the enhancer after apply/delete-fix. */
  current_score?: number | null;
  score_calculation?: { final_score: number; formula: string };
  profile?: string;
  years_of_experience?: number;
  intelligence_penalties?: ATSIntelligencePenalty[];
  section_breakdown?: Record<string, ATSSectionScore>;
  suggestions?: EnhancedSuggestion[];
  score_components?: Record<string, number>;
  section_map?: Record<string, string>;
  role_focus?: string | null;
  strategy_used?: string;
  domain?: string;
  ats_display?: AtsDisplay;
  ats_breakdown?: Record<string, unknown>;
  estimated_score_after_fixes?: number;
  estimated_after_fixes?: number;
  projected_score?: number;
  potential_score?: number;
  parse_confidence_warning?: string | null;
  cost_ceiling_exceeded?: boolean;
  cost_breakdown?: Record<string, unknown>;
  llm_calls?: unknown[];
  // Legacy fields (kept for backward compatibility):
  total_score?: number;
  keyword_score?: number;
  format_score?: number;
  section_score?: number;
  missing_keywords?: string[];
  matched_keywords?: string[];
  breakdown?: ATSBreakdown;
  new_ats_score?: number;
  ats_scores?: {
    new?: number;
    old?: number;
  };
}

export interface ATSBreakdown {
  keywords?: number;
  formatting?: number;
  sections?: number;
  readability?: number;
  [key: string]: number | undefined;
}

export interface ATSTokensUsed {
  total: number;
  prompt: number;
  completion: number;
  cost_usd: number;
  cost_inr: number;
  from_cache: boolean;
  tokens_saved?: number;
  time_stamp?: string;
}

export interface EnhancerState {
  resume: Record<string, unknown>;
  ats_breakdown: ATSScore;
}

// ============ ENHANCEMENT TYPES ============
export interface Improvement {
  id: string;
  category: string;
  section?: string | null;
  title: string;
  description: string;
  impact: string;
  impact_points: number;
  before: string;
  after: string;
  action_type?: string | null;
  replacement_text?: string | null;
}

export interface ValidationResults {
  total_issues: number;
  critical_count: number;
  warning_count: number;
  info_count: number;
  issues_by_category: Record<string, unknown>;
  all_issues: Improvement[];
}

export interface EnhancementDetails {
  context?: Record<string, unknown>;
  gaps?: {
    missing_keywords?: string[];
    missing_skills?: string[];
    experience_gaps?: string[];
    strength_keywords?: string[];
  };
  enhancements_applied?: Record<string, unknown>;
  v7_features?: Record<string, unknown>;
  validation_results: ValidationResults;
  fixes_applied?: Record<string, unknown>;
}

export interface EnhancementReport {
  summary: string;
  details: EnhancementDetails;
}

// ============ API RESPONSE TYPES ============
export interface ParseResumeRoutingFlags {
  verify_required?: boolean;
  verify_recommended?: boolean;
  verify_reason?: string;
  quality_status?: string;
  quality_score?: number;
  score_anyway?: boolean;
  [key: string]: unknown;
}

export interface ParseResumeResponse {
  resume_id: string;
  file_name: string;
  parsed_data?: ResumeData;
  success?: boolean;
  message?: string;
  parsing_method?: string;
  cache_hit?: boolean;
  ats_score?: ATSScore | null;
  user_id?: string | null;
  correlation_id?: string;
  trace_id?: string;
  timestamp?: string;
  routing_flags?: ParseResumeRoutingFlags;
  verify_required?: boolean;
  verify_recommended?: boolean;
  verify_reason?: string;
}

export interface ParseFromProfileResponse {
  resume_id: string;
  from_cache: boolean;
  source: 'profile_cache' | 'content_hash_cache' | 'ai_parse';
}

export interface EnhanceResumeResponse {
  enhanced_resume_id: string;
  resume_id: string;
  success: boolean;
  mode?: string;
  from_cache?: boolean;
  cached_at?: number;
  enhancer_state?: EnhancerState;
  suggestions?: EnhancedSuggestion[];
  /** Canonical AI score payload; suggestions may be nested here. */
  ats_breakdown?: ATSScore;
  /** Backward-compatible score alias returned by apply/delete-fix. */
  ats_score?: ATSScore;
  suggested_summary?: string[];
  ats_display?: AtsDisplay;
  ats_tokens_used?: ATSTokensUsed;
  display_name?: string;
  source?: string;
  user_id?: string;
  correlation_id?: string;
  trace_id?: string;
  time_stamp?: string;
  backend_cache_hit?: boolean;
  backend_cache_source?: string;
  // Legacy fields (some callers may still reference these):
  enhanced_resume?: ResumeData;
  enhancement_report?: EnhancementReport;
  Tokens_Used?: unknown;
  current_score?: number | null;
  estimated_score_after_fixes?: number | null;
  points_possible?: number | null;
  issues_count?: number | null;
  sections_with_issues?: number | null;
  score_status?: "complete" | "unavailable" | string | null;
  score_source?: string | null;
  /** Present after a successful POST /resume/enhance/delete-fix. */
  deleted_suggestion_id?: string;
  was_applied?: boolean;
  already_applied?: boolean;
  /** What the apply did, or why nothing was changed (check `was_applied`, not the HTTP status). */
  correction_applied?: string;
  /** Floats rounded to 2 decimals (careerbot-ai /enhance/apply). */
  score_diff?: { before: number; after: number; delta: number };
  /** Only when a section's points moved; `section` is the scorer key (e.g. ATSCompatibility). */
  section_changes?: Array<{ section: string; pts_recovered: number }>;
  /** Only when other fixes folded into the same sentence rewrite were applied with it. */
  also_applied?: string[];
  /** Only for `apply_all_fixes` / `<section>_apply_all`. */
  apply_all?: {
    section: string;
    outcome: "applied" | "partial" | "failed" | "nothing_to_apply" | string;
    applied_ids: string[];
    failed: Array<{ id: string; section?: string; reason?: string }>;
    remaining_ids: string[];
  };
  /** The role the scan was scored for (the resume headline). */
  target_role?: string | null;
  enhanced_data?: ResumeData;
  /** Version of the one persisted resume/score/suggestion snapshot. */
  revision?: number;
  /** Applied suggestions that the server can safely undo. */
  applied_fixes?: Array<{
    suggestion_id: string;
    status: "applied";
    undo_available: boolean;
    applied_at?: string;
    fix_type?: "manual" | "auto" | string;
    /** True for a fix the scan applied for the user (mode "auto"); the editor offers Undo on it. */
    auto?: boolean;
    /** The suggestion an automatic fix came from: what it changed (before / after). */
    suggestion?: Partial<EnhancedSuggestion>;
  }>;
  /** mode "auto" only: what the scan applied for the user and what it could not. */
  auto_applied?: {
    outcome: "applied" | "partial" | "nothing_to_apply" | "failed" | string;
    applied_ids: string[];
    failed: Array<{ id: string; reason?: string }>;
  };
  operation?: {
    type: "apply_fix" | "delete_fix" | "autosave" | "bulk_update" | string;
    suggestion_id?: string | null;
  };
}

// New-format ATS display block returned alongside the enhance result.
// `score` is the headline 0-100 figure; other presentation fields vary.
export interface AtsDisplaySection {
  name: string;
  score_pct: number;
  weighted_pts: number;
  max_pts: number;
  /** True when the section does not apply to this candidate (e.g. Experience for a fresher): grey it out. */
  is_not_applicable: boolean;
  /**
   * Reason rows (only `penalty_pts` + `reason`, NO `id`) come first, then fixes. A row without an
   * `id` explains the score and is not clickable: never key a UI on `id` without handling it.
   */
  fixes?: Array<Partial<EnhancedSuggestion> & { reason?: string | null; penalty_pts?: number | null }>;
}

export interface AtsDisplay {
  score?: number;
  sections?: AtsDisplaySection[];
  completeness?: {
    name?: string;
    score_pct?: number;
    missing_fields?: string[];
    experience_band?: "fresher" | "entry" | "mid" | "senior" | "expert" | string;
  } | null;
  recommended_section_order?: string[];
  /** "Apply all" offers (`apply_all_fixes`, `<section>_apply_all`); not individual suggestions. */
  bulk_suggestions?: Array<{ id: string; section: string; fix_ids: string[]; penalty_pts?: number | null; reason?: string | null }>;
  [key: string]: unknown;
}

export interface UpdateEnhancedResumeRequest {
  /** The list sections sent here whose order is the user's new order (a drag, or a duplicate). */
  reorder_sections?: string[];
  /** The skill categories in the order the user arranged them. */
  skill_category_order?: string[];
  enhanced_sections: Record<string, unknown>;
}

export interface EnhancedSuggestion {
  id: string;
  section: string;
  message: string;
  /**
   * `info` is deliberately non-actionable. It is used where the enhancer can
   * explain a source-file observation but no resume field can safely change.
   */
  fix_type: "manual" | "auto" | "info";
  /** Backend-owned capability for a non-editable suggestion. */
  ui_action?: "template_applied" | "review_content" | "review_formatting" | string;
  /** Overall-score points recovered by this fix (careerbot-ai). */
  penalty_pts?: number | null;
  impact?: "high" | "medium" | "low" | null;
  /** Global priority across all sections, 1 = most urgent. */
  rank?: number | null;
  /** Current resume text and the suggested replacement; or `reason` when nothing is replaced. */
  before_example?: string | null;
  after_example?: string | null;
  reason?: string | null;
  /** UI-only state set only after the backend confirms the apply request. */
  status?: "pending" | "fixed";
  /**
   * A completed card can only offer Undo while the API has a matching applied
   * history record. This is set to false after a definitive 404 rather than
   * repeatedly offering an action the server cannot perform.
   */
  undoAvailable?: boolean;
}

export interface EnhancedResumeHistoryItem {
  id: string;
  user_id: string;
  original_resume_id: string;
  enhancement_type: string;
  enhanced_data: ResumeData;
  original_data: ResumeData;
  ats_score?: ATSScore;
  improvements?: Improvement[];
  enhancement_report?: EnhancementReport;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  enhancer_state?: Record<string, any>;
  suggestions?: EnhancedSuggestion[];
  job_description_id?: string | null;
  region?: string;
  created_at?: string;
  updated_at?: string;
  display_name?: string;
  source?: string;
  success?: boolean;
  enhanced_resume_id?: string;
  revision?: number;
  applied_fixes?: EnhanceResumeResponse["applied_fixes"];
  operation?: EnhanceResumeResponse["operation"];
}

// ============ UNIFIED RESUME LIST TYPES ============
export interface EnhancedResumeSummary {
  id: string;
  user_id: string;
  original_resume_id: string;
  enhancement_type: string;
  ats_score?: number | {
    final_score?: number;
    Percentage?: number;
    current_score?: number;
    overall_score?: number;
    score?: number;
    MaxScore?: number;
  };
  enhancement_report?: Record<string, unknown>;
  display_name?: string;
  source: string;
  region: string;
  created_at: string;
  updated_at: string;
}

export interface AllResumesResponse {
  builder_resumes: Record<string, unknown>[];
  enhanced_resumes: EnhancedResumeSummary[];
  total: number;
}

export interface MatchAnalytics {
  resume_id?: string;
  jd_id?: string;
  match_id?: string;
  overall_match_percentage?: number;
  skill_match_percentage?: number;
  experience_match_percentage?: number;
  education_match_percentage?: number;
  matched_skills?: string[];
  missing_skills?: string[];
  analysis?: Record<string, unknown>;
}

// ============ SKILL UPDATE TYPES ============
export interface SkillUpdateResponse {
  success: boolean;
  data?: MatchResult;
  skipped?: boolean;
  reason?: string;
  ats_scores?: ATSScore;
  updated_technical_skills?: string[];
  error?: string;
}
