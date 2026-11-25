/**
 * How a score gain is shared between the cards that turned "fixed" in the same update.
 *
 * One card gets the whole gain. A bulk apply fixes several at once: each gets its own share, in proportion to the points
 * its card announced before it was fixed (a 0.8-point and a 3-point card must not both read "+1.9"). When any of them
 * announced nothing there is nothing to weigh by, so the gain is shared equally. Shares are rounded to 0.1.
 */
export function splitScoreGain(
  gain: number,
  ids: readonly string[],
  announced: ReadonlyMap<string, number>,
): Record<string, number> {
  const shares: Record<string, number> = {};
  if (ids.length === 0 || !(gain > 0)) return shares;
  const weights = ids.map((id) => announced.get(id) ?? 0);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const weighted = total > 0 && weights.every((weight) => weight > 0);
  ids.forEach((id, index) => {
    const share = weighted ? (gain * weights[index]) / total : gain / ids.length;
    shares[id] = Math.round(share * 10) / 10;
  });
  return shares;
}
