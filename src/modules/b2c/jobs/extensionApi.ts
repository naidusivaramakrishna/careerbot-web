import httpClient from "@/modules/foundation/http/doors/http";

// ─── Response types ───────────────────────────────────────────────────────────

export interface ExtensionSession {
  session_id: string;
  user_id: string;
  job_title: string | null;
  company: string | null;
  job_description: string | null;
  job_url: string | null;
  // OPTIONAL, and absent in practice today: the only producer in this repo —
  // `doTailor` in extension/popup/popup.js, which POSTs /extension/prefill —
  // sends job_description, job_title, company, job_url, resume_id and jd_id
  // and no location, even though the scraper already captures one
  // (extension/background/service-worker.js sanitizes `meta.location`).
  // Declared here so the portal can consume it the moment the extension
  // starts sending it; until then reads of it are always undefined.
  job_location?: string | null;
  resume_id: string | null;
  jd_id: string | null;
  profile: Record<string, unknown>;
  created_at: string;
  expires_at: string;
}

export interface ExtensionVerifyResponse {
  authenticated: boolean;
  user_id: string | null;
  email: string | null;
  full_name: string | null;
  status: string | null;
  is_verified: boolean;
  has_active_resume: boolean;
}

// ─── API calls ────────────────────────────────────────────────────────────────

/**
 * Fetch the pre-fill session created by the Chrome extension.
 * Called on portal load when ?session=<id> is present in the URL.
 */
export const getExtensionSession = async (
  sessionId: string
): Promise<ExtensionSession> => {
  const response = await httpClient.get<ExtensionSession>(
    `/extension/session/${sessionId}`
  );
  return response.data;
};

/**
 * Verify the current user is authenticated (used by the extension popup).
 * Returns 401 automatically if not logged in.
 */
export const verifyExtensionAuth = async (): Promise<ExtensionVerifyResponse> => {
  const response = await httpClient.get<ExtensionVerifyResponse>(
    "/extension/verify"
  );
  return response.data;
};
