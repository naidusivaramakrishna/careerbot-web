export default function SortControl<T extends string>({
  options,
  active,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  active: T;
  onChange: (option: T) => void;
}) {
  if (options.length === 0) return null;

  return (
    <label className="inline-flex items-center gap-2 rounded-lg border border-blue-100 bg-white px-3 py-2 text-sm">
      <span className="whitespace-nowrap text-slate-600">Sort by</span>
      <select value={active} onChange={(event) => {
        const option = options.find(({ value }) => value === event.currentTarget.value);
        if (option) onChange(option.value);
      }} className="bg-white pr-2 font-semibold text-slate-950">
        {options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  );
}
