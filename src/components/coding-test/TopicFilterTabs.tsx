export default function TopicFilterTabs<T extends string>({
  categories,
  active,
  counts,
  onChange,
  label = 'Filter by topic category',
  labels,
}: {
  categories: readonly T[];
  active: T;
  counts: Partial<Record<T, number>>;
  onChange: (category: T) => void;
  label?: string;
  labels?: Partial<Record<T, string>>;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {categories.map((category) => (
        <button
          type="button"
          key={category}
          aria-pressed={category === active}
          onClick={() => onChange(category)}
          className="rounded-lg border border-blue-100 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:border-blue-400 aria-pressed:border-blue-700 aria-pressed:bg-blue-700 aria-pressed:text-white"
        >
          {labels?.[category] ?? category}{counts[category] !== undefined && ` (${counts[category]})`}
        </button>
      ))}
    </div>
  );
}
