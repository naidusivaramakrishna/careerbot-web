import { ChevronDown } from 'lucide-react';

const faqs = [
  {
    q: 'Is CareerBOT free?',
    a: 'Yes. CareerBOT has a free plan with resume builder access and basic career tools. Paid plans unlock higher usage and premium AI features.',
  },
  {
    q: 'Can I scan my resume against a job description?',
    a: 'Yes. Paste a job description and CareerBOT compares your resume against the role keywords, skills and requirements, then shows what to improve.',
  },
  {
    q: 'What can I practice with mock interviews and tests?',
    a: 'You can rehearse technical, managerial and HR interview rounds, a combined technical and coding round, and take timed arithmetic, aptitude, reasoning, communication and technical tests.',
  },
  {
    q: 'Which languages are supported for coding practice?',
    a: 'Python, Java, C and C++. Solve problems in the editor and run your code against test cases.',
  },
  {
    q: 'Does CareerBOT support cover letters?',
    a: 'Yes. The cover letter tool generates personalized drafts matched to your resume and the job description, and you stay in control of every edit.',
  },
  {
    q: 'Which file formats can I export?',
    a: 'You can export resumes as PDF. Paid plans can include DOCX export depending on the plan limits shown at checkout.',
  },
  {
    q: 'Is my resume data safe?',
    a: 'Your data is handled securely and used only to power your career workflow. You can manage your account data from settings.',
  },
];

export default function HomeFaq() {
  return (
    <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-20 bg-[#f5f8fd]">
      <div className="mx-auto max-w-[1536px] px-5 py-14 sm:px-8 lg:py-[84px] xl:px-[100px]">
        <div className="mx-auto max-w-[820px]">
          <h2 id="faq-heading" className="text-center text-[26px] font-bold leading-[1.3] text-black sm:text-[32px] lg:text-[34px]">
            Frequently asked questions
          </h2>

          <div className="mt-9 space-y-3">
            {faqs.map((faq) => (
              <details key={faq.q} className="group rounded-lg border border-[#e3e8f1] bg-white open:border-[#bcd0ea] open:shadow-[0_8px_24px_rgba(37,87,167,0.08)]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[15px] font-semibold text-gray-900 [&::-webkit-details-marker]:hidden">
                  {faq.q}
                  <ChevronDown size={18} className="shrink-0 text-[#2557a7] transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="px-5 pb-5 text-justify text-sm font-medium leading-[22px] text-gray-700">{faq.a}</p>
              </details>
            ))}
          </div>

          <p className="mt-7 text-center text-sm font-medium text-gray-700">
            Still have questions? Email us at{' '}
            <a href="mailto:support@careerbot.com" className="font-semibold text-[#2557a7] hover:underline">
              support@careerbot.com
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
