import Image from 'next/image';

const scenarios = [
  { role: 'Software Developer', image: '/assets/homepage/testimonials/priya-sharma.webp', quote: 'CareerBOT can make improving a resume easier. ATS Scan can show gaps, and Job Match can help tailor it for a role.' },
  { role: 'Recent Graduate', image: '/assets/homepage/testimonials/rahul-verma.webp', quote: 'As a fresher, you can practise interview questions with Mock Interview and build confidence before the real conversation.' },
  { role: 'UI/UX Designer', image: '/assets/homepage/testimonials/ananya-reddy.webp', quote: 'Job Match can help identify missing resume keywords for a specific role and make tailoring easier.' },
  { role: 'Frontend Developer', image: '/assets/homepage/testimonials/arjun-mehta.webp', quote: 'Professional templates can help organize experience and skills without spending too long on formatting.' },
  { role: 'Business Analyst', image: '/assets/homepage/testimonials/sneha-kapoor.webp', quote: 'CareerBOT brings career tools together in one place for resume improvement and mock-test preparation.' },
];

export default function HomeTestimonials() {
  return (
    <section id="testimonials" aria-labelledby="testimonials-heading" className="bg-white px-5 py-16 sm:px-6 lg:py-[88px]">
      <div className="mx-auto max-w-[1180px]">
        <div className="mx-auto mb-9 max-w-[760px] text-center">
          <h2 id="testimonials-heading" className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.025em] text-[#0e2242] sm:text-[34px] lg:text-[40px]">How CareerBOT Can Support Job Seekers</h2>
          <p className="mt-3.5 text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">Illustrative scenarios showing how CareerBOT can support a career journey.</p>
        </div>
        <div className="grid auto-rows-fr grid-cols-1 gap-[22px] min-[641px]:grid-cols-4 min-[641px]:[&>article]:col-span-2 min-[641px]:[&>article:nth-child(5)]:col-start-2 min-[961px]:grid-cols-6 min-[961px]:[&>article:nth-child(4)]:col-start-2 min-[961px]:[&>article:nth-child(5)]:col-start-4">
          {scenarios.map((scenario) => (
            <article key={scenario.role} className="flex min-w-0 flex-col rounded-2xl border border-[#dce6f2] bg-white p-7 shadow-[0_4px_14px_-8px_rgba(18,46,92,.12)] max-[640px]:p-[26px]">
              <div className="mb-[18px] flex items-center gap-[15px]">
                <Image src={scenario.image} alt="Illustrative profile" width={58} height={58} sizes="58px" loading="lazy" className="h-[58px] w-[58px] shrink-0 rounded-full border-2 border-[#eef4fc] object-cover" />
                <div><p className="text-[16.96px] font-bold leading-[1.3] text-[#0e2242]">{scenario.role}</p><p className="text-[14.4px] leading-[1.45] text-[#6b7a8f]">Illustrative scenario</p></div>
              </div>
              <blockquote className="m-0 font-sans text-[15.52px] font-normal leading-[1.65] text-[#3d4b5f]">&ldquo;{scenario.quote}&rdquo;</blockquote>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
