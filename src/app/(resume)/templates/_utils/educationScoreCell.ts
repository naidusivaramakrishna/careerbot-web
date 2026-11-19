/**
 * The score as one compact table cell ("8.5 CGPA", "85%"). A UK honours
 * classification is a category, so it reads "Classification: 2:1" as in the
 * other layouts and the export, not "2:1 Classification".
 */
export const formatEducationScoreCell = (scoreValue?: string, scoreType?: string): string => {
  if (!scoreValue) return "";
  if (scoreType === "Classification") return `Classification: ${scoreValue}`;
  return `${scoreValue}${scoreType === "Percentage" ? "%" : (scoreType ? ` ${scoreType}` : "")}`;
};
