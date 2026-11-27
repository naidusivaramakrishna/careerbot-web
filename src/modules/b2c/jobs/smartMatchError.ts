import type { SmartMatchResponse } from "@/modules/candidate-features/resume-core/doors/jobsApi";

// careerbot-api's MatchedJobsResponse.unscored_reason when the profile has no
// skills (explicit or from project technologies): `jobs` is then a plain
// newest-first list with `match` null on every row, and stays that way until
// the user adds skills — so it is an answer, not a warm-up to wait out.
export const UNSCORED_REASON_NO_PROFILE_SKILLS = "no_profile_skills";

export function isNoSkillsList(data: Pick<SmartMatchResponse, "scored" | "unscored_reason">): boolean {
  return data.scored === false && data.unscored_reason === UNSCORED_REASON_NO_PROFILE_SKILLS;
}

export interface SmartMatchFailure {
  // Shown to the user (toast and the empty state).
  message: string;
  // For the browser log, so a failure can be matched to the API's own log line.
  status?: number;
  errorId?: string;
  kind: "offline" | "timeout" | "session" | "forbidden" | "disabled" | "server" | "unreadable" | "unknown";
}

interface AxiosLikeError {
  code?: string;
  message?: string;
  response?: { status?: number; data?: { error?: { error_id?: string } } };
}

// One message per cause instead of one "try again later" for everything: that
// single message hid a client-side crash (a web build that read match.score
// when the API sent match: null) as if it were a server outage.
export function describeSmartMatchError(err: unknown): SmartMatchFailure {
  const e = (err ?? {}) as AxiosLikeError;
  const status = e.response?.status;
  const errorId = e.response?.data?.error?.error_id;

  if (err instanceof TypeError && !e.response) {
    return {
      kind: "unreadable",
      message: "Smart Match got a reply it couldn't read. Please refresh the page; if it keeps happening, report it to support.",
    };
  }
  if (e.code === "ECONNABORTED" || e.code === "ETIMEDOUT") {
    return {
      kind: "timeout",
      message: "Smart Match is taking longer than usual. Please try again in a minute.",
    };
  }
  if (!e.response) {
    return {
      kind: "offline",
      message: "Couldn't reach CareerBOT. Please check your internet connection and try again.",
    };
  }
  // Only a 401 means the sign-in itself was refused. A 403 is not an expired
  // session in this codebase: the shared http client treats it as a tenant
  // mismatch (no token refresh), and careerbot-api also sends 403 when a
  // college has switched a feature off (COLLEGE_FEATURE_DISABLED). Signing in
  // again fixes neither, so a 403 gets its own message.
  if (status === 401) {
    return {
      kind: "session",
      status,
      errorId,
      message: "Your session has expired. Please sign in again to see your matches.",
    };
  }
  if (status === 403) {
    return {
      kind: "forbidden",
      status,
      errorId,
      message: "Smart Match isn't available on your account right now. You can still browse all jobs; contact support if you think this is a mistake.",
    };
  }
  if (status === 503) {
    return {
      kind: "disabled",
      status,
      errorId,
      message: "Smart Match is switched off for a short while. You can still browse all jobs.",
    };
  }
  if (status !== undefined && status >= 500) {
    return {
      kind: "server",
      status,
      errorId,
      message: "Smart Match hit a server error. Please try again in a minute.",
    };
  }
  return {
    kind: "unknown",
    status,
    errorId,
    message: "Could not load Smart Match jobs. Please try again.",
  };
}
