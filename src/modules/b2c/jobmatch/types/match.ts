// Match-related TypeScript interfaces

export interface AnalysisContentProps {
  readonly jdText: string;
  readonly initialPreviewTab?: "resume" | "jd";
  /** Opens straight on the Actionable Fixes screen (the overview's "See Suggested Fixes"). */
  readonly initialFixesOpen?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly matchResults: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly parsedResumeData?: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly parsedJDData?: any;
  readonly onBackToUpload?: () => void;
  /** File names shown above each document in the side-by-side view. */
  readonly resumeName?: string;
  readonly jobDescriptionName?: string;
}

export interface MatchedMap {
  [key: string]: boolean;
}

export interface TopAnalysisBarProps {
  matchScore?: number;
  missingCriticalCount: number;
  missingImportantCount: number;
  missingNiceToHaveCount: number;
  missingSoftSkillsCount: number;
}
