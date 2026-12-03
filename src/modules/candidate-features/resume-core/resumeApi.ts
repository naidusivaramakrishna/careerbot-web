import { httpClient } from '@/modules/foundation/http/doors/http';
import logger from '@/modules/foundation/logger';
import { getSavedResumeRegion, hasSavedResumeRegion, regionFromPhone, type ResumeRegion } from './resumeRegion';
import { appendHiddenContent, appendHiddenPersonalFields, appendLayoutParams, appendSectionTitles, type LayoutOptions, type SectionTitleOptions } from './layoutOptions';
import { getProfile } from '@/modules/candidate-features/profile/doors/userApi';
import type { CustomSection, CustomField } from '@/modules/candidate-features/resume-builder/doors/resumeContextTypes';

// The Skills API declares `category` as FastAPI `{category:path}`, so a slash
// belongs to a category such as `CI/CD` or `AI/ML`. Preserve `/` for that path
// converter while encoding each other segment; double-encoding would validate
// the literal text `CI%2FCD` instead.
const encodeCategoryPath = (category: string): string =>
  category.split("/").map(encodeURIComponent).join("/");
export interface CategorizedSkills {
  programming_languages: string[];
  frameworks: string[];
  soft_skills: string[];
  project_management: string[];
  marketing_sales: string[];
}

export interface ResumeResponse {
  /** The skill categories in the order the user arranged them. */
  skillCategoryOrder?: string[];
  id: string;
  /** Export rules for this resume. Missing on older resumes, which export as India. */
  region?: ResumeRegion;
  personalInfo?: {
    fullname?: string;
    email?: string;
    phone?: string;
    location?: string;
    linkedinUrl?: string;
    githubUrl?: string;
    portfolioUrl?: string;
    notice_period_days?: string;
    work_mode?: "onsite" | "remote" | "hybrid";
  };
  professionalSummary?: {
    summary: string;
    targetRole: string;
  } | string; // Support both old string format and new object format for backward compatibility
  education?: Array<{
    id?: string;
    school: string;
    degree: string;
    startDate: string;
    endDate: string;
    scoreType?: "CGPA" | "Marks" | "GPA" | "Percentage" | "Classification";
    scoreValue?: string;
  }>;
  workExperience?: Array<{
    id?: string;
    company: string;
    role: string;
    location: string;
    startDate: string;
    endDate: string;
    currentlyWorking: boolean;
    description: string;
  }>;
  projects?: Array<{
    id?: string;
    title: string;
    description: string;
    technologies: string[];
    startDate: string;
    endDate: string;
    projectUrl: string;
  }>;
  skills?: string[];
  categorizedSkills?: CategorizedSkills;
  certifications?: Array<{
    id?: string;
    name: string;
    issuer: string;
    issueDate: string;
    expiryDate?: string;
    credentialId?: string;
  }>;
  licenses?: Array<{
    id?: string;
    name: string;
    issuedBy: string;
    year: string;
    expiryDate?: string;
    credentialId?: string;
  }>;
  achievements?: Array<{
    id?: string;
    title: string;
    description: string;
  }>;
  volunteering?: Array<{
    id?: string;
    organization: string;
    role: string;
    startDate: string;
    endDate: string;
    description: string;
  }>;
  internships?: Array<{
    id?: string;
    company: string;
    role: string;
    location: string;
    startDate: string;
    endDate: string;
    currentlyWorking: boolean;
    description: string;
    technologies?: string[];
  }>;
  awards?: Array<{
    id?: string;
    title: string;
    issuer: string;
    date: string;
    description: string;
  }>;
  hobbies?: Array<{
    id?: string;
    name: string;
  }>;
  interests?: Array<{
    id?: string;
    name: string;
  }>;
  languages?: Array<{
    id?: string;
    name: string;
    proficiency: string;
  }>;
  publications?: Array<{
    id?: string;
    title: string;
    publisher: string;
    date: string;
    url: string;
    description: string;
  }>;
  references?: Array<{
    id?: string;
    name: string;
    position: string;
    company: string;
    email: string;
    phone: string;
  }>;
  work_experience?: Array<{
    id?: string;
    company: string;
    role: string;
    location: string;
    startDate: string;
    endDate: string;
    currentlyWorking: boolean;
    description: string;
    technologies?: string[];
  }>;
  builder_score?: {
    score?: number;
  };
  patents?: Array<{
    id?: string;
    title: string;
    patentNumber: string;
    status: string;
    date: string;
    description?: string;
  }>;
  declaration?: string | { text: string };
  declarationDate?: string;
  declarationPlace?: string;
  updatedAt: string;
  createdAt: string;
  customSections?: CustomSection[];
  coreCompetenciesDismissed?: boolean;
}

export interface TemplateResponse {
  _id?: string;  // ✅ MongoDB ObjectId
  id?: number | string;
  template_id?: string;
  name: string;
  subtitle?: string;
  description?: string;
  preview_url?: string;
  preview_html?: string;
  preview_css?: string;
  category?: string;
  ats_friendly?: boolean;
  level?: string;  // e.g., 'early_career', 'mid_level', 'senior_level'
  experience_years?: string;  // e.g., '0-2', '1-3', '3-5'
  domain_family?: string;  // e.g., 'software_engineering', 'core_engineering'
  applicable_domains?: string[];
  layout?: {
    columns: number;
    page_size: string;
    margins: { top: number; right: number; bottom: number; left: number };
  };
  colors?: {
    primary: string;
    secondary: string;
    text: string;
    background: string;
    accent: string;
  };
  typography?: {
    font_family: string;
    heading_size: number;
    section_heading_size: number;
    body_size: number;
    line_height: number;
  };
  sections?: Record<string, unknown>;
  styling?: Record<string, unknown>;
  is_premium?: boolean;
  is_active?: boolean;
  is_default?: boolean;
}

export interface ResumeScoreResponse {
  overall_score: number;
  details?: {
    keywords_score?: number;
    grammar_score?: number;
    skills_match?: number;
    improvement_suggestions?: string[];
  } | null;
}

export interface BuilderScoreResponse {
  resume_id: string;
  score: number;
  calculated_at: string;
  /** "completed" once the AI score for the current content is stored; "stale" while it is out of date. */
  status?: string;
  /** Each AI section's score (0-100), keyed by the AI's section name (personalInfo, skills, ...). */
  section_breakdown?: Record<string, { score: number; max_pts?: number }> | null;
}

/** What POST /resumes/{id}/calculate-score answers (the fields the score panel reads). */
export interface TriggerScoreResponse {
  status?: string;
  reused?: boolean;
}

/** A fix returned by the builder-only score service. The ATS enhancer has its own API and types. */
export interface BuilderScoreSuggestion {
  suggestion_id: string;
  section?: string | null;
  fix_type?: "auto" | "manual" | string | null;
  impact?: string | null;
  rank?: number | null;
  penalty_pts?: number | null;
  before_example?: string | null;
  after_example?: string | null;
  /** Why this is flagged when there is no before/after text (a missing contact field, say). */
  reason?: string | null;
  messages?: string[];
  /** False for an item that only explains the score (no fix_type): there is nothing to apply. */
  edits_resume?: boolean;
  needs_value?: boolean;
}

/** An "Apply all" offer: `apply_all_fixes` (section "All") or `<section>_apply_all`. Not an individual fix. */
export interface BuilderScoreBulkSuggestion {
  suggestion_id: string;
  section?: string | null;
  fix_type?: string | null;
  fix_ids?: string[];
  penalty_pts?: number | null;
  reason?: string | null;
  edits_resume?: boolean;
  needs_value?: boolean;
}

export interface BuilderScoreSuggestionsResponse {
  resume_id: string;
  /** The engine scores to a decimal (74.6). */
  score?: number | null;
  /** Most urgent first. */
  suggestions: BuilderScoreSuggestion[];
  bulk_suggestions?: BuilderScoreBulkSuggestion[];
}

/** Result of applying an "Apply all" offer. */
export interface BuilderScoreApplyAllReport {
  section?: string;
  outcome?: "applied" | "partial" | "failed" | "nothing_to_apply" | string;
  applied_ids?: string[];
  failed?: Array<{ id: string; reason: string }>;
  remaining_ids?: string[];
}

export interface ApplyBuilderScoreFixResponse {
  success: boolean;
  was_applied: boolean;
  /**
   * Why nothing (or not everything) was applied: unknown_suggestion | manual_edit_required | no_fix_available |
   * account_email | not_applied | cannot_save | not_saved | preview_only | partial (an apply-all that did only some).
   */
  reason?: string | null;
  score_diff?: { before?: number; after?: number; delta?: number };
  resume_changed_fields?: string[];
  needs_recalculation?: boolean;
  /** A sentence for the user: what was fixed, or why it was not (the engine's own reason when it refused). */
  correction_applied?: string | null;
  apply_all?: BuilderScoreApplyAllReport | null;
}


// ==================== CREATE RESUME ====================
export const createResumeWithAuth = async (): Promise<ResumeResponse> => {

  try {
    logger.debug("📤 Creating resume with authenticated user...");

    // Fetching the profile is best-effort; an authenticated user can still
    // start a blank resume if their profile is temporarily unavailable.
    let userProfile;
    try {
      userProfile = await getProfile();
      logger.debug("Profile fetched for new resume");
    } catch (profileError) {
      logger.warn("Could not fetch profile for new resume", profileError);
    }

    // The create endpoint validates optional fields when they are present. Do
    // not send empty (or legacy malformed) profile values -- absence is valid,
    // while an empty URL/phone value can reject the entire new-resume request.
    const nonEmpty = (value: unknown): string | undefined =>
      typeof value === "string" && value.trim() ? value.trim() : undefined;
    const profileEmail = nonEmpty(userProfile?.email);
    const profileName = nonEmpty(userProfile?.full_name)
      ?? nonEmpty(userProfile?.username)
      ?? (profileEmail ? profileEmail.split("@")[0] : undefined);
    const profilePhone = nonEmpty(userProfile?.phone_number);
    const profileLocation = nonEmpty(userProfile?.location);
    const linkedInUrl = nonEmpty(userProfile?.linkedin_url);
    // Two conditions, not one: the shape check alone passes a value made
    // entirely of separators ("------", "(...)...", "   ...   " all match
    // /^\+?[\d\s().-]{6,}$/ with no digit), exactly the malformed legacy
    // value this guard exists to exclude. So require 6+ digits too.
    const hasValidPhone =
      !!profilePhone
      && /^\+?[\d\s().-]+$/.test(profilePhone)
      && (profilePhone.match(/\d/g)?.length ?? 0) >= 6;

    const resumeData = {
      personalInfo: {
        ...(profileName ? { fullname: profileName } : {}),
        ...(profileEmail ? { email: profileEmail } : {}),
        ...(hasValidPhone ? { phone: profilePhone } : {}),
        ...(profileLocation ? { location: profileLocation } : {}),
        ...(linkedInUrl && /^https?:\/\//i.test(linkedInUrl) ? { linkedinUrl: linkedInUrl } : {}),
      },
      // The templates-page pick wins when the user made one; otherwise the phone's country code.
      region: hasSavedResumeRegion() ? getSavedResumeRegion() : regionFromPhone(profilePhone),
    };
    logger.debug("📋 Creating resume with personalInfo:", resumeData.personalInfo);

    const response = await httpClient.post<ResumeResponse>(
      '/resumes/',
      resumeData
    );

    const resumeId = response.data.id || (response.data as unknown as Record<string, unknown>)._id as string;

    logger.info("✅ Resume created with ID:", resumeId);

    if (resumeId) {
      localStorage.setItem("current_resume_id", resumeId);

      // ✅ NEW: Mark this resume as newly created with timestamp
      if (typeof window !== 'undefined') {
        const timestamp = Date.now();
        localStorage.setItem(`resume_created_${resumeId}`, timestamp.toString());
        logger.debug(`⏰ Marked resume as newly created`);
      }

      return {
        ...response.data,
        id: resumeId,
      };
    }

    throw new Error("Resume created but no ID returned");

  }
  catch (error) {
    logger.error("❌ Error creating resume:", error);
    throw error;
  }
};

// ==================== CREATE RESUME FROM PARSED DATA ====================
// Used by Upload flow: parser output mapped → builder format → saved to MongoDB.
// POST /resumes/ only accepts personalInfo at creation time; all other sections
// are written via a PATCH immediately after so the builder opens with data pre-filled.
export const createResumeFromParsed = async (
  data: Partial<ResumeResponse>
): Promise<ResumeResponse> => {
  try {
    logger.debug("📤 Creating resume from parsed data...");

    // Step 1 — create with the minimal payload the backend accepts on POST
    const createResponse = await httpClient.post<ResumeResponse>('/resumes/', {
      personalInfo: data.personalInfo,
    });

    const resumeId =
      createResponse.data.id ||
      (createResponse.data as unknown as Record<string, unknown>)._id as string;

    if (!resumeId) throw new Error("Resume created but no ID returned");

    localStorage.setItem("current_resume_id", resumeId);
    logger.info("✅ Resume created, ID:", resumeId);

    // Step 2 — patch all parsed sections onto the new resume. The region is sent here too:
    // the create call above does not carry it, so without this the server default (India)
    // would replace the region the user picked. This PATCH is sent on every import, even when
    // the parser found no sections, because the region is always saved here.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { personalInfo: _pi, ...sections } = data;
    // Stored as they are, the fields the mapper made are real fields: the mark is the editor's own
    if (Array.isArray(sections.customSections)) {
      sections.customSections = sections.customSections.map((section) => (Array.isArray(section?.fields) ? { ...section, fields: section.fields.map(savedField) } : section));
    }
    const region: ResumeRegion = hasSavedResumeRegion()
      ? getSavedResumeRegion()
      : regionFromPhone(data.personalInfo?.phone);
    await httpClient.patch(`/resumes/${resumeId}`, { ...sections, region });
    logger.info("✅ Parsed sections and region patched onto resume");

    return { ...createResponse.data, id: resumeId };
  } catch (error) {
    logger.error("❌ Error creating resume from parsed data:", error);
    throw error;
  }
};

// ==================== GET ALL RESUMES (UNIFIED) ====================
export const getAllResumesUnified = async (
  options: { skipAuthRedirect?: boolean } = {}
): Promise<import('./types/api.types').AllResumesResponse> => {
  const response = await httpClient.get<import('./types/api.types').AllResumesResponse>('/resumes/all', {
    headers: {
      ...(options.skipAuthRedirect && { 'X-Skip-Auth-Redirect': 'true' }),
    },
  });
  return response.data;
};

// ==================== GET ALL RESUMES ====================
export const getAllResumes = async (): Promise<ResumeResponse[]> => {

  try {
    logger.debug("📥 Fetching resumes...");

    // ✅ httpClient automatically sends cookies (withCredentials: true)
    // ✅ If not authenticated, backend returns 401 and interceptor handles redirect

    // ✅ Add cache-busting to get fresh data (not cached)
    const response = await httpClient.get('/resumes', {
      params: {
        _t: Date.now() // Cache buster
      },
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache'
      }
    });

    logger.debug("✅ Response received:", {
      status: response.status,
      isArray: Array.isArray(response.data),
      count: Array.isArray(response.data) ? response.data.length : 0
    });

    if (Array.isArray(response.data)) {
      logger.debug("✅ Processing resumes:", { count: response.data.length });

      // ✅ Log first resume's personalInfo to debug
      if (response.data.length > 0) {
        logger.debug("🔍 First resume personalInfo:", response.data[0]?.personalInfo);
      }

      const transformedResumes = response.data.map((resume: ResumeResponse & { _id?: string }) => {
        const resumeId = resume.id || resume._id;

        if (!resumeId) {
          logger.warn("⚠️ Resume missing ID");
        }

        // ✅ Log each resume's personalInfo
        logger.debug(`📋 Resume ${resumeId} personalInfo:`, resume.personalInfo);

        return {
          ...resume,
          id: resumeId,
        } as ResumeResponse;
      });

      const validResumes = transformedResumes.filter(r => r.id);

      if (validResumes.length > 0 && validResumes[0].id) {
        const firstResumeId = validResumes[0].id;
        logger.debug("💾 Storing first resume ID");
        localStorage.setItem("current_resume_id", firstResumeId);
      }

      return validResumes;
    }

    if (response.data && typeof response.data === 'object') {
      const resumeId = (response.data as ResumeResponse & { _id?: string }).id || (response.data as ResumeResponse & { _id?: string })._id;

      if (resumeId) {
        logger.info("✅ Single resume received");
        const transformedResume = {
          ...response.data,
          id: resumeId,
        } as ResumeResponse;
        localStorage.setItem("current_resume_id", resumeId);
        return [transformedResume];
      }
    }

    logger.warn("⚠️ No valid resumes found in response");
    return [];

  } catch (error) {
    logger.error("❌ Error fetching resumes:", error);
    throw error;
  }
};

// ==================== HELPER FUNCTIONS ====================

// Type for backend custom section item
interface BackendCustomSectionItem {
  title?: string;
  subtitle?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  url?: string;
  tags?: string[];
  location?: string;
  [key: string]: string | string[] | undefined;
}

// Type for backend custom section
interface BackendCustomSection {
  id?: string;
  sectionName: string;
  icon: string;
  items: BackendCustomSectionItem[];
  source?: "core_competencies";
  // The frontend's own named-fields model, round-tripped verbatim through
  // the backend's CustomSection (extra="allow" preserves unknown keys as-is
  // — verified directly against the API). `items` above is a lossy, generic
  // projection of these same fields (built for the PDF/DOCX exporters,
  // which only understand fixed item slots like title/description/tags,
  // not arbitrarily-named fields) -- every distinct field TYPE collapses to
  // one fixed slot, so field NAMES never survive it, and a second field of
  // the same type silently overwrites the first.
  //
  // `items` is always sent empty ([]) now, NOT populated alongside `fields`.
  // The PDF/DOCX exporters read `fields` directly (careerbot-api PR #184):
  // both resume_export/pdf.py and resume_export/docx.py build a
  // `renderable_fields` list from `cs.get("fields")` and render that
  // instead of `items`. If a future export path is added that only
  // understands `items`, populate `items` again here until it too reads `fields`.
  fields?: CustomField[];
}

/** A field as it is saved: without the editor's mark of a field made from an older section's `items`. */
const savedField = (field: CustomField): CustomField => {
  if (!field?.fromItems) return field;
  const saved = { ...field };
  delete saved.fromItems;
  return saved;
};

/**
 * Transform frontend customSections (fields-based) to backend format (items-based)
 */
export const transformCustomSectionsForBackend = (customSections: CustomSection[]): BackendCustomSection[] => {
  // `fields` is the canonical, lossless custom-section model. A prior mapper
  // also synthesized one generic item from every field; two fields of different
  // types then competed for the same item keys (`tags`, `description`, etc.).
  // Keep legacy `items` empty for new saves and let the backend render `fields`
  // directly (see the BackendCustomSection.fields comment above for the
  // backend PR that made this safe). Legacy records that only have `items`
  // still use the read fallback.
  // Persist the section definition even before it has fields or values. The
  // editor needs that shell on reload so the user can add the first field.
  // Preview templates already suppress custom sections with no fields, and
  // exporters ignore empty `fields`, so retaining the definition does not
  // create a blank section in the rendered resume.
  return customSections.map((section) => ({
      ...(section.id && !section.id.startsWith('custom_') ? { id: section.id } : {}),
      sectionName: section.sectionName,
      icon: 'custom',
      items: [],
      // The mark of a field made from `items` on load is the editor's own: once saved, the field is a real one
      fields: Array.isArray(section.fields) ? section.fields.map(savedField) : section.fields,
      ...(section.source ? { source: section.source } : {}),
    }));
};

/**
 * Transform backend customSections (items-based) to frontend format (fields-based)
 */
const transformCustomSectionsFromBackend = (backendSections: BackendCustomSection[]): CustomSection[] => {
  if (!backendSections || backendSections.length === 0) return [];

  return backendSections.map((section, sectionIndex) => {
    // Prefer the verbatim named fields written alongside `items` by
    // transformCustomSectionsForBackend (round-tripped as-is through the
    // backend's CustomSection.fields extra field). Only reconstruct generic
    // labels from `items` for genuinely legacy sections that predate this
    // and never got a `fields` array at all -- reconstructing from `items`
    // when `fields` IS present is what silently replaced "Technical
    // Strengths"/"Automation Testing" with generic "Tags"/"Description" on
    // every reload.
    if (section.fields && section.fields.length > 0) {
      return {
        id: section.id || `custom_${Date.now()}_${sectionIndex}`,
        sectionName: section.sectionName,
        fields: section.fields,
        ...(section.source ? { source: section.source } : {}),
      };
    }

    const fields: CustomField[] = [];

    // If section has items, convert first item to fields
    if (section.items && section.items.length > 0) {
      const item = section.items[0]; // Take first item

      // Map backend item fields to frontend fields
      if (item.title) {
        fields.push({
          id: `field_title_${sectionIndex}`,
          fieldName: 'Title',
          fieldType: 'text',
          value: item.title,
        });
      }

      if (item.subtitle) {
        fields.push({
          id: `field_subtitle_${sectionIndex}`,
          fieldName: 'Subtitle',
          fieldType: 'text',
          value: item.subtitle,
        });
      }

      if (item.description) {
        fields.push({
          id: `field_description_${sectionIndex}`,
          fieldName: 'Description',
          fieldType: 'textarea',
          value: item.description,
        });
      }

      if (item.startDate) {
        fields.push({
          id: `field_startDate_${sectionIndex}`,
          fieldName: 'Start Date',
          fieldType: 'date',
          value: item.startDate,
        });
      }

      if (item.endDate) {
        fields.push({
          id: `field_endDate_${sectionIndex}`,
          fieldName: 'End Date',
          fieldType: 'date',
          value: item.endDate,
        });
      }

      if (item.url) {
        fields.push({
          id: `field_url_${sectionIndex}`,
          fieldName: 'URL',
          fieldType: 'url',
          value: item.url,
        });
      }

      if (item.location) {
        fields.push({
          id: `field_location_${sectionIndex}`,
          fieldName: 'Location',
          fieldType: 'text',
          value: item.location,
        });
      }

      if (item.tags && item.tags.length > 0) {
        fields.push({
          id: `field_tags_${sectionIndex}`,
          fieldName: 'Tags',
          fieldType: 'list',
          value: item.tags,
        });
      }
    }

    return {
      id: section.id || `custom_${Date.now()}_${sectionIndex}`,
      sectionName: section.sectionName,
      // The downloads can leave such a field out (by its id), but not one point of it (CustomField.fromItems)
      fields: fields.map((field) => ({ ...field, fromItems: true as const })),
      ...(section.source ? { source: section.source } : {}),
    };
  });
};

/**
 * Transform professionalSummary to include both summary and targetRole
 * ✅ Backend now accepts object format with summary and targetRole
 */
const transformResumeDataForBackend = (resumeData: Partial<ResumeResponse>): Partial<ResumeResponse> => {
  const transformed = { ...resumeData };

  // Skills are managed exclusively via individual skill endpoints (POST/DELETE).
  // Sending them through PATCH causes a backend error, so strip them here.
  delete transformed.skills;
  delete transformed.categorizedSkills;

  // ✅ Send full professionalSummary object (summary + targetRole) to backend
  if (transformed.professionalSummary && typeof transformed.professionalSummary === 'object') {
    transformed.professionalSummary = {
      summary: transformed.professionalSummary.summary || '',
      targetRole: transformed.professionalSummary.targetRole || ''
    };
  }

  // Strip the snake_case alias — backend PATCH accepts personalInfo and normalizes
  // internally; sending both risks divergence if values ever differ.
  const raw = transformed as Record<string, unknown>;
  if (raw['personal_info'] && !transformed.personalInfo) {
    raw['personalInfo'] = raw['personal_info'];
  }
  delete raw['personal_info'];

  // Transform customSections from fields-based to items-based structure
  if (transformed.customSections && Array.isArray(transformed.customSections) && transformed.customSections.length > 0) {
    logger.info("🔄 Transforming customSections from fields to items format...");
    const backendFormatted = transformCustomSectionsForBackend(transformed.customSections);
    transformed.customSections = backendFormatted as unknown as CustomSection[];
    // Also populate snake_case field — backend PDF generator reads custom_sections
    (transformed as Record<string, unknown>).custom_sections = backendFormatted;
    logger.info("✅ Transformed customSections:", transformed.customSections);
  }

  return transformed;
};

// ==================== UPDATE RESUME ====================
export const updateResume = async (
  resumeId: string,
  resumeData: Partial<ResumeResponse>
): Promise<ResumeResponse> => {

  try {
    logger.debug("📝 Updating resume:", { resumeId });

    const endpoint = `/resumes/${resumeId}`;

    // ✅ Transform data for backward compatibility
    const transformedData = transformResumeDataForBackend(resumeData);

    // ✅ httpClient automatically sends cookies (withCredentials: true)
    // ✅ No Authorization header needed

    const response = await httpClient.patch<ResumeResponse>(
      endpoint,
      transformedData
    );

    // Transform response customSections back to frontend format (same as getResumeById)
    // so callers can sync the real backend UUIDs back into React context
    if (response.data.customSections && Array.isArray(response.data.customSections) && response.data.customSections.length > 0) {
      response.data.customSections = transformCustomSectionsFromBackend(response.data.customSections as unknown as BackendCustomSection[]);
    }

    logger.info("✅ Resume updated successfully");
    return response.data;

  } catch (error) {
    logger.error("❌ Error updating resume:", error);
    throw error;
  }
};

// ==================== GET RESUME BY ID ====================
export const getResumeById = async (resumeId: string): Promise<ResumeResponse> => {

  try {
    logger.debug("📥 Fetching resume by ID:", resumeId);

    const response = await httpClient.get<ResumeResponse>(`/resumes/${resumeId}`);

    // Transform backend customSections (items) to frontend format (fields)
    if (response.data.customSections && Array.isArray(response.data.customSections) && response.data.customSections.length > 0) {
      logger.info("🔄 Transforming backend customSections to frontend format...");
      response.data.customSections = transformCustomSectionsFromBackend(response.data.customSections as unknown as BackendCustomSection[]);
      logger.info("✅ Transformed customSections:", response.data.customSections);
    }

    logger.info("✅ Resume fetched successfully");
    return response.data;

  } catch (error) {
    logger.error("❌ Error fetching resume:", error);
    throw error;
  }
};

// ==================== DELETE SECTION ====================
export const deleteResumeSection = async (
  resumeId: string,
  section: string
): Promise<void> => {

  try {
    logger.debug("🗑️ Deleting section:", section);

    await httpClient.delete(`/resumes/${resumeId}/sections/${section}`);

    logger.info("✅ Section deleted successfully");

  } catch (error) {
    logger.error("❌ Error deleting section:", error);
    throw error;
  }
};

// ==================== DELETE SECTION ITEM ====================
export const deleteResumeSectionItem = async (
  resumeId: string,
  section: string,
  itemId: string
): Promise<void> => {

  try {
    logger.debug("🗑️ Deleting item from section:", { section, itemId });

    await httpClient.delete(`/resumes/${resumeId}/sections/${section}/items/${itemId}`);

    logger.info("✅ Section item deleted successfully");

  } catch (error) {
    logger.error("❌ Error deleting section item:", error);
    throw error;
  }
};

// ==================== ADD SKILL TO CATEGORY ====================
export const addSkillToCategory = async (
  resumeId: string,
  category: string,
  skillName: string
): Promise<{ id?: string }> => {
  try {
    logger.debug("➕ Adding skill to category:", { category, skillName });
    const response = await httpClient.post<{ id?: string; _id?: string; skill?: { id?: string } }>(
      `/resumes/${resumeId}/skills/${encodeCategoryPath(category)}`,
      { name: skillName }
    );
    const id = response.data?.id ?? response.data?._id ?? response.data?.skill?.id;
    logger.info("✅ Skill added successfully, id:", id);
    return { id };
  } catch (error) {
    logger.error("❌ Error adding skill:", error);
    throw error;
  }
};

// ==================== UPDATE SKILL BY ID ====================
/** PUT /api/v1/resumes/{resume_id}/skills/{category}/{skill_id}: renames one skill. */
export const updateSkillById = async (
  resumeId: string,
  category: string,
  skillId: string,
  skillName: string
): Promise<void> => {
  try {
    await httpClient.put(`/resumes/${resumeId}/skills/${encodeCategoryPath(category)}/${encodeURIComponent(skillId)}`, { name: skillName });
  } catch (error) {
    logger.error("❌ Error updating skill:", error);
    throw error;
  }
};

// ==================== DELETE SKILL BY ID ====================
export const deleteSkillById = async (
  resumeId: string,
  category: string,
  skillId: string
): Promise<void> => {
  try {
    logger.debug("🗑️ Deleting skill:", { category, skillId });
    await httpClient.delete(`/resumes/${resumeId}/skills/${encodeCategoryPath(category)}/${encodeURIComponent(skillId)}`);
    logger.info("✅ Skill deleted successfully");
  } catch (error) {
    logger.error("❌ Error deleting skill:", error);
    throw error;
  }
};

// ==================== DELETE SKILL CATEGORY ====================
export const deleteSkillCategory = async (
  resumeId: string,
  category: string
): Promise<void> => {
  try {
    logger.debug("🗑️ Deleting skill category:", category);
    await httpClient.delete(`/resumes/${resumeId}/skills/categories/${encodeCategoryPath(category)}`);
    logger.info("✅ Skill category deleted successfully");
  } catch (error) {
    logger.error("❌ Error deleting skill category:", error);
    throw error;
  }
};

// ==================== RENAME SKILL CATEGORY ====================
/**
 * PATCH /api/v1/resumes/{resume_id}/skills/{category}/rename
 * Moves every skill of a custom category to `newName`. Built-in categories
 * cannot be renamed (the API answers 400).
 */
export const renameSkillCategory = async (
  resumeId: string,
  category: string,
  newName: string
): Promise<void> => {
  try {
    logger.debug("✏️ Renaming skill category:", { category, newName });
    await httpClient.patch(`/resumes/${resumeId}/skills/${encodeCategoryPath(category)}/rename`, {
      new_name: newName,
    });
    logger.info("✅ Skill category renamed successfully");
  } catch (error) {
    logger.error("❌ Error renaming skill category:", error);
    throw error;
  }
};

// ==================== TRIGGER SCORE CALCULATION ====================
export const triggerScoreCalculation = async (resumeId: string): Promise<TriggerScoreResponse> => {

  try {
    logger.debug("🚀 Triggering score calculation for resume:", resumeId);

    const response = await httpClient.post<TriggerScoreResponse>(`/resumes/${resumeId}/calculate-score`);

    logger.info("✅ Score calculation triggered:", response.data);
    return response.data ?? {};

  } catch (error) {
    logger.error("❌ Error triggering score calculation:", error);
    throw error;
  }
};

// ==================== GET BUILDER SCORE ====================
export const getBuilderScore = async (resumeId: string): Promise<BuilderScoreResponse> => {

  try {
    logger.debug("📊 Fetching builder score for resume:", resumeId);

    const response = await httpClient.get<BuilderScoreResponse>(
      `/resumes/${resumeId}/score`
    );

    logger.info("✅ Builder score fetched:", response.data);
    return response.data;

  } catch (error) {
    logger.error("❌ Error fetching builder score:", error);
    throw error;
  }
};

/** Fetch actionable AI suggestions for a completed builder score. */
export const getBuilderScoreSuggestions = async (resumeId: string): Promise<BuilderScoreSuggestionsResponse> => {
  const response = await httpClient.get<BuilderScoreSuggestionsResponse>(`/resumes/${resumeId}/score/suggestions`);
  return response.data;
};

/** Apply one builder-score recommendation. This never calls the ATS enhancer endpoint. */
export const applyBuilderScoreFix = async (
  resumeId: string,
  input: { suggestion_id: string; fix_type?: string; value?: string },
): Promise<ApplyBuilderScoreFixResponse> => {
  const response = await httpClient.post<ApplyBuilderScoreFixResponse>(`/resumes/${resumeId}/score/apply`, input);
  return response.data;
};

// ==================== GET RESUME SCORE WITH POLLING (DEPRECATED) ====================
// @deprecated Use triggerScoreCalculation + getBuilderScore directly instead.
// Do not use this function - it fabricates fake metrics.
export const getResumeScore = async (
  resumeId: string,
  onProgress?: (attempt: number, max: number) => void
): Promise<ResumeScoreResponse> => {

  try {
    logger.debug("⭐ Starting score calculation flow for resume:", resumeId);

    await triggerScoreCalculation(resumeId);

    const maxAttempts = 30;
    const pollInterval = 2000;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      logger.debug(`📊 Polling attempt ${attempt}/${maxAttempts}...`);
      onProgress?.(attempt, maxAttempts);

      await new Promise(resolve => setTimeout(resolve, pollInterval));

      try {
        const builderScore = await getBuilderScore(resumeId);

        logger.debug(`✅ Score received (attempt ${attempt}):`, builderScore.score);

        if (builderScore.score > 0) {
          logger.info("✅ Valid score received:", builderScore.score);

          return {
            overall_score: builderScore.score,
            details: {
              keywords_score: 0,
              grammar_score: 0,
              skills_match: 0,
              improvement_suggestions: []
            }
          };
        }

        logger.debug(`⏳ Score is still 0, continuing to poll...`);

      } catch (pollError) {
        logger.warn(`⚠️ Poll attempt ${attempt} failed:`, pollError);
      }
    }

    logger.warn("⏱️ Polling timeout - returning default score");
    throw new Error("Score calculation timeout. Please try again later.");

  } catch (error) {
    logger.error("❌ Error in score calculation flow:", error);
    throw error;
  }
};

// ==================== AUTO-SAVE RESUME ====================
export type AutoSaveResumeResponse = ResumeResponse & { warnings?: Array<string | { field?: string; message?: string; severity?: string; type?: string }> };

export const autoSaveResume = async (
  resumeId: string,
  resumeData: Partial<ResumeResponse>
): Promise<AutoSaveResumeResponse | null> => {

  try {
    logger.debug("💾 Auto-saving resume:", resumeId);

    // ✅ Transform data for backward compatibility
    const transformedData = transformResumeDataForBackend(resumeData);

    const response = await httpClient.patch<AutoSaveResumeResponse>(
      `/resumes/${resumeId}`,
      transformedData,
      {
        headers: {
          'X-Save-Mode': 'autosave',
        },
      }
    );

    // 204 No Content = clean autosave, no body returned
    if (response.status === 204) {
      logger.info("✅ Auto-save successful (no content)");
      return null;
    }

    if (response.data?.warnings?.length) {
      logger.warn("⚠️ Auto-save completed with warnings:", response.data.warnings);
    } else {
      logger.info("✅ Auto-save successful");
    }
    return response.data;

  } catch (error) {
    logger.error("❌ Auto-save failed:", error);
    throw error;
  }
};

// ==================== GET DRAFT RESUMES ====================
export const getDraftResumes = async (): Promise<ResumeResponse[]> => {

  try {
    logger.debug("📥 Fetching draft resumes...");

    const response = await httpClient.get<ResumeResponse[]>('/resumes/status/drafts');

    logger.info("✅ Draft resumes fetched:", response.data.length);
    return response.data;

  } catch (error) {
    logger.error("❌ Error fetching drafts:", error);
    throw error;
  }
};

// ==================== GET COMPLETED RESUMES ====================
export const getCompletedResumes = async (): Promise<ResumeResponse[]> => {

  try {
    logger.debug("📥 Fetching completed resumes...");

    const response = await httpClient.get<ResumeResponse[]>('/resumes/status/completed');

    logger.info("✅ Completed resumes fetched:", response.data.length);
    return response.data;

  } catch (error) {
    logger.error("❌ Error fetching completed resumes:", error);
    throw error;
  }
};

// ==================== PUBLISH RESUME ====================
export const publishResume = async (resumeId: string): Promise<void> => {

  try {
    logger.debug("📤 Publishing resume:", resumeId);

    // Use httpClient for automatic correlation ID and cookie handling
    const response = await httpClient.post(`/resumes/${resumeId}/publish`);

    logger.info("✅ Resume published successfully:", response.data);
  } catch (error) {
    logger.error("❌ Publish API error:", error);
    throw error;
  }
};

// ==================== DOWNLOAD RESUME ====================
export const downloadResume = async (
  resumeId: string,
  format: 'pdf' | 'doc' | 'docx',
  catalogueTemplateId?: string,
  domainTemplateId?: string,
  sectionBgColor?: string,
  accentColor?: string,
  sectionOrder?: string[],
  fontFamily?: string,
  lineSpacing?: string,
  careerLevel?: string,
  layout?: LayoutOptions,
  region?: 'us' | 'uk' | 'india',
  sectionTitles?: SectionTitleOptions,
  hiddenPersonalFields?: string[],
  hiddenContent?: string[]
): Promise<Blob> => {

  try {
    logger.debug("⬇️ Downloading resume:", resumeId, "Format:", format, "Catalogue:", catalogueTemplateId, "Domain:", domainTemplateId, "SectionBg:", sectionBgColor, "SectionOrder:", sectionOrder, "Font:", fontFamily, "LineSpacing:", lineSpacing, "CareerLevel:", careerLevel, "Region:", region);

    const backendFormat = format === 'doc' ? 'docx' : format;
    const params = new URLSearchParams({ format: backendFormat });
    if (catalogueTemplateId) params.append('catalogue_template_id', catalogueTemplateId);
    if (domainTemplateId) params.append('template_id', domainTemplateId);
    if (sectionBgColor) params.append('section_bg_color', sectionBgColor);
    if (accentColor) params.append('accent_color', accentColor);
    if (sectionOrder && sectionOrder.length > 0) params.append('section_order', JSON.stringify(sectionOrder));
    if (fontFamily) params.append('font_family', fontFamily);
    if (lineSpacing) params.append('line_height', lineSpacing);
    if (careerLevel) params.append('career_level', careerLevel);
    if (region) params.append('region', region);
    appendLayoutParams(params, layout);
    appendSectionTitles(params, sectionTitles, { listed: sectionOrder });
    appendHiddenPersonalFields(params, hiddenPersonalFields);
    appendHiddenContent(params, hiddenContent);

    logger.debug("🔍 Download URL:", `${httpClient.defaults.baseURL}/resumes/${resumeId}/download?${params.toString()}`);

    const response = await httpClient.get<Blob>(
      `/resumes/${resumeId}/download?${params.toString()}`,
      {
        responseType: 'blob',
      }
    );

    logger.info("✅ Download response received:", {
      status: response.status,
      contentType: response.headers['content-type'],
      size: response.data.size
    });

    return response.data;

  } catch (error) {
    logger.error('❌ Error downloading:', error);
    throw error;
  }
};

// A small server-rendered picture of a resume, for the thumbnails on the resume list (ResumeThumbnail).
// It uses the same backend PDF generator as the download (format=png: the generated PDF rendered to ONE tall
// image with every page stacked, the thumbnail shows its top), so it matches the exported file. The builder's own live preview does not use it: that is the React
// template, adjusted by the Style & Layout settings (usePreviewLayout).
export const getResumePreviewImage = async (
  resumeId: string,
  catalogueTemplateId?: string,
  domainTemplateId?: string,
  sectionBgColor?: string,
  accentColor?: string,
  sectionOrder?: string[],
  fontFamily?: string,
  lineSpacing?: string,
  careerLevel?: string,
  signal?: AbortSignal,
  layout?: LayoutOptions
): Promise<Blob> => {
  const params = new URLSearchParams({ format: 'png' });
  if (catalogueTemplateId) params.append('catalogue_template_id', catalogueTemplateId);
  if (domainTemplateId) params.append('template_id', domainTemplateId);
  if (sectionBgColor) params.append('section_bg_color', sectionBgColor);
  if (accentColor) params.append('accent_color', accentColor);
  if (sectionOrder && sectionOrder.length > 0) params.append('section_order', JSON.stringify(sectionOrder));
  if (fontFamily) params.append('font_family', fontFamily);
  if (lineSpacing) params.append('line_height', lineSpacing);
  if (careerLevel) params.append('career_level', careerLevel);
  appendLayoutParams(params, layout);

  const response = await httpClient.get<Blob>(
    `/resumes/${resumeId}/download?${params.toString()}`,
    { responseType: 'blob', signal }
  );
  return response.data;
};

// getTemplatesByCategory: every template, as an array (all callers use it
// that way). develop2's GET /templates/ ignores offset/limit and returns the
const parseTemplatesPage = (data: unknown): { templates: TemplateResponse[]; total?: number } => {
  if (Array.isArray(data)) return { templates: data as TemplateResponse[] };
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    if (Array.isArray(obj.templates)) {
      return {
        templates: obj.templates as TemplateResponse[],
        total: typeof obj.total === 'number' ? obj.total : undefined,
      };
    }
    if (Array.isArray(obj.data)) return { templates: obj.data as TemplateResponse[] };
  }
  return { templates: [] };
};

/**
 * Server-side template fetch with optional pagination, domain filtering, and search.
 * - Called without pagination params: returns TemplateResponse[] for backward compatibility (TemplatesTab, useTemplateRedirect)
 * - Called with pagination params: returns TemplatesResponse for client-side domain-card pagination
 * Backend: careerbot-api #387 (supports domain_family, search, offset, limit).
 */
export interface TemplatesResponse {
  templates: TemplateResponse[];
  total: number;
  offset: number;
  limit: number;
}

export async function getTemplatesByCategory(): Promise<TemplateResponse[]>;
export async function getTemplatesByCategory(domainFamily: string): Promise<TemplateResponse[]>;
export async function getTemplatesByCategory(
  domainFamily: string | undefined,
  search: string | undefined,
  offset: number,
  limit: number
): Promise<TemplatesResponse>;
export async function getTemplatesByCategory(
  domainFamily?: string,
  search?: string,
  offset?: number,
  limit?: number
): Promise<TemplateResponse[] | TemplatesResponse> {
  return fetchTemplatesWithRegion(getSavedResumeRegion(), domainFamily, search, offset, limit);
}

/** Every template for a region, as an array. The templates page passes its own region state. */
export const getTemplatesForRegion = (region: ResumeRegion): Promise<TemplateResponse[]> =>
  fetchTemplatesWithRegion(region) as Promise<TemplateResponse[]>;

async function fetchTemplatesWithRegion(
  region: ResumeRegion,
  domainFamily?: string,
  search?: string,
  offset?: number,
  limit?: number
): Promise<TemplateResponse[] | TemplatesResponse> {
  try {
    logger.debug("📋 Fetching templates:", { domainFamily, search, offset, limit });

    const params = new URLSearchParams();
    // The region changes each preview's labels and declaration.
    params.append('region', region);
    // domainFamily from UI (e.g., 'Catalogues', 'Core Engineering') maps to API domain_family parameter
    if (domainFamily && domainFamily !== 'All') {
      params.append('domain_family', domainFamily.toLowerCase());
    }
    if (search) {
      params.append('search', search);
    }

    // For pagination: fetch single page
    if (typeof offset === 'number' && typeof limit === 'number') {
      params.append('offset', String(offset));
      params.append('limit', String(limit));

      const response = await httpClient.get<unknown>(`/templates/?${params.toString()}`);
      const { templates: pageTemplates, total } = parseTemplatesPage(response.data);

      logger.info("✅ Paginated templates fetched:", {
        returned: pageTemplates.length,
        total: total ?? 0,
        offset,
        limit,
      });

      return {
        templates: pageTemplates,
        total: total ?? 0,
        offset,
        limit,
      };
    }

    // For non-pagination (backward compatibility): fetch all templates
    const allTemplates: TemplateResponse[] = [];
    let currentOffset = 0;
    const pageSize = 100;
    const maxPages = 50;

    for (let page = 0; page < maxPages; page++) {
      const pageParams = new URLSearchParams(params);
      pageParams.append('offset', String(currentOffset));
      pageParams.append('limit', String(pageSize));

      const response = await httpClient.get<unknown>(`/templates/?${pageParams.toString()}`);
      const { templates: pageTemplates, total } = parseTemplatesPage(response.data);
      allTemplates.push(...pageTemplates);

      if (total === undefined || pageTemplates.length === 0 || allTemplates.length >= total) break;
      // Use actual fetched length as next offset (handles servers that cap limit below pageSize)
      currentOffset = allTemplates.length;
    }

    logger.info("✅ All templates fetched:", allTemplates.length);
    return allTemplates;
  } catch (error) {
    logger.error("❌ Error fetching templates:", error);
    throw error;
  }
}


export const applyTemplateToResume = async (
  resumeId: string,
  templateId: string // Template ID from the templates list API response (the 'id' field)
): Promise<{ message: string; resume_id: string; template_id: string }> => {

  // ✅ Validate inputs
  if (!resumeId) {
    throw new Error("Resume ID is required");
  }
  if (!templateId) {
    throw new Error("Template ID is required");
  }

  try {
    logger.debug("🎨 Applying template to resume:", { resumeId, templateId });

    // ✅ CORRECTED: Use /templates/{resume_id}/apply endpoint
    const endpoint = `/templates/${resumeId}/apply`;
    const payload = {
      template_id: templateId // Pass template_id from list response in request body
    };

    logger.debug("🔍 POST URL:", endpoint);
    logger.debug("🔍 Request payload:", JSON.stringify(payload));

    const response = await httpClient.post<{ message: string; resume_id: string; template_id: string }>(endpoint, payload, {
      headers: {
        'Content-Type': 'application/json'
      }
    });

    logger.info("✅ Template applied successfully:", response.data);
    return response.data;

  } catch (error) {
    logger.error("❌ Error applying template:", error);
    throw error;
  }
};

/**
 * Persist the chosen style catalogue on the resume
 * (POST /templates/catalogues/{resume_id}/apply?catalogue_key=...).
 */
export const applyCatalogueToResume = async (resumeId: string, catalogueKey: string): Promise<void> => {
  await httpClient.post(`/templates/catalogues/${encodeURIComponent(resumeId)}/apply`, undefined, {
    params: { catalogue_key: catalogueKey },
  });
};

/**
 * Persist the chosen style catalogue on an enhanced resume. The catalogue
 * endpoint above only looks in the regular `resumes` collection; enhanced
 * resumes store `applied_catalogue` through their bulk update, and their
 * download reads it back. Backend: PATCH /api/v1/resume/enhance/{enhanced_id}.
 */
export const applyCatalogueToEnhancedResume = async (enhancedId: string, catalogueKey: string): Promise<void> => {
  await httpClient.patch(`/resume/enhance/${encodeURIComponent(enhancedId)}`, {
    applied_catalogue: catalogueKey,
  });
};

/**
 * Get one template by id, including preview_html / preview_css for iframe
 * rendering. Backend: GET /api/v1/templates/{template_id} (TemplateOut).
 * Errors propagate so callers can fall back to the list data.
 */
export const getTemplateById = async (
  templateId: string,
  region: ResumeRegion = getSavedResumeRegion()
): Promise<TemplateResponse> => {
  const response = await httpClient.get<TemplateResponse>(`/templates/${encodeURIComponent(templateId)}?region=${region}`);
  return response.data;
};

/**
 * Get all template categories
 */
export const getTemplateCategories = async (): Promise<string[]> => {

  try {
    logger.debug("📋 Fetching template categories");

    const response = await httpClient.get<unknown>(
      `/templates/categories`
    );
    // Handle different response formats
    const data = response.data as unknown;
    if (Array.isArray(data)) {
      return data as string[];
    }
    if (data && typeof data === 'object' && 'data' in data) {
      const arrayData = (data as Record<string, unknown>).data;
      if (Array.isArray(arrayData)) {
        return arrayData as string[];
      }
    }
    return [];
  } catch (error) {
    logger.error("❌ Error getting template categories:", error);
    throw error;
  }
};

/**
 * Get the default template
 */
export const getDefaultTemplate = async (): Promise<TemplateResponse> => {

  try {
    logger.debug("📋 Fetching default template");

    const response = await httpClient.get<TemplateResponse>(
      `/templates/default`
    );

    logger.info("✅ Default template fetched:", response.data);
    return response.data;
  } catch (error) {
    logger.error("❌ Error getting default template:", error);
    throw error;
  }
};

/**
 * Set a template as default
 */
export const setDefaultTemplate = async (templateId: string | number): Promise<unknown> => {

  try {
    logger.debug("📋 Setting default template:", templateId);

    const response = await httpClient.post(
      `/templates/${templateId}/set-default`,
      {},
      {
        params: {
          template_id: templateId
        }
      }
    );

    logger.info("✅ Default template set successfully:", response.data);
    return response.data;
  } catch (error) {
    logger.error("❌ Error setting default template:", error);
    throw error;
  }
};

