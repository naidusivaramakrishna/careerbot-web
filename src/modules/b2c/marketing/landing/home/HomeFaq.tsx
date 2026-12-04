'use client';

import { useEffect, useRef, useState } from 'react';

const faqs = [
  { question: 'What is CareerBOT?', answer: 'CareerBOT is an AI-powered career platform that brings resume building, ATS scanning, job matching, mock interviews, mock tests, coding practice and cover letter tools together in one place, so you can prepare for every step of your job search.' },
  { question: 'How does CareerBOT help job seekers?', answer: 'CareerBOT helps you build and improve your resume, check how it scores with applicant tracking systems, match your profile to suitable jobs, and practise interviews, tests and coding problems — all before you apply.' },
  { question: 'Is CareerBOT free to use?', answer: 'You can get started free — use the “Get Started Free” option on this page to begin exploring CareerBOT’s tools and take the first step in your career journey.' },
  { question: 'Can I create and customize my resume?', answer: 'Yes. The Resume Builder lets you create and customize your resume section by section, choose from professional templates, and use the Resume Enhancer’s AI suggestions to strengthen your content.' },
  { question: 'How does the ATS Scanner work?', answer: 'The ATS Scanner analyses your resume the way an applicant tracking system would — checking its structure, keywords and formatting — then gives you an overall score and a list of improvements to work through in the Resume Builder.' },
];

export default function HomeFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [answerHeights, setAnswerHeights] = useState<number[]>([]);
  const answerPanels = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const measurePanels = () => {
      const nextHeights = faqs.map((_, index) => answerPanels.current[index]?.scrollHeight ?? 0);
      setAnswerHeights((heights) => heights.length === nextHeights.length && heights.every((height, index) => height === nextHeights[index]) ? heights : nextHeights);
    };

    measurePanels();
    const observer = new ResizeObserver(measurePanels);
    answerPanels.current.forEach((panel) => panel && observer.observe(panel));
    window.addEventListener('resize', measurePanels);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measurePanels);
    };
  }, []);

  return (
    <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-20 bg-white px-5 py-16 sm:px-6 lg:py-[88px]">
      <div className="mx-auto max-w-[1180px]">
        <div className="mx-auto mb-9 max-w-[700px] text-center">
          <h2 id="faq-heading" className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.025em] text-[#0e2242] sm:text-[34px] lg:text-[40px]">Frequently Asked Questions</h2>
          <p className="mt-3.5 text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">Got questions? We&rsquo;ve got answers.</p>
        </div>
        <div className="mx-auto flex max-w-[820px] flex-col gap-3">
          {faqs.map((faq, index) => {
            const open = openIndex === index;
            const answerId = 'faq-answer-' + index;
            return <article key={faq.question} className={['overflow-hidden rounded-[14px] border bg-white transition-[border-color,box-shadow] duration-200', open ? 'border-[#dce6f2] shadow-[0_4px_14px_-8px_rgba(18,46,92,.12)]' : 'border-[#dce6f2]'].join(' ')}>
              <button type="button" onClick={() => setOpenIndex((current) => current === index ? null : index)} aria-expanded={open} aria-controls={answerId} className="flex min-h-[60px] w-full items-center gap-4 bg-transparent px-[22px] py-5 text-left text-[16.32px] font-bold leading-[1.4] text-[#0e2242]">
                {faq.question}
                <span className={['ml-auto flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-[#eef4fc] text-[#2557a7] transition-transform duration-300', open ? 'rotate-45 bg-[#d6e4f5]' : ''].join(' ')}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
              </button>
              <div ref={(panel) => { answerPanels.current[index] = panel; }} id={answerId} aria-hidden={!open} style={{ maxHeight: open ? `${answerHeights[index] ?? 0}px` : '0px' }} className="w-full overflow-hidden transition-[max-height] duration-[350ms] ease-out motion-reduce:transition-none">
                <p className="px-[22px] pb-5 text-[15.52px] leading-[1.65] text-[#3d4b5f]">{faq.answer}</p>
              </div>
            </article>;
          })}
        </div>
      </div>
    </section>
  );
}
