'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';

type Feature = {
  id: string;
  navLabel: string;
  eyebrow: string;
  title: string;
  description: string;
  points: string[];
  visual: ReactNode;
  visualFirst?: boolean;
};

function ProductFrame({ title, children, showTitle = true, growWithContent = false }: { title: string; children: ReactNode; showTitle?: boolean; growWithContent?: boolean }) {
  const frameClass = 'overflow-hidden rounded-[18px] border border-[#dce6f2] bg-white shadow-[0_18px_44px_-18px_rgba(18,46,92,0.22)]';
  const header = (
    <div className="flex h-10 items-center gap-2 border-b border-[#e7eef7] px-4">
      <Image src="/assets/homepage/features/careerbot-logo.webp" alt="" width={23} height={23} className="h-[23px] w-[23px] object-contain" />
      <span className="text-[11px] font-extrabold text-[#2557a7]">CareerBOT</span>
      {showTitle && <><span className="text-[11px] text-[#b7c9de]">|</span><span className="text-[11px] font-semibold text-[#0e2242]">{title}</span></>}
    </div>
  );
  if (growWithContent) {
    // Height = max(1.4786 ratio, content): the sizer and the content share one grid cell, so narrow screens grow the frame instead of clipping it.
    return (
      <div aria-hidden="true" data-product-frame="grow" className={`homepage-feature-preview grid grid-cols-1 ${frameClass}`}>
        <div data-frame-sizer className="col-start-1 row-start-1 aspect-[1.4786]" />
        <div className="col-start-1 row-start-1 flex min-w-0 flex-col">{header}<div className="flex-1">{children}</div></div>
      </div>
    );
  }
  return (
    <div aria-hidden="true" data-product-frame="fixed" className={`homepage-feature-preview aspect-[1.4786] ${frameClass}`}>
      {header}
      <div className="h-[calc(100%_-_2.5rem)]">{children}</div>
    </div>
  );
}

function ResumeBuilderVisual() {
  return (
    <ProductFrame title="Resume Builder" showTitle={false}>
      <div className="grid h-full grid-cols-[0.92fr_1.08fr]">
        <div className="border-r border-[#e7eef7] p-4">
          <p className="text-[13px] font-extrabold text-[#0e2242]">Work Experience</p>
          <div className="mt-3 flex gap-2.5 rounded-[10px] border border-[#dce6f2] p-3">
            <span className="mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border-2 border-[#2557a7] text-[12px] font-bold leading-none text-[#2557a7]">✓</span>
            <div className="min-w-0">
              <p className="text-[12px] font-extrabold leading-[1.3] text-[#0e2242]">Software Engineer</p>
              <p className="mt-1 text-[10.5px] font-semibold leading-[1.35] text-[#0e2242]">TechCorp <span className="font-normal text-[#6b7a8f]">· Bengaluru · Jan 2022 - Present</span></p>
              <div className="mt-2.5 space-y-2">
                {['Built responsive web applications using React and JavaScript, improving page load performance across key product pages.', 'Collaborated with designers and product managers to deliver accessible, user-focused features.', 'Optimised database queries, improving application performance by 30%.', 'Automated CI/CD pipelines to speed up releases and deployment.'].map((item) => <p key={item} className="flex gap-2 text-[9.5px] leading-[1.4] text-[#3d4b5f]"><span className="mt-px grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[4px] border border-[#2557a7] text-[10px] font-bold leading-none text-[#2557a7]">✓</span>{item}</p>)}
              </div>
            </div>
          </div>
        </div>
        <div className="bg-[#f6f9fd] p-3">
          <div className="h-full overflow-hidden rounded-[10px] border border-[#e7eef7] bg-white px-4 py-3 shadow-[0_4px_14px_-8px_rgba(18,46,92,0.14)]">
            <p className="text-[16px] font-extrabold leading-none text-[#0e2242]">Alex Johnson</p><p className="mt-1 text-[11px] font-bold text-[#2557a7]">Software Engineer</p><p className="mt-2 border-b-2 border-[#2557a7] pb-2 text-[8.5px] leading-[1.4] text-[#6b7a8f]">alex.johnson@email.com · +91 98765 43210 · Bengaluru, India</p>
            <p className="mt-3 border-b border-[#e7eef7] pb-1 text-[10px] font-extrabold tracking-[0.04em] text-[#0e2242]">PROFESSIONAL SUMMARY</p><p className="mt-1.5 text-[9.5px] leading-[1.45] text-[#3d4b5f]">Software Engineer with 4+ years of experience building responsive web applications with React and JavaScript. Focused on clean interfaces, strong performance and close collaboration with product teams.</p>
            <p className="mt-3 border-b border-[#e7eef7] pb-1 text-[10px] font-extrabold tracking-[0.04em] text-[#0e2242]">WORK EXPERIENCE</p><div className="mt-2 flex items-baseline justify-between gap-2"><span className="text-[10.5px] font-extrabold text-[#0e2242]">Software Engineer</span><span className="text-[8.5px] text-[#6b7a8f]">Jan 2022 - Present</span></div><p className="text-[9px] font-semibold text-[#2557a7]">TechCorp · Bengaluru</p><ul className="mt-1 list-disc space-y-0.5 pl-3 text-[8.5px] leading-[1.35] text-[#3d4b5f]"><li>Built customer-facing web applications used across the product suite.</li><li>Improved page load performance on key landing pages.</li></ul>
            <p className="mt-3 border-b border-[#e7eef7] pb-1 text-[10px] font-extrabold tracking-[0.04em] text-[#0e2242]">SKILLS</p><p className="mt-1 text-[9.5px] leading-[1.4] text-[#3d4b5f]">JavaScript · React · Node.js · HTML · CSS · Git</p>
          </div>
        </div>
      </div>
    </ProductFrame>
  );
}

function AtsVisual() {
  return (
    <ProductFrame title="ATS Scan Results" showTitle={false} growWithContent>
      <div className="flex h-full min-h-0 flex-col bg-white px-4 py-2.5">
        <div className="flex items-start justify-between gap-3">
          <div><h4 className="text-[18px] font-extrabold leading-[1.25] text-[#0e2242]">ATS Scan Results</h4><p className="mt-px text-[12.5px] leading-[1.4] text-[#3d4b5f]">Here&apos;s your resume analysis and ATS compatibility score.</p></div>
          <span className="shrink-0 rounded-lg border-[1.5px] border-[#2557a7] px-3 py-1.5 text-[12.5px] font-bold leading-[1.2] text-[#2557a7]">↻&nbsp; Scan Again</span>
        </div>
        <div className="mt-2 hidden rounded-lg border border-[#dce6f2] bg-[#f6f9fd] p-2 max-[520px]:block">
          <div className="flex items-center justify-between gap-2"><span className="text-[8px] font-extrabold text-[#0e2242]">Overall ATS Score</span><span className="rounded-full bg-[#e3f5ec] px-2 py-1 text-[10px] font-extrabold text-[#0e7a4e]">83 / 100</span></div>
          <div className="mt-2 space-y-1.5">{[['Format', '73%', 'bg-[#e9a23b]'], ['Content', '85%', 'bg-[#16a36a]'], ['Structure', '90%', 'bg-[#16a36a]']].map(([label, width, tone]) => <div key={label} className="flex items-center gap-1.5 text-[7px] font-bold text-[#3d4b5f]"><span className="w-[42px] shrink-0">{label}</span><span className="h-1 flex-1 rounded-full bg-[#e7eef7]"><span className={`block h-full rounded-full ${tone}`} style={{ width }} /></span></div>)}</div>
        </div>
        <div className="mt-2 hidden rounded-lg border border-[#dce6f2] bg-[#f6f9fd] p-2 max-[520px]:block"><p className="text-[7px] font-bold leading-[1.35] text-[#3d4b5f]">Clear score, format and keyword guidance before you apply.</p></div>
        <div className="mt-1.5 inline-flex self-start overflow-hidden rounded-[9px] border border-[#dce6f2] text-[12.5px] font-bold max-[520px]:hidden"><span className="bg-[#2557a7] px-3.5 py-[5px] text-white">Overview</span><span className="px-3.5 py-[5px] text-[#2557a7]">Improvements</span></div>
        <div className="mt-2.5 grid flex-none grid-cols-[1fr_1.28fr] gap-3 max-[520px]:hidden">
          <div className="flex flex-col rounded-xl border border-[#dce6f2] px-3.5 py-[11px] shadow-[0_4px_14px_-8px_rgba(18,46,92,0.14)]"><div className="flex items-center gap-[11px]"><span className="relative grid h-[78px] w-[78px] shrink-0 place-items-center rounded-full bg-[conic-gradient(#16A36A_0_298.8deg,#E7EEF7_298.8deg_360deg)]"><span className="grid h-[60px] w-[60px] place-items-center rounded-full bg-white"><b className="text-[21px] font-extrabold leading-none">83</b><small className="-mt-2 block text-[9.5px] font-semibold text-[#6b7a8f]">/100</small></span></span><div><p className="text-[14px] font-extrabold leading-[1.3] text-[#0e2242]">Your Overall ATS Score</p><span className="mt-1.5 inline-block rounded-full bg-[#e3f5ec] px-3 py-[3px] text-[12px] font-bold text-[#0e7a4e]">Good</span></div></div><p className="mt-auto pt-2 text-[12.5px] leading-[1.45] text-[#3d4b5f]">Your resume has good ATS compatibility with minor improvements needed.</p></div>
          <div className="flex flex-col justify-between rounded-xl border border-[#dce6f2] px-3.5 py-[11px] shadow-[0_4px_14px_-8px_rgba(18,46,92,0.14)]"><p className="text-[14px] font-extrabold leading-[1.3] text-[#0e2242]">Score Breakdown by Weight</p>{[['Format & Parseability (30%)', '22/30', '73%', 'bg-[#e9a23b]'], ['Content Quality (40%)', '34/40', '85%', 'bg-[#16a36a]'], ['Resume Structure (30%)', '27/30', '90%', 'bg-[#16a36a]']].map(([label, score, width, tone]) => <div key={label}><div className="flex items-baseline justify-between gap-2 text-[12.5px] leading-[1.4]"><span className="font-bold text-[#1e2a3a]">{label}</span><span className="shrink-0 font-extrabold text-[#0e2242]">{score}</span></div><span className="mt-1 block h-1.5 rounded-full bg-[#e7eef7]"><span className={`block h-full rounded-full ${tone}`} style={{ width }} /></span></div>)}</div>
        </div>
        <div className="mt-2.5 flex min-h-0 flex-1 flex-col justify-center rounded-xl border border-[#dce6f2] px-3.5 pb-[5px] pt-[9px] shadow-[0_4px_14px_-8px_rgba(18,46,92,0.14)] max-[520px]:hidden"><div className="flex items-baseline justify-between gap-3"><p className="text-[14px] font-extrabold leading-[1.3] text-[#0e2242]">Section-by-Section Breakdown</p><span className="whitespace-nowrap text-[11.5px] text-[#6b7a8f]">Detailed analysis of each resume section.</span></div>{[['Contact Information', 'Pass', '100/100', 'bg-[#e3f5ec] text-[#0e7a4e]'], ['Technical Skills', 'Warn', '70/100', 'bg-[#fbf0da] text-[#9a6b14]'], ['Section Labels / Headings', 'Fail', '52/100', 'bg-[#fbeaea] text-[#c2402e]']].map(([label, result, score, tone]) => <div key={label} className="mt-[5px] flex items-center gap-2.5 border-t border-[#e7eef7] py-[5px]"><span className="flex-1 text-[12.5px] font-semibold text-[#1e2a3a]">{label}</span><span className={`rounded-full px-3 py-[2.5px] text-[11px] font-bold ${tone}`}>{result}</span><span className="min-w-[52px] text-right text-[12.5px] font-extrabold text-[#0e2242]">{score}</span></div>)}</div>
      </div>
    </ProductFrame>
  );
}

function JobMatchVisual() {
  return (
    <ProductFrame title="Job Match" showTitle={false}>
      <div className="grid h-full grid-cols-2 gap-2.5 p-2.5">
        <div className="overflow-hidden rounded-xl border border-[#dce6f2] px-3 py-2.5"><p className="text-[15px] font-extrabold leading-none text-[#0e2242]">Alex Johnson</p><p className="mt-1 text-[10px] font-bold text-[#2557a7]">Software Development Engineer</p><p className="mt-1 text-[8px] leading-[1.35] text-[#6b7a8f]">alexjohnson@email.com · +91 98765 43210 · Hyderabad, India</p><div className="mt-2 border-t-2 border-[#2557a7] pt-2"><p className="text-[8.5px] font-extrabold tracking-[0.04em] text-[#0e2242]">PROFESSIONAL SUMMARY</p><p className="mt-1 text-[8.5px] leading-[1.4] text-[#3d4b5f]">Results-driven Software Engineer with 3+ years designing, developing and maintaining scalable web applications. Proficient in <mark className="rounded bg-[#dcfce7] px-0.5 font-semibold">Python</mark>, <mark className="rounded bg-[#dcfce7] px-0.5 font-semibold">Java</mark> and <mark className="rounded bg-[#ffe4e6] px-0.5 font-semibold">React</mark>. Experienced building cloud-native solutions on <mark className="rounded bg-[#dcfce7] px-0.5 font-semibold">AWS</mark> and <mark className="rounded bg-[#dcfce7] px-0.5 font-semibold">Kubernetes</mark>.</p></div><p className="mt-2 border-b border-[#e7eef7] pb-1 text-[8.5px] font-extrabold tracking-[0.04em] text-[#0e2242]">SKILLS</p><p className="mt-1 text-[8px] leading-4 text-[#3d4b5f]"><mark className="rounded bg-[#dcfce7] px-0.5 font-semibold">Python</mark> <mark className="rounded bg-[#dcfce7] px-0.5 font-semibold">Java</mark> <mark className="rounded bg-[#ffe4e6] px-0.5 font-semibold">React</mark> <mark className="rounded bg-[#dcfce7] px-0.5 font-semibold">AWS</mark> <mark className="rounded bg-[#dcfce7] px-0.5 font-semibold">Docker</mark> <mark className="rounded bg-[#dcfce7] px-0.5 font-semibold">Kubernetes</mark> MySQL <mark className="rounded bg-[#ffe4e6] px-0.5 font-semibold">CI/CD</mark></p><p className="mt-2 border-b border-[#e7eef7] pb-1 text-[8.5px] font-extrabold tracking-[0.04em] text-[#0e2242]">WORK EXPERIENCE</p><div className="mt-1 flex items-baseline justify-between gap-1"><span className="text-[9.5px] font-extrabold text-[#0e2242]">XYZ Technologies</span><span className="text-[7.5px] text-[#6b7a8f]">Jan 2022 - Present</span></div><p className="text-[8.5px] font-bold text-[#2557a7]">Software Engineer</p><ul className="mt-1 list-disc space-y-0.5 pl-3 text-[8px] leading-[1.35] text-[#3d4b5f]"><li>Developed and maintained scalable <mark className="rounded bg-[#ffe4e6] px-0.5 font-semibold">microservices</mark> using <mark className="rounded bg-[#dcfce7] px-0.5 font-semibold">Python</mark>.</li><li>Worked on cloud infrastructure using <mark className="rounded bg-[#dcfce7] px-0.5 font-semibold">AWS</mark> and <mark className="rounded bg-[#dcfce7] px-0.5 font-semibold">Docker</mark>.</li><li>Implemented <mark className="rounded bg-[#ffe4e6] px-0.5 font-semibold">CI/CD</mark> pipelines to automate deployment.</li></ul></div>
        <div className="rounded-xl border border-[#dce6f2] p-3 shadow-[0_4px_14px_-8px_rgba(18,46,92,0.14)]"><div className="flex justify-end"><span className="rounded-lg border-2 border-[#2557a7] px-3 py-1 text-[8.5px] font-bold text-[#2557a7]">↓&nbsp; Download</span></div><p className="mt-5 text-[14px] font-extrabold text-[#0e2242]">AI Suggestions</p><p className="mt-3 text-[11px] font-extrabold leading-[1.35] text-[#0e2242]">Suggestion: Strengthen Your Experience</p><p className="mt-3 text-[10px] leading-[1.55] text-[#3d4b5f]">Highlight your React development experience and include measurable project outcomes to improve your job match.</p><span className="mt-4 block rounded-lg bg-[#2557a7] px-3 py-2 text-center text-[10px] font-extrabold text-white">Apply to Resume</span></div>
      </div>
    </ProductFrame>
  );
}

function InterviewVisual() {
  return (
    <ProductFrame title="Mock Interview" showTitle={false}>
      <div className="flex h-full flex-col p-2.5">
        <div className="grid min-h-0 flex-1 grid-cols-[1.9fr_1fr] gap-2.5">
          <div className="relative min-h-0 overflow-hidden rounded-xl bg-[#e7eef7]"><Image src="/assets/homepage/features/mock-interview-interviewer.webp" alt="" fill sizes="(min-width: 961px) 360px, 60vw" className="object-cover" /><span className="absolute bottom-2.5 right-2.5 h-[30%] w-[28%] overflow-hidden rounded-[10px] border-2 border-white shadow-[0_8px_22px_rgba(14,34,66,0.38)]"><Image src="/assets/homepage/features/mock-interview-candidate.webp" alt="" fill sizes="110px" className="object-cover" /></span><span className="absolute left-0 top-2 rounded-r bg-black/25 px-1.5 py-0.5 text-[6px] font-bold text-white">MAYA · AI INTERVIEWER</span></div>
          <div className="flex min-h-0 flex-col gap-2"><div className="rounded-xl border border-[#dce6f2] p-2.5"><div className="flex items-start justify-between gap-1"><p className="text-[9px] font-extrabold uppercase leading-[1.25] tracking-[0.07em] text-[#6b7a8f]">? Current Question</p><span className="shrink-0 whitespace-nowrap rounded-full bg-[#eef4fc] px-1.5 py-0.5 text-[8px] font-bold text-[#2557a7]">Question 1 of 8</span></div><p className="mt-2 text-[11px] font-extrabold leading-[1.35] text-[#0e2242]">Tell me about a data pipeline you built end to end. What did you own, and what broke?</p></div><div className="min-h-0 flex-1 rounded-xl border border-[#dce6f2] p-2.5"><p className="text-[10px] font-extrabold uppercase tracking-[0.07em] text-[#6b7a8f]">Live Transcript</p><p className="mt-2 text-[11px] leading-[1.4] text-[#3d4b5f]"><b className="text-[#0e2242]">Maya:</b> Tell me about a data pipeline you built end to end. What did you own, and what broke?</p><p className="mt-2 rounded-lg bg-[#f6f9fd] px-2 py-1.5 text-[11px] leading-[1.4] text-[#3d4b5f]"><b className="text-[#0e2242]">You:</b> I built a nightly ETL pipeline that moved order data from Postgres into our warehouse...</p><p className="mt-2 text-[11px] leading-[1.4] text-[#3d4b5f]"><b className="text-[#0e2242]">Maya:</b> What broke first, and how did you find it?</p><p className="mt-2 text-[8px] italic leading-[1.35] text-[#6b7a8f]">Listening... speak when you are ready. Your words appear here as you answer.</p></div></div>
        </div>
        <div className="mt-2 flex justify-center gap-4 text-center">{[['microphone-filled.svg', 'Microphone', ''], ['video-outline.svg', 'Camera', ''], ['settings.svg', 'Settings', ''], ['phone-end-interview.svg', 'End Interview', 'bg-[#fff1f1] border-[#f0c4c4]']].map(([icon, label, tone]) => <span key={label} className="flex w-[48px] flex-col items-center gap-0.5 text-[7px] font-semibold leading-[1.2] text-[#3d4b5f]"><span className={`grid h-[28px] w-[28px] place-items-center rounded-full border border-[#dce6f2] ${tone || 'bg-white'}`}><Image src={`/assets/homepage/features/${icon}`} alt="" width={12} height={12} className="h-3 w-3" /></span>{label}</span>)}</div>
      </div>
    </ProductFrame>
  );
}

const features: Feature[] = [
  { id: 'feature-resume', navLabel: 'Resume Builder', eyebrow: 'BUILD YOUR RESUME', title: 'Build a Resume That Gets Noticed', description: 'Create and customize professional resumes with CareerBOT.', points: ['Structured sections for experience, skills and education', 'Live preview as you edit', 'Professional templates for every career stage'], visual: <ResumeBuilderVisual /> },
  { id: 'feature-ats', navLabel: 'ATS Scan', eyebrow: 'IMPROVE YOUR RESUME', title: 'See How Your Resume Scores with ATS', description: 'Scan your resume to see how it reads to applicant tracking systems, and what to improve before you apply.', points: ['A clear overall ATS score for your resume', 'Checks for structure, keywords and formatting', 'A prioritised list of improvements to work through'], visual: <AtsVisual />, visualFirst: true },
  { id: 'feature-jobmatch', navLabel: 'Job Match', eyebrow: 'TAILOR YOUR RESUME', title: 'Match Your Resume to the Job', description: 'Upload a job description and compare it with your resume to understand how well your experience matches the role.', points: ['Resume Match Score - See how closely your resume matches the specific job description.', 'Matched and Missing Keywords - Identify the skills and keywords already present in your resume and those you need to add.', 'Actionable Improvements - Get suggestions to strengthen and tailor your resume for the specific job.'], visual: <JobMatchVisual /> },
  { id: 'feature-interview', navLabel: 'Mock Interview', eyebrow: 'PRACTICE FOR INTERVIEWS', title: 'Practice Interviews Before the Real One', description: 'Answer role-specific questions with an AI interviewer, follow your live transcript, and review your performance afterwards.', points: ['Technical, HR and managerial interview practice', 'Video or audio-only - practise your way', 'Feedback and scores after every session'], visual: <InterviewVisual />, visualFirst: true },
];

function FeatureCopy({ feature }: { feature: Feature }) {
  return <div><p className="text-[12.5px] font-bold uppercase leading-[1.4] tracking-[0.13em] text-[#2557a7]">{feature.eyebrow}</p><h3 className="mt-3 text-[18.08px] font-extrabold leading-[1.35] tracking-[-0.025em] text-[#0e2242]">{feature.title}</h3><p className="mt-3 text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">{feature.description}</p><ul className="mt-6 space-y-3">{feature.points.map((point) => <li key={point} className="flex gap-2.5 text-[15.04px] font-semibold leading-[1.45] text-[#1e2a3a]"><span className="mt-0.5 grid h-[17px] w-[17px] shrink-0 place-items-center rounded-full bg-[#16a36a] text-[11px] text-white">✓</span>{point}</li>)}</ul></div>;
}

export default function HomeFeatureShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const sections = features
      .map((feature) => document.getElementById(feature.id))
      .filter((section): section is HTMLElement => section !== null);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];
        if (visible) setActiveIndex(Number((visible.target as HTMLElement).dataset.featureIndex));
      },
      // The root margin leaves a narrow viewport band; threshold 0 guarantees
      // an update as a section enters it, while the highest ratio wins when
      // two panels intersect the band together.
      { rootMargin: '-30% 0px -55%', threshold: 0 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return (
    <section id="features" aria-labelledby="features-heading" className="bg-white py-16 lg:py-[88px]">
      <div className="mx-auto max-w-[1180px] px-5 text-center sm:px-6">
        <h2 id="features-heading" className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.025em] text-[#0e2242] sm:text-[34px] lg:text-[40px]">Explore CareerBOT Features</h2>
        <p className="mx-auto mt-3.5 max-w-[700px] text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">Explore the core tools that support every step of your career journey.</p>
      </div>

      <div className="sticky top-[72px] z-30 mt-12 border-y border-[#e7eef7] bg-white/95 py-3 backdrop-blur-sm">
        <nav className="mx-auto flex max-w-[1180px] gap-2 overflow-x-auto rounded-[14px] border border-[#dce6f2] bg-white p-2 shadow-[0_8px_24px_-12px_rgba(18,46,92,0.18)] sm:px-6" aria-label="Feature navigation">
          {features.map((feature, index) => (
            <a key={feature.id} href={`#${feature.id}`} aria-current={activeIndex === index ? 'location' : undefined} className={`min-h-[52px] flex-1 rounded-[10px] px-3 py-3 text-center text-[14.88px] font-semibold whitespace-nowrap transition-colors ${activeIndex === index ? 'bg-[#eef4fc] text-[#2557a7]' : 'text-[#6b7a8f] hover:bg-[#f6f9fd]'}`}>
              {feature.navLabel}
            </a>
          ))}
        </nav>
      </div>

      <div className="mx-auto max-w-[1180px] px-5 sm:px-6">
        {features.map((feature, index) => (
          <article key={feature.id} id={feature.id} data-feature-index={index} aria-label={feature.title} className="scroll-mt-[170px] border-b border-[#e7eef7] py-16 last:border-b-0 lg:py-[72px]">
            <div className="grid items-center gap-10 min-[961px]:grid-cols-2 min-[961px]:gap-14">
              <div className={feature.visualFirst ? 'min-[961px]:order-2' : ''}><FeatureCopy feature={feature} /></div>
              <div className={feature.visualFirst ? 'min-[961px]:order-1' : ''}>{feature.visual}</div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
