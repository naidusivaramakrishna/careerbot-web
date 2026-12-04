import type { ReactNode } from 'react';

type ToolFrameProps = { title: string; meta?: ReactNode; className?: string; children: ReactNode };

function ToolFrame({ title, meta, className = '', children }: ToolFrameProps) {
  return <div aria-hidden="true" className={['mt-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[14px] border border-[#e7eef7] bg-white shadow-[0_4px_14px_-8px_rgba(18,46,92,0.12)]', className].filter(Boolean).join(' ')}><div className="flex min-w-0 items-center gap-2.5 border-b border-[#e7eef7] bg-white px-3.5 py-2"><span className="truncate text-[12.5px] font-bold text-[#0e2242]">{title}</span>{meta}</div>{children}</div>;
}

const codeLines = [
  <><span className="italic text-[#94a3b8]">{'// Two Sum - return indices'}</span></>,
  <><span className="font-semibold text-[#2557a7]">function</span> twoSum(nums, target) {'{'}</>,
  <>&nbsp;&nbsp;<span className="font-semibold text-[#2557a7]">const</span> seen = <span className="font-semibold text-[#2557a7]">new</span> Map();</>,
  <>&nbsp;&nbsp;<span className="font-semibold text-[#2557a7]">const</span> n = nums.length;</>,
  <>&nbsp;&nbsp;<span className="font-semibold text-[#2557a7]">for</span> (<span className="font-semibold text-[#2557a7]">let</span> i = <span className="text-[#9a6b14]">0</span>; i &lt; n; i++) {'{'}</>,
  <>&nbsp;&nbsp;&nbsp;&nbsp;<span className="font-semibold text-[#2557a7]">const</span> diff = target - nums[i];</>,
  <>&nbsp;&nbsp;&nbsp;&nbsp;<span className="font-semibold text-[#2557a7]">if</span> (seen.has(diff)) {'{'}</>,
  <>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<span className="font-semibold text-[#2557a7]">return</span> [seen.get(diff), i];</>,
  <>&nbsp;&nbsp;&nbsp;&nbsp;{'}'}</>, <>&nbsp;&nbsp;&nbsp;&nbsp;seen.set(nums[i], i);</>, <>&nbsp;&nbsp;{'}'}</>, <>{'}'}</>,
];

function CodingVisual() {
  return <ToolFrame title="two-sum.js" meta={<span className="ml-auto shrink-0 rounded-[7px] bg-[#2557a7] px-3.5 py-[5px] text-xs font-bold leading-[1.35] text-white">Run Code</span>}>
    <div className="grid min-h-0 flex-1 grid-cols-[1.5fr_1fr] max-[640px]:grid-cols-1">
      <div className="overflow-hidden bg-white px-3.5 py-2.5 font-mono text-[11px] leading-[1.55] text-[#1e2a3a]">{codeLines.map((line, index) => <p key={index} className="flex gap-3 whitespace-pre"><span className="w-[13px] shrink-0 text-right text-[#b7c9de]">{index + 1}</span><span>{line}</span></p>)}</div>
      <div className="flex min-w-0 flex-col gap-1.5 border-l border-[#e7eef7] bg-[#f6f9fd] px-3 py-2.5 max-[640px]:border-l-0 max-[640px]:border-t">
        <p className="text-xs font-extrabold leading-[1.35] text-[#0e2242]">Test Results</p>
        {[1, 2, 3, 4].map((number) => <p key={number} className="flex items-center justify-between gap-2 rounded-lg border border-[#e7eef7] bg-white px-[11px] py-[5px] text-xs font-semibold text-[#1e2a3a]"><span>Test case {number}</span><b className="shrink-0 text-[11.5px] text-[#0e7a4e]">Passed</b></p>)}
        <p className="mt-auto pt-1.5 text-[11.5px] font-semibold leading-[1.45] text-[#6b7a8f]">4 of 4 passed &middot; Runtime 12 ms</p>
      </div>
    </div>
  </ToolFrame>;
}

function MockTestsVisual() {
  return <ToolFrame title="JavaScript Assessment" meta={<span className="ml-auto shrink-0 rounded-full bg-[#eef4fc] px-2.5 py-[3px] text-xs font-bold text-[#2557a7]">09:42 left</span>}>
    <span className="h-[5px] bg-[#e7eef7]"><span className="block h-full w-2/5 rounded-r-full bg-[#2557a7]" /></span>
    <div className="flex flex-1 flex-col px-3.5 pb-[13px] pt-3">
      <p className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#2557a7]">Question 4 of 10</p>
      <p className="mt-[5px] text-[13.5px] font-bold leading-[1.45] text-[#0e2242]">Which method adds an element to the end of an array in JavaScript?</p>
      <div className="mt-2.5 space-y-1.5">{[['A', 'shift()'], ['B', 'push()'], ['C', 'pop()'], ['D', 'slice()']].map(([letter, answer]) => {
        const selected = letter === 'B';
        return <div key={letter} className={['flex min-h-8 items-center gap-2.5 rounded-[9px] border px-3 py-[5px] text-[12.5px]', selected ? 'border-[#2557a7] bg-[#f6f9fd] font-semibold text-[#0e2242]' : 'border-[#dce6f2] bg-white text-[#3d4b5f]'].join(' ')}><span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-md bg-[#eef4fc] text-[11.5px] font-extrabold text-[#2557a7]">{letter}</span>{answer}<span className={['ml-auto grid h-[15px] w-[15px] shrink-0 place-items-center rounded-full border-2', selected ? 'border-[#2557a7]' : 'border-[#dce6f2]'].join(' ')}>{selected && <span className="h-[7px] w-[7px] rounded-full bg-[#2557a7]" />}</span></div>;
      })}</div>
      <div className="mt-auto pt-2.5"><div className="rounded-[10px] border border-[#e7eef7] bg-[#f6f9fd] px-3 py-2"><div className="flex items-baseline justify-between gap-2.5"><span className="text-[11px] font-bold uppercase tracking-[0.05em] text-[#6b7a8f]">Last attempt</span><b className="whitespace-nowrap text-[13px] font-extrabold text-[#0e2242]">8 of 10 correct</b></div><span className="mt-2 block h-[6px] overflow-hidden rounded-full bg-[#e7eef7]"><span className="block h-full w-4/5 rounded-full bg-[#16a36a]" /></span></div></div>
    </div>
  </ToolFrame>;
}

function CoverLetterVisual() {
  return <ToolFrame title="Cover Letter" meta={<span className="ml-auto flex shrink-0 gap-3.5"><b className="border-b-2 border-[#2557a7] pb-0.5 text-xs text-[#2557a7]">Write</b><span className="pb-0.5 text-xs font-semibold text-[#6b7a8f]">Preview</span></span>}>
    <div className="grid grid-cols-2 gap-2.5 px-3.5 pt-2.5"><p className="text-[10px] font-bold uppercase tracking-[0.05em] text-[#6b7a8f]">Job Title<span className="mt-1 block truncate rounded-lg border border-[#dce6f2] px-2.5 py-1.5 text-xs font-semibold normal-case tracking-normal text-[#1e2a3a]">Software Engineer</span></p><p className="text-[10px] font-bold uppercase tracking-[0.05em] text-[#6b7a8f]">Company<span className="mt-1 block truncate rounded-lg border border-[#dce6f2] px-2.5 py-1.5 text-xs font-semibold normal-case tracking-normal text-[#1e2a3a]">TechCorp</span></p></div>
    <div className="mx-3.5 mb-3 mt-2.5 flex-1 rounded-[10px] border border-[#e7eef7] bg-white px-4 py-[11px] shadow-[0_4px_14px_-8px_rgba(18,46,92,0.14)]"><p className="text-sm font-extrabold leading-[1.3] text-[#0e2242]">Alex Johnson</p><p className="mt-0.5 border-b-2 border-[#2557a7] pb-1.5 text-[10.5px] text-[#6b7a8f]">alex.johnson@email.com &middot; Bengaluru, India</p><p className="mb-0.5 mt-[7px] text-xs font-semibold text-[#1e2a3a]">Dear Hiring Manager,</p>{[100, 100, 78, 100, 100, 55].map((width, index) => <span key={index} className="my-[5px] block h-1 rounded bg-[#dce6f2]" style={{ width: String(width) + '%' }} />)}<p className="mt-[7px] text-xs leading-[1.5] text-[#3d4b5f]">Sincerely,<br /><b className="font-bold text-[#0e2242]">Alex Johnson</b></p></div>
  </ToolFrame>;
}

function EnhancerVisual() {
  return <ToolFrame title="Resume Enhancer" meta={<span className="ml-auto shrink-0 text-[11.5px] font-semibold text-[#6b7a8f]">3 suggestions</span>}>
    <div className="flex flex-1 flex-col px-3.5 pb-[13px] pt-[11px]"><p className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#6b7a8f]">Original</p><p className="mt-[5px] text-[12.5px] leading-[1.55] text-[#6b7a8f]">&ldquo;Responsible for making reports and helping the team with daily tasks.&rdquo;</p><div className="mt-2.5 rounded-[10px] border border-[#e7eef7] bg-[#f6f9fd] px-3.5 py-2.5"><p className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-[#2557a7]">AI Suggestion</p><p className="mt-[5px] text-[12.5px] leading-[1.55] text-[#1e2a3a]">&ldquo;Prepared weekly performance reports and supported a 5-member team to meet delivery targets.&rdquo;</p></div><div className="mt-auto flex gap-2 pt-2.5"><span className="rounded-[7px] bg-[#2557a7] px-3.5 py-1.5 text-xs font-bold leading-[1.35] text-white">Apply</span><span className="rounded-[7px] border border-[#dce6f2] bg-white px-3.5 py-1.5 text-xs font-semibold leading-[1.35] text-[#3d4b5f]">Dismiss</span></div></div>
  </ToolFrame>;
}

function JobsVisual() {
  const jobs = [['Frontend Developer', 'TechCorp \u00b7 Bengaluru', '94% match'], ['UI Designer', 'DesignHub \u00b7 Remote', '91% match'], ['Data Analyst', 'FinEdge \u00b7 Hyderabad', '88% match']];
  return <ToolFrame title="Recommended Jobs" meta={<span className="ml-auto shrink-0 text-[11.5px] font-semibold text-[#6b7a8f]">24 roles</span>}><div className="flex flex-1 flex-col">{jobs.map(([job, company, match]) => <div key={job} className="flex min-w-0 items-center gap-2.5 border-b border-[#e7eef7] px-3.5 py-[9px]"><span className="min-w-0 flex-1"><b className="block truncate text-[13px] font-bold leading-[1.35] text-[#0e2242]">{job}</b><span className="mt-px block truncate text-[11.5px] leading-[1.45] text-[#6b7a8f]">{company}</span></span><b className="shrink-0 rounded-full bg-[#e3f5ec] px-[9px] py-1 text-[11.5px] font-extrabold text-[#0e7a4e]">{match}</b></div>)}<p className="mt-auto px-3.5 py-[9px] text-center text-[11.5px] font-semibold text-[#6b7a8f]">Showing 3 of 24 recommended roles</p></div></ToolFrame>;
}

function ToolCard({ title, description, className, children }: { title: string; description: string; className: string; children: ReactNode }) {
  return <article className={['flex min-w-0 flex-col rounded-2xl border border-[#dce6f2] bg-[#eff6ff] px-6 py-[22px] shadow-[0_8px_24px_-12px_rgba(18,46,92,0.18)] max-[640px]:px-[18px] max-[640px]:pb-[18px] max-[640px]:pt-5', className].join(' ')}><h3 className="text-[18.08px] font-extrabold leading-[1.35] text-[#0e2242]">{title}</h3><p className="mt-1.5 text-[15.04px] leading-[1.65] text-[#3d4b5f]">{description}</p>{children}</article>;
}

export default function HomeMoreTools() {
  return <section id="bento" aria-labelledby="more-tools-heading" className="bg-white px-5 py-16 sm:px-6 lg:py-[88px]"><div className="mx-auto max-w-[1180px]"><div className="mx-auto mb-9 max-w-[700px] text-center"><h2 id="more-tools-heading" className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.025em] text-[#0e2242] sm:text-[34px] lg:text-[40px]">Explore More Career Tools</h2><p className="mt-3.5 text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">Discover additional tools to build your skills, improve your profile and prepare for your next career opportunity.</p></div><div className="grid gap-5 min-[641px]:grid-cols-2 min-[1024px]:grid-cols-6"><ToolCard className="min-[641px]:col-span-2 min-[1024px]:col-span-4" title="Coding Practice" description="Solve coding problems and strengthen your programming skills through hands-on practice."><CodingVisual /></ToolCard><ToolCard className="min-[1024px]:col-span-2" title="Mock Tests" description="Practice with timed assessments and get instant results to evaluate your knowledge."><MockTestsVisual /></ToolCard><ToolCard className="min-[1024px]:col-span-2" title="Cover Letter" description="Create personalized cover letters that complement your resume and highlight your strengths."><CoverLetterVisual /></ToolCard><ToolCard className="min-[1024px]:col-span-2" title="Resume Enhancer" description="Improve your resume content with AI-powered suggestions and make your experience stand out."><EnhancerVisual /></ToolCard><ToolCard className="min-[1024px]:col-span-2" title="Jobs" description="Explore relevant job opportunities and discover roles that match your skills and career goals."><JobsVisual /></ToolCard></div></div></section>;
}
