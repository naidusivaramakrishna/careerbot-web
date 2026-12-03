/**
 * One value placed into a request path as a single segment (PR #744). encodeURIComponent keeps '/', '?' and '#' inside the
 * segment, but leaves '.', '..' and '' unchanged, and the URL parser resolves those to another endpoint ('..' climbs a level, '' drops
 * the segment). Such a value, or one encodeURIComponent cannot encode, is refused with the caller's own error, so no request is sent.
 */
export function encodePathSegment(value: string, what: string, makeError: (message: string) => Error): string {
  let encoded = '';
  try {
    encoded = encodeURIComponent(value);
  } catch {
    /* a lone UTF-16 surrogate (URIError): refused below like an empty value */
  }
  if (encoded === '' || encoded === '.' || encoded === '..') {
    throw makeError(`Invalid ${what} in the request path.`);
  }
  return encoded;
}
