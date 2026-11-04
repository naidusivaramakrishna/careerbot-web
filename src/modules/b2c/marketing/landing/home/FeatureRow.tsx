import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';

export interface FeatureChip {
  label: string;
  href: string;
  /** File name (no extension) in /assets/header. */
  icon?: string;
}

interface FeatureRowProps {
  id: string;
  /** Background band; rows alternate so the page reads as separate sections. */
  tone?: 'white' | 'tint';
  /** File name (no extension) in /assets/header, shown next to the category label. */
  icon: string;
  category: string;
  title: string;
  description: string;
  points: string[];
  chips?: FeatureChip[];
  actions: ReactNode;
  visual: ReactNode;
  /** Put the visual on the left on desktop. */
  reverse?: boolean;
}

export const primaryButton =
  'inline-flex h-[39px] items-center justify-center rounded bg-[#2557a7] px-5 text-[15px] font-semibold text-white transition-colors hover:bg-[#1e4a94]';
export const secondaryButton =
  'inline-flex h-[39px] items-center justify-center rounded bg-[#e4eaf5] px-5 text-[15px] font-semibold text-[#2557a7] transition-colors hover:bg-[#d8e1f1]';

// A feature section: copy on one side, a product mockup on the other. Same container as every pre-login section.
export default function FeatureRow({ id, tone = 'white', icon, category, title, description, points, chips, actions, visual, reverse }: FeatureRowProps) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className={`scroll-mt-20 ${tone === 'tint' ? 'bg-[#f5f8fd]' : 'bg-white'}`}>
      <div className="mx-auto max-w-[1536px] px-5 py-14 sm:px-8 lg:py-[84px] xl:px-[100px]">
        <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-[6%]">
          <div className={reverse ? 'lg:order-2' : ''}>
            <p className="flex items-center gap-2.5 text-sm font-semibold text-[#2557a7]">
              <Image src={`/assets/header/${icon}.svg`} alt="" width={22} height={22} className="h-[22px] w-[22px] object-contain" />
              {category}
            </p>
            <h2 id={`${id}-heading`} className="mt-3 max-w-[520px] text-[26px] font-bold leading-[1.3] text-black [text-wrap:balance] sm:text-[32px] lg:text-[34px]">
              {title}
            </h2>
            <p className="mt-4 max-w-[520px] text-justify text-sm font-medium leading-[22px] text-gray-700">{description}</p>

            <ul className="mt-5 space-y-3">
              {points.map((point) => (
                <li key={point} className="flex items-center gap-3 text-sm font-medium leading-5 text-gray-900">
                  <Image src="/assets/landing/icons/points.svg" alt="" width={22} height={22} className="h-[22px] w-[22px] shrink-0" />
                  {point}
                </li>
              ))}
            </ul>

            {chips && (
              <div className="mt-6 flex flex-wrap gap-2.5">
                {chips.map((chip) => (
                  <Link
                    key={chip.label}
                    href={chip.href}
                    className="inline-flex h-9 items-center gap-2 rounded-full border border-[#d6e1f2] bg-white px-3.5 text-[13px] font-semibold text-[#2557a7] transition-colors hover:border-[#2557a7] hover:bg-[#eef4fc]"
                  >
                    {chip.icon && <Image src={`/assets/header/${chip.icon}.svg`} alt="" width={16} height={16} className="h-4 w-4 object-contain" />}
                    {chip.label}
                  </Link>
                ))}
              </div>
            )}

            <div className="mt-7 flex flex-wrap gap-3">{actions}</div>
          </div>

          <div className={`min-w-0 ${reverse ? 'lg:order-1' : ''}`}>{visual}</div>
        </div>
      </div>
    </section>
  );
}
