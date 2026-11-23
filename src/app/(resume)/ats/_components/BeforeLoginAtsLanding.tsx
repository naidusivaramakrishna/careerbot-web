"use client";

import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowRight, Check, ChevronDown, Eye, FileText, Gauge, LineChart, Menu, Quote, RefreshCcw, Search, Sparkles, Star, Upload, UserRound, X } from "lucide-react";
import SignUpModal from "@/components/SignUpModal";
import LandingFooter from "@/app/(landing)/_components/LandingFooter";
import BrandLogo from "@/modules/b2c/marketing/landing/BrandLogo";

const tabs = ["ATS Score", "ATS Readability", "Content Quality", "Resume Structure", "Keywords & Skills", "Improvement Roadmap"];
const pill = { pass: "bg-[#E3F5EC] text-[#0E7A4E]", warn: "bg-[#FBF0DA] text-[#9A6A14]", fail: "bg-[#FBE7E7] text-[#B03333]", high: "bg-[#E1EBF9] text-[#2557A7]" };

function OriginalPencilIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[22px] w-[22px]" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>; }
function OriginalStructureIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[22px] w-[22px]" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /></svg>; }
function OriginalRoadmapIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-[22px] w-[22px]" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 0 4 4.5Z" /><path d="M8 6h8M8 10h5" /></svg>; }
const Pencil = OriginalPencilIcon;
const LayoutGrid = OriginalStructureIcon;
const Target = OriginalRoadmapIcon;

function Status({ children, kind = "pass" }: { children: React.ReactNode; kind?: keyof typeof pill }) { return <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${pill[kind]}`}>{children}</span>; }
function Bar({ label, value, total = 100 }: { label: string; value: number; total?: number }) { const percent = Math.round(value / total * 100); const color = percent >= 80 ? "#16A36A" : percent >= 60 ? "#E9A23B" : "#DC4C4C"; return <div className="mt-3"><div className="flex justify-between gap-3 text-[13px] font-bold text-[#1E2A3A]"><span>{label}</span><span>{value}/{total}</span></div><div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#E7EEF7]"><i className="block h-full rounded-full" style={{ width: `${percent}%`, background: color }} /></div></div>; }
function Ring() { return <div className="relative grid h-[112px] w-[112px] place-items-center rounded-full" style={{ background: "conic-gradient(#16A36A 298.8deg,#E7EEF7 0)" }}><div className="grid h-[88px] w-[88px] place-items-center rounded-full bg-white"><b className="text-3xl text-[#0E2242]">83</b><span className="-mt-6 text-xs text-[#4A5568]">/100</span></div></div>; }
function Crop({ children }: { children: React.ReactNode }) { return <div className="min-h-[439px] overflow-hidden rounded-[14px] border border-[#E7EEF7] bg-[#EEF4FC] p-5">{children}</div>; }
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) { return <div className={`rounded-[14px] border border-[#E7EEF7] bg-white p-[18px] ${className}`}>{children}</div>; }
function HeroPreview() { return <div role="img" aria-label="CareerBOT ATS Scan Results showing an overall score of 83 out of 100" className="overflow-hidden rounded-[18px] border border-[#DCE6F2] bg-white shadow-[0_18px_44px_-18px_rgba(18,46,92,.22),0_4px_14px_-6px_rgba(18,46,92,.1)]"><div className="flex items-center justify-between border-b border-[#E7EEF7] px-4 py-2.5"><div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-full bg-[#2557A7] text-white"><Check size={16} /></span><b className="text-[16px] text-[#2557A7]">CareerBOT</b><i className="hidden h-5 border-l border-[#DCE6F2] sm:block" /><span className="hidden text-[13px] font-bold sm:inline">ATS Scan</span></div><span className="grid h-[30px] w-[30px] place-items-center rounded-full border border-[#DCE6F2] bg-[#EEF4FC] text-[#2557A7]">●</span></div><div className="bg-[#EEF4FC] p-4 sm:px-[18px] sm:pb-[18px]"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-xl font-extrabold text-[#0E2242]">ATS Scan Results</h3><p className="mt-0.5 text-sm">Here&apos;s your resume analysis and ATS compatibility score.</p></div><span className="rounded-lg border-[1.5px] border-[#2557A7] px-3 py-1.5 text-xs font-bold text-[#2557A7]">↻ Scan Again</span></div><div className="mt-3 inline-flex overflow-hidden rounded-[9px] border border-[#DCE6F2] bg-white text-xs font-bold"><span className="bg-[#2557A7] px-[15px] py-1.5 text-white">Overview</span><span className="px-[15px] py-1.5 text-[#2557A7]">Improvements</span></div><div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1.12fr]"><Card className="p-[15px]"><div className="flex items-center gap-3"><div className="relative grid h-[84px] w-[84px] place-items-center rounded-full" style={{ background:"conic-gradient(#16A36A 298.8deg,#E7EEF7 0)" }}><div className="grid h-[62px] w-[62px] place-items-center rounded-full bg-white"><b className="text-[26px] text-[#0E2242]">83</b><span className="-mt-4 text-[11px]">/100</span></div></div><div><h4 className="text-[16px] font-extrabold text-[#0E2242]">Your Overall ATS Score</h4><span className="mt-2 inline-block"><Status>Good</Status></span></div></div><p className="mt-3 text-sm leading-[1.6]">Your resume has good ATS compatibility with minor improvements needed.</p></Card><Card className="p-[15px]"><h4 className="font-extrabold text-[#0E2242]">Score Breakdown by Weight</h4><Bar label="Format & Parseability (30%)" value={22} total={30} /><Bar label="Content Quality (40%)" value={34} total={40} /><Bar label="Resume Structure (30%)" value={27} total={30} /></Card><Card className="p-[15px] sm:col-span-2"><div className="flex flex-wrap items-baseline justify-between gap-2"><h4 className="font-extrabold text-[#0E2242]">Section-by-Section Breakdown</h4><span className="text-[13px]">Detailed analysis of each resume section.</span></div>{[["Contact Information","Pass","100/100"],["Technical Skills","Warn","70/100"],["Section Labels / Headings","Fail","52/100"]].map(([label,status,score]) => <div className="grid grid-cols-[minmax(0,1fr)_auto_62px] items-center gap-3 border-b border-[#EDF2F9] py-2.5 text-sm font-semibold last:border-0" key={label}><span>{label}</span><Status kind={status === "Pass" ? "pass" : status === "Warn" ? "warn" : "fail"}>{status}</Status><b className="text-right">{score}</b></div>)}</Card></div></div></div>; }
function HeroPreviewDesign() {
  const scoreRows = [
    ["Contact Information", "Pass", "100/100"],
    ["Technical Skills", "Warn", "70/100"],
    ["Section Labels / Headings", "Fail", "52/100"],
  ] as const;

  return <div role="img" aria-label="CareerBOT ATS Scan Results showing an overall score of 83 out of 100" className="overflow-hidden rounded-[18px] border border-[#DCE6F2] bg-white shadow-[0_18px_44px_-18px_rgba(18,46,92,.22),0_4px_14px_-6px_rgba(18,46,92,.1)]">
    <div className="flex h-[56px] items-center justify-between border-b border-[#DCE6F2] px-[18px]">
      <div className="flex items-center gap-[10px]">
        <span className="grid h-[28px] w-[28px] place-items-center rounded-full border-2 border-[#2557A7] text-[#2557A7]"><Check size={17} strokeWidth={2.6} /></span>
        <b className="text-[17px] font-extrabold text-[#2557A7]">CareerBOT</b>
        <i className="h-5 border-l border-[#C9D6E7]" />
        <span className="text-[14px] font-bold text-[#1E2A3A]">ATS Scan</span>
      </div>
      <span className="grid h-[31px] w-[31px] place-items-center rounded-full border border-[#DCE6F2] bg-[#EEF4FC] text-[#2557A7]"><UserRound size={16} fill="currentColor" /></span>
    </div>
    <div className="bg-[#EEF4FC] px-[20px] py-[18px]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[22px] font-extrabold leading-tight text-[#0E2242]">ATS Scan Results</h3>
          <p className="mt-1 text-[15px] leading-snug">Here&apos;s your resume analysis and ATS compatibility score.</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-[9px] border-[1.5px] border-[#2557A7] bg-white px-[13px] py-[9px] text-[13px] font-bold text-[#2557A7]"><RefreshCcw size={13} strokeWidth={2.5} />Scan Again</span>
      </div>
      <div className="mt-4 inline-flex overflow-hidden rounded-[9px] border border-[#DCE6F2] bg-white text-[13px] font-bold">
        <span className="bg-[#2557A7] px-[17px] py-[9px] text-white">Overview</span>
        <span className="px-[17px] py-[9px] text-[#2557A7]">Improvements</span>
      </div>
      <div className="mt-[18px] grid gap-[14px] sm:grid-cols-[1fr_1.12fr]">
        <Card className="min-h-[218px] p-[18px]">
          <div className="flex items-center gap-[17px]">
            <div className="relative grid h-[88px] w-[88px] shrink-0 place-items-center rounded-full" style={{ background: "conic-gradient(#16A36A 298.8deg,#E7EEF7 0)" }}>
              <div className="grid h-[66px] w-[66px] place-items-center rounded-full bg-white"><b className="text-[26px] leading-none text-[#0E2242]">83</b><span className="-mt-[15px] text-[11px]">/100</span></div>
            </div>
            <div><h4 className="max-w-[145px] text-[17px] font-extrabold leading-[1.25] text-[#0E2242]">Your Overall ATS Score</h4><span className="mt-2 inline-block"><Status>Good</Status></span></div>
          </div>
          <p className="mt-[15px] text-[15px] leading-[1.55]">Your resume has good ATS compatibility with minor improvements needed.</p>
        </Card>
        <Card className="min-h-[218px] p-[18px]">
          <h4 className="text-[17px] font-extrabold text-[#0E2242]">Score Breakdown by Weight</h4>
          <Bar label="Format & Parseability (30%)" value={22} total={30} />
          <Bar label="Content Quality (40%)" value={34} total={40} />
          <Bar label="Resume Structure (30%)" value={27} total={30} />
        </Card>
        <Card className="min-h-[232px] p-[18px] sm:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h4 className="text-[17px] font-extrabold text-[#0E2242]">Section-by-Section Breakdown</h4><span className="text-[13px]">Detailed analysis of each resume section.</span></div>
          <div className="mt-2">{scoreRows.map(([label, status, score]) => <div className="grid grid-cols-[minmax(0,1fr)_auto_62px] items-center gap-3 border-b border-[#EDF2F9] py-[13px] text-[15px] font-semibold last:border-0" key={label}><span>{label}</span><Status kind={status === "Pass" ? "pass" : status === "Warn" ? "warn" : "fail"}>{status}</Status><b className="text-right text-[#0E2242]">{score}</b></div>)}</div>
        </Card>
      </div>
    </div>
  </div>;
}
function WorkflowCard({ step, icon, title, children }: { step: string; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return <article className="relative min-h-[372px] rounded-[17px] border border-[#DCE6F2] bg-white px-[27px] pb-7 pt-[40px] shadow-[0_14px_28px_-24px_rgba(18,46,92,.34)]">
    <span className="absolute -top-[17px] left-[27px] rounded-full bg-[#2557A7] px-[15px] py-[7px] text-[14px] font-extrabold leading-none text-white">{step}</span>
    <span className="grid h-[54px] w-[54px] place-items-center rounded-[13px] bg-[#EEF4FC] text-[#2557A7]">{icon}</span>
    <h3 className="mt-[15px] text-[19px] font-extrabold leading-tight text-[#0E2242]">{title}</h3>
    <p className="mt-2 text-[17px] leading-[1.65] text-[#30486C]">{children}</p>
  </article>;
}
function WorkflowSection() {
  return <div className="py-[64px]">
    <div className="mx-auto max-w-[1346px] px-6">
      <div className="mx-auto max-w-[780px] text-center">
        <h2 className="text-[clamp(2rem,3.6vw,2.65rem)] font-extrabold leading-[1.22] tracking-[-.02em] text-[#0E2242]">Improve Your Resume in 4 Simple<br className="hidden md:block" /> Steps</h2>
        <p className="mt-[17px] text-[19px] leading-[1.55] text-[#30486C]">From uploading your resume to applying meaningful improvements.</p>
      </div>
      <div className="mt-[58px] grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <WorkflowCard step="Step 1" icon={<Upload size={26} strokeWidth={1.8} />} title="Upload Your Resume">Upload your existing resume in PDF or DOCX format.</WorkflowCard>
        <WorkflowCard step="Step 2" icon={<Search size={26} strokeWidth={1.8} />} title="Analyze Your Resume">CareerBot scans your resume for ATS compatibility, content and formatting issues.</WorkflowCard>
        <WorkflowCard step="Step 3" icon={<LineChart size={27} strokeWidth={1.8} />} title="Review Your Results">Understand your ATS score, section breakdown and improvement recommendations.</WorkflowCard>
        <WorkflowCard step="Step 4" icon={<OriginalPencilIcon />} title="Fix &amp; Improve">Use the Improvement Roadmap and Fix This Section options to improve your resume — Fix This Section takes you to the relevant part of your resume in the Resume Builder.</WorkflowCard>
      </div>
    </div>
  </div>;
}
function ResumeDocument({ after = false }: { after?: boolean }) {
  const tone = after ? "text-[#2557A7]" : "text-[#B03333]";
  return <div className="overflow-hidden rounded-[16px] border border-[#DCE6F2] bg-white shadow-[0_14px_28px_-24px_rgba(18,46,92,.34)]">
    <div className={`flex items-center justify-between px-[22px] py-[14px] text-[14px] font-extrabold ${after ? "bg-[#E3F5EC] text-[#0E7A4E]" : "bg-[#FBE7E7] text-[#B03333]"}`}>
      <span>{after ? "AFTER" : "BEFORE"}</span><Status kind={after ? "pass" : "fail"}>{after ? "ATS-friendly" : "Needs work"}</Status>
    </div>
    <div className="px-[22px] py-[21px] text-[#3D4B5F]">
      <h3 className="text-[18px] font-extrabold leading-tight text-[#0E2242]">Alex Morgan</h3>
      <p className="text-[13px] font-semibold text-[#6B7A8F]">Project Manager</p>
      {after ? <><div className="mt-4"><h4 className={`text-[12px] font-extrabold uppercase tracking-[.06em] ${tone}`}>Professional Summary</h4><p className="mt-1.5 text-[14px] leading-[1.55]">Project Manager skilled in project planning, stakeholder management and Agile delivery, focused on delivering projects on time and within budget.</p></div><div className="mt-4"><h4 className={`text-[12px] font-extrabold uppercase tracking-[.06em] ${tone}`}>Work Experience</h4><ul className="mt-1.5 list-disc space-y-1 pl-[18px] text-[14px] leading-[1.52]"><li>Delivered 12 projects on time across 4 teams</li><li>Tracked milestones, risks and budgets for all 12 projects, with weekly updates to stakeholders</li><li>Coordinated delivery planning across 4 cross-functional teams using Agile / Scrum</li></ul></div><div className="mt-4"><h4 className={`text-[12px] font-extrabold uppercase tracking-[.06em] ${tone}`}>Technical Skills</h4><p className="mt-1.5 text-[14px] leading-[1.55]">Project Planning, Stakeholder Management, Risk Management, Agile / Scrum, Budget Management, Timeline Management</p></div></> : <><div className="mt-4"><h4 className={`text-[12px] font-extrabold uppercase tracking-[.06em] ${tone}`}>About Myself</h4><p className="mt-1.5 text-[14px] leading-[1.55]">Hardworking project manager looking for a good job. I handled many projects and helped different teams complete their work.</p></div><div className="mt-4"><h4 className={`text-[12px] font-extrabold uppercase tracking-[.06em] ${tone}`}>Jobs I Did</h4><ul className="mt-1.5 list-disc space-y-1 pl-[18px] text-[14px] leading-[1.52]"><li>Worked on projects for different teams</li><li>Helped with planning and day-to-day tasks</li><li>Responsible for various duties</li></ul></div><div className="mt-4"><h4 className={`text-[12px] font-extrabold uppercase tracking-[.06em] ${tone}`}>Core Competencies</h4><p className="mt-1.5 text-[14px] leading-[1.55]">Teamwork, communication, time management, computer skills</p></div></>}
    </div>
  </div>;
}
function ReviewerNotes({ after = false }: { after?: boolean }) {
  const notes = after ? ["Achievements stated as clear, result-driven points with numbers — sample figures shown for illustration.", "Standard headings throughout, one consistent date format, and role keywords — Project Planning, Stakeholder Management, Agile / Scrum — present."] : ["Responsible for various duties — no timelines, budgets or results stated.", "Non-standard headings — flagged in Format & Parsing checks. Dates switch between “2021–Present”, “Jan 21” and “03/2022”."];
  return <div className="mt-[14px] rounded-xl border border-dashed border-[#9DB9DE] bg-[#EEF4FC] px-4 py-[13px]"><span className="inline-flex rounded-full bg-[#2557A7] px-[10px] py-[3px] text-[11px] font-extrabold uppercase tracking-[.07em] text-white">Reviewer notes</span><ul className="mt-[10px] space-y-[7px]">{notes.map(note => <li className="flex gap-2 text-[13px] leading-[1.5] text-[#2E4258]" key={note}>{after ? <Check className="mt-0.5 shrink-0 text-[#0E7A4E]" size={15} strokeWidth={3} /> : <X className="mt-0.5 shrink-0 text-[#B03333]" size={15} strokeWidth={3} />}<span>{note}</span></li>)}</ul></div>;
}
function ComparisonGroup({ after = false }: { after?: boolean }) {
  const items = after ? ["Clear professional summary", "Measurable achievements", "Consistent formatting", "Standard section headings"] : ["Weak summary", "Missing achievements", "Inconsistent formatting", "Unclear section headings"];
  return <div className="grid min-[901px]:row-span-3 min-[901px]:grid-rows-subgrid">
    <ResumeDocument after={after} />
    <ReviewerNotes after={after} />
    <ul className="mt-[18px] grid gap-[9px] border-t border-[#E7EEF7] pt-4 text-[14px] font-semibold text-[#0E2242]">{items.map(item => <li className="flex min-h-8 items-center gap-[10px]" key={item}>{after ? <Check className="shrink-0 text-[#0E7A4E]" size={17} strokeWidth={3} /> : <X className="shrink-0 text-[#B03333]" size={17} strokeWidth={3} />}{item}</li>)}</ul>
  </div>;
}
function BeforeAfterSection() {
  return <div className="bg-white py-[64px]">
    <div className="mx-auto max-w-[1180px] px-6">
      <div className="mx-auto mb-12 max-w-[760px] text-center"><h2 className="text-[clamp(1.75rem,3.4vw,2.5rem)] font-extrabold leading-[1.2] tracking-[-.02em] text-[#0E2242]">See the Difference a Stronger Resume Can Make</h2><p className="mt-[14px] text-[17px] leading-[1.65]">Discover how improving resume content, structure and formatting can make your resume more ATS-friendly.</p></div>
      <div className="grid items-stretch gap-[22px] min-[901px]:grid-cols-[1fr_auto_1fr] min-[901px]:grid-rows-[auto_auto_auto]">
        <ComparisonGroup />
        <span className="mx-auto grid h-[46px] w-[46px] place-items-center self-center rounded-full bg-[#2557A7] text-xl font-extrabold text-white min-[901px]:row-span-3 min-[901px]:mx-0"><ArrowRight size={23} strokeWidth={2.8} /></span>
        <ComparisonGroup after />
      </div>
    </div>
  </div>;
}
function Stars() { return <div className="flex gap-1 text-[#F5B921]" aria-label="Rated 5 out of 5 stars">{Array.from({ length: 5 }, (_, index) => <Star key={index} size={17} fill="currentColor" strokeWidth={0} />)}</div>; }
function QuoteRow({ children }: { children: React.ReactNode }) { return <div className="mt-3 flex gap-[9px]"><Quote className="mt-0.5 shrink-0 text-[#2557A7]" size={16} fill="currentColor" /><p className="text-[14px] leading-[1.55] text-[#1E2A3A]">{children}</p></div>; }
function Person({ name, role, compact = false }: { name: string; role: string; compact?: boolean }) { return <div className={compact ? "mt-[14px]" : "mt-auto pt-[22px]"}><b className="block text-[16px] text-[#0E2242]">{name}</b><span className="mt-0.5 block text-[14px] font-semibold text-[#6B7A8F]">{role}</span></div>; }
function TestimonialCard({ name, role, imageSrc, children }: { name: string; role: string; imageSrc: string; children: React.ReactNode }) {
  return <article className="flex flex-1 items-center gap-[22px] rounded-[16px] border border-[#DCE8F8] bg-white px-[26px] py-[24px] shadow-[0_14px_28px_-24px_rgba(18,46,92,.34)]">
    <img src={imageSrc} alt={`Portrait of ${name}`} className="h-[96px] w-[96px] shrink-0 rounded-full object-cover" />
    <div><Stars /><QuoteRow>{children}</QuoteRow><Person name={name} role={role} compact /></div>
  </article>;
}
function TestimonialsSection() {
  return <div className="bg-white py-[64px]">
    <div className="mx-auto max-w-[1180px] px-6">
      <div className="mx-auto mb-12 max-w-[680px] text-center"><h2 className="text-[clamp(1.75rem,3.4vw,2.5rem)] font-extrabold leading-[1.2] tracking-[-.02em] text-[#0E2242]">What Our Users Say</h2><p className="mt-[14px] text-[17px] leading-[1.65]">See how CareerBot helps users understand their resume gaps and make improvements with confidence.</p></div>
      <div className="grid gap-[22px] min-[901px]:grid-cols-2">
        <article className="flex min-h-[390px] overflow-hidden rounded-[16px] border border-[#DCE8F8] bg-white shadow-[0_14px_28px_-24px_rgba(18,46,92,.34)] max-sm:flex-col">
          <div className="w-[46%] shrink-0 bg-white max-sm:h-[270px] max-sm:w-full"><img src="/images/ats-reference/rahul-sharma.png" alt="Portrait of Rahul Sharma" className="h-full w-full object-cover object-top" /></div>
          <div className="flex flex-1 flex-col px-[30px] py-[30px]"><Stars /><QuoteRow>CareerBOT helped me identify key improvements in my resume. After making the suggested changes, I got interviews at top companies!</QuoteRow><Person name="Rahul Sharma" role="Software Engineer" /></div>
        </article>
        <div className="flex flex-col gap-[22px]">
          <TestimonialCard name="Priya Nair" role="Data Analyst" imageSrc="/images/ats-reference/priya-nair.png">Super easy to use and incredibly helpful. CareerBOT gave me clear insights to improve my resume.</TestimonialCard>
          <TestimonialCard name="Arjun Reddy" role="Product Manager" imageSrc="/images/ats-reference/arjun-reddy.png">A game-changer for my job search! The ATS scan is spot on and really helps you stand out.</TestimonialCard>
        </div>
      </div>
    </div>
  </div>;
}
const faqItems = [
  ["What is an ATS Resume Scanner?", "An ATS Resume Scanner checks how well your resume works with Applicant Tracking Systems — the software many employers use to collect, parse and screen applications. It looks at whether your resume can be read correctly and how completely it covers the content, structure and keywords those systems look for."],
  ["How does CareerBot’s ATS Scanner work?", "You upload your resume in PDF or DOCX format. CareerBot scans it for ATS compatibility, content and formatting issues, then presents your results as an overall ATS score, a score breakdown by weight, a section-by-section breakdown and a set of prioritized improvement recommendations."],
  ["What does the ATS score mean?", "Your ATS score is a single number out of 100 that summarises your resume’s ATS compatibility, together with a status such as “Good”. It is built from three weighted areas — Content Quality (40%), Format & Parseability (30%) and Resume Structure (30%)."],
  ["What aspects of my resume does CareerBot analyze?", "CareerBot analyzes your resume across ten sections — including Contact Information, Professional Summary, Work Experience, Technical Skills, Education and Certifications — plus format and parsing checks such as file format, section labels and headings, date formatting consistency, and tables, columns or graphics. It also checks keyword presence for the role detected from your resume."],
  ["How can I improve my ATS score?", "Open the Improvements view and set a Target Score. CareerBot shows your points remaining and an Improvement Roadmap that orders recommendations by priority and point value — for example adding a professional summary, including relevant skills, and adding measurable achievements — so you can work through the highest-impact fixes first."],
  ["Can I fix the issues identified by CareerBot?", "Yes. Each recommendation in the Improvement Roadmap explains why it matters and the recommended action, and its “Fix This Section” option takes you to the relevant section of your resume in the Resume Builder, where you can make the change and then scan again to see your updated score."],
  ["Which resume file formats are supported?", "You can upload your resume in PDF or DOCX format. The scan itself checks your file format as part of its analysis — the Format & Parsing checks note that DOCX is ATS-preferred over PDF."],
] as const;
function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  return <div className="bg-white pb-[32px] pt-[40px]">
    <div className="mx-auto max-w-[1180px] px-6">
      <div className="mx-auto mb-12 max-w-[680px] text-center"><h2 className="text-[clamp(1.75rem,3.4vw,2.5rem)] font-extrabold leading-[1.2] tracking-[-.02em] text-[#0E2242]">Frequently Asked Questions</h2></div>
      <div className="mx-auto max-w-[820px] overflow-hidden rounded-[18px] border border-[#E7EEF7] bg-white shadow-[0_14px_28px_-24px_rgba(18,46,92,.34)]">
        {faqItems.map(([question, answer], index) => {
          const isOpen = openIndex === index;
          return <div className="border-b border-[#E7EEF7] last:border-0" key={question}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpenIndex(isOpen ? null : index)} className="flex min-h-[56px] w-full items-center justify-between gap-4 px-[26px] py-[19px] text-left text-[16px] font-bold text-[#0E2242]">
              <span>{question}</span><span className={`grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-[#EEF4FC] text-[21px] font-extrabold leading-none text-[#2557A7] transition-transform duration-200 ${isOpen ? "rotate-45" : ""}`}>+</span>
            </button>
            <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
              <div className="overflow-hidden"><div className="px-[26px] pb-[22px] text-[15px] leading-[1.6] text-[#3D4B5F]"><p className="text-justify">{answer}</p></div></div>
            </div>
          </div>;
        })}
      </div>
    </div>
  </div>;
}
function FinalAccentIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-7 w-7" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /><path d="m8.5 11 1.8 1.8 3.4-3.6" /></svg>;
}
function FinalCTASection({ onScan }: { onScan: () => void }) {
  const assurances = ["PDF & DOCX supported", "Overall score & section breakdown", "Prioritized Improvement Roadmap"];
  return <div className="bg-white pb-[40px] pt-[32px]">
    <div className="mx-auto max-w-[1180px] px-6">
      <div className="mx-auto max-w-[880px] overflow-hidden rounded-[24px] border border-[#E7EEF7] bg-white px-6 py-[52px] text-center shadow-[0_24px_54px_-28px_rgba(18,46,92,.16),0_4px_16px_-8px_rgba(18,46,92,.07)] sm:px-[56px] sm:py-[64px]">
        <span className="mx-auto grid h-[56px] w-[56px] place-items-center rounded-full bg-[#EEF4FC] text-[#2557A7]"><FinalAccentIcon /></span>
        <h2 className="mx-auto mt-[26px] max-w-[620px] text-[clamp(1.75rem,3.4vw,2.5rem)] font-extrabold leading-[1.2] tracking-[-.02em] text-[#0E2242]">Ready to Make Your Resume ATS-Friendly?</h2>
        <p className="mx-auto mt-[18px] max-w-[560px] text-[18px] leading-[1.65]">Discover resume issues, understand your ATS score and take the next step towards a stronger resume.</p>
        <button type="button" onClick={onScan} className="mt-[34px] inline-flex min-h-[54px] items-center rounded-[10px] bg-[#2557A7] px-[34px] py-4 text-[16px] font-bold text-white">Scan Your Resume</button>
        <p className="mx-auto mt-4 max-w-[560px] text-[15px] font-semibold leading-[1.5] text-[#5F5F5F]">Free scan · PDF or DOCX · Up to 5 MB</p>
        <p className="mx-auto mt-2 max-w-[560px] text-[14px] leading-[1.6] text-[#5F5F5F]">Your resume stays in your account until you delete it. We never use it to train AI.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-x-[22px] gap-y-2 text-[14px] font-semibold text-[#6B7A8F]">{assurances.map(item => <span className="inline-flex items-center gap-1.5" key={item}><Check size={16} strokeWidth={2.8} className="text-[#16A36A]" />{item}</span>)}</div>
      </div>
    </div>
  </div>;
}
function Row({ label, status, score }: { label: string; status: "Pass" | "Warn" | "Warning" | "Fail"; score?: string }) { const kind = status === "Pass" ? "pass" : status === "Fail" ? "fail" : "warn"; return <div className={`grid items-center gap-3 border-b border-[#EDF2F9] py-2.5 text-sm font-semibold text-[#1E2A3A] last:border-0 ${score ? "grid-cols-[minmax(0,1fr)_auto_62px]" : "grid-cols-[minmax(0,1fr)_auto]"}`}><span>{label}</span><Status kind={kind}>{status}</Status>{score && <b className="text-right">{score}</b>}</div>; }
function Recommendation({ title, priority, points, children, stretch = false }: { title: string; priority: "High" | "Medium"; points: string; children: React.ReactNode; stretch?: boolean }) { return <div className={`mt-3 rounded-xl border border-[#E7EEF7] bg-white px-[17px] py-[15px] ${stretch ? "flex flex-1 flex-col" : ""}`}><div className="flex flex-wrap items-center gap-[10px]"><b className="text-[15.5px] text-[#0E2242]">{title}</b><Status kind={priority === "High" ? "high" : "warn"}>{priority}</Status><b className="ml-auto text-sm text-[#0E2242]">{points}</b></div><p className="mt-1 text-sm leading-6 text-[#3D4B5F]">{children}</p><button className="mt-2.5 inline-flex min-h-[38px] w-fit items-center rounded-lg bg-[#2557A7] px-4 py-2 text-[13.76px] font-bold text-white">Fix This Section →</button></div>; }

function AnalysisPanel({ active, target, setTarget }: { active: number; target: number; setTarget: (v: number) => void }) {
  if (active === 0) return <><h3 className="mb-[18px] text-[21px] font-extrabold text-[#0E2242]">Your overall ATS score, at a glance</h3><Crop><Card><div className="flex items-center gap-4"><Ring /><div><h4 className="text-[17px] font-extrabold text-[#0E2242]">Your Overall ATS Score</h4><span className="mt-2 inline-block"><Status>Good</Status></span></div></div><p className="mt-4 text-sm leading-[1.6]">Your resume has good ATS compatibility with minor improvements needed.</p></Card><Card className="mt-[14px]"><h4 className="font-extrabold text-[#0E2242]">Score Breakdown by Weight</h4><Bar label="Format & Parseability (30%)" value={22} total={30} /><Bar label="Content Quality (40%)" value={34} total={40} /><Bar label="Resume Structure (30%)" value={27} total={30} /></Card></Crop></>;
  if (active === 1) return <><h3 className="mb-[18px] text-[21px] font-extrabold text-[#0E2242]">Can an ATS actually read your resume?</h3><Crop><Card><h4 className="text-[17px] font-extrabold text-[#0E2242]">Format &amp; Parsing Issues</h4><div className="mt-2"><Row label="No tables, columns, images, or text boxes" status="Pass" /><Row label="DOCX format (ATS-preferred over PDF)" status="Pass" /><Row label={'Section heading "Core Competencies" not standard'} status="Warning" /><Row label="Standard section labels for Experience, Education" status="Pass" /><Row label="Quantified achievements with metrics" status="Pass" /><Row label="Complete contact information (name, email, phone, location)" status="Pass" /></div></Card></Crop></>;
  if (active === 2) return <><h3 className="mb-[18px] text-[21px] font-extrabold text-[#0E2242]">Is your content strong enough?</h3><Crop><Card><div className="flex justify-between gap-3 text-sm font-bold text-[#1E2A3A]"><span>Content Quality (40% of your score)</span><span>34/40</span></div><div className="mt-[7px] h-[9px] overflow-hidden rounded-full bg-[#E7EEF7]"><i className="block h-full w-[85%] rounded-full bg-[#16A36A]" /></div></Card><Recommendation title="Add Measurable Achievements" priority="Medium" points="+3 pts">Quantify your work experience with clear, result-driven points.</Recommendation><Recommendation title="Optimize Your Work Experience" priority="Medium" points="+2 pts">Use action verbs and relevant keywords in your experience section.</Recommendation><Recommendation title="Add a Professional Summary" priority="High" points="+5 pts">Include a concise summary highlighting your skills, experience and career goals.</Recommendation></Crop></>;
  if (active === 3) return <><h3 className="mb-[18px] text-[21px] font-extrabold text-[#0E2242]">Every section, scored individually</h3><Crop><Card><h4 className="text-[17px] font-extrabold text-[#0E2242]">Section-by-Section Breakdown</h4><p className="text-[13px] text-[#4A5568]">Detailed analysis of each resume section.</p><div className="mt-1.5"><Row label="Contact Information" status="Pass" score="100/100" /><Row label="Professional Summary" status="Pass" score="90/100" /><Row label="Work Experience" status="Pass" score="88/100" /><Row label="Skills" status="Warn" score="70/100" /><Row label="Education" status="Pass" score="86/100" /><Row label="Certifications" status="Pass" score="100/100" /></div></Card></Crop></>;
  if (active === 4) return <><h3 className="mb-[18px] text-[21px] font-extrabold text-[#0E2242]">The keywords your role expects - present or missing</h3><Crop><Card><h4 className="text-[17px] font-extrabold text-[#0E2242]">Role-Inferred Keyword Presence</h4><p className="text-[13px] text-[#4A5568]">Key skills and terms inferred from your resume for the detected role.</p><div className="mt-3 rounded-[10px] bg-[#DCE9F8] px-4 py-[13px]"><span className="block text-xs font-semibold text-[#3D4B5F]">Detected Role</span><b className="text-[19px] text-[#2557A7]">Project Manager</b></div><Chips title="Present Keywords (6)" good items={["Project Planning", "Stakeholder Management", "Risk Management", "Agile / Scrum", "Budget Management", "Timeline Management"]} /><Chips title="Missing Keywords (5)" items={["Resource Allocation", "Change Management", "Scope Management", "Vendor Management", "KPI Tracking"]} /></Card></Crop></>;
  const remaining = target - 83, progress = Math.round(83 / target * 100);
  return <><h3 className="mb-[18px] text-[21px] font-extrabold text-[#0E2242]">Set a target. Follow the roadmap.</h3><Crop><Card className="grid h-full gap-[22px] min-[901px]:grid-cols-[1.28fr_1fr]"><div><h4 className="mb-3 font-extrabold text-[#0E2242]">Score Overview</h4><div className="grid overflow-hidden rounded-[14px] border border-[#E7EEF7] sm:grid-cols-2"><ScoreCell label="CURRENT ATS SCORE" value={<>83 <small>/100</small></>} sub="Your score today" green /><ScoreCell label="TARGET SCORE" value={<select value={target} onChange={e => setTarget(Number(e.target.value))} className="w-full rounded-[9px] border-[1.5px] border-[#2557A7] bg-[#EEF4FC] px-2.5 py-2 text-[17px] font-extrabold">{[85,88,90,92,95,98,100].map(v => <option key={v}>{v}</option>)}</select>} sub="Your goal for this resume" /><ScoreCell label="POINTS REMAINING" value={`+${remaining} pts`} sub={`to reach your target of ${target}`} /><ScoreCell label="IMPROVEMENT PROGRESS" value={`83 → ${target}`} sub={`${progress}% of the way there`} progress={progress} /></div><div className="mt-[14px] flex items-center gap-3 rounded-xl border border-[#E7EEF7] px-[18px] py-[14px]"><b className="whitespace-nowrap text-[17px] text-[#0E2242]">83 · Now</b><div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E7EEF7]"><i className="block h-full rounded-full bg-[#16A36A]" style={{ width: `${progress}%` }} /></div><b className="whitespace-nowrap text-[17px] text-[#0E2242]">{target} · Target</b></div></div><div className="flex flex-col"><h4 className="font-extrabold text-[#0E2242]">Improvement Roadmap</h4><p className="mt-[5px] text-[13px] text-[#4A5568]">Prioritized actions to improve your ATS score and reach your target. · 1 Recommendation</p><Recommendation title="Add a Professional Summary" priority="High" points="+5 pts" stretch>Include a concise summary highlighting your skills, experience and career goals. A professional summary helps recruiters quickly understand your profile and key strengths.</Recommendation></div></Card></Crop></>;
}
function Chips({ title, items, good = false }: { title: string; items: string[]; good?: boolean }) { return <div className="mt-4"><h4 className="text-[15px] font-extrabold text-[#0E2242]">{title}</h4><div className="mt-2 flex flex-wrap gap-2">{items.map(item => <span className={`rounded-full border px-[13px] py-[5px] text-[13px] font-bold ${good ? "border-[#BFE6D2] bg-[#E3F5EC] text-[#0E7A4E]" : "border-[#F3C6C6] bg-[#FBE7E7] text-[#B03333]"}`} key={item}>{item}</span>)}</div></div>; }
function ScoreCell({ label, value, sub, green = false, progress }: { label: string; value: React.ReactNode; sub: string; green?: boolean; progress?: number }) { return <div className={`min-h-[132px] border-b border-[#E7EEF7] p-4 sm:even:border-l ${green ? "bg-[#E3F5EC]" : "bg-white"}`}><span className="text-[12px] font-bold tracking-[.07em] text-[#4A5568]">{label}</span><b className="mt-2 block text-[23px] text-[#0E2242]">{value}</b>{progress !== undefined && <div className="mt-2 h-[9px] overflow-hidden rounded-full bg-[#E7EEF7]"><i className="block h-full rounded-full bg-[#16A36A]" style={{ width: `${progress}%` }} /></div>}<span className="mt-1 block text-[12px] text-[#4A5568]">{sub}</span></div>; }

export default function BeforeLoginAtsLanding() {
  const [active, setActive] = useState(0), [target, setTarget] = useState(95), [auth, setAuth] = useState(false), [faq, setFaq] = useState<number | null>(null), [menu, setMenu] = useState(false);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    const host = document.querySelector<HTMLElement>("#scan > div > div:nth-child(2)");
    if (!host) return;
    host.className = "mx-auto w-full max-w-[693px] lg:w-[91%]";
    const previewRoot = createRoot(host);
    previewRoot.render(<HeroPreviewDesign />);
    const brandHost = document.querySelector<HTMLElement>('header a[href="#top"]');
    const brandRoot = brandHost ? createRoot(brandHost) : null;
    brandRoot?.render(<BrandLogo tone="brand" iconSize={36} textClassName="text-xl" />);
    const compactSections = Array.from(document.querySelectorAll<HTMLElement>("#scan, #problems, #analysis"));
    compactSections.forEach(section => {
      section.style.paddingTop = "64px";
      section.style.paddingBottom = "64px";
    });
    const workflowHost = document.querySelector<HTMLElement>("#analysis + section");
    const workflowRoot = workflowHost ? createRoot(workflowHost) : null;
    if (workflowHost) {
      workflowHost.className = "bg-white";
      workflowRoot?.render(<WorkflowSection />);
    }
    const faqHost = document.getElementById("faq");
    let comparisonHost = document.getElementById("compare");
    const createdComparisonHost = !comparisonHost && Boolean(faqHost);
    if (!comparisonHost && faqHost) {
      comparisonHost = document.createElement("section");
      comparisonHost.id = "compare";
      faqHost.before(comparisonHost);
    }
    const comparisonRoot = comparisonHost ? createRoot(comparisonHost) : null;
    comparisonRoot?.render(<BeforeAfterSection />);
    let storiesHost = document.getElementById("stories");
    const createdStoriesHost = !storiesHost && Boolean(faqHost);
    if (!storiesHost && faqHost) {
      storiesHost = document.createElement("section");
      storiesHost.id = "stories";
      faqHost.before(storiesHost);
    }
    const storiesRoot = storiesHost ? createRoot(storiesHost) : null;
    storiesRoot?.render(<TestimonialsSection />);
    if (faqHost) faqHost.className = "";
    const faqRoot = faqHost ? createRoot(faqHost) : null;
    faqRoot?.render(<FAQSection />);
    const finalHost = document.querySelector<HTMLElement>("#faq + section");
    if (finalHost) finalHost.className = "";
    const finalRoot = finalHost ? createRoot(finalHost) : null;
    finalRoot?.render(<FinalCTASection onScan={() => setAuth(true)} />);
    const footerHost = document.querySelector<HTMLElement>("#top > footer");
    if (footerHost) footerHost.className = "";
    const footerRoot = footerHost ? createRoot(footerHost) : null;
    footerRoot?.render(<LandingFooter />);
    const justifyParagraphs = () => document.querySelectorAll<HTMLElement>("#top p").forEach(paragraph => {
      paragraph.style.textAlign = "justify";
    });
    justifyParagraphs();
    const layoutFrame = requestAnimationFrame(() => {
      justifyParagraphs();
    });
    return () => {
      previewRoot.unmount();
      brandRoot?.unmount();
      workflowRoot?.unmount();
      comparisonRoot?.unmount();
      storiesRoot?.unmount();
      faqRoot?.unmount();
      finalRoot?.unmount();
      footerRoot?.unmount();
      cancelAnimationFrame(layoutFrame);
      compactSections.forEach(section => {
        section.style.paddingTop = "";
        section.style.paddingBottom = "";
      });
      if (createdComparisonHost) comparisonHost?.remove();
      if (createdStoriesHost) storiesHost?.remove();
    };
  }, []);
  const moveTab = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => { let next = index; if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % tabs.length; else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index + tabs.length - 1) % tabs.length; else if (event.key === "Home") next = 0; else if (event.key === "End") next = tabs.length - 1; else return; event.preventDefault(); setActive(next); tabRefs.current[next]?.focus(); };
  return <div id="top" className="min-h-screen overflow-x-hidden bg-white font-sans text-[#3D4B5F]"><header className="sticky top-0 z-50 border-b border-[#E7EEF7] bg-white"><nav className="mx-auto flex h-[72px] max-w-[1320px] items-center gap-4 px-6"><a href="#top" className="flex items-center gap-2 text-xl font-extrabold text-[#2557A7]"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#2557A7] text-white"><Check size={21} /></span>CareerBOT</a><div className="ml-auto hidden gap-5 xl:flex">{["Resume Tools","Mock Interview","Mock Test","Coding Practice","Cover Letter","Jobs"].map(item => <button key={item} className="flex items-center gap-1 text-sm font-semibold text-[#1E2A3A]">{item}<ChevronDown size={14} /></button>)}</div><button onClick={() => setAuth(true)} className="ml-auto rounded-[10px] bg-[#2557A7] px-5 py-2.5 text-sm font-bold text-white xl:ml-0">Sign In</button><button onClick={() => setMenu(!menu)} className="grid h-10 w-10 place-items-center rounded-lg border border-[#DCE6F2] xl:hidden"><Menu size={21} /></button></nav>{menu && <div className="border-t border-[#E7EEF7] px-6 py-4 xl:hidden">{tabs.map(t => <p className="py-2 font-semibold" key={t}>{t}</p>)}</div>}</header>
  <main><section id="scan" className="py-[72px] pb-[84px]"><div className="mx-auto grid max-w-[1300px] items-center gap-11 px-6 lg:grid-cols-[.74fr_1.26fr]"><div><h1 className="text-[clamp(2.15rem,4.6vw,3.35rem)] font-extrabold leading-[1.18] tracking-[-.02em] text-[#0E2242]">How <span className="text-[#2557A7]">ATS-Friendly</span> Is Your Resume?</h1><p className="mt-5 max-w-[480px] text-[18px] leading-[1.65]">Check your resume for ATS compatibility, identify formatting issues and content gaps, and get actionable suggestions to improve your resume.</p><a href="#analysis" className="mt-[30px] inline-flex min-h-[52px] items-center rounded-[10px] bg-[#2557A7] px-7 py-3.5 font-bold text-white">Scan Your Resume</a><p className="mt-4 max-w-[480px] text-sm leading-[1.55] text-[#5F5F5F]">Your resume stays in your account until you delete it. Your resume is never used to train AI.</p><div className="mt-5 flex flex-wrap gap-x-[22px] gap-y-2 text-sm font-semibold text-[#5F5F5F]"><span>✓ PDF &amp; DOCX supported</span><span>✓ Score, breakdown &amp; roadmap</span><span>✓ No resume rewrite needed to start</span></div></div><div className="rounded-[18px] border border-[#DCE6F2] bg-[#EEF4FC] p-5 shadow-[0_18px_44px_-18px_rgba(18,46,92,.22)]"><div className="flex justify-between"><b className="text-[#2557A7]">CareerBOT · ATS Scan</b><span>◉</span></div><h3 className="mt-5 text-xl font-extrabold text-[#0E2242]">ATS Scan Results</h3><p className="text-sm">Here&apos;s your resume analysis and ATS compatibility score.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><Card><div className="flex gap-3"><Ring /><div><b className="text-[#0E2242]">Your Overall ATS Score</b><span className="mt-2 block"><Status>Good</Status></span></div></div></Card><Card><b className="text-[#0E2242]">Score Breakdown by Weight</b><Bar label="Format & Parseability" value={22} total={30} /><Bar label="Content Quality" value={34} total={40} /><Bar label="Resume Structure" value={27} total={30} /></Card></div></div></div></section>
  <section id="problems" className="py-[88px]"><div className="mx-auto max-w-[1180px] px-6"><Title heading="Know What's Holding Your Resume Back" text="Even small resume issues can affect your ATS compatibility. CareerBot helps identify the areas that need improvement." /><div className="grid gap-[22px] md:grid-cols-3">{[[Pencil,"Content Quality","Identify weak content, missing achievements and areas that need improvement - from vague bullet points to experience that isn't quantified."],[LayoutGrid,"Resume Structure","Check important resume sections and their organization - every section is scored individually so you can see exactly where structure lets you down."],[FileText,"ATS Formatting","Identify formatting issues that may affect resume readability - tables, columns, graphics and file format problems that stop systems parsing your resume."]].map(([Icon,title,text]) => { const I = Icon as unknown as React.ComponentType<{ size?: number }>; return <Card key={title as string}><span className="grid h-[52px] w-[52px] place-items-center rounded-[13px] bg-[#EEF4FC] text-[#2557A7]"><I size={26} /></span><h3 className="mt-[18px] text-[18px] font-extrabold text-[#2557A7]">{title as string}</h3><p className="mt-2 text-sm leading-6">{text as string}</p></Card>; })}</div></div></section>
  <section id="analysis" className="py-[88px]"><div className="mx-auto max-w-[1180px] px-6"><Title heading="Everything You Need to Know About Your Resume" text="Explore how CareerBot analyzes your resume, identifies issues and helps you make meaningful improvements." /><div className="grid gap-7 lg:grid-cols-[330px_1fr]"><div role="tablist" className="grid content-start gap-[10px]">{tabs.map((tab,index) => { const Icon = [Gauge,Eye,Pencil,LayoutGrid,Search,Target][index]; return <button type="button" role="tab" aria-selected={active===index} ref={el => { tabRefs.current[index]=el; }} onClick={() => setActive(index)} onKeyDown={e => moveTab(e,index)} key={tab} className={`flex min-h-[56px] items-center gap-[13px] rounded-[13px] border-[1.5px] px-[18px] py-4 text-left text-base font-bold ${active===index ? "border-[#2557A7] bg-[#2557A7] text-white" : "border-[#E7EEF7] bg-white text-[#1E2A3A]"}`}><span className={`grid h-[38px] w-[38px] place-items-center rounded-[10px] ${active===index ? "bg-white/20" : "bg-[#EEF4FC] text-[#2557A7]"}`}><Icon size={22} /></span>{tab}</button>; })}</div><div role="tabpanel" className="min-h-[544px] rounded-[18px] border border-[#E7EEF7] bg-white p-5 shadow-[0_8px_24px_-12px_rgba(18,46,92,.18)] sm:p-[30px]"><AnalysisPanel active={active} target={target} setTarget={setTarget} /></div></div></div></section>
  <section className="py-[88px]"><div className="mx-auto max-w-[1180px] px-6"><Title heading="How it works" text="A simple path from your resume to clear, actionable next steps." /><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{[[Upload,"Upload your resume"],[Search,"We analyze the details"],[Target,"Review your score"],[Sparkles,"Make focused improvements"]].map(([Icon,text]) => { const I=Icon as typeof Upload; return <Card key={text as string}><I className="text-[#2557A7]" /><h3 className="mt-4 font-extrabold text-[#0E2242]">{text as string}</h3></Card>; })}</div></div></section>
  <section id="faq" className="py-[88px]"><div className="mx-auto max-w-[850px] px-6"><Title heading="Frequently asked questions" text="Everything you need to know before you scan." />{[["How does CareerBOT check my resume?","CareerBOT reviews structure, content, keywords and formatting signals to organize practical next steps."],["What file types can I scan?","You can scan PDF or DOCX resumes up to 5 MB after you sign in."],["Is my resume data private?","Your resume is used only to provide your scan and improvement suggestions."]].map(([question, answer], index) => <div className="border-b border-[#E7EEF7]" key={question}><button type="button" onClick={() => setFaq(faq === index ? null : index)} className="flex w-full justify-between py-5 text-left font-bold text-[#1E2A3A]"><span>{question}</span><span>+</span></button>{faq === index && <p className="pb-5">{answer}</p>}</div>)}</div></section>
  <section className="py-[104px] text-center"><h2 className="text-4xl font-extrabold text-[#0E2242]">Ready to see how your resume performs?</h2><button onClick={() => setAuth(true)} className="mt-7 rounded-[10px] bg-[#2557A7] px-8 py-4 font-bold text-white">Scan Your Resume <ArrowRight className="inline" size={18} /></button></section></main>
  <footer className="bg-[#2557A7] px-6 py-14 text-center text-white"><b className="text-xl">CareerBOT</b><p className="mt-3">Resume-ready, job-ready career workflows for job seekers worldwide.</p></footer><SignUpModal open={auth} onClose={() => setAuth(false)} initialFormType="signin" redirectTo="/atslogin" /></div>;
}
function Title({ heading, text }: { heading: string; text: string }) { return <div className="mx-auto mb-12 max-w-[680px] text-center"><h2 className="text-[clamp(1.75rem,3.4vw,2.5rem)] font-extrabold leading-[1.2] tracking-[-.02em] text-[#0E2242]">{heading}</h2><p className="mt-[14px] text-[17px] leading-[1.65]">{text}</p></div>; }
