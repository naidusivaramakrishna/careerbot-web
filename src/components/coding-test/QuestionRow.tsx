import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { Question } from '@/modules/assessment-runner/coding/types';
import DifficultyBadge from './DifficultyBadge';
import StatusBadge from './StatusBadge';

export default function QuestionRow({
  question,
  index,
  href,
}: {
  question: Question;
  index: number;
  href: string;
}) {
  return (
    <tr className="border-t border-blue-100 bg-white text-sm hover:bg-blue-50">
      <td className="px-3 py-2 text-slate-600">
        <span className="rounded-full bg-blue-50 px-2 py-0.5 tabular-nums">{index}</span>
      </td>
      <th scope="row" className="px-3 py-2 text-left font-semibold text-slate-950">
        <Link href={href} className="hover:underline">{question.title}</Link>
      </th>
      <td className="px-3 py-2"><DifficultyBadge difficulty={question.difficulty} /></td>
      <td className="px-3 py-2 whitespace-nowrap"><StatusBadge status={question.status} /></td>
      <td className="px-3 py-2">
        <Link href={href} aria-label={`Practice ${question.title}`}
          className="inline-flex items-center gap-1 rounded-md border border-blue-500 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-700 hover:text-white">
          Practice <ArrowRight size={13} aria-hidden="true" />
        </Link>
      </td>
    </tr>
  );
}
