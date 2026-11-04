import Image from 'next/image';
import Link from 'next/link';

// The six areas of the platform, in the header's order.
const tiles = [
  { icon: 'resume-builder', label: 'Resume' },
  { icon: 'technical-round', label: 'Interview' },
  { icon: 'aptitude', label: 'Mock Test' },
  { icon: 'technical-coding', label: 'Coding' },
  { icon: 'ai-cover-letter', label: 'Cover Letter' },
  { icon: 'job-search', label: 'Jobs' },
];

// Same card as the Resume Builder page's closing banner, with the six product areas as artwork instead of a photo.
export default function HomeCTA({ onOpenSignup }: { onOpenSignup: () => void }) {
  return (
    <section aria-labelledby="home-cta-heading" className="bg-white">
      <div className="mx-auto max-w-[1536px] px-5 py-14 sm:px-8 lg:py-[84px] xl:px-[70px]">
        <div className="relative overflow-hidden rounded-xl border-2 border-[#e4ecf8] bg-white lg:min-h-[318px]">
          <div className="grid items-center gap-8 px-6 py-10 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:py-14">
            <div className="lg:max-w-[560px]">
              <h2 id="home-cta-heading" className="text-[26px] font-bold leading-[1.25] text-black sm:text-[30px] xl:text-[34px]">
                Ready to take the next step in your career?
              </h2>
              <p className="mt-[19px] text-justify text-sm font-medium leading-[22px] text-gray-800">
                Create your free account and get your resume, interview practice, mock tests, coding practice, cover letters and
                job matches in one place.
              </p>
              <div className="mt-[26px] flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onOpenSignup}
                  className="inline-flex h-[39px] items-center justify-center rounded bg-[#2557a7] px-[17px] text-base font-semibold text-white transition-colors hover:bg-[#1e4a94]"
                >
                  Get Started Free
                </button>
                <Link
                  href="#tools"
                  className="inline-flex h-[39px] items-center justify-center rounded bg-[#e4eaf5] px-[17px] text-base font-semibold text-[#2557a7] transition-colors hover:bg-[#d8e1f1]"
                >
                  Explore Tools
                </Link>
              </div>
            </div>

            <ul aria-hidden="true" className="grid grid-cols-3 gap-3 self-center sm:mx-auto sm:max-w-[440px] lg:w-full lg:max-w-[440px] lg:justify-self-center">
              {tiles.map((tile) => (
                <li
                  key={tile.icon}
                  className="flex flex-col items-center justify-center gap-2 rounded-xl bg-[#eaf1fb] px-2 py-5 ring-1 ring-[#d3e0f3] sm:py-6"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-white shadow-[0_4px_12px_rgba(37,87,167,0.12)] sm:h-14 sm:w-14">
                    <Image src={`/assets/header/${tile.icon}.svg`} alt="" width={30} height={30} className="h-6 w-6 object-contain sm:h-[30px] sm:w-[30px]" />
                  </span>
                  <span className="text-center text-[12px] font-semibold leading-4 text-[#173f7a] sm:text-[13px]">{tile.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
