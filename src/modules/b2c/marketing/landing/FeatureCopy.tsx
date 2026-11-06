import Image from 'next/image';

interface FeatureCopyProps {
  title: string;
  body: string;
  points: string[];
  headingLevel?: 'h2' | 'h3';
  headingId?: string;
}

// Title + paragraph + checklist block shared by the "Build & edit with AI" and "Get your resume score" sections.
export default function FeatureCopy({ title, body, points, headingLevel: Heading = 'h3', headingId }: FeatureCopyProps) {
  return (
    <div>
      <Heading id={headingId} className="text-[22px] font-semibold leading-[1.3] text-gray-900 lg:text-2xl">
        {title}
      </Heading>
      <p className="mt-2.5 max-w-[530px] text-justify text-sm font-medium leading-6 text-gray-800">{body}</p>

      <ul className="mt-5 flex flex-col gap-[9px]">
        {points.map((point) => (
          <li key={point} className="flex items-center gap-[14px] text-sm font-medium leading-[22px] text-gray-900">
            <Image src="/assets/landing/icons/points.svg" alt="" width={22} height={22} className="shrink-0" />
            {point}
          </li>
        ))}
      </ul>
    </div>
  );
}
