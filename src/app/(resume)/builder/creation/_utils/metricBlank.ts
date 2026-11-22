/**
 * Writing the user's number into the blanks of a resume-enhancer suggestion ("by n%", "across n projects").
 *
 * The AI leaves a blank for a figure only the user knows; the apply call asks for it and the server writes it
 * into the resume. This fills the same blanks in the suggestion card the editor keeps, so the card matches.
 * Same tokens as the server (app/shared/utils/metric_blanks.py).
 */

// The blank's own token, with the character before it kept (the pattern consumes it).
const BLANK_TOKEN = /(^|[^A-Za-z0-9$])(n%|n\+|\$n)(?![A-Za-z0-9])/gi;

// A bare "n" is a blank only as "across n projects" / "for n labs": after one of these small words and before a
// plain lowercase word, so "O(n log n)" and "n and m" are left alone.
const BARE_N = /\b((?:[Aa]cross|[Oo]ver|[Aa]mong|[Ff]or|[Bb]y|[Oo]f|[Tt]o|[Ii]n) )n(?= (?!(?:log|squared|and|or|is|are|the|to|in|of|for|by)\b)[a-z]{3,})/g;

/** The text with the user's number written into every blank ("by n%" becomes "by 20%"). */
export function fillMetricBlank(text: string, number: string): string {
  return text
    .replace(BLANK_TOKEN, (_match, before: string, token: string) => {
      const lower = token.toLowerCase();
      return before + (lower === "n%" ? `${number}%` : lower === "n+" ? `${number}+` : `$${number}`);
    })
    .replace(BARE_N, (_match, leadIn: string) => leadIn + number);
}

export interface MetricBlank {
  /** Where the blank starts in the text, and how long it is */
  index: number;
  length: number;
  /** "n%", "n+", "$n", or a bare "n" */
  token: string;
}

/** Every blank of the text in reading order, a repeated one each time (the server numbers them the same way). */
export function findMetricBlanks(text: string): MetricBlank[] {
  const found: MetricBlank[] = [];
  for (const match of text.matchAll(new RegExp(BLANK_TOKEN.source, "gi"))) {
    const lead = match[1] ?? "";
    found.push({ index: (match.index ?? 0) + lead.length, length: match[2].length, token: match[2].toLowerCase() });
  }
  for (const match of text.matchAll(new RegExp(BARE_N.source, "g"))) {
    found.push({ index: (match.index ?? 0) + match[1].length, length: 1, token: "n" });
  }
  return found.sort((a, b) => a.index - b.index);
}

/**
 * The text with one number written into each blank: the first number into the first blank, the second into the second.
 * A blank with no number left stays a blank; spare numbers are ignored.
 */
export function fillMetricBlanks(text: string, numbers: string[]): string {
  let result = "";
  let from = 0;
  findMetricBlanks(text).forEach((blank, position) => {
    const number = numbers[position];
    if (number === undefined) return;
    const written = blank.token === "n%" ? `${number}%` : blank.token === "n+" ? `${number}+` : blank.token === "$n" ? `$${number}` : number;
    result += text.slice(from, blank.index) + written;
    from = blank.index + blank.length;
  });
  return result + text.slice(from);
}
