import httpClient from "@/modules/foundation/http/doors/http";
import axios from "axios";
import type { AxiosRequestConfig } from 'axios';
import { logApiRequest, logApiResponse, logApiError } from "@/modules/foundation/tracing/doors/tracing";
import type { ParseResumeResponse, ParseFromProfileResponse, ParseJDResponse, ResumeData } from './types/api.types';
import { resumeFileName } from "./resumeFileName";

/* ========== SAFE HELPERS ========== */
interface ApiErrorWithRaw extends Error {
  __raw: unknown;
  status?: number;
  config?: AxiosRequestConfig;
}

function wrapAxiosError(err: import("axios").AxiosError): ApiErrorWithRaw {
  const raw = err.response?.data ?? err.message;
  const apiError = new Error(
    typeof raw === "string" ? raw : JSON.stringify(raw),
  ) as ApiErrorWithRaw;
  apiError.__raw = raw;
  apiError.status = err.response?.status;
  apiError.config = err.config;
  return apiError;
}

async function safePost<T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  try {
    logApiRequest('POST', url, data);
    const typedData = data as Record<string, unknown> | undefined;
    const response = await httpClient.post<T>(url, typedData, config);
    logApiResponse('POST', url, response.status, response.headers['x-trace-id']);
    return response.data;
  } catch (err: unknown) {
    logApiError('POST', url, err);
    if (axios.isAxiosError(err)) {
      throw wrapAxiosError(err);
    }
    throw err;
  }
}

async function safeGet<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> {
  try {
    logApiRequest('GET', url);
    const response = await httpClient.get<T>(url, config);
    logApiResponse('GET', url, response.status, response.headers['x-trace-id']);
    return response.data;
  } catch (err: unknown) {
    logApiError('GET', url, err);
    if (axios.isAxiosError(err)) {
      throw wrapAxiosError(err);
    }
    throw err;
  }
}

async function safePut<T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  try {
    logApiRequest('PUT', url, data);
    const typedData = data as Record<string, unknown> | undefined;
    const response = await httpClient.put<T>(url, typedData, config);
    logApiResponse('PUT', url, response.status, response.headers['x-trace-id']);
    return response.data;
  } catch (err: unknown) {
    logApiError('PUT', url, err);
    if (axios.isAxiosError(err)) {
      throw wrapAxiosError(err);
    }
    throw err;
  }
}

async function safeDelete<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> {
  try {
    logApiRequest('DELETE', url);
    const response = await httpClient.delete<T>(url, config);
    logApiResponse('DELETE', url, response.status, response.headers['x-trace-id']);
    return response.data;
  } catch (err: unknown) {
    logApiError('DELETE', url, err);
    if (axios.isAxiosError(err)) {
      throw wrapAxiosError(err);
    }
    throw err;
  }
}

/* ========== PARSER FUNCTIONS ========== */

export interface PreviewOptions {
  template_id?: string;
  /**
   * GET query form: a JSON *string*. careerbot-api declares it `template_json: Optional[str] = Query(...)` on
   * GET /parser/preview and GET /parser/download and json.loads it. The POST body form is an object instead:
   * see ExportResumeRequestBody.
   */
  template_json?: string;
  use_original?: boolean;
  preserve_template?: boolean;
  preserve_exact?: boolean;
  use_run_level_formatting?: boolean;
}

export async function parseResume(file: File, options: { force_refresh?: boolean } = {}): Promise<ParseResumeResponse> {
  const form = new FormData();
  form.append("file", file);
  const qs = options.force_refresh ? '?force_refresh=true' : '';
  return await safePost<ParseResumeResponse>(`/parser/parse_resume/${qs}`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
}

export async function parseResumeFromProfile(): Promise<ParseFromProfileResponse> {
  return await safePost<ParseFromProfileResponse>(`/parser/parse-from-profile`);
}

export async function getResume(resume_id: string): Promise<ResumeData> {
  return await safeGet<ResumeData>(`/parser/get_resume/?resume_id=${resume_id}`);
}

export interface ParsedResumeListItem extends Record<string, unknown> {
  resume_id?: string;
  id?: string;
  _id?: string;
  display_name?: string;
  file_name?: string;
  filename?: string;
  original_filename?: string;
  name?: string;
  updated_at?: string;
  created_at?: string;
  uploaded_at?: string;
  parsed_at?: string;
}

type ParsedResumeListResponse =
  | ParsedResumeListItem[]
  | {
      resumes?: ParsedResumeListItem[];
      items?: ParsedResumeListItem[];
      data?: ParsedResumeListItem[];
    };

/** Lists resumes persisted by the parser service. */
export async function getParsedResumes(
  options: { skipAuthRedirect?: boolean } = {},
): Promise<ParsedResumeListItem[]> {
  const response = await safeGet<ParsedResumeListResponse>("/parser/resumes", {
    headers: {
      ...(options.skipAuthRedirect && { "X-Skip-Auth-Redirect": "true" }),
    },
  });

  if (Array.isArray(response)) return response;
  if (Array.isArray(response.resumes)) return response.resumes;
  if (Array.isArray(response.items)) return response.items;
  if (Array.isArray(response.data)) return response.data;
  return [];
}

function buildPreviewParams(options: PreviewOptions): URLSearchParams {
  const params = new URLSearchParams();
  if (options.template_id) params.set('template_id', options.template_id);
  if (options.template_json) params.set('template_json', options.template_json);
  if (options.use_original != null) params.set('use_original', String(options.use_original));
  if (options.preserve_template != null) params.set('preserve_template', String(options.preserve_template));
  if (options.preserve_exact != null) params.set('preserve_exact', String(options.preserve_exact));
  if (options.use_run_level_formatting != null) params.set('use_run_level_formatting', String(options.use_run_level_formatting));
  return params;
}

export async function previewResume(resume_id: string, options: PreviewOptions = {}): Promise<ResumeData> {
  const params = buildPreviewParams(options);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return await safeGet<ResumeData>(`/parser/preview/${resume_id}${qs}`);
}

export async function downloadResumeJson(resume_id: string, options: PreviewOptions = {}): Promise<ResumeData> {
  const params = buildPreviewParams(options);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return await safeGet<ResumeData>(`/parser/download/${resume_id}${qs}`);
}

export async function deleteResume(resume_id: string): Promise<void> {
  await safeDelete(`/parser/delete_resume/${resume_id}`);
}

// calculateATS removed — ATS scoring is now bundled with the enhance endpoint on the backend.

export async function enhanceKeywords(resume_id: string): Promise<unknown> {
  return await safePost<unknown>(`/parser/keyword_enhancement/${resume_id}`);
}

/* ========== JD PARSING ========== */
function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function getRaw(err: unknown): unknown {
  return (err as { __raw?: unknown })?.__raw;
}

function handleDuplicateJd(err: unknown): ParseJDResponse {
  const raw = getRaw(err) as { detail?: { error?: string; existing_id?: string } } | undefined;
  if (raw?.detail?.error === "duplicate_jd") {
    return { raw, jd_id: raw.detail?.existing_id, duplicate: true } as ParseJDResponse;
  }
  throw err as Error;
}

function extractJdId(data: unknown): string | null {
  if (!isObject(data)) return null;

  const results = data['results'];
  if (Array.isArray(results) && results.length) {
    const first = results[0] as Record<string, unknown>;
    return (first['id'] || first['existing_id'] || first['jd_id']) as string | null;
  }

  if (typeof data['jd_id'] === 'string') return data['jd_id'] as string;
  if (typeof data['id'] === 'string') return data['id'] as string;

  const inner = data['data'];
  if (isObject(inner)) {
    if (typeof inner['jd_id'] === 'string') return inner['jd_id'] as string;
    if (typeof inner['id'] === 'string') return inner['id'] as string;
  }

  return null;
}

const JD_TEXT_FIELDS = ['text', 'content', 'jd_text', 'extracted_text', 'raw_text', 'full_text', 'description', 'job_description'];

function firstTextField(obj: Record<string, unknown>): string | null {
  for (const key of JD_TEXT_FIELDS) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return val;
  }
  return null;
}

// Job description bodies run to hundreds of characters — far longer than any id,
// filename, or status field — so once known field names fail, the longest string
// in the payload is almost certainly the extracted text.
const JD_TEXT_MIN_LENGTH = 80;
const JD_TEXT_SKIP_KEYS = new Set([
  'id', 'jd_id', '_id', 'existing_id', 'match_id', 'resume_id', 'user_id',
  'file_name', 'filename', 'url', 'trace_id', 'request_id', 'status', 'error', 'message',
]);

function betterCandidate(current: string | null, candidate: string | null): string | null {
  if (!candidate) return current;
  if (!current || candidate.length > current.length) return candidate;
  return current;
}

function findLongestInArray(data: unknown[], depth: number): string | null {
  let best: string | null = null;
  for (const item of data) {
    best = betterCandidate(best, findLongestString(item, depth + 1));
  }
  return best;
}

function findLongestInObject(data: Record<string, unknown>, depth: number): string | null {
  let best: string | null = null;
  for (const [key, val] of Object.entries(data)) {
    if (JD_TEXT_SKIP_KEYS.has(key.toLowerCase())) continue;
    best = betterCandidate(best, findLongestString(val, depth + 1));
  }
  return best;
}

function findLongestString(data: unknown, depth = 0): string | null {
  if (depth > 4) return null;
  if (typeof data === 'string') {
    return data.trim().length >= JD_TEXT_MIN_LENGTH ? data : null;
  }
  if (Array.isArray(data)) return findLongestInArray(data, depth);
  if (isObject(data)) return findLongestInObject(data, depth);
  return null;
}

function extractJdText(data: unknown): string | null {
  if (!isObject(data)) return null;

  const results = data['results'];
  if (Array.isArray(results) && results.length && isObject(results[0])) {
    const fromResults = firstTextField(results[0] as Record<string, unknown>);
    if (fromResults) return fromResults;
  }

  const direct = firstTextField(data);
  if (direct) return direct;

  const inner = data['data'];
  if (isObject(inner)) {
    const fromInner = firstTextField(inner);
    if (fromInner) return fromInner;
  }

  return findLongestString(data);
}

export async function parseJDFile(file: File) {
  const form = new FormData();
  form.append("files", file);
  try {
    const res = await safePost<unknown>(`/jd/extract?skip_duplicate_check=false`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return { raw: res, jd_id: extractJdId(res), jd_text: extractJdText(res), duplicate: false } as ParseJDResponse;
  } catch (err: unknown) {
    return handleDuplicateJd(err);
  }
}

export async function parseJDText(text: string, options: { skipAuthRedirect?: boolean } = {}) {
  try {
    const res = await safePost<unknown>(`/jd/parse`, {
      jd_texts: [text],
      skip_duplicate_check: false,
    }, options.skipAuthRedirect ? { headers: { "X-Skip-Auth-Redirect": "true" } } : undefined);
    return { raw: res, jd_id: extractJdId(res), jd_text: extractJdText(res) ?? text, duplicate: false } as ParseJDResponse;
  } catch (err: unknown) {
    return handleDuplicateJd(err);
  }
}

export async function parseJDUrl(url: string) {
  try {
    const res = await safePost<unknown>(`/jd/extract-url`, {
      url: url,
      skip_duplicate_check: false,
    });
    return { raw: res, jd_id: extractJdId(res), jd_text: extractJdText(res), duplicate: false } as ParseJDResponse;
  } catch (err: unknown) {
    return handleDuplicateJd(err);
  }
}

export async function parseJDByJob(jobId: string) {
  try {
    const res = await safePost<unknown>(`/jd/parse-by-job/${encodeURIComponent(jobId)}`);
    return {
      raw: res,
      jd_id: extractJdId(res),
      duplicate: Boolean(isObject(res) && res['from_cache']),
    } as ParseJDResponse;
  } catch (err: unknown) {
    return handleDuplicateJd(err);
  }
}

export interface ParsedJDDetails {
  job_title?: string;
  company?: string;
  location?: string;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * Reads the public JD record after parsing. The API has stored parser output in
 * both `Parsed_Output` and `ai_response.Parsed_Output`, so this intentionally
 * accepts both current and legacy records while returning one stable shape.
 */
function extractParsedJDDetails(response: unknown): ParsedJDDetails {
  const responseRecord = isObject(response) ? response : {};
  const document = isObject(responseRecord.data) ? responseRecord.data : responseRecord;
  const aiResponse = isObject(document.ai_response) ? document.ai_response : {};
  const candidates = [
    document.Parsed_Output,
    aiResponse.Parsed_Output,
    aiResponse,
    document,
  ].filter(isObject);

  for (const candidate of candidates) {
    const job_title = nonEmptyString(candidate.job_title) ?? nonEmptyString(candidate.title);
    const company = nonEmptyString(candidate.company) ?? nonEmptyString(candidate.company_name);
    const location = nonEmptyString(candidate.location) ?? nonEmptyString(candidate.job_location);
    if (job_title || company || location) return { job_title, company, location };
  }

  return {};
}

export async function getParsedJDDetails(jdId: string): Promise<ParsedJDDetails> {
  const response = await safeGet<unknown>(`/jd/search?id=${encodeURIComponent(jdId)}`, {
    headers: { "X-Skip-Auth-Redirect": "true" },
  });
  return extractParsedJDDetails(response);
}

/* ========== MATCHING ========== */
export async function matchResumeAndJD(resume_id: string, jd_id: string, options: { force_refresh?: boolean } = {}) {
  const qs = options.force_refresh ? '?force_refresh=true' : '';
  const data = await safePost(`/matcher/match${qs}`, {
    resume_id,
    jd_id,
  });
  return data;
}

export async function getMatchAnalytics(resume_id?: string, jd_id?: string) {
  const qs = new URLSearchParams();
  if (resume_id) qs.append("resume_id", resume_id);
  if (jd_id) qs.append("jd_id", jd_id);
  const url = qs.toString()
    ? `/matcher/analytics?${qs.toString()}`
    : `/matcher/analytics`;
  return await safeGet(url);
}

export async function listAllMatches() {
  return await safeGet(`/matcher/list`);
}

/* ========== ENHANCE APPLY / REMOVE ========== */

export async function matcherUpdateSections(
  match_id: string,
  sections: { sectionName: string; items: ({ title?: string; description?: string } | string)[] }[],
  replace = false
) {
  return await safePut(`/matcher/${match_id}/sections`, { sections, replace });
}

/**
 * DELETE /api/v1/matcher/{match_id}/sections/{section}
 * Removes a section from the stored resume (permanent; affects the preview, the
 * download and the next match). `section` may be a canonical name, an alias or
 * the display name ("Hobbies", "Work Experience"). Contact details are rejected
 * by the backend with 400.
 */
export async function matcherDeleteSection(match_id: string, section: string) {
  return await safeDelete<Record<string, unknown>>(
    `/matcher/${match_id}/sections/${encodeURIComponent(section)}`
  );
}

export async function matcherEnhanceApply(match_id: string, suggestion_id: string, fix_type = "auto", value?: string) {
  const resp = await httpClient.post<Record<string, unknown>>(
    `/matcher/enhance/apply/${match_id}`,
    { suggestion_id, fix_type, value: value ?? null, include_resume: true }
  );
  return resp.data;
}

export async function matcherEnhanceRemove(match_id: string, suggestion_id: string) {
  const resp = await httpClient.post<Record<string, unknown>>(
    `/matcher/enhance/remove/${match_id}`,
    { suggestion_id }
  );
  return resp.data;
}

/* ========== RESUME DOWNLOAD ========== */

/**
 * Body of POST /parser/download/{resume_id}: careerbot-api's ExportResumeRequest (develop2 7d15c4cc,
 * app/api/v1/endpoints/resume_parser.py:1184-1208; PreviewResumeRequest has extra="forbid", so any other key,
 * e.g. match_id, is a 422). Here template_json is an OBJECT (`Optional[Dict[str, Any]]`); the handler
 * json.dumps it and passes the string to the GET handler (resume_parser.py:3653-3681). Its JSON Schema, generated
 * by pydantic from those lines, is pinned in src/tests/fixtures/parser/__fixtures__/exportResumeRequest.schema.json
 * and checked by src/tests/unit/api/parserApi.downloadContract.test.ts.
 */
export interface ExportResumeRequestBody {
  format: 'pdf' | 'docx';
  template_id?: string;
  template_json?: Record<string, unknown> | null;
  use_original?: boolean;
  preserve_template?: boolean;
  preserve_exact?: boolean;
  use_run_level_formatting?: boolean;
}

export type DownloadResumeOptions = PreviewOptions & { format?: 'pdf' | 'docx' } & (
  | { templateObject?: undefined }
  | {
    /**
     * A whole template (the resume's template with the user's colour / font / layout changes applied), sent
     * in the request body so its size is not limited by the URL. It replaces the resume's own template for
     * this download only; nothing is saved. Not combinable with the string `template_json` (GET form).
     */
    templateObject: Record<string, unknown>;
    template_json?: never;
  }
);

/** The POST body for a download with an inline template object (see ExportResumeRequestBody). */
export function buildExportRequestBody(
  format: 'pdf' | 'docx',
  templateObject: Record<string, unknown>,
  previewOpts: Omit<PreviewOptions, 'template_json'> = {}
): ExportResumeRequestBody {
  return {
    format,
    template_json: templateObject,
    ...(previewOpts.template_id && { template_id: previewOpts.template_id }),
    ...(previewOpts.use_original != null && { use_original: previewOpts.use_original }),
    ...(previewOpts.preserve_template != null && { preserve_template: previewOpts.preserve_template }),
    ...(previewOpts.preserve_exact != null && { preserve_exact: previewOpts.preserve_exact }),
    ...(previewOpts.use_run_level_formatting != null && { use_run_level_formatting: previewOpts.use_run_level_formatting }),
  };
}

export async function downloadResumePdf(
  resume_id: string,
  filename?: string,
  match_id?: string,
  options: DownloadResumeOptions = {}
): Promise<void> {
  const { format = 'pdf', templateObject, ...previewOpts } = options;
  let response;
  try {
    // With a template object: POST with an ExportResumeRequestBody (template_json as an object). match_id is not
    // a field there, so it is not sent (the GET handler declares no match_id parameter either; the GET branch
    // below still passes it). Without one: the GET query form, template_json as a string.
    response = templateObject
      ? await httpClient.post(`/parser/download/${resume_id}`, buildExportRequestBody(format, templateObject, previewOpts), { responseType: "blob" })
      : await httpClient.get(`/parser/download/${resume_id}`, {
        params: {
          format,
          use_original: previewOpts.use_original ?? false,
          preserve_template: previewOpts.preserve_template ?? false,
          ...(previewOpts.preserve_exact != null && { preserve_exact: previewOpts.preserve_exact }),
          ...(previewOpts.use_run_level_formatting != null && { use_run_level_formatting: previewOpts.use_run_level_formatting }),
          ...(previewOpts.template_json && { template_json: previewOpts.template_json }),
          ...(previewOpts.template_id && { template_id: previewOpts.template_id }),
          ...(match_id ? { match_id } : {}),
        },
        responseType: "blob",
      });
  } catch (err: unknown) {
    // responseType: "blob" means a JSON error body (FastAPI's {"detail": "..."}) still
    // arrives as an opaque Blob, not parsed JSON — axios (and http.ts's own
    // extractBackendMessage) can't read it, so callers only ever saw a generic
    // "Request failed with status code 500" with no way to tell WHY the download
    // failed. Decode the blob here so the real backend reason reaches the caller.
    if (axios.isAxiosError(err) && err.response?.data instanceof Blob) {
      const raw = await err.response.data.text();
      let message = raw;
      try {
        const parsed = JSON.parse(raw) as { detail?: unknown; message?: unknown; error?: { message?: unknown } };
        // Mirrors http.ts's extractBackendMessage shape order: this backend's
        // own error responses use {"error":{"message": "..."}} (see the
        // download endpoint's own 500 body), checked before the plain
        // FastAPI {"detail": ...} shapes below.
        if (parsed.error && typeof parsed.error === 'object' && typeof parsed.error.message === 'string') {
          message = parsed.error.message;
        } else if (typeof parsed.detail === 'string') message = parsed.detail;
        else if (Array.isArray(parsed.detail) && typeof (parsed.detail[0] as { msg?: unknown })?.msg === 'string') {
          message = (parsed.detail[0] as { msg: string }).msg;
        } else if (typeof parsed.message === 'string') message = parsed.message;
      } catch { /* not JSON — fall back to the raw text above */ }
      throw new Error(message || err.message);
    }
    throw err;
  }
  const contentDisposition = (response.headers as Record<string, string>)["content-disposition"] ?? "";
  const serverFilename = contentDisposition.match(/filename="?([^"]+)"?/)?.[1];
  const mimeType = format === 'docx'
    ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    : 'application/pdf';
  const blob = new Blob([response.data as BlobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = serverFilename ?? filename ?? resumeFileName(format); // never the resume id
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* ========== EXPORT ========== */
export const parserApi = {
  parseResume,
  parseResumeFromProfile,
  getResume,
  previewResume,
  downloadResumeJson,
  downloadResumePdf,
  deleteResume,
  enhanceKeywords,
  parseJDFile,
  parseJDText,
  parseJDUrl,
  parseJDByJob,
  matchResumeAndJD,
  getMatchAnalytics,
  listAllMatches,
  matcherUpdateSections,
};
export default parserApi;
