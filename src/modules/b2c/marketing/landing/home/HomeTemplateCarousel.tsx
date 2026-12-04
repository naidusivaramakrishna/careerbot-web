'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { resolveTemplateImageUrl } from '@/modules/foundation/utils/doors/imageUtils';

const templates = [
  { key: 'software-engineering', label: 'Software Engineering', preview: '/assets/templates/previews/software_engineering_early_career_resume.png', fallback: '/assets/templates/software_engineering.png' },
  { key: 'finance', label: 'Finance', preview: '/assets/templates/previews/finance_early_career_resume.png', fallback: '/assets/templates/finance.png' },
  { key: 'healthcare', label: 'Healthcare', preview: '/assets/templates/previews/healthcare_early_career_resume.png', fallback: '/assets/templates/healthcare.png' },
  { key: 'marketing-creative', label: 'Marketing & Creative', preview: '/assets/templates/previews/marketing_creative_early_career.png', fallback: '/assets/templates/marketing_creative.png' },
  { key: 'legal', label: 'Legal', preview: '/assets/templates/previews/legal_early_career.png', fallback: '/assets/templates/legal.png' },
  { key: 'product-engineering', label: 'Product & Engineering Leadership', preview: '/assets/templates/previews/product_engineering_leadership_early_career.png', fallback: '/assets/templates/product_engineering_leadership.png' },
];

function relativeOffset(index: number, active: number) {
  let offset = (index - active + templates.length) % templates.length;
  if (offset > templates.length / 2) offset -= templates.length;
  return offset;
}

function carouselPose(offset: number) {
  if (offset === 0) return { x: '0%', scale: 1, opacity: 1, boxShadow: '0 20px 44px rgba(14, 34, 66, 0.18)' };
  if (Math.abs(offset) === 1) return { x: offset < 0 ? '-80%' : '80%', scale: 0.73, opacity: 1, boxShadow: '0 6px 18px rgba(18, 46, 92, 0.12)' };
  return { x: '0%', scale: 0.6, opacity: 0, boxShadow: '0 0 0 rgba(18, 46, 92, 0)' };
}

export default function HomeTemplateCarousel() {
  const [active, setActive] = useState(0);
  const reduceMotion = useReducedMotion();
  const move = useCallback((direction: number) => setActive((current) => (current + direction + templates.length) % templates.length), []);

  return (
    <section id="templates" aria-labelledby="templates-heading" className="overflow-hidden bg-white px-5 py-16 sm:px-6 lg:py-[88px]">
      <div className="mx-auto max-w-[1180px]">
        <div className="mx-auto mb-9 max-w-[700px] text-center">
          <h2 id="templates-heading" className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.025em] text-[#0e2242] sm:text-[34px] lg:text-[40px]">Find a Resume Template That Fits Your Style</h2>
          <p className="mt-3.5 text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">Explore professional resume templates designed to showcase your skills and experience.</p>
        </div>

        <div className="relative mx-auto max-w-[1132px] [--resume-card-width:min(430px,62vw)]">
          <div role="group" aria-roledescription="carousel" aria-label="CareerBOT resume templates" className="relative h-[min(656px,calc(min(430px,62vw)*1.526))] min-h-[400px] outline-none max-[560px]:min-h-[350px]">
            {templates.map((template, index) => {
              const offset = relativeOffset(index, active);
              const activeCard = offset === 0;
              const neighbour = Math.abs(offset) === 1;
              const showFallback = (image: HTMLImageElement) => {
                if (!image.src.endsWith(template.fallback)) image.src = template.fallback;
              };
              return (
                <motion.article
                  key={template.key}
                  initial={false}
                  animate={carouselPose(offset)}
                  transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 210, damping: 27 }}
                  style={{ zIndex: activeCard ? 4 : neighbour ? 3 : 1, marginLeft: 'calc(var(--resume-card-width) / -2)', marginTop: 'calc(var(--resume-card-width) * -0.707)' }}
                  aria-hidden={!activeCard && !neighbour}
                  className={['absolute left-1/2 top-1/2 aspect-[430/608] w-[var(--resume-card-width)] overflow-hidden rounded-[14px] border border-[#dce6f2] bg-white', activeCard || neighbour ? '' : 'pointer-events-none'].join(' ')}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={resolveTemplateImageUrl(template.preview)} alt={template.label + ' resume template'} draggable={false} loading={index === 0 ? 'eager' : 'lazy'} ref={(image) => { if (image?.complete && image.naturalWidth === 0) showFallback(image); }} onError={(event) => showFallback(event.currentTarget)} className="h-full w-full object-contain object-center" />
                  {activeCard ? <Link href="/builder/start" className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-[10px] border border-[#2557a7] bg-[#2557a7] px-[30px] py-[14px] text-[15.5px] font-semibold leading-[1.2] text-white shadow-[0_10px_22px_-10px_rgba(14,34,66,.40)] transition-colors hover:border-[#1b4486] hover:bg-[#1b4486]">Use This Template</Link> : neighbour ? <button type="button" onClick={() => setActive(index)} aria-label={'Show ' + template.label + ' template'} className="absolute inset-0 cursor-pointer" /> : null}
                </motion.article>
              );
            })}
          </div>

          <button type="button" onClick={() => move(-1)} aria-label="Previous resume template" className="absolute left-1 top-1/2 z-20 grid h-[52px] w-[52px] -translate-y-1/2 place-items-center rounded-full border border-[#dce6f2] bg-white text-[#2557a7] shadow-[0_4px_14px_-8px_rgba(18,46,92,.12)] transition-colors hover:border-[#2557a7] hover:bg-[#eef4fc] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2557a7] sm:left-4"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
          <button type="button" onClick={() => move(1)} aria-label="Next resume template" className="absolute right-1 top-1/2 z-20 grid h-[52px] w-[52px] -translate-y-1/2 place-items-center rounded-full border border-[#dce6f2] bg-white text-[#2557a7] shadow-[0_4px_14px_-8px_rgba(18,46,92,.12)] transition-colors hover:border-[#2557a7] hover:bg-[#eef4fc] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2557a7] sm:right-4"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
        </div>

        <div className="mt-1 flex justify-center gap-1">{templates.map((template, index) => <button key={template.key} type="button" onClick={() => setActive(index)} aria-label={'Show template ' + (index + 1) + ': ' + template.label} aria-current={index === active} className="p-1"><span className={['block h-[11px] w-[11px] rounded-full transition-colors', index === active ? 'bg-[#2557a7]' : 'bg-[#dce6f2]'].join(' ')} /></button>)}</div>
        <p className="sr-only" aria-live="polite">Template {active + 1} of {templates.length}: {templates[active].label}</p>
      </div>
    </section>
  );
}
