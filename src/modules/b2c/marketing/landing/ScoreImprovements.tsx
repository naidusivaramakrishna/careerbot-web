import Image from 'next/image';
import FeatureCopy from './FeatureCopy';

const points = [
  'Instant ATS score with detailed breakdown',
  'Personalized improvement suggestions',
  'Identify missing skills and keywords',
];

// One row of FeatureShowcase. Screenshot takes the left 49.8% of the shared container and the copy starts at
// 55.8% (measured from the Figma frame). Markup keeps the copy first so it reads first on phones.
export default function ScoreImprovements() {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[49.8%_minmax(0,1fr)] lg:gap-x-[6%]">
      <div className="lg:order-2 lg:max-w-[520px]">
        <FeatureCopy
          title="Get your resume score and improve it"
          body="Upload your resume to see an instant ATS score, detailed feedback, and personalized suggestions. Identify what’s missing and fix issues to make your resume stronger."
          points={points}
        />
      </div>

      <div className="lg:order-1">
        <Image
          src="/assets/landing/images/resume-score-improvements.webp"
          alt="Resume score of 83% marked Good Match, with an Improvements panel suggesting technical skills to add"
          width={1400}
          height={933}
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="h-auto w-full"
        />
      </div>
    </div>
  );
}
