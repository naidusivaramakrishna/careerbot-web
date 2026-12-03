/**
 * Redacts the error line Next.js's built-in rewrite proxy prints (AB#4247). SERVER ONLY.
 *
 * next.config.ts rewrites /api/* to BACKEND_URL. When that upstream call fails, Next
 * (node_modules/next/dist/server/lib/router-utils/proxy-request.js) does
 *     console.error(`Failed to proxy ${target}`, err)
 * with the FULL upstream url, query string included. Our own SSE url puts the user id in the
 * query (notifications/stream?user_id=...), and REST paths carry resource ids, so every proxy
 * failure wrote personal identifiers to the server log. Next has no option for this line, so
 * src/instrumentation.ts installs this filter on the server's console at startup.
 *
 * Only a console.error whose first argument starts with "Failed to proxy " is changed; it is
 * re-written as the origin + path with every segment that is not a plain route word replaced by :id,
 * plus the error code (and the message only when it is a fixed, url-free one such as "socket hang up").
 * Every other console.error call is passed through unchanged.
 */

const PREFIX = 'Failed to proxy ';
const WRAPPED = Symbol.for('careerbot.web.proxyErrorLog.wrapped');

const OBJECT_ID = /^[0-9a-f]{24}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// A route word: lowercase, starts with a letter, short, no encoding (api, v1, mock-test, parse_resume).
const ROUTE_WORD = /^[a-z][a-z0-9_-]{0,39}$/;
const HEX_RUN = /[0-9a-f]{12,}/i;

/**
 * Keep a segment only when it looks like a route word. Everything else -- ids, numbers, encoded or
 * mixed-case text (a custom skill category "Jane%20Doe"), e-mails, tokens -- becomes :id. A plain
 * lowercase single word typed by a user can still pass; it carries no id and no query.
 */
function isRouteWord(segment: string): boolean {
  if (OBJECT_ID.test(segment) || UUID.test(segment) || HEX_RUN.test(segment)) return false;
  if (!ROUTE_WORD.test(segment)) return false;
  // Route words carry at most a couple of digits (v1, v2, s3); more means an id or a token.
  return (segment.match(/\d/g) ?? []).length <= 2;
}

/** Origin + path of an upstream url with the query, fragment and id-like path segments removed. */
export function redactProxyTarget(target: string): string {
  let parsed: URL;
  try {
    parsed = new URL(target);
  } catch {
    return '[unparseable url]';
  }
  const path = parsed.pathname
    .split('/')
    .map((segment) => (segment && !isRouteWord(segment) ? ':id' : segment))
    .join('/');
  return `${parsed.origin}${path}`;
}

// Messages known to carry no url, id or user text. Any other message is dropped: Node network
// errors can quote a url or host path, and the error code alone says what failed.
const SAFE_MESSAGES = new Set(['socket hang up', 'aborted', 'timeout']);
const ERROR_CODE = /^[A-Z][A-Z0-9_]{0,40}$/;

function describeError(err: unknown): string {
  if (err && typeof err === 'object') {
    const { code, message } = err as { code?: unknown; message?: unknown };
    const parts: string[] = [];
    if (typeof code === 'string' && ERROR_CODE.test(code)) parts.push(`code=${code}`);
    if (typeof message === 'string' && SAFE_MESSAGES.has(message)) parts.push(`message=${message}`);
    if (parts.length) return parts.join(' ');
  }
  return 'error=unknown';
}

/** Wraps `target.error` (the process console by default) once; safe to call more than once. */
export function installProxyErrorLogRedaction(target: Console = console): void {
  const original = target.error as ((...args: unknown[]) => void) & { [WRAPPED]?: true };
  if (original[WRAPPED]) return;
  const wrapped = function proxyErrorLogRedaction(this: unknown, ...args: unknown[]) {
    const first = args[0];
    if (typeof first !== 'string' || !first.startsWith(PREFIX)) {
      original.apply(this ?? target, args);
      return;
    }
    let line: string;
    try {
      const upstream = redactProxyTarget(first.slice(PREFIX.length).trim());
      line = `${PREFIX}${upstream} (upstream closed or timed out before responding) ${describeError(args[1])}`;
    } catch {
      line = `${PREFIX}[redaction failed]`;
    }
    original.call(target, line);
  } as ((...args: unknown[]) => void) & { [WRAPPED]?: true };
  wrapped[WRAPPED] = true;
  target.error = wrapped;
}
