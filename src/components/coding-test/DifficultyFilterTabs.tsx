import { DIFFICULTIES } from '@/modules/assessment-runner/coding/ui';
import type { CodingTestDifficulty } from '@/modules/assessment-runner/coding/types';
import TopicFilterTabs from './TopicFilterTabs';

type DifficultyFilter = 'all' | CodingTestDifficulty;
const filters: DifficultyFilter[] = ['all', ...DIFFICULTIES];
const labels = { all: 'All', easy: 'Easy', medium: 'Medium', hard: 'Hard' };

export default function DifficultyFilterTabs({
  active,
  counts,
  onChange,
}: {
  active: DifficultyFilter;
  counts: Partial<Record<DifficultyFilter, number>>;
  onChange: (difficulty: DifficultyFilter) => void;
}) {
  return (
    <TopicFilterTabs categories={filters} active={active} counts={counts} labels={labels}
      label="Filter by difficulty" onChange={onChange} />
  );
}
