/**
 * "Duplicate" of the Professional Summary: the summary holds one text, so the copy is added under it as a new
 * paragraph (or the same list again), in the same field.
 */
import { SUMMARY_MAX_LENGTH, SUMMARY_MAX_STORED_LENGTH, summaryVisibleLength } from "../_lib/summaryLimit";

const BLOCK = /<(p|div|ul|ol|li|h[1-6]|blockquote)[\s>/]/i;

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The summary with a copy of itself under it; null when that is longer than a summary may be. */
export function duplicatedSummary(summary: string): string | null {
  // Blocks stay as they are; a plain or inline text becomes a paragraph, so the copy starts on its own line
  const isHtml = /<[a-z/]/i.test(summary);
  const block = BLOCK.test(summary) ? summary
    : isHtml ? `<p>${summary}</p>`
      : summary.split(/\r?\n/).filter((line) => line.trim()).map((line) => `<p>${escapeHtml(line.trim())}</p>`).join("");
  const doubled = block + block;
  return summaryVisibleLength(doubled) > SUMMARY_MAX_LENGTH || doubled.length > SUMMARY_MAX_STORED_LENGTH ? null : doubled;
}
