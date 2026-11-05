import type { ReactNode } from 'react';
import Image from 'next/image';
import { Bot, Check, CheckCircle2, Clock, Lightbulb, MapPin, Search, Send, Sparkles } from 'lucide-react';

// Product mockups for the home page. They are drawn with markup (no photos or people) so they stay sharp at every size and
// match the app's colors. Purely decorative: each one is hidden from assistive tech, the section copy carries the meaning.

const BRAND = '#2557a7';

function Window({ title, right, children, className = '' }: { title: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`overflow-hidden rounded-xl border border-[#e3e8f1] bg-white shadow-[0_18px_50px_rgba(37,87,167,0.14)] ${className}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-[#eef1f7] bg-[#f8fafd] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex shrink-0 gap-1">
            <span className="h-2 w-2 rounded-full bg-[#ff8d85]" />
            <span className="h-2 w-2 rounded-full bg-[#ffd166]" />
            <span className="h-2 w-2 rounded-full bg-[#5fd38d]" />
          </span>
          <span className="ml-1 truncate text-[11px] font-semibold text-gray-700">{title}</span>
        </div>
        <div className="shrink-0 whitespace-nowrap">{right}</div>
      </div>
      {children}
    </div>
  );
}

function Pill({ children, tone = 'blue' }: { children: ReactNode; tone?: 'blue' | 'green' | 'amber' | 'gray' }) {
  const tones = {
    blue: 'bg-[#eaf1fb] text-[#2557a7]',
    green: 'bg-[#e6f6ee] text-[#17794a]',
    amber: 'bg-[#fff3df] text-[#a05f06]',
    gray: 'bg-[#f1f3f7] text-gray-600',
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${tones[tone]}`}>{children}</span>;
}

function ScoreRing({ value, size = 84, stroke = 8, label }: { value: number; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e7edf7" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#1faa6b"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - value / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-bold text-gray-900" style={{ fontSize: size * 0.28 }}>
          {value}%
        </span>
        {label && <span className="mt-0.5 text-[9px] font-semibold text-[#17794a]">{label}</span>}
      </div>
    </div>
  );
}

function Bar({ label, value, color = BRAND }: { label: string; value: number; color?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-[66px] shrink-0 text-[10px] font-medium text-gray-600">{label}</span>
      <span className="h-1.5 flex-1 rounded-full bg-[#e9eef7]">
        <span className="block h-full rounded-full" style={{ width: `${value}%`, backgroundColor: color }} />
      </span>
      <span className="w-7 shrink-0 text-right text-[10px] font-semibold text-gray-700">{value}%</span>
    </div>
  );
}

/* ---------------------------------------------------------------- ATS scan */

export function AtsScanMock() {
  return (
    <Window title="ATS Scan · Software_Engineer_Resume.pdf" right={<Pill tone="green">Scan complete</Pill>}>
      <div className="grid gap-5 p-5 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="flex items-center gap-4 sm:flex-col sm:gap-2">
          <ScoreRing value={86} size={104} stroke={10} label="Good match" />
          <p className="text-[11px] font-medium text-gray-500 sm:text-center">Overall ATS score</p>
        </div>
        <div className="space-y-2.5">
          <Bar label="Keywords" value={92} color="#1faa6b" />
          <Bar label="Formatting" value={78} color="#f0a21a" />
          <Bar label="Impact" value={89} />
          <Bar label="Readability" value={94} color="#1faa6b" />
        </div>
      </div>
      <div className="grid gap-3 border-t border-[#eef1f7] p-5 sm:grid-cols-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Missing keywords</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill tone="amber">Docker</Pill>
            <Pill tone="amber">CI/CD</Pill>
            <Pill tone="amber">Kubernetes</Pill>
            <Pill tone="gray">+3 more</Pill>
          </div>
        </div>
        <div className="rounded-lg border border-[#dbe7f8] bg-[#f3f8ff] p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#173f7a]">
            <Sparkles size={12} aria-hidden="true" /> Suggested rewrite
          </p>
          <p className="mt-1 text-[11px] leading-4 text-[#35527f]">Add measurable outcomes, e.g. &ldquo;cut deployment time by 40%&rdquo;.</p>
        </div>
      </div>
    </Window>
  );
}

/* ---------------------------------------------------------- Mock interview */

export function InterviewMock() {
  return (
    <Window
      title="Technical Round · Question 3 of 10"
      right={
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-gray-600">
          <Clock size={11} aria-hidden="true" /> 12:40
        </span>
      }
    >
      <div className="space-y-3.5 p-5">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2557a7] text-white">
            <Bot size={15} aria-hidden="true" />
          </span>
          <div className="rounded-xl rounded-tl-sm bg-[#eef3fb] px-3.5 py-2.5 text-[12px] font-medium leading-[18px] text-gray-800">
            What is the difference between a process and a thread, and when would you choose one over the other?
          </div>
        </div>
        <div className="ml-9 rounded-xl rounded-tr-sm border border-[#dfe6f2] bg-white px-3.5 py-2.5 text-[12px] leading-[18px] text-gray-700">
          A process has its own memory space, while threads share memory inside a process. I would use threads for
          lightweight concurrent work and processes when isolation matters&hellip;
        </div>
        <div className="ml-9 rounded-lg border border-[#d4eadf] bg-[#f1faf5] p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#17794a]">
            <CheckCircle2 size={13} aria-hidden="true" /> AI feedback
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            {[
              ['Clarity', '8/10'],
              ['Depth', '7/10'],
              ['Structure', '9/10'],
            ].map(([k, v]) => (
              <div key={k} className="rounded-md bg-white py-1.5 ring-1 ring-[#d9ece2]">
                <p className="text-[12px] font-bold text-gray-900">{v}</p>
                <p className="text-[9px] font-medium text-gray-500">{k}</p>
              </div>
            ))}
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-4 text-gray-600">
            <Lightbulb size={12} className="mt-px shrink-0 text-[#f0a21a]" aria-hidden="true" />
            Mention a real example, such as a deadlock you debugged, to strengthen the answer.
          </p>
        </div>
      </div>
    </Window>
  );
}

/* --------------------------------------------------------------- Mock test */

export function MockTestMock() {
  return (
    <Window
      title="Aptitude Test · Question 4 of 20"
      right={
        <span className="inline-flex items-center gap-1 rounded-full bg-[#fff3df] px-2 py-0.5 text-[10px] font-semibold text-[#a05f06]">
          <Clock size={11} aria-hidden="true" /> 12:45 left
        </span>
      }
    >
      <div className="p-5">
        <div className="h-1.5 rounded-full bg-[#e9eef7]">
          <div className="h-full w-1/5 rounded-full bg-[#2557a7]" />
        </div>
        <p className="mt-4 text-[13px] font-semibold leading-5 text-gray-900">
          A train covers 240 km in 3 hours. At the same speed, how long will it take to cover 400 km?
        </p>
        <p className="mt-1 text-[10.5px] font-medium text-gray-500">Select the correct option</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {['4 hours', '5 hours', '5.5 hours', '6 hours'].map((o, i) => {
            const selected = i === 1;
            return (
              <div
                key={o}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-[12px] font-medium ${
                  selected ? 'border-[#2557a7] bg-[#eef4fc] text-[#173f7a]' : 'border-[#e3e8f1] text-gray-700'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    selected ? 'bg-[#2557a7] text-white' : 'bg-[#f1f3f7] text-gray-600'
                  }`}
                >
                  {String.fromCharCode(65 + i)}
                </span>
                {o}
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-[#eef1f7] pt-3">
          <div className="flex gap-1.5">
            {['Arithmetic', 'Aptitude', 'Reasoning'].map((c) => (
              <Pill key={c} tone={c === 'Aptitude' ? 'blue' : 'gray'}>
                {c}
              </Pill>
            ))}
          </div>
          <span className="rounded bg-[#2557a7] px-3 py-1.5 text-[11px] font-semibold text-white">Next</span>
        </div>
      </div>
    </Window>
  );
}

/* ------------------------------------------------------------ Coding practice */

const tokenColors = { kw: '#c2410c', fn: '#2557a7', str: '#17794a', num: '#7c3aed', txt: '#374151', cm: '#9ca3af' } as const;
type Tok = [keyof typeof tokenColors, string];

const codeLines: Tok[][] = [
  [['kw', 'def '], ['fn', 'two_sum'], ['txt', '(nums, target):']],
  [['txt', '    seen = {}']],
  [['kw', '    for '], ['txt', 'i, n '], ['kw', 'in '], ['fn', 'enumerate'], ['txt', '(nums):']],
  [['kw', '        if '], ['txt', 'target - n '], ['kw', 'in '], ['txt', 'seen:']],
  [['kw', '            return '], ['txt', '[seen[target - n], i]']],
  [['txt', '        seen[n] = i']],
  [['cm', '    # O(n) time, O(n) space']],
];

export function CodeMock() {
  return (
    <Window title="two_sum.py" right={<Pill tone="blue">Python</Pill>}>
      <div className="grid sm:grid-cols-[1.35fr_1fr]">
        <div className="bg-[#fbfcfe] p-4 font-mono text-[11.5px] leading-[20px]">
          {codeLines.map((line, i) => (
            <div key={i} className="flex whitespace-pre">
              <span className="mr-3 w-3 select-none text-right text-gray-300">{i + 1}</span>
              <span>
                {line.map(([t, s], j) => (
                  <span key={j} style={{ color: tokenColors[t] }}>
                    {s}
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>
        <div className="border-t border-[#eef1f7] p-4 sm:border-l sm:border-t-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Test cases</p>
          <ul className="mt-2.5 space-y-1.5">
            {['[2,7,11,15], 9', '[3,2,4], 6', '[3,3], 6'].map((t) => (
              <li key={t} className="flex items-center justify-between rounded-md bg-[#f1faf5] px-2.5 py-1.5 text-[10.5px] font-medium text-gray-700">
                <span className="font-mono">{t}</span>
                <Check size={13} className="text-[#17794a]" aria-hidden="true" />
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between">
            <Pill tone="green">3 / 3 passed</Pill>
            <span className="rounded bg-[#2557a7] px-3 py-1.5 text-[11px] font-semibold text-white">Submit</span>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-4 border-t border-[#eef1f7] bg-[#f8fafd] px-4 py-2.5">
        {[
          ['python', 'Python'],
          ['java', 'Java'],
          ['c', 'C'],
          ['cpp', 'C++'],
        ].map(([f, n]) => (
          <span key={f} className="flex items-center gap-1.5 text-[10.5px] font-semibold text-gray-600">
            <Image src={`/assets/header/${f}.svg`} alt="" width={14} height={14} className="h-3.5 w-3.5 object-contain" />
            {n}
          </span>
        ))}
      </div>
    </Window>
  );
}

/* ------------------------------------------------------------- Cover letter */

export function CoverLetterMock() {
  return (
    <Window title="AI Cover Letter Writer" right={<Pill tone="green">Draft ready</Pill>}>
      <div className="grid sm:grid-cols-[1.5fr_1fr]">
        <div className="p-5">
          <p className="text-[11px] font-bold text-gray-900">Dear Hiring Manager,</p>
          <p className="mt-2 text-[11px] leading-[17px] text-gray-600">
            I am excited to apply for the Product Designer role at Northwind Labs. With four years of experience turning
            research into clear, accessible interfaces, I can help your team ship products people enjoy using.
          </p>
          <p className="mt-2 text-[11px] leading-[17px] text-gray-600">
            In my current role I led a redesign that lifted onboarding completion by 28%, and I would welcome the chance to
            bring the same focus on measurable outcomes to your team.
          </p>
          <div className="mt-3 space-y-1.5">
            <span className="block h-1.5 w-[92%] rounded-full bg-[#eef1f7]" />
            <span className="block h-1.5 w-[78%] rounded-full bg-[#eef1f7]" />
          </div>
          <p className="mt-3 text-[11px] font-semibold text-gray-800">Sincerely, Alex Morgan</p>
        </div>
        <div className="space-y-4 border-t border-[#eef1f7] bg-[#f8fafd] p-5 sm:border-l sm:border-t-0">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Tone</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Pill tone="blue">Professional</Pill>
              <Pill tone="gray">Confident</Pill>
              <Pill tone="gray">Friendly</Pill>
            </div>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Matched to the job</p>
            <ul className="mt-2 space-y-1.5 text-[10.5px] font-medium text-gray-700">
              {['Role & company', 'Key skills', 'Your resume highlights'].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <CheckCircle2 size={12} className="text-[#17794a]" aria-hidden="true" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded bg-[#2557a7] px-3 py-1.5 text-[11px] font-semibold text-white">
            <Sparkles size={12} aria-hidden="true" /> Regenerate
          </span>
        </div>
      </div>
    </Window>
  );
}

/* --------------------------------------------------------------------- Jobs */

const jobs = [
  { initial: 'N', color: '#2557a7', title: 'Frontend Developer', company: 'Northwind Labs', place: 'Remote', match: 92, tag: 'Full-time' },
  { initial: 'A', color: '#0f9f8f', title: 'Data Analyst', company: 'Acme Analytics', place: 'Bengaluru', match: 86, tag: 'Hybrid' },
  { initial: 'B', color: '#7c3aed', title: 'Product Designer', company: 'Brightpath', place: 'London', match: 81, tag: 'Full-time' },
];

export function JobsMock() {
  return (
    <Window title="Job Search" right={<Pill tone="blue">128 new today</Pill>}>
      <div className="p-5">
        <div className="flex items-center gap-2 rounded-lg border border-[#e3e8f1] bg-white px-3 py-2 text-[11px] text-gray-500">
          <Search size={13} aria-hidden="true" /> Frontend developer
          <span className="ml-auto flex items-center gap-1 text-gray-400">
            <MapPin size={12} aria-hidden="true" /> Anywhere
          </span>
        </div>
        <ul className="mt-3 space-y-2.5">
          {jobs.map((j) => (
            <li key={j.title} className="flex items-center gap-3 rounded-lg border border-[#e3e8f1] p-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[13px] font-bold text-white" style={{ backgroundColor: j.color }}>
                {j.initial}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-semibold text-gray-900">{j.title}</p>
                <p className="truncate text-[10.5px] font-medium text-gray-500">
                  {j.company} · {j.place} · {j.tag}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[12px] font-bold text-[#17794a]">{j.match}%</p>
                <p className="text-[9px] font-medium text-gray-500">match</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center justify-between rounded-lg bg-[#f3f8ff] px-3 py-2.5">
          <p className="text-[11px] font-medium text-[#35527f]">Matched from your resume skills</p>
          <span className="inline-flex items-center gap-1 rounded bg-[#2557a7] px-2.5 py-1 text-[10.5px] font-semibold text-white">
            Apply <Send size={11} aria-hidden="true" />
          </span>
        </div>
      </div>
    </Window>
  );
}

/* ------------------------------------------------------------- Hero cards */

// The four small cards in the hero collage.
export function HeroScoreCard() {
  return (
    <Window title="Resume Score" right={<Pill tone="green">Good</Pill>}>
      <div className="flex items-center gap-4 p-4">
        <ScoreRing value={86} size={78} stroke={8} />
        <div className="flex-1 space-y-2">
          <Bar label="Keywords" value={92} color="#1faa6b" />
          <Bar label="Format" value={78} color="#f0a21a" />
          <Bar label="Impact" value={89} />
        </div>
      </div>
    </Window>
  );
}

export function HeroInterviewCard() {
  return (
    <Window title="Mock Interview · HR Round" right={<Pill tone="blue">Live</Pill>}>
      <div className="space-y-2.5 p-4">
        <div className="flex items-start gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2557a7] text-white">
            <Bot size={13} aria-hidden="true" />
          </span>
          <p className="rounded-xl rounded-tl-sm bg-[#eef3fb] px-3 py-2 text-[11px] font-medium leading-4 text-gray-800">
            Tell me about a time you handled a tight deadline.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 pl-8">
          <Pill tone="green">Clear answer</Pill>
          <Pill tone="amber">Add a metric</Pill>
        </div>
      </div>
    </Window>
  );
}

export function HeroCodeCard() {
  return (
    <Window title="two_sum.py" right={<Pill tone="green">5 / 5 passed</Pill>}>
      <div className="bg-[#fbfcfe] p-4 font-mono text-[10.5px] leading-[18px]">
        {codeLines.slice(0, 5).map((line, i) => (
          <div key={i} className="whitespace-pre">
            {line.map(([t, s], j) => (
              <span key={j} style={{ color: tokenColors[t] }}>
                {s}
              </span>
            ))}
          </div>
        ))}
      </div>
    </Window>
  );
}

export function HeroJobCard() {
  return (
    <Window title="Job Match" right={<Pill tone="green">92% match</Pill>}>
      <div className="p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2557a7] text-[13px] font-bold text-white">N</span>
          <div>
            <p className="text-[12px] font-semibold text-gray-900">Frontend Developer</p>
            <p className="text-[10.5px] font-medium text-gray-500">Northwind Labs · Remote</p>
          </div>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-[#e9eef7]">
          <div className="h-full w-[92%] rounded-full bg-[#1faa6b]" />
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <Pill tone="blue">React</Pill>
          <Pill tone="blue">TypeScript</Pill>
          <Pill tone="gray">+4 skills</Pill>
        </div>
      </div>
    </Window>
  );
}
