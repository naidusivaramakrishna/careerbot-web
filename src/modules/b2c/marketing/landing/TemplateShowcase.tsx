'use client';

import { useCallback, useRef, useState, type KeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { isAuthenticated } from '@/modules/foundation/auth/doors/isAuthenticated';
import { resolveTemplateImageUrl } from '@/modules/foundation/utils/doors/imageUtils';
import TemplatePreviewModal from './TemplatePreviewModal';

// Real template previews from the templates feature (the same files /browse-templates uses, served publicly by
// the backend). `fallback` is the local domain thumbnail, shown if the backend preview can't be loaded.
const templates = [
  { key: 'software_engineering', label: 'Software Engineering', preview: '/assets/templates/previews/software_engineering_early_career_resume.png', fallback: '/assets/templates/software_engineering.png' },
  { key: 'finance', label: 'Finance', preview: '/assets/templates/previews/finance_early_career_resume.png', fallback: '/assets/templates/finance.png' },
  { key: 'healthcare', label: 'Healthcare', preview: '/assets/templates/previews/healthcare_early_career_resume.png', fallback: '/assets/templates/healthcare.png' },
  { key: 'marketing_creative', label: 'Marketing & Creative', preview: '/assets/templates/previews/marketing_creative_early_career.png', fallback: '/assets/templates/marketing_creative.png' },
  { key: 'legal', label: 'Legal', preview: '/assets/templates/previews/legal_early_career.png', fallback: '/assets/templates/legal.png' },
  { key: 'product_engineering_leadership', label: 'Product & Engineering Leadership', preview: '/assets/templates/previews/product_engineering_leadership_early_career.png', fallback: '/assets/templates/product_engineering_leadership.png' },
];

const count = templates.length;

// Position of card `index` relative to the active one, wrapped to the shortest way round: 0 = centre, +-1 = beside.
function offsetFrom(index: number, active: number) {
  let offset = (index - active + count) % count;
  if (offset > count / 2) offset -= count;
  return offset;
}

// Active card sits in front and zoomed; neighbours sit slightly behind it, smaller, tucked under its edges.
// x is a percentage of the card's own width, so the layout follows the card size at every breakpoint.
function poseFor(offset: number) {
  if (offset === 0) return { x: '0%', scale: 1.12, opacity: 1, boxShadow: '0 20px 44px rgba(37, 87, 167, 0.24)' };
  const side = offset < 0 ? -1 : 1;
  if (Math.abs(offset) === 1) return { x: `${side * 96}%`, scale: 0.92, opacity: 0.88, boxShadow: '0 6px 18px rgba(37, 87, 167, 0.12)' };
  return { x: `${side * 190}%`, scale: 0.8, opacity: 0, boxShadow: '0 0 0 rgba(37, 87, 167, 0)' };
}

interface TemplateShowcaseProps {
  /** Opens the sign-in prompt; the user lands on `next` once logged in. */
  onRequireLogin: (next: string) => void;
  /** Vertical padding of the section; the main landing page passes its own so all its sections share one spacing. */
  paddingClassName?: string;
}

export default function TemplateShowcase({ onRequireLogin, paddingClassName = 'py-12 lg:py-14' }: TemplateShowcaseProps) {
  const router = useRouter();
  const [active, setActive] = useState(0);
  const [previewing, setPreviewing] = useState(false);
  const closePreview = useCallback(() => setPreviewing(false), []);

  // Building a resume needs an account: signed-in users go straight to the builder, everyone else is asked to log in first.
  const buildResume = useCallback(async () => {
    const signedIn = await isAuthenticated({ skipAuthRedirect: true });
    setPreviewing(false);
    if (signedIn) router.push('/builder/start');
    else onRequireLogin('/builder/start');
  }, [router, onRequireLogin]);
  const reduceMotion = useReducedMotion();

  const go = useCallback((step: number) => setActive((current) => (current + step + count) % count), []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') go(-1);
    else if (event.key === 'ArrowRight') go(1);
  };

  // A mouse drag ends with a click on whatever is under the pointer; don't let a swipe open the preview.
  const justPanned = useRef(false);
  const onPanEnd = (_: unknown, info: PanInfo) => {
    if (Math.abs(info.offset.x) > 8) {
      justPanned.current = true;
      setTimeout(() => {
        justPanned.current = false;
      }, 0);
    }
    if (Math.abs(info.offset.x) < 50) return;
    go(info.offset.x < 0 ? 1 : -1);
  };

  const arrowClass =
    'absolute top-1/2 z-20 flex size-[34px] -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#2557a7] bg-[#e4ecf8] text-[#2557a7] transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2557a7]';

  return (
    <section aria-labelledby="templates-heading" className={`bg-[#e4ecf8] ${paddingClassName}`}>
      <div className="mx-auto max-w-[1536px] px-5 text-center sm:px-8 xl:px-[100px]">
        <h2 id="templates-heading" className="text-[22px] font-bold leading-[1.4] text-black sm:text-2xl">
          Explore Resume Templates
        </h2>
        <p className="mt-0.5 text-sm font-medium leading-[22px] text-gray-800">
          Choose from professionally designed, ATS friendly templates to create a resume that matches your career goals.
        </p>
      </div>

      <div
        role="group"
        aria-roledescription="carousel"
        aria-label="Resume templates"
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="relative mt-4 outline-none [--card-w:min(389px,62vw)]"
      >
        <motion.div
          onPanEnd={onPanEnd}
          className="relative touch-pan-y select-none overflow-x-clip"
          style={{ height: 'calc(var(--card-w) * 1.405 + 24px)' }}
        >
          {templates.map((template, index) => {
            const offset = offsetFrom(index, active);
            const pose = poseFor(offset);
            const isActive = offset === 0;
            const isNeighbour = Math.abs(offset) === 1;
            const showFallback = (image: HTMLImageElement) => {
              if (!image.src.endsWith(template.fallback)) image.src = template.fallback;
            };
            const card = (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolveTemplateImageUrl(template.preview)}
                alt={`${template.label} resume template`}
                draggable={false}
                loading={index === 0 ? 'eager' : 'lazy'}
                // A picture in the server HTML can fail before React starts; onError never runs for that failure.
                ref={(image) => {
                  if (image?.complete && image.naturalWidth === 0) showFallback(image);
                }}
                onError={(event) => showFallback(event.currentTarget)}
                className="h-full w-full object-cover object-top"
              />
            );

            return (
              <motion.div
                key={template.key}
                initial={false}
                animate={pose}
                transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 210, damping: 27 }}
                style={{
                  zIndex: isActive ? 3 : isNeighbour ? 2 : 1,
                  marginLeft: 'calc(var(--card-w) / -2)',
                  marginTop: 'calc(var(--card-w) * -0.6272)',
                }}
                className={`absolute left-1/2 top-1/2 aspect-[389/488] w-[var(--card-w)] overflow-hidden rounded-lg bg-white ${
                  isActive || isNeighbour ? '' : 'pointer-events-none'
                }`}
                aria-hidden={!isActive && !isNeighbour}
              >
                {isActive ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (!justPanned.current) setPreviewing(true);
                    }}
                    aria-haspopup="dialog"
                    aria-label={`Preview ${template.label} resume template`}
                    className="block h-full w-full cursor-zoom-in"
                  >
                    {card}
                  </button>
                ) : isNeighbour ? (
                  <button type="button" onClick={() => setActive(index)} aria-label={`Show ${template.label} resume template`} className="block h-full w-full cursor-pointer">
                    {card}
                  </button>
                ) : (
                  card
                )}
              </motion.div>
            );
          })}
        </motion.div>

        <button type="button" onClick={() => go(-1)} aria-label="Previous template" className={`${arrowClass} left-3 sm:left-[3%]`}>
          <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => go(1)} aria-label="Next template" className={`${arrowClass} right-3 sm:right-[3%]`}>
          <ChevronRight size={20} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>

      <div className="mt-1 flex justify-center gap-1">
        {templates.map((template, index) => (
          <button
            key={template.key}
            type="button"
            onClick={() => setActive(index)}
            aria-label={`Show template ${index + 1} of ${count}: ${template.label}`}
            aria-current={index === active}
            className="p-1"
          >
            <span className={`block size-[11px] rounded-full transition-colors ${index === active ? 'bg-[#2557a7]' : 'bg-[#d9d9d9]'}`} />
          </button>
        ))}
      </div>

      <p className="sr-only" aria-live="polite">
        Template {active + 1} of {count}: {templates[active].label}
      </p>

      <AnimatePresence>
        {previewing && <TemplatePreviewModal key={templates[active].key} template={templates[active]} onClose={closePreview} onBuildResume={buildResume} />}
      </AnimatePresence>
    </section>
  );
}
