/**
 * Next.js instrumentation hook: register() runs once when the server process starts.
 *
 * AB#4247: redact the "Failed to proxy <url>" line that Next's built-in /api rewrite proxy
 * prints, so upstream query strings (user ids) and path ids never reach the server log.
 * Node runtime only; the edge runtime never runs the rewrite proxy.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { installProxyErrorLogRedaction } = await import('@/modules/foundation/tracing/doors/proxyErrorLog');
  installProxyErrorLogRedaction();
}
