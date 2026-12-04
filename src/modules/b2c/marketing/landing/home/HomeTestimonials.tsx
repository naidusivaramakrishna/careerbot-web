const testimonials = [
  { name: 'Priya Sharma', role: 'Software Developer', image: '/assets/homepage/testimonials/priya-sharma.png', quote: 'CareerBOT made improving my resume easier. ATS Scan showed the gaps, and Job Match helped me tailor it for a role.' },
  { name: 'Rahul Verma', role: 'Recent Graduate', image: '/assets/homepage/testimonials/rahul-verma.png', quote: 'As a fresher, I wasn’t sure how to prepare for interviews. Mock Interview helped me practice and feel more confident.' },
  { name: 'Ananya Reddy', role: 'UI/UX Designer', image: '/assets/homepage/testimonials/ananya-reddy.png', quote: 'Job Match helped me understand what was missing from my resume for a specific job and made tailoring it much easier.' },
  { name: 'Arjun Mehta', role: 'Frontend Developer', image: '/assets/homepage/testimonials/arjun-mehta.png', quote: 'The resume templates are clean and professional. I organized my experience and skills without spending too long on formatting.' },
  { name: 'Sneha Kapoor', role: 'Business Analyst', image: '/assets/homepage/testimonials/sneha-kapoor.png', quote: 'CareerBOT brings career tools together in one place. The resume suggestions and mock tests were especially helpful.' },
];

export default function HomeTestimonials() {
  return (
    <section id="testimonials" aria-labelledby="testimonials-heading" className="bg-white px-5 py-16 sm:px-6 lg:py-[88px]">
      <div className="mx-auto max-w-[1180px]">
        <div className="mx-auto mb-9 max-w-[760px] text-center">
          <h2 id="testimonials-heading" className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.025em] text-[#0e2242] sm:text-[34px] lg:text-[40px]">What Job Seekers Say About CareerBOT</h2>
          <p className="mt-3.5 text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">Real experiences from professionals using CareerBOT to move forward in their career journey.</p>
        </div>
        <div className="grid auto-rows-fr grid-cols-1 gap-[22px] min-[641px]:grid-cols-4 min-[641px]:[&>article]:col-span-2 min-[641px]:[&>article:nth-child(5)]:col-start-2 min-[961px]:grid-cols-6 min-[961px]:[&>article:nth-child(4)]:col-start-2 min-[961px]:[&>article:nth-child(5)]:col-start-4">
          {testimonials.map((testimonial) => (
            <article key={testimonial.name} className="flex min-w-0 flex-col rounded-2xl border border-[#dce6f2] bg-white p-7 shadow-[0_4px_14px_-8px_rgba(18,46,92,.12)] max-[640px]:p-[26px]">
              <div className="mb-[18px] flex items-center gap-[15px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={testimonial.image} alt={'Portrait of ' + testimonial.name} className="h-[58px] w-[58px] shrink-0 rounded-full border-2 border-[#eef4fc] object-cover" />
                <div><p className="text-[16.96px] font-bold leading-[1.3] text-[#0e2242]">{testimonial.name}</p><p className="text-[14.4px] leading-[1.45] text-[#6b7a8f]">{testimonial.role}</p></div>
              </div>
              <blockquote className="m-0 font-sans text-[15.52px] font-normal leading-[1.65] text-[#3d4b5f]">&ldquo;{testimonial.quote}&rdquo;</blockquote>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
