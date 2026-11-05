import BuildWithAI from './BuildWithAI';
import ScoreImprovements from './ScoreImprovements';
import JobMatches from './JobMatches';

// "Everything you need to build a better resume": one section holding three feature rows, kept close together
// (measured gap between rows is about 63px in the Figma frame).
export default function FeatureShowcase() {
  return (
    <section aria-labelledby="feature-showcase-heading" className="bg-white">
      <div className="mx-auto max-w-[1536px] px-5 pb-16 sm:px-8 lg:pb-[110px] xl:px-[100px]">
        <h2
          id="feature-showcase-heading"
          className="text-center text-[22px] font-bold leading-[1.4] text-black sm:text-2xl lg:text-[28px]"
        >
          Everything you need to build a better resume
        </h2>

        <div className="mt-10 flex flex-col gap-12 lg:mt-[57px] lg:gap-[63px]">
          <BuildWithAI />
          <ScoreImprovements />
          <JobMatches />
        </div>
      </div>
    </section>
  );
}
