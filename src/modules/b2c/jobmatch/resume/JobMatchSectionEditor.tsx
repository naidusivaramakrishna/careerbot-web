"use client";

import React, { useId, useState, useEffect } from "react";
import { X, Plus, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import { getEducationScore, withEducationScoreValue } from "@/modules/candidate-features/resume-core/doors/resumeMappers";

interface Props {
  sectionKey: string;
  sectionLabel: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  initialData: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onSave: (key: string, data: any) => void;
  onClose: () => void;
  /**
   * The section was deleted from the resume and is being added back with its
   * old text. Save must work without an edit: the text is unchanged here, but
   * the stored resume no longer has it.
   */
  restoring?: boolean;
}

/* ── Section tips for ATS Suggestions panel ── */
const SECTION_TIPS: Record<string, string[]> = {
  contact: [
    "Use a professional email address — avoid nicknames or numbers.",
    "Include your LinkedIn URL to boost recruiter trust.",
    "Keep location as City, State — avoid a full home address.",
  ],
  summary: [
    "Keep your summary to 3–5 sentences.",
    "Start with your job title and years of experience.",
    "Include 2–3 key skills relevant to the target role.",
  ],
  skills: [
    "List 8–15 relevant technical skills.",
    "Match keywords directly from the job description.",
    "Avoid listing generic soft skills in this section.",
  ],
  softSkills: [
    "Focus on skills relevant to leadership and collaboration.",
    "Avoid overused buzzwords like 'hardworking' or 'team player'.",
    "Pick soft skills that are reflected in your experience bullets.",
  ],
  experience: [
    "Start each bullet with a strong action verb (Led, Built, Improved).",
    "Quantify achievements wherever possible (e.g. 40% faster).",
    "Keep descriptions concise — 2–4 bullets per role.",
  ],
  internships: [
    "Treat internship bullets the same as full-time experience.",
    "Highlight what you delivered, not just what you learned.",
    "Include company name and duration clearly.",
  ],
  education: [
    "Include GPA if it is above 3.0 / 8.0 CGPA.",
    "List most recent education first.",
    "Include relevant coursework if you are a fresher.",
  ],
  projects: [
    "Include a GitHub or live demo link where possible.",
    "Mention the technologies used in each project.",
    "Describe the problem solved, not just what was built.",
  ],
  certifications: [
    "Include the issuing authority and exact year.",
    "Prioritize certifications relevant to the job role.",
    "Use the exact certification name as issued.",
  ],
  achievements: [
    "Focus on quantifiable or competitive achievements.",
    "Include rank, recognition level, or award scope.",
    "Keep each achievement to 1–2 sentences.",
  ],
  languages: [
    "Be honest about proficiency levels.",
    "Native / Fluent languages are most valued by employers.",
  ],
  hobbies: [
    "Keep hobbies relevant or unique — avoid generic ones.",
    "Only include if you have space on your resume.",
  ],
};

/* ── shared field ── */
const Field = ({
  label, value, onChange, multiline = false, placeholder = "", required = false,
}: {
  label: string; value: string; onChange: (v: string) => void;
  multiline?: boolean; placeholder?: string; required?: boolean;
}) => (
  <div>
    <label className="block text-[13px] font-semibold text-[#111827] mb-1.5">
      {label}{required && <span className="text-[#DC2626] ml-0.5">*</span>}
    </label>
    {multiline ? (
      <textarea
        value={value}
        onChange={e => onChange(e.target.value)}
        rows={4}
        placeholder={placeholder}
        className="w-full px-3 py-2.5 text-[13.5px] border border-[#CBD5E1] rounded-lg resize-y min-h-[130px] focus:outline-none focus:ring-2 focus:ring-[#C7D8F2] focus:border-[#2557A7] transition-colors bg-white"
      />
    ) : (
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2.5 text-[13.5px] border border-[#CBD5E1] rounded-lg min-h-[42px] focus:outline-none focus:ring-2 focus:ring-[#C7D8F2] focus:border-[#2557A7] transition-colors bg-white"
      />
    )}
  </div>
);

/* ── Contact editor ── */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ContactEditor = ({ value, onChange }: { value: any; onChange: (v: any) => void }) => {
  let portfolioStr = "";
  if (typeof value.portfolio === "string") {
    portfolioStr = value.portfolio;
  } else if (typeof value.portfolio === "object" && value.portfolio) {
    portfolioStr = value.portfolio.url || value.portfolio.link || value.portfolio.website || "";
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Field label="Full Name" required value={value.name || ""} onChange={v => onChange({ ...value, name: v })} placeholder="e.g. John Smith" />
        <Field label="Email" required value={value.email || ""} onChange={v => onChange({ ...value, email: v })} placeholder="john@example.com" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Phone Number" required value={value.phone || ""} onChange={v => onChange({ ...value, phone: v })} placeholder="+91 9876543210" />
        <Field label="Location" required value={value.location || ""} onChange={v => onChange({ ...value, location: v })} placeholder="City, Country" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="LinkedIn URL" value={value.linkedin || ""} onChange={v => onChange({ ...value, linkedin: v })} placeholder="linkedin.com/in/username" />
        <Field label="GitHub URL" value={value.github || ""} onChange={v => onChange({ ...value, github: v })} placeholder="github.com/username" />
      </div>
      <Field label="Portfolio URL" value={portfolioStr} onChange={v => onChange({ ...value, portfolio: v })} placeholder="https://yourportfolio.com" />
    </div>
  );
};

/* ── Summary editor ── */
const SummaryEditor = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
  const summaryId = useId();
  return (
    <div>
      <label htmlFor={summaryId} className="block text-[13px] font-semibold text-[#111827] mb-1.5">Professional Summary</label>
      <textarea
        id={summaryId}
        value={value}
        onChange={e => onChange(e.target.value)}
        rows={8}
        placeholder="Write a compelling professional summary that highlights your key skills and experience..."
        className="w-full px-3 py-2.5 text-[13.5px] text-[#111827] border border-[#CBD5E1] rounded-lg resize-y min-h-[130px] focus:outline-none focus:ring-2 focus:ring-[#C7D8F2] focus:border-[#2557A7] transition-colors bg-white"
      />
      <p className="text-[12px] text-[#64748B] mt-1.5">{value.length} characters</p>
    </div>
  );
};

/* ── Tags editor ── */
const TagsEditor = ({ value, onChange, placeholder }: {
  value: string[]; onChange: (v: string[]) => void; placeholder: string;
}) => {
  const [input, setInput] = useState("");
  const inputId = useId();
  const add = () => {
    const t = input.trim();
    if (t && !value.includes(t)) { onChange([...value, t]); setInput(""); }
  };
  return (
    <div>
      <label htmlFor={inputId} className="block text-[13px] font-semibold text-[#111827] mb-1.5">Skills</label>
      <div className="flex gap-2 mb-3">
        <input
          id={inputId}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder={placeholder}
          className="flex-1 px-3 py-2.5 text-[13.5px] border border-[#CBD5E1] rounded-lg min-h-[42px] focus:outline-none focus:ring-2 focus:ring-[#C7D8F2] focus:border-[#2557A7] bg-white"
        />
        <button type="button" onClick={add} className="min-h-[42px] px-4 py-2.5 bg-[#2557A7] text-white rounded-lg hover:bg-[#1D4A91] transition-colors text-label">
          <Plus className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
      <div className="flex flex-wrap gap-2 min-h-[40px] p-3 bg-[#F8FAFC] rounded-[10px] border border-[#E2E8F0]">
        {value.map((tag) => (
          <span key={tag} className="inline-flex items-center gap-1.5 px-[11px] py-[3px] text-[12px] leading-[1.5] font-bold bg-[#EEF4FF] text-[#2557A7] border border-[#C7D8F2] rounded-full">
            {tag}
            <button type="button" onClick={() => onChange(value.filter(t => t !== tag))} className="hover:text-[#B91C1C] transition-colors text-label">
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
        {value.length === 0 && <p className="text-[13px] text-[#64748B] italic self-center">Type above and press Enter or + to add skills.</p>}
      </div>
    </div>
  );
};

/* ── Experience / Internship item ── */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ExpItem = ({ item, onChange, onRemove }: { item: any; onChange: (v: any) => void; onRemove: () => void }) => {
  const [open, setOpen] = useState(true);
  const descId = useId();
  const desc = Array.isArray(item.description) ? item.description.join("\n") : (item.description || "");
  return (
    <div className="border border-[#E2E8F0] rounded-[9px] overflow-hidden">
      <div className="flex min-h-12 items-center justify-between px-[15px] py-[13px] bg-white hover:bg-[#F8FAFC] cursor-pointer select-none" role="button" tabIndex={0} onClick={() => setOpen(o => !o)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setOpen(o => !o)}>
        <span className="text-[14px] font-bold text-[#111827] truncate">{item.role || item.title || "New Entry"}</span>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={e => { e.stopPropagation(); onRemove(); }} className="text-[#B91C1C] hover:text-[#991B1B] transition-colors text-label">
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
          <span aria-hidden="true" className="grid h-7 w-7 place-items-center">{open ? <ChevronUp className="w-5 h-5 text-[#334155]" /> : <ChevronDown className="w-5 h-5 text-[#334155]" />}</span>
        </div>
      </div>
      {open && (
        <div className="border-t border-[#E2E8F0] bg-[#FCFDFE] px-[15px] py-[14px] space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Role / Title" value={item.role || item.title || ""} onChange={v => onChange({ ...item, role: v, title: v })} placeholder="e.g. Frontend Developer" />
            <Field label="Company" value={item.company || item.organization || ""} onChange={v => onChange({ ...item, company: v })} placeholder="e.g. Google" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start Date" value={item.startDate || item.start_date || ""} onChange={v => onChange({ ...item, startDate: v, start_date: v })} placeholder="e.g. Jan 2022" />
            <Field label="End Date" value={item.endDate || item.end_date || ""} onChange={v => onChange({ ...item, endDate: v, end_date: v })} placeholder="Present" />
          </div>
          <Field label="Location" value={item.location || ""} onChange={v => onChange({ ...item, location: v })} placeholder="City, Country" />
          <div>
            <label htmlFor={descId} className="block text-[13px] font-semibold text-[#111827] mb-1.5">Responsibilities <span className="text-[#64748B] font-normal">(one per line)</span></label>
            <textarea
              id={descId}
              value={desc}
              onChange={e => onChange({ ...item, description: e.target.value.split("\n") })}
              rows={4}
              placeholder={"- Led development of key features\n- Collaborated with cross-functional teams"}
              className="w-full px-3 py-2.5 text-[13.5px] border border-[#CBD5E1] rounded-lg resize-y focus:outline-none focus:ring-2 focus:ring-[#C7D8F2] focus:border-[#2557A7] bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
};

/* ── Education item ── */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const EduItem = ({ item, onChange, onRemove }: { item: any; onChange: (v: any) => void; onRemove: () => void }) => {
  const [open, setOpen] = useState(true);
  return (
    <div className="border border-[#E2E8F0] rounded-[9px] overflow-hidden">
      <div className="flex min-h-12 items-center justify-between px-[15px] py-[13px] bg-white hover:bg-[#F8FAFC] cursor-pointer select-none" role="button" tabIndex={0} onClick={() => setOpen(o => !o)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setOpen(o => !o)}>
        <span className="text-[14px] font-bold text-[#111827] truncate">{item.degree || item.qualification || "New Entry"}</span>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={e => { e.stopPropagation(); onRemove(); }} className="text-[#B91C1C] hover:text-[#991B1B] transition-colors text-label"><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
          <span aria-hidden="true" className="grid h-7 w-7 place-items-center">{open ? <ChevronUp className="w-5 h-5 text-[#334155]" /> : <ChevronDown className="w-5 h-5 text-[#334155]" />}</span>
        </div>
      </div>
      {open && (
        <div className="border-t border-[#E2E8F0] bg-[#FCFDFE] px-[15px] py-[14px] space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Degree" value={item.degree || item.qualification || ""} onChange={v => onChange({ ...item, degree: v })} placeholder="e.g. B.Tech" />
            <Field label="Branch / Field" value={item.branch || item.field || item.specialization || ""} onChange={v => onChange({ ...item, branch: v })} placeholder="e.g. Computer Science" />
          </div>
          <Field label="School / University" value={item.school || item.institution || item.university || item.college || ""} onChange={v => onChange({ ...item, school: v })} placeholder="e.g. IIT Delhi" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start Year" value={item.startDate || item.start_date || item.from || ""} onChange={v => onChange({ ...item, startDate: v })} placeholder="e.g. 2019" />
            <Field label="End Year" value={item.endDate || item.end_date || item.graduation_year || item.year || ""} onChange={v => onChange({ ...item, endDate: v })} placeholder="e.g. 2023" />
          </div>
          <Field label="Grade / CGPA / Percentage" value={getEducationScore(item).value} onChange={v => onChange(withEducationScoreValue(item, v))} placeholder="e.g. 8.5 CGPA" />
        </div>
      )}
    </div>
  );
};

/* ── Project item ── */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ProjItem = ({ item, onChange, onRemove }: { item: any; onChange: (v: any) => void; onRemove: () => void }) => {
  const [open, setOpen] = useState(true);
  const tech = Array.isArray(item.technologies) ? item.technologies.join(", ") : (item.technologies || "");
  return (
    <div className="border border-[#E2E8F0] rounded-[9px] overflow-hidden">
      <div className="flex min-h-12 items-center justify-between px-[15px] py-[13px] bg-white hover:bg-[#F8FAFC] cursor-pointer select-none" role="button" tabIndex={0} onClick={() => setOpen(o => !o)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setOpen(o => !o)}>
        <span className="text-[14px] font-bold text-[#111827] truncate">{item.title || item.name || "New Project"}</span>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={e => { e.stopPropagation(); onRemove(); }} className="text-[#B91C1C] hover:text-[#991B1B] transition-colors text-label"><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
          <span aria-hidden="true" className="grid h-7 w-7 place-items-center">{open ? <ChevronUp className="w-5 h-5 text-[#334155]" /> : <ChevronDown className="w-5 h-5 text-[#334155]" />}</span>
        </div>
      </div>
      {open && (
        <div className="border-t border-[#E2E8F0] bg-[#FCFDFE] px-[15px] py-[14px] space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Project Title" value={item.title || item.name || ""} onChange={v => onChange({ ...item, title: v, name: v })} placeholder="e.g. Portfolio Website" />
            <Field label="Link / URL" value={item.link || item.url || ""} onChange={v => onChange({ ...item, link: v })} placeholder="https://github.com/..." />
          </div>
          <Field label="Description" value={item.description || item.summary || ""} onChange={v => onChange({ ...item, description: v })} multiline placeholder="Brief project description..." />
          <Field label="Technologies (comma separated)" value={tech} onChange={v => onChange({ ...item, technologies: v.split(",").map((t: string) => t.trim()).filter(Boolean) })} placeholder="React, Node.js, MongoDB" />
        </div>
      )}
    </div>
  );
};

/* ── Generic list editor ── */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const updateSimpleListItem = (x: any, i: number, idx: number, fieldKey: string, v: string) => {
  if (i !== idx) return x;
  if (typeof x === "string") return v;
  return { ...x, [fieldKey]: v };
};

const SimpleListEditor = ({ value, onChange, addLabel, fields, defaultItem }: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  value: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onChange: (v: any[]) => void;
  addLabel: string;
  fields: { key: string; label: string; placeholder?: string; multiline?: boolean }[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  defaultItem: any;
}) => (
  <div className="space-y-3">
    {value.map((item, idx) => (
      <div key={idx} className="border border-[#E2E8F0] rounded-[9px] p-4 space-y-3">
        <div className="flex justify-end">
          <button type="button" onClick={() => onChange(value.filter((_, i) => i !== idx))} className="text-[#B91C1C] hover:text-[#991B1B] transition-colors text-label">
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {fields.map(f => (
          <Field key={f.key} label={f.label} value={typeof item === "string" ? item : (item[f.key] || "")}
            onChange={v => onChange(value.map((x, i) => updateSimpleListItem(x, i, idx, f.key, v)))}
            placeholder={f.placeholder} multiline={f.multiline} />
        ))}
      </div>
    ))}
    <button type="button" onClick={() => onChange([...value, defaultItem])}
      className="w-full min-h-[46px] py-3 text-[13.5px] font-bold text-[#2557A7] bg-white border border-[#2557A7] rounded-[9px] hover:bg-[#EEF4FF] transition-colors flex items-center justify-center gap-1.5">
      <Plus className="w-[18px] h-[18px]" aria-hidden="true" /> {addLabel}
    </button>
  </div>
);

/* ── renderBody case helpers (extracted to keep cognitive complexity low) ── */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const renderStringListSection = (localData: any, onChange: (v: any) => void, altKey: string, placeholder: string) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const strings = (Array.isArray(localData) ? localData : []).map((s: any) => (typeof s === "string" ? s : (s?.[altKey] ?? s?.name ?? String(s)))).filter(Boolean);
  return <TagsEditor value={strings} onChange={onChange} placeholder={placeholder} />;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const renderExperienceSection = (localData: any, onChange: (v: any) => void) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const list: any[] = Array.isArray(localData) ? localData : [];
  return (
    <div className="space-y-3">
      {list.map((item, idx) => (
        <ExpItem key={idx} item={item} onChange={v => onChange(list.map((x, i) => i === idx ? v : x))} onRemove={() => onChange(list.filter((_, i) => i !== idx))} />
      ))}
      <button type="button" onClick={() => onChange([...list, { role: "", company: "", startDate: "", endDate: "", description: [] }])}
        className="w-full min-h-[46px] py-3 text-[13.5px] font-bold text-[#2557A7] bg-white border border-[#2557A7] rounded-[9px] hover:bg-[#EEF4FF] transition-colors flex items-center justify-center gap-1.5">
        <Plus className="w-[18px] h-[18px]" aria-hidden="true" /> Add Entry
      </button>
    </div>
  );
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const renderEducationSection = (localData: any, onChange: (v: any) => void) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const list: any[] = Array.isArray(localData) ? localData : [];
  return (
    <div className="space-y-3">
      {list.map((item, idx) => (
        <EduItem key={idx} item={item} onChange={v => onChange(list.map((x, i) => i === idx ? v : x))} onRemove={() => onChange(list.filter((_, i) => i !== idx))} />
      ))}
      <button type="button" onClick={() => onChange([...list, { degree: "", branch: "", school: "", startDate: "", endDate: "", grade: "" }])}
        className="w-full min-h-[46px] py-3 text-[13.5px] font-bold text-[#2557A7] bg-white border border-[#2557A7] rounded-[9px] hover:bg-[#EEF4FF] transition-colors flex items-center justify-center gap-1.5">
        <Plus className="w-[18px] h-[18px]" aria-hidden="true" /> Add Education
      </button>
    </div>
  );
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const renderProjectsSection = (localData: any, onChange: (v: any) => void) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const list: any[] = Array.isArray(localData) ? localData : [];
  return (
    <div className="space-y-3">
      {list.map((item, idx) => (
        <ProjItem key={idx} item={item} onChange={v => onChange(list.map((x, i) => i === idx ? v : x))} onRemove={() => onChange(list.filter((_, i) => i !== idx))} />
      ))}
      <button type="button" onClick={() => onChange([...list, { title: "", description: "", technologies: [], link: "" }])}
        className="w-full min-h-[46px] py-3 text-[13.5px] font-bold text-[#2557A7] bg-white border border-[#2557A7] rounded-[9px] hover:bg-[#EEF4FF] transition-colors flex items-center justify-center gap-1.5">
        <Plus className="w-[18px] h-[18px]" aria-hidden="true" /> Add Project
      </button>
    </div>
  );
};

/* ══ MAIN MODAL ══ */
const JobMatchSectionEditor: React.FC<Props> = ({ sectionKey, sectionLabel, initialData, onSave, onClose, restoring = false }) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [localData, setLocalData] = useState<any>(initialData);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => { setLocalData(initialData); setSavedAt(null); }, [sectionKey, initialData]);

  const tips = SECTION_TIPS[sectionKey] || ["Review this section for accuracy and completeness."];

  const renderBody = () => {
    switch (sectionKey) {
      case "contact":
        return <ContactEditor value={localData ?? {}} onChange={setLocalData} />;
      case "summary":
        return <SummaryEditor value={typeof localData === "string" ? localData : ""} onChange={setLocalData} />;
      case "skills":
        return renderStringListSection(localData, setLocalData, "skill", "Add technical skill (e.g. React)…");
      case "softSkills":
        return renderStringListSection(localData, setLocalData, "skill", "Add soft skill (e.g. Leadership)…");
      case "experience":
      case "internships":
        return renderExperienceSection(localData, setLocalData);
      case "education":
        return renderEducationSection(localData, setLocalData);
      case "projects":
        return renderProjectsSection(localData, setLocalData);
      case "certifications":
        return <SimpleListEditor value={Array.isArray(localData) ? localData : []} onChange={setLocalData} addLabel="Add Certification" defaultItem={{ name: "", issuedBy: "", year: "" }}
          fields={[{ key: "name", label: "Certification Name", placeholder: "e.g. AWS Solutions Architect" }, { key: "issuedBy", label: "Issued By", placeholder: "e.g. Amazon Web Services" }, { key: "year", label: "Year", placeholder: "e.g. 2023" }]} />;
      case "achievements":
        return <SimpleListEditor value={Array.isArray(localData) ? localData : []} onChange={setLocalData} addLabel="Add Achievement" defaultItem={{ title: "", description: "" }}
          fields={[{ key: "title", label: "Title", placeholder: "e.g. 1st place at National Hackathon" }, { key: "description", label: "Description", placeholder: "Brief description…", multiline: true }]} />;
      case "languages":
        return <SimpleListEditor value={Array.isArray(localData) ? localData : []} onChange={setLocalData} addLabel="Add Language" defaultItem={{ language: "", proficiency: "" }}
          fields={[{ key: "language", label: "Language", placeholder: "e.g. English" }, { key: "proficiency", label: "Proficiency", placeholder: "e.g. Native, Fluent, Intermediate" }]} />;
      case "hobbies":
        return renderStringListSection(localData, setLocalData, "hobby", "Add hobby or interest (e.g. Photography)…");
      case "references":
        return <SimpleListEditor value={Array.isArray(localData) ? localData : []} onChange={setLocalData} addLabel="Add Reference" defaultItem={{ name: "", title: "", company: "", email: "", phone: "" }}
          fields={[
            { key: "name", label: "Full Name", placeholder: "e.g. John Smith" },
            { key: "title", label: "Job Title", placeholder: "e.g. Engineering Manager" },
            { key: "company", label: "Company", placeholder: "e.g. Google" },
            { key: "email", label: "Email", placeholder: "john@example.com" },
            { key: "phone", label: "Phone", placeholder: "+91 9876543210" },
          ]} />;
      default:
        return <SimpleListEditor value={Array.isArray(localData) ? localData : []} onChange={setLocalData} addLabel="Add Entry" defaultItem={{ value: "" }}
          fields={[{ key: "value", label: sectionLabel, placeholder: `Enter ${sectionLabel.toLowerCase()}…` }]} />;
    }
  };

  // The editors only change localData on a user edit, so equal content means nothing to save. Saving it
  // anyway reported "saved — ready to download" for a section the user never touched.
  const edited = JSON.stringify(localData ?? null) !== JSON.stringify(initialData ?? null);
  const hasChanges = restoring || edited;

  const handleSave = () => {
    if (!hasChanges) return;
    onSave(sectionKey, localData);
    setSavedAt(new Date().toLocaleTimeString());
  };

  return (
    // Keys typed inside the editor bubble up to this backdrop, so it must react
    // to Escape only: treating Enter/Space as "close" (as a role="button" would)
    // closed the editor, and dropped the edits, on the first space typed.
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(15,23,42,0.35)]"
      role="presentation"
      onClick={onClose}
      onKeyDown={e => { if (e.key === "Escape") onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={sectionLabel}
        className="relative bg-white rounded-[12px] shadow-[0_20px_50px_rgba(0,0,0,0.25)] w-full max-w-2xl max-h-[75%] flex flex-col mx-4"
        onClick={e => e.stopPropagation()}
      >

        {/* Header — centered title like Resume Builder */}
        <div className="relative flex items-center justify-center px-5 py-4 border-b border-[#E2E8F0] shrink-0">
          <h2 className="text-[18px] leading-[1.3] font-bold text-[#111827]">{sectionLabel}</h2>
          <button type="button" onClick={onClose} className="absolute right-4 grid h-7 w-7 place-items-center hover:bg-[#F1F5F9] rounded-lg transition-colors text-label">
            <X className="w-5 h-5 text-[#334155]" aria-hidden="true" />
          </button>
        </div>

        {/* Body — form left + ATS suggestions right */}
        <div className="flex-1 overflow-hidden flex min-h-0">

          {/* Form area */}
          <div className="flex-1 overflow-y-auto p-5 jm-sidebar-scroll" style={{ scrollbarWidth: "thin", scrollbarColor: "#CBD5E1 transparent" }}>
            {renderBody()}
          </div>

          {/* ATS Suggestions panel */}
          <div className="w-[220px] shrink-0 border-l border-[#E2E8F0] bg-[#F8FAFC] p-4 overflow-y-auto jm-sidebar-scroll" style={{ scrollbarWidth: "thin", scrollbarColor: "#CBD5E1 transparent" }}>
            <h3 className="text-[15px] leading-[1.35] font-bold text-[#111827] mb-3">ATS Suggestions</h3>
            <hr className="border-[#E2E8F0] mb-4" />

            <div className="space-y-4">
              {tips.map((tip) => (
                <div key={tip}>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold bg-[#FEF3C7] text-[#92400E] rounded-[5px] uppercase tracking-[0.05em]">
                    ● Manual Fix
                  </span>
                  <p className="text-[13px] leading-[1.5] text-[#64748B] mt-2">{tip}</p>
                </div>
              ))}
            </div>

            <p className="text-[12px] leading-[1.5] text-[#64748B] mt-5 italic border-t border-[#E2E8F0] pt-4">
              * Auto Fix buttons apply changes automatically. Manual Fix items require your own edits.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-t border-[#E2E8F0] shrink-0">
          <div>
            {savedAt ? (
              <span className="text-[13px] font-semibold text-[#15803D]">✓ Saved {savedAt}</span>
            ) : restoring && !edited ? (
              <span className="text-[13px] text-[#64748B]">Your deleted text is back — press Save to add it to the resume</span>
            ) : !hasChanges && (
              <span className="text-[13px] text-[#64748B]">No changes to save</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 px-5 py-[9px] text-[14px] font-bold text-[#111827] bg-white border border-[#CBD5E1] rounded-lg hover:bg-[#F1F5F9] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!hasChanges}
              title={hasChanges ? undefined : "No changes to save"}
              className="min-h-10 px-5 py-[9px] text-[14px] font-bold text-white bg-[#2557A7] hover:bg-[#1D4A91] border border-transparent rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:bg-[#2557A7]"
            >
              Save
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default JobMatchSectionEditor;
