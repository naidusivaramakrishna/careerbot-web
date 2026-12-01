import Link from 'next/link';
import { ArrowRight, Flag } from 'lucide-react';
import PracticePlaceholderLink from '@/app/coding-test/_components/PracticePlaceholderLink';

const linkStyle = 'mt-3 flex items-center justify-center gap-1 rounded-md border border-blue-500 px-3 py-2 text-sm font-semibold text-blue-700';

export default function LearningPathPanel({
  language,
  hasPath,
  href,
}: {
  language: string;
  hasPath: boolean;
  href?: string;
}) {
  if (!hasPath) return null;
  const action = <>View Learning Path <ArrowRight size={15} aria-hidden="true" /></>;

  return (
    <section className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <Flag size={26} className="shrink-0 text-blue-700" aria-hidden="true" />
        <div>
          <h2 className="font-bold text-slate-950">{language} Learning Path</h2>
          <p className="mt-1 text-sm text-slate-600">Follow a structured path from basics to advanced topics.</p>
        </div>
      </div>
      {href ? (
        <Link href={href} className={linkStyle + ' hover:bg-blue-700 hover:text-white'}>{action}</Link>
      ) : (
        <PracticePlaceholderLink className={linkStyle}>{action}</PracticePlaceholderLink>
      )}
    </section>
  );
}
