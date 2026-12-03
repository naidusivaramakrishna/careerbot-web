/**
 * develop2 PR #745 (Coding Practice 2/3: hub page, language home, topic browser) rewrote the hub page and its test, and so removed
 * lines that a Stage 5 rows file records: src/app/coding-test/page.tsx (stage5-rows/687-3946.json: its api, gradingApi, types,
 * OnboardingModal and DashboardContext imports) and CodingTestHubPage.test.tsx (stage5-rows/678-3922.json: its types import and
 * DashboardContext mock). stage5Undo.ts puts these PR #745 edits back first (PR #745 is newer than Stage 5), so the rows still apply
 * and every guard that reads these files sees their Stage 5 import lines as they were before PR #745, as it was written for.
 * Each entry is [text in the file now, text before PR #745], in file order, like featurePR740Stage5.ts. Every "now" text must occur
 * exactly once (any other change to these lines still fails); a text that already is the pre-PR text comes back unchanged. No
 * imports (stage5Undo.ts imports this). Not a test file (no .test suffix). Delete with stage5Undo.ts.
 */
type Edit = readonly [string, string];

/** [file (repo path, "src/..."), its PR #745 edits in file order] */
export const PR745_STAGE5_EDITS: Readonly<Record<string, readonly Edit[]>> = {
  "src/app/coding-test/page.tsx": [
    ["import { useEffect, useState } from 'react';\nimport Link from 'next/link';\nimport { ArrowRight, Code2, GraduationCap, Layers3, Play, Trophy } from 'lucide-react';\nimport ClientLayout from '@/app/_wiring/DashboardClientLayout';\nimport LanguageCard from '@/components/coding-test/LanguageCard';\nimport OnboardingModal from '@/modules/assessment-runner/kit/OnboardingModal';\nimport ProgressStatsStrip from '@/components/coding-test/ProgressStatsStrip';\nimport { useCodingProgress } from '@/hooks/useCodingProgress';\nimport PracticeBanner from './_components/PracticeBanner';\nimport PracticeDataMessage from './_components/PracticeDataMessage';\nimport PracticePlaceholderLink from './_components/PracticePlaceholderLink';\nimport { fetchQuota } from '@/modules/assessment-runner/coding/gradingApi';\nimport { LANGUAGE_CONFIGS, SUPPORTED_LANGUAGE_SLUGS } from '@/modules/assessment-runner/coding/languageConfig';\nimport type { QuotaResponse } from '@/modules/assessment-runner/coding/types';\n",
      "import { useEffect, useMemo, useState } from 'react';\nimport Link from 'next/link';\nimport {\n  Code2, BarChart3, ChevronRight, Flame, Target, Trophy, BookOpen, TrendingUp,\n  Terminal, History,\n} from 'lucide-react';\nimport { fetchProblems } from '@/modules/assessment-runner/coding/api';\nimport { fetchProblemsAnnotated, fetchQuota } from '@/modules/assessment-runner/coding/gradingApi';\nimport type { CodingTestLanguage, ProblemWithStatus, QuotaResponse } from '@/modules/assessment-runner/coding/types';\nimport OnboardingModal from '@/modules/assessment-runner/kit/OnboardingModal';\nimport ClientLayout from '@/app/_wiring/DashboardClientLayout';\nimport { useDashboard } from '@/modules/b2c/dashboard/DashboardContext';\n"],
  ],
  "src/tests/unit/components/coding-test/CodingTestHubPage.test.tsx": [
    ["import type { DashboardResponse, QuotaResponse } from '@/modules/assessment-runner/coding/types';\n",
      "import type { ProblemWithStatus, QuotaResponse } from '@/modules/assessment-runner/coding/types';\n"],
    ["vi.mock('@/app/_wiring/DashboardClientLayout', () => ({\n",
      "vi.mock('@/modules/b2c/dashboard/DashboardContext', () => ({\n  useDashboard: () => ({\n    data: mockDashboard.data,\n    loading: false,\n    error: null,\n    creditsRemaining: null,\n    refreshDashboard: () => {},\n  }),\n}));\n\nvi.mock('@/app/_wiring/DashboardClientLayout', () => ({\n"],
  ],
};

/** `disk` (file `file`, a repo path, as read from disk) with only its PR #745 edits put back; other files come back unchanged. */
export const revertPR745Stage5 = (file: string, disk: string): string => {
  const edits = PR745_STAGE5_EDITS[file];
  if (!edits) return disk;
  const counts = edits.map(([now]) => disk.split(now).length - 1);
  if (counts.every((n) => n === 0)) return disk;
  let text = disk;
  edits.forEach(([now, before], i) => {
    if (counts[i] !== 1) throw new Error(`PR #745: ${file} must contain this edit exactly once (found ${counts[i]}): ${now.slice(0, 120)}`);
    text = text.replace(now, () => before);
  });
  return text;
};
