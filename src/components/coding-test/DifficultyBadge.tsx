import type { CodingTestDifficulty } from '@/modules/assessment-runner/coding/types';
import { DIFFICULTY_BADGE } from '@/modules/assessment-runner/coding/ui';

export default function DifficultyBadge({ difficulty }: { difficulty: CodingTestDifficulty }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${DIFFICULTY_BADGE[difficulty]}`}>
      {difficulty}
    </span>
  );
}
