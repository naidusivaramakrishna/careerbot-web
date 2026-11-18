/**
 * The date range of a job or an internship as the templates print it.
 *
 * Only the dates that exist are printed, so a missing date never leaves a lone dash ("Jan 2022 - ") or a separator
 * in front of nothing, and a job with a single month-year date (the AI parser gives it the same start and end
 * date) shows that date once, not "Oct 2023 - Oct 2023". Education already prints its range the same way.
 *
 * `start` and `end` are the formatted dates (`end` is "Present" or "Current" for a current job). `lead` is the
 * separator some layouts print before the range (", " or " | "); it is part of the result, so an empty range
 * leaves no separator behind either. Returns "" when there is nothing to print.
 */
export function joinDateRange(start: string | undefined, end: string | undefined, separator = "–", lead = ""): string {
  const from = (start ?? "").trim();
  const to = (end ?? "").trim();
  if (!from && !to) return "";
  const range = !from ? to : !to || from === to ? from : `${from} ${separator} ${to}`;
  return `${lead}${range}`;
}
