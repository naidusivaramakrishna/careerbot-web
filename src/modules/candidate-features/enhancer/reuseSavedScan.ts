/**
 * Whether the report's "scan the uploaded file again" action sends `reuse_saved_scan`.
 *
 * The enhancer endpoint in careerbot-api reads `reuse_saved_scan` only after the backend change that adds it is
 * deployed. Until then the endpoint ignores the field, the AI is asked again, and the score can change between
 * presses. The flag is off by default so this app does not send a field the deployed backend does not define.
 *
 * Set NEXT_PUBLIC_ATS_REUSE_SAVED_SCAN=true only for a build whose backend has the change. It is read at build time
 * (NEXT_PUBLIC_), and here at call time so tests can set it.
 */
export const reuseSavedScanEnabled = (): boolean => process.env.NEXT_PUBLIC_ATS_REUSE_SAVED_SCAN === "true";
