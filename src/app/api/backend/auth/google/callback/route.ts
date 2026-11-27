import { NextRequest, NextResponse } from 'next/server';
import { sanitiseCookie } from '@/modules/foundation/session/cookieUtils';
import { withApiMetrics } from '@/modules/foundation/tracing/withApiMetrics';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:8000';


/**
 * Handle Google OAuth callback by proxying to backend and setting cookies properly.
 *
 * Flow:
 * 1. Google redirects to /api/backend/auth/google/callback?code=...&state=...
 * 2. We forward to backend at /api/v1/auth/google/callback
 * 3. Backend exchanges code, creates user, sets tokens in httpOnly cookies
 * 4. We sanitize Set-Cookie headers for frontend domain
 * 5. We redirect to /auth/google/success with tokens in URL as backup
 */
async function handleGET(request: NextRequest) {
  try {
    const code = request.nextUrl.searchParams.get('code');
    const state = request.nextUrl.searchParams.get('state');

    if (!code) {
      return NextResponse.redirect(
        new URL('/auth/error?message=missing_code', request.url)
      );
    }

    const tenantId = request.cookies.get('tenant_id')?.value || 'public';

    // Forward to backend Google callback endpoint
    const backendUrl = new URL('/api/v1/auth/google/callback', BACKEND_URL);
    backendUrl.searchParams.set('code', code);
    if (state) backendUrl.searchParams.set('state', state);

    // Never log backendUrl — it carries the live authorization code and state.
    console.info('[Google OAuth] Exchanging authorization code');

    const backendResponse = await fetch(backendUrl.toString(), {
      method: 'GET',
      headers: {
        'X-Tenant-Id': tenantId,
        'accept': 'application/json',
      },
      redirect: 'manual', // Don't follow redirects automatically
    });

    console.log(`[Google OAuth] Backend response status: ${backendResponse.status}`);

    // Backend returns a redirect (302) to frontend success page
    // We need to extract the location header and sanitize any Set-Cookie headers
    if (backendResponse.status === 302 || backendResponse.status === 307) {
      const location = backendResponse.headers.get('location');
      if (!location) {
        return NextResponse.redirect(new URL('/auth/error?message=no_redirect', request.url));
      }

      // The Location header can carry auth material; log only that we got one.
      console.info('[Google OAuth] Backend returned a redirect');

      // Parse the redirect URL to extract tokens
      const redirectUrl = new URL(location, BACKEND_URL);
      // Redirect WITHOUT copying any token into the query string.
      //
      // This previously forwarded access_token / refresh_token "for backup (in
      // case cookies don't work)". A token in a URL is persisted to browser
      // history, sent in the Referer of later requests from that page, and
      // captured by proxy and CDN logs — and the success page then treated
      // whatever arrived as a credential. The session is carried by the
      // Set-Cookie headers forwarded below, which is the mechanism the backend
      // actually uses.
      const frontendUrl = new URL('/auth/google/success', request.url);
      const response = NextResponse.redirect(frontendUrl);

      // Sanitize and forward Set-Cookie headers from backend
      const isSecureRequest =
        request.nextUrl.protocol === 'https:' ||
        request.headers.get('x-forwarded-proto') === 'https';

      backendResponse.headers.getSetCookie().forEach((cookie) => {
        response.headers.append('Set-Cookie', sanitiseCookie(cookie, isSecureRequest, request.headers.get('host')));
      });

      console.log('[Google OAuth] Cookies set for frontend domain');
      return response;
    }

    // Handle error responses
    if (!backendResponse.ok) {
      const errorData = await backendResponse.json().catch(() => ({ error: 'OAuth failed' }));
      console.error('[Google OAuth] Backend error:', errorData);
      return NextResponse.redirect(new URL('/auth/error?message=oauth_failed', request.url));
    }

    return NextResponse.redirect(new URL('/auth/error?message=unexpected_response', request.url));

  } catch (error) {
    console.error('[Google OAuth] Callback error:', error);
    return NextResponse.redirect(new URL('/auth/error?message=server_error', request.url));
  }
}

export const GET = withApiMetrics('/api/backend/auth/google/callback', 'GET', handleGET);
