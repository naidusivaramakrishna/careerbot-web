import Image from 'next/image';

type Stage = {
  title: string;
  description: string;
  image: string;
  icon: 'graduate' | 'briefcase' | 'switch' | 'trophy';
};

const stages: Stage[] = [
  { title: 'Students & Freshers', description: 'Build your first resume, develop skills and prepare for your first interview.', image: '/assets/homepage/stages/students-freshers.webp', icon: 'graduate' },
  { title: 'Experienced Professionals', description: 'Strengthen your resume, find better opportunities and prepare for career growth.', image: '/assets/homepage/stages/experienced-professionals.webp', icon: 'briefcase' },
  { title: 'Career Switchers', description: 'Highlight transferable skills and prepare for a new career direction.', image: '/assets/homepage/stages/career-switchers.webp', icon: 'switch' },
  { title: 'Senior Professionals', description: 'Present your experience effectively and prepare for leadership opportunities.', image: '/assets/homepage/stages/senior-professionals.webp', icon: 'trophy' },
];

function StageIcon({ type }: { type: Stage['icon'] }) {
  if (type === 'graduate') return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4 2.5 8.5 12 13l7.5-3.4V15h2V8.5L12 4Z" fill="#2557A7" /><path d="M6 11.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5l-6 2.7-6-2.7Z" fill="#2557A7" /></svg>;
  if (type === 'briefcase') return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="8" width="18" height="12" rx="2" fill="#2557A7" /><path d="M9 8V6a3 3 0 0 1 6 0v2" stroke="#2557A7" strokeWidth="2" /><circle cx="12" cy="13" r="1.8" fill="#fff" /></svg>;
  if (type === 'switch') return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.5 8.5A8 8 0 0 0 5.6 6.3L4 8M4 3.8V8h4.2M4.5 15.5a8 8 0 0 0 13.9 2.2L20 16M20 20.2V16h-4.2" stroke="#2557A7" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 3.5h12V5h3.5v2.5A5.5 5.5 0 0 1 16 13a4.5 4.5 0 0 1-2.5 1.4V16h2.8v2.5H7.7V16H10.5v-1.6A4.5 4.5 0 0 1 8 13 5.5 5.5 0 0 1 2.5 7.5V5H6V3.5ZM4.5 7c.2 1.8 1 3 2.2 3.6A10 10 0 0 1 6.2 7H4.5Zm15 0h-1.7a10 10 0 0 1-.5 3.6c1.2-.6 2-1.8 2.2-3.6Z" fill="#2557A7" /></svg>;
}
export default function HomeCareerStages() {
  return (
    <section id="stages" aria-labelledby="stages-heading" className="bg-white px-5 py-16 sm:px-6 lg:py-[88px]">
      <div className="mx-auto max-w-[1180px]">
        <div className="mx-auto mb-9 max-w-[760px] text-center">
          <h2 id="stages-heading" className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.025em] text-[#0e2242] sm:text-[34px] lg:text-[40px]">Every Career Stage Deserves the Right Support.</h2>
          <p className="mt-3.5 text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">Whether you&rsquo;re starting out, growing your career or exploring new opportunities, CareerBOT helps you take the next step.</p>
        </div>
        <div className="grid gap-[22px] min-[641px]:grid-cols-2 min-[1101px]:grid-cols-4">
          {stages.map((stage) => (
            <article key={stage.title} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#dce6f2] bg-white shadow-[0_4px_14px_-8px_rgba(18,46,92,.12)]">
              <Image src={stage.image} alt="" aria-hidden="true" width={352} height={222} sizes="(min-width: 1101px) 25vw, (min-width: 641px) 50vw, 100vw" loading="lazy" className="aspect-[352/222] w-full object-cover" />
              <div className="flex flex-1 flex-col px-6 pb-7">
                <span className="-mt-[26px] grid h-[52px] w-[52px] place-items-center rounded-[14px] border border-[#e7eef7] bg-[#eef4fc] shadow-[0_4px_14px_-8px_rgba(18,46,92,.12)]"><StageIcon type={stage.icon} /></span>
                <h3 className="mb-2 mt-[14px] text-[18.08px] font-extrabold leading-[1.35] text-[#0e2242]">{stage.title}</h3>
                <p className="flex-1 text-[15.04px] leading-[1.55] text-[#3d4b5f]">{stage.description}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
