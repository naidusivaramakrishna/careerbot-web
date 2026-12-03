import Image from 'next/image';
import type { ReactNode } from 'react';

export default function PracticeBanner({
  title,
  description,
  logo,
  children,
  compact = false,
}: {
  title: string;
  description: string;
  logo?: string;
  children?: ReactNode;
  compact?: boolean;
}) {
  return (
    <section className={`relative isolate flex items-center overflow-hidden rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50 via-blue-100 to-blue-200 px-5 sm:px-7 ${compact ? 'min-h-28 py-4' : 'min-h-44 py-6'}`}>
      <div aria-hidden="true" className="absolute -right-20 -bottom-24 -z-10 hidden h-64 w-[55%] -rotate-12 rounded-[50%] bg-blue-300/40 md:block" />
      <div className="flex min-w-0 flex-wrap items-start gap-3 sm:flex-nowrap sm:gap-4 md:w-3/5">
        {logo && (
          <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-white/70 sm:size-16">
            <Image src={logo} alt="" width={44} height={44} className="object-contain" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className={`font-extrabold tracking-tight text-slate-950 ${compact ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'}`}>{title}</h1>
          <p className="mt-1 max-w-md text-sm leading-snug text-slate-800 sm:text-base">{description}</p>
          {children && <div className="mt-3 flex flex-wrap items-center gap-2.5">{children}</div>}
        </div>
      </div>
      <Image
        src="/assets/header/coding-practice-banner.webp"
        alt=""
        width={1000}
        height={385}
        sizes="(min-width: 1280px) 420px, (min-width: 768px) 35vw, 1px"
        className={`pointer-events-none absolute right-3 bottom-0 hidden w-[40%] object-contain object-right-bottom md:block lg:right-5 ${compact ? 'max-h-28 max-w-80' : 'max-h-44 max-w-[28rem]'}`}
      />
    </section>
  );
}
