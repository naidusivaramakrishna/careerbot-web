import Image from 'next/image';
import FeatureCopy from './FeatureCopy';

const points = [
  'Get a match score for each role',
  'Identify missing keywords and skills',
  'Receive actionable suggestions to improve your match',
];

// One row of FeatureShowcase. Copy block starts at 2% and the screenshot at 47.7% of the shared container width
// (measured from the Figma frame).
export default function JobMatches() {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[47.7%_minmax(0,1fr)] lg:gap-x-0">
      <div className="lg:pl-[4.19%] lg:pr-6">
        <div className="lg:max-w-[515px]">
          <FeatureCopy
            title="Find the right opportunities faster"
            body="See how well your resume matches target role. Get a match score, understand missing keywords and skills, and receive personalized suggestions to improve your chances."
            points={points}
          />
        </div>
      </div>

      <div>
        <Image
          src="/assets/landing/images/job-matches.webp"
          alt="Resume with a 96% Excellent Match score and a Top Job Matches list showing Software, Frontend, Backend and Full Stack Developer roles"
          width={1400}
          height={752}
          sizes="(min-width: 1024px) 48vw, 100vw"
          className="h-auto w-full lg:w-[91.4%]"
        />
      </div>
    </div>
  );
}
