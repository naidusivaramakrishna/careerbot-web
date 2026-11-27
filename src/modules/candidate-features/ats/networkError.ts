/**
 * A request that never got an HTTP answer.
 *
 * When `fetch` cannot complete the request at all (the server is unreachable, the connection was cut, a redirect led
 * somewhere the browser cannot go, CORS hid the response) it rejects with a bare TypeError whose text is the browser's
 * own: Chrome "Failed to fetch", Firefox "NetworkError when attempting to fetch resource.", Safari "Load failed".
 * Shown as it is, the ATS upload popup read "Upload Failed - Failed to fetch" (AB#2996): no status, no hint, nothing to
 * do. These helpers recognise that case so the user is told what to try.
 */

export const NETWORK_FAILURE_MESSAGE =
  "We couldn't reach CareerBot. Check your internet connection and try again. "
  + "If it keeps happening, contact support with the time of this attempt.";

// Whole-message match: a server message that merely CONTAINS one of these words is a real answer, not this case.
const NETWORK_FAILURE_TEXT =
  /^(?:failed to fetch|load failed|fetch failed|network ?error|networkerror when attempting to fetch resource\.?|network request failed)$/i;

/** True for the browser's own "the request did not complete" error (fetch's TypeError, or axios's "Network Error"). */
export function isNetworkFetchFailure(err: unknown): boolean {
  const message = typeof err === "string" ? err : (err as { message?: unknown } | null | undefined)?.message;
  return typeof message === "string" && NETWORK_FAILURE_TEXT.test(message.trim());
}
