/**
 * The live-room preview page (/mock-interview/live/preview) shows static data,
 * not a real session. It is for local design work: production builds hide it
 * unless NEXT_PUBLIC_ENABLE_MOCK_INTERVIEW_PREVIEW=true is set at build time.
 */
export function isMockInterviewPreviewEnabled(
  nodeEnv: string | undefined = process.env.NODE_ENV,
  flag: string | undefined = process.env.NEXT_PUBLIC_ENABLE_MOCK_INTERVIEW_PREVIEW,
): boolean {
  return nodeEnv !== "production" || flag === "true";
}
