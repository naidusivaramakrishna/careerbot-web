import React, { useState, useRef, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useResume } from "../../../_context/ResumeContext";
import { countryCodes } from "../../../_utils/sectionsConfig";
import SectionTipsPanel from "../SectionTipsPanel";
import { ChevronDown } from "lucide-react";
import logger from "@/modules/foundation/logger/doors/logger";
import { getActiveTemplateDomain, useAccountEmail } from "@/app/(resume)/templates/_utils/activeTemplateDomain";

interface Field {
  field: string;
  key: "fullname" | "email" | "phone" | "countryCode" | "location" | "linkedinUrl" | "githubUrl" | "portfolioUrl" | "dateOfBirth" | "nationality" | "category" | "languages" | "titlePrefix" | "qualifications" | "fathersName" | "maritalStatus" | "gender" | "permanentAddress" | "specialisation" | "medicalRegNo" | "barEnrollmentNo" | "yearOfEnrollment" | "courtsOfPractise" | "rank" | "cocNumber" | "stcwCertificates" | "vesselTypes" | "orcidId" | "googleScholarUrl" | "hIndex" | "notice_period_days" | "work_mode";
  required: boolean;
  type?: string;
  maxLength?: number;
  readOnly?: boolean;
  inputMode?: "numeric";
  options?: Array<{ label: string; value: string }>;
}

interface PersonalInfoProps {
  formData: Record<string, string>;
  errors: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onBlur: (key: string, value: string) => void;
}

export function isValidEmailText(value: unknown): boolean {
  return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export const NOTICE_PERIOD_MAX_DAYS = 365;

export type NoticePeriodCheck = { ok: true; value: string } | { ok: false; message: string };

/**
 * Whether `raw` is an acceptable Notice Period: empty, or a whole number of days from 0 to 365. An
 * accepted value comes back cleaned ("007" -> "7"); a refused one comes back with the message to show,
 * so the field can say why a key press had no effect instead of silently ignoring it.
 */
export function checkNoticePeriodInput(raw: string): NoticePeriodCheck {
  // String(): a value loaded from the API can be a number (30), which has no trim().
  const value = String(raw ?? "").trim();
  if (value === "") return { ok: true, value: "" };
  if (!/^\d+$/.test(value)) {
    return { ok: false, message: `Enter digits only: a whole number of days from 0 to ${NOTICE_PERIOD_MAX_DAYS}.` };
  }
  const normalized = value.replace(/^0+(?=\d)/, "");
  if (normalized.length > 3 || parseInt(normalized, 10) > NOTICE_PERIOD_MAX_DAYS) {
    return { ok: false, message: `Notice period can be at most ${NOTICE_PERIOD_MAX_DAYS} days.` };
  }
  return { ok: true, value: normalized };
}

const enteredEmailKey = (resumeKey: string) => `enhanced-email-entered:${resumeKey}`;

function wasEmailEnteredHere(resumeKey: string): boolean {
  try {
    return window.localStorage.getItem(enteredEmailKey(resumeKey)) === "1";
  } catch {
    return false;
  }
}

function rememberEmailEnteredHere(resumeKey: string): void {
  try {
    window.localStorage.setItem(enteredEmailKey(resumeKey), "1");
  } catch {
    /* storage unavailable: the field simply relocks once the email is valid */
  }
}

const PersonalInfo: React.FC<PersonalInfoProps> = ({ formData, errors, onChange, onBlur }) => {
  const { resumeData, setResumeData, resumeSource } = useResume();
  const searchParams = useSearchParams();
  // The builder's email is the account email and is not editable. An enhanced
  // (uploaded/parsed) resume is different: its email comes from the file, so the
  // user must be able to enter one when the parser found none (otherwise the
  // "email missing" suggestion can never be fixed) and to correct one they
  // typed themselves. It stays editable for: no email, a half-typed/invalid
  // one (e.g. "ab" left behind by autosave), or one entered here earlier.
  // Decided once when the form opens, so the field does not lock itself after
  // the first keystroke.
  const isEnhancedResume = resumeSource === "enhanced" || searchParams?.get("source") === "enhanced";
  const resumeKey = String(resumeData?.resume_id ?? "current");
  const emailEditable = useRef<boolean | null>(null);
  const emailRememberedFor = useRef<string | null>(null);
  if (emailEditable.current === null) {
    // Judge by the form's value AND the loaded resume's: the form is filled in by an
    // effect, so on a first render it can still be empty for a resume that has an email.
    const hasValidEmail = isValidEmailText(formData.email) || isValidEmailText(resumeData?.personalInfo?.email);
    emailEditable.current = isEnhancedResume && (!hasValidEmail || wasEmailEnteredHere(resumeKey));
  }
  // Why the last Notice Period key press was refused (shown under the field until a valid entry or blur).
  const [noticePeriodHint, setNoticePeriodHint] = useState("");
  const [codeDropdownOpen, setCodeDropdownOpen] = useState(false);
  const [isGovernmentTemplate, setIsGovernmentTemplate] = useState(false);
  const [isHealthcareTemplate, setIsHealthcareTemplate] = useState(false);
  const [isLegalTemplate, setIsLegalTemplate] = useState(false);
  const [isResearchScholarTemplate, setIsResearchScholarTemplate] = useState(false);
  const [isMarineTemplate, setIsMarineTemplate] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Domain of the applied career-level template, read under the logged-in
  // account's email like the preview (not the resume's contact email, which
  // differs for uploaded/enhanced resumes).
  const accountEmail = useAccountEmail();
  useEffect(() => {
    try {
      const domainFamily = getActiveTemplateDomain(accountEmail) || '';

      setIsGovernmentTemplate(domainFamily === 'government_standard');
      setIsHealthcareTemplate(domainFamily === 'healthcare');
      setIsLegalTemplate(domainFamily === 'legal');
      setIsResearchScholarTemplate(domainFamily === 'research_scholar');
      setIsMarineTemplate(domainFamily === 'marine_merchant_navy');
      logger.info('Active template domain_family:', domainFamily);
    } catch (err) {
      logger.warn('Error checking template domain:', err);
    }
  }, [accountEmail]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setCodeDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fields: Field[] = [
    { field: "Full Name", key: "fullname", required: true, maxLength: 100 },
    // The API owns the builder's account email: visible, not changeable through
    // a resume-section save. Enhanced resumes with no email may enter one.
    { field: "Email", key: "email", required: true, type: "email", maxLength: 254, readOnly: !emailEditable.current },
    // Required (marked "*") for a resume built here: Save, the blur check and the section tick all read it as
    // required. On an enhanced resume it stays optional and removable: the ATS scan suggests it, and a user
    // must be able to undo that fix and let the server reopen the recommendation.
    { field: "Location", key: "location", required: !isEnhancedResume, maxLength: 100 },
    { field: "LinkedIn URL", key: "linkedinUrl", required: false, type: "url" },
    { field: "GitHub URL", key: "githubUrl", required: false, type: "url" },
    { field: "Portfolio URL", key: "portfolioUrl", required: false, type: "url" },
    // A text box with a numeric keypad, not type="number": a number input swallows "e", "-" and "." on its own
    // (and reports "" for a half-typed "3e", which cleared the field), and maxLength would drop a 4th digit
    // before handleChange could say why. checkNoticePeriodInput does the checking and the explaining.
    { field: "Notice Period (Days)", key: "notice_period_days", required: false, type: "text", inputMode: "numeric" },
    {
      field: "Work Type",
      key: "work_mode",
      required: false,
      type: "select",
      options: [
        { label: "Onsite", value: "onsite" },
        { label: "Remote", value: "remote" },
        { label: "Hybrid", value: "hybrid" },
      ]
    },
  ];

  type DomainFieldKey = "dateOfBirth" | "nationality" | "category" | "languages" | "titlePrefix" | "qualifications" | "fathersName" | "maritalStatus" | "gender" | "permanentAddress" | "specialisation" | "medicalRegNo" | "barEnrollmentNo" | "yearOfEnrollment" | "courtsOfPractise" | "rank" | "cocNumber" | "stcwCertificates" | "vesselTypes" | "orcidId" | "googleScholarUrl" | "hIndex" | "notice_period_days" | "work_mode";

  const handleChange = (field: Field["key"] | DomainFieldKey, value: string) => {
    // Notice Period: whole days, 0-365. A refused entry leaves the field as it was, but says why.
    if (field === "notice_period_days") {
      const check = checkNoticePeriodInput(value);
      if (!check.ok) {
        setNoticePeriodHint(check.message);
        // A bad value loaded with the resume ("30 days") must stay editable: let edits that shorten it through, so
        // Backspace can bring it down to digits (Save refuses it until then). A valid value still refuses the key.
        const current = String(formData[field] ?? "");
        if (checkNoticePeriodInput(current).ok || value.length >= current.length) return;
      } else {
        setNoticePeriodHint("");
        value = check.value;
      }
    }

    // Once per resume is enough: the flag only says "entered here", so skip the write per keystroke.
    if (field === "email" && emailEditable.current && isEnhancedResume && emailRememberedFor.current !== resumeKey) {
      rememberEmailEnteredHere(resumeKey);
      emailRememberedFor.current = resumeKey;
    }
    // ✅ Update context for preview
    // Store phone and countryCode separately — templates handle combining them for display
    setResumeData({
      ...resumeData,
      personalInfo: {
        ...resumeData.personalInfo,
        [field]: value,
      },
    });

    // ✅ Update formData for saving
    onChange(field, value);
  };

  const handleBlur = (field: Field) => {
    const value = formData[field.key] || "";
    if (field.key === "notice_period_days") {
      // Typing never lets a bad value in, but one that was loaded with the resume (e.g. "30 days" from an
      // import) can still be here: flag it, and clear a message left over from a refused key press.
      const check = checkNoticePeriodInput(value);
      setNoticePeriodHint(check.ok ? "" : check.message);
    }
    onBlur(field.key, value);
  };

  const getFieldValue = (key: string): string => {
    return (formData[key] as string) || "";
  };

  // Convert DD-MM-YYYY to YYYY-MM-DD for date picker
  const convertToDatePickerFormat = (ddmmyyyy: string): string => {
    if (!ddmmyyyy) return "";
    const parts = ddmmyyyy.split("-");
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return ddmmyyyy;
  };

  // Convert YYYY-MM-DD to DD-MM-YYYY for storage/display
  const convertFromDatePickerFormat = (yyyymmdd: string): string => {
    if (!yyyymmdd) return "";
    const parts = yyyymmdd.split("-");
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return yyyymmdd;
  };

  const renderGovField = (fieldName: DomainFieldKey, label: string, placeholder?: string, type: string = "text", maxLength?: number, isRequired: boolean = false) => {
    if (fieldName === "dateOfBirth") {
      return (
        <div className="flex flex-col gap-1 w-full">
          <label className="text-sm font-semibold text-[#3b3b3b]">
            {label}
            {isRequired && <span className="text-red-500">*</span>}
          </label>
          <input
            type="date"
            name={fieldName}
            value={convertToDatePickerFormat(getFieldValue(fieldName))}
            onChange={(e) => handleChange(fieldName, convertFromDatePickerFormat(e.target.value))}
            onBlur={() => onBlur(fieldName, getFieldValue(fieldName))}
            className={`w-full px-2 py-3.5 rounded-md text-sm text-[#7b7b7a] bg-[#faf9f8] border-2 focus:outline-none transition-all duration-200 hover:bg-[#f3f2f1] ${errors[fieldName] ? "border-red-500 focus:border-red-500" : "border-transparent focus:border-[#5896d7]"}`}
          />
          {errors[fieldName] && (
            <span className="text-xs text-red-500">
              {errors[fieldName]}
            </span>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-1 w-full">
        <label className="text-sm font-semibold text-[#3b3b3b]">
          {label}
          {isRequired && <span className="text-red-500">*</span>}
        </label>
        <input
          type={type}
          name={fieldName}
          value={getFieldValue(fieldName)}
          placeholder={placeholder}
          onChange={(e) => handleChange(fieldName, e.target.value)}
          onBlur={() => onBlur(fieldName, getFieldValue(fieldName))}
          maxLength={maxLength}
          className={`w-full px-2 py-3.5 rounded-md text-sm text-[#7b7b7a] bg-[#faf9f8] border-2 focus:outline-none transition-all duration-200 hover:bg-[#f3f2f1] ${errors[fieldName] ? "border-red-500 focus:border-red-500" : "border-transparent focus:border-[#5896d7]"}`}
        />
        {errors[fieldName] && (
          <span className="text-xs text-red-500">
            {errors[fieldName]}
          </span>
        )}
      </div>
    );
  };

  const renderField = (f: Field) => {
    if (f.type === "select" && f.options) {
      return (
        <div key={f.key} className="flex flex-col gap-1 w-full">
          <label className="text-sm font-semibold text-[#3b3b3b]">
            {f.field} {f.required && <span className="text-red-500">*</span>}
          </label>
          <select
            name={f.key}
            value={formData[f.key] || ""}
            data-empty={formData[f.key] ? "false" : "true"}
            onChange={(e) => handleChange(f.key, e.target.value)}
            onBlur={() => handleBlur(f)}
            className={`w-full px-2 py-3.5 rounded-md text-sm border-2 focus:outline-none transition-all duration-200 text-[#7b7b7a] bg-[#faf9f8] hover:bg-[#f3f2f1] ${errors[f.key] ? "border-red-500 focus:border-red-500" : "border-transparent focus:border-[#5896d7]"}`}
          >
            <option value="">Select {f.field}</option>
            {f.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {errors[f.key] && (
            <span className="text-xs text-red-500">
              {errors[f.key]}
            </span>
          )}
        </div>
      );
    }

    // The Notice Period also shows why a key press was refused (see checkNoticePeriodInput).
    const fieldError = errors[f.key] || (f.key === "notice_period_days" ? noticePeriodHint : "");
    return (
      <div key={f.key} className="flex flex-col gap-1 w-full">
        <label className="text-sm font-semibold text-[#3b3b3b]">
          {f.field} {f.required && <span className="text-red-500">*</span>}
        </label>
        <input
          name={f.key}
          type={f.type ?? "text"}
          value={formData[f.key] || ""}
          placeholder={`Enter ${f.field}`}
          onChange={(e) => !f.readOnly && handleChange(f.key, e.target.value)}
          onBlur={() => !f.readOnly && handleBlur(f)}
          maxLength={f.readOnly ? undefined : f.maxLength}
          readOnly={f.readOnly}
          inputMode={f.inputMode}
          aria-invalid={fieldError ? true : undefined}
          className={`w-full px-2 py-3.5 rounded-md text-sm border-2 focus:outline-none transition-all duration-200 ${f.readOnly ? "bg-gray-100 text-gray-400 cursor-not-allowed border-transparent select-none" : `text-[#7b7b7a] bg-[#faf9f8] hover:bg-[#f3f2f1] ${fieldError ? "border-red-500 focus:border-red-500" : "border-transparent focus:border-[#5896d7]"}`}`}
        />
        {fieldError && (
          <span className="text-xs text-red-500" role="alert">
            {fieldError}
          </span>
        )}
      </div>
    );
  };

  const renderPhoneField = () => (
    <div className="flex flex-col gap-1 w-full min-w-0">
      <label className="text-sm font-semibold text-[#3b3b3b]">
        Phone Number <span className="text-red-500">*</span>
      </label>
      {/* data-phone-field: the inline editor styles this wrapper like its other inputs (globals.css) */}
      <div data-phone-field className={`flex items-stretch rounded-md bg-[#faf9f8] border-2 hover:bg-[#f3f2f1] transition-all duration-200 w-full min-w-0 ${errors["phone"] || errors["countryCode"] ? "border-red-500" : "border-transparent focus-within:border-[#5896d7]"}`}>
        {/* Country Code Dropdown */}
        <div ref={dropdownRef} className="relative flex items-stretch">
          <button
            type="button"
            onClick={() => setCodeDropdownOpen((prev) => !prev)}
            className="flex items-center gap-1 px-2 text-sm bg-transparent text-[#7b7b7a] outline-none cursor-pointer font-medium whitespace-nowrap"
          >
            {formData["countryCode"] || "+91"}
            <ChevronDown className="w-3 h-3" />
          </button>
          {codeDropdownOpen && (
            <div className="absolute top-full left-0 z-50 mt-1 max-h-48 w-24 overflow-y-auto rounded-md border border-gray-200 bg-white shadow-lg">
              {countryCodes.map((cc) => (
                <button
                  key={cc.code}
                  type="button"
                  onClick={() => {
                    handleChange("countryCode", cc.code);
                    setCodeDropdownOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-xs hover:bg-gray-100 ${
                    (formData["countryCode"] || "+91") === cc.code ? "bg-gray-50 font-semibold" : ""
                  }`}
                >
                  <span>{cc.flag}</span>
                  <span>{cc.code}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Vertical Separator */}
        <div className="w-px self-stretch my-3 bg-gray-300" />

        {/* Phone Number Input */}
        <input
          type="tel"
          name="phone"
          value={formData["phone"] || ""}
          placeholder="Enter phone number"
          onChange={(e) => handleChange("phone", e.target.value)}
          onBlur={() => onBlur("phone", formData["phone"] || "")}
          maxLength={15}
          className="flex-1 min-w-0 px-2 py-3.5 text-sm bg-transparent text-[#7b7b7a] outline-none"
        />
      </div>
      {(errors["phone"] || errors["countryCode"]) && (
        <span className="text-xs text-red-500">
          {errors["phone"] || errors["countryCode"]}
        </span>
      )}
    </div>
  );

  return (
    <div className="flex gap-6 ml-6 items-start">
      {/* Left Side: Form Fields */}
      <div className="flex flex-col gap-3 flex-1 mt-10">
        {/* Row 1: Full Name + Email */}
        <div className="flex gap-10">
          {renderField(fields[0])}
          {renderField(fields[1])}
        </div>

        {/* Row 2: Phone Number (with Country Code) + Location */}
        <div className="flex gap-10">
          {renderPhoneField()}
          {renderField(fields[2])}
        </div>

        {/* Row 3: LinkedIn URL + GitHub URL */}
        <div className="flex gap-10">
          {renderField(fields[3])}
          {renderField(fields[4])}
        </div>

        {/* Row 4: Portfolio URL */}
        <div className="flex gap-10">
          {renderField(fields[5])}
        </div>

        {/* Row 5: Notice Period + Work Type */}
        <div className="flex gap-10">
          {renderField(fields[6])}
          {renderField(fields[7])}
        </div>

        {/* Government Standard Template Fields */}
        {isGovernmentTemplate && (
          <>
            <div className="my-2 border-t border-gray-300 w-full"></div>
            <p className="text-xs font-semibold text-gray-600 mt-4 mb-2">Government Standard — Additional Information</p>
            <div className="flex gap-10">
              {renderGovField("dateOfBirth", "Date of Birth", "", "date", undefined, true)}
              {renderGovField("gender", "Gender", "e.g., Male, Female, Other", "text", 20, true)}
            </div>
            <div className="flex gap-10">
              {renderGovField("fathersName", "Father's / Guardian's Name", "e.g., Ramesh Kumar", "text", 100, true)}
              {renderGovField("maritalStatus", "Marital Status", "e.g., Single, Married", "text", 30, true)}
            </div>
            <div className="flex gap-10">
              {renderGovField("nationality", "Nationality", "e.g., Indian", "text", 60, true)}
              {renderGovField("category", "Category", "e.g., General, SC, ST, OBC, EWS", "text", 80, true)}
            </div>
            <div className="flex gap-10">
              {renderGovField("languages", "Languages Known", "e.g., English, Hindi, Tamil", "text", 150, true)}
              {renderGovField("permanentAddress", "Permanent Address", "e.g., 12, Gandhi Nagar, Delhi - 110001", "text", 200, true)}
            </div>
          </>
        )}

        {/* Healthcare Template Fields */}
        {isHealthcareTemplate && (
          <>
            <div className="my-2 border-t border-gray-300 w-full"></div>
            <p className="text-xs font-semibold text-gray-600 mt-4 mb-2">Healthcare — Professional Details</p>
            <div className="flex gap-10">
              {renderGovField("titlePrefix", "Title/Prefix", "e.g., Dr., Prof.", "text", 20, true)}
              {renderGovField("qualifications", "Qualifications", "e.g., MBBS, MD, DM, MS", "text", 100, true)}
            </div>
            <div className="flex gap-10">
              {renderGovField("specialisation", "Specialisation", "e.g., Cardiology, Neurology", "text", 100, true)}
              {renderGovField("medicalRegNo", "Medical Council Reg. No.", "e.g., MCI/2019/12345", "text", 80, true)}
            </div>
          </>
        )}

        {/* Legal Template Fields */}
        {isLegalTemplate && (
          <>
            <div className="my-2 border-t border-gray-300 w-full"></div>
            <p className="text-xs font-semibold text-gray-600 mt-4 mb-2">Legal — Professional Details</p>
            <div className="flex gap-10">
              {renderGovField("qualifications", "Qualifications", "e.g., LLB, LLD, BA LLB", "text", 100, true)}
              {renderGovField("barEnrollmentNo", "Bar Council Enrollment No.", "e.g., D/1234/2018", "text", 80, true)}
            </div>
            <div className="flex gap-10">
              {renderGovField("yearOfEnrollment", "Year of Enrollment", "e.g., 2018", "text", 10, true)}
              {renderGovField("courtsOfPractise", "Courts Practised In", "e.g., Delhi HC, Supreme Court", "text", 150, true)}
            </div>
          </>
        )}

        {/* Marine Template Fields */}
        {isMarineTemplate && (
          <>
            <div className="my-2 border-t border-gray-300 w-full"></div>
            <p className="text-xs font-semibold text-gray-600 mt-4 mb-2">Marine / Merchant Navy — Professional Details</p>
            <div className="flex gap-10">
              {renderGovField("rank", "Rank", "e.g., Chief Officer, Second Engineer", "text", 80, true)}
              {renderGovField("cocNumber", "CoC Number", "e.g., IND/COC/2019/12345", "text", 80, true)}
            </div>
            <div className="flex gap-10">
              {renderGovField("vesselTypes", "Vessel Types", "e.g., Bulk Carrier, VLCC, Container", "text", 150, true)}
              {renderGovField("stcwCertificates", "STCW Certificates", "e.g., STCW-95, GMDSS, ECDIS", "text", 200, true)}
            </div>
          </>
        )}

        {/* Research Scholar Template Fields */}
        {isResearchScholarTemplate && (
          <>
            <div className="my-2 border-t border-gray-300 w-full"></div>
            <p className="text-xs font-semibold text-gray-600 mt-4 mb-2">Research Scholar — Academic Details</p>
            <div className="flex gap-10">
              {renderGovField("qualifications", "Qualifications", "e.g., PhD, M.Phil, MSc", "text", 100, true)}
              {renderGovField("hIndex", "h-index", "e.g., 12", "text", 10, true)}
            </div>
            <div className="flex gap-10">
              {renderGovField("orcidId", "ORCID ID", "e.g., 0000-0001-2345-6789", "text", 30, true)}
              {renderGovField("googleScholarUrl", "Google Scholar URL", "e.g., scholar.google.com/...", "url", 300, true)}
            </div>
          </>
        )}
      </div>

      {/* Right Side: Tips Panel */}
      <div className="w-80 flex-shrink-0 mt-0">
        <SectionTipsPanel
          sectionKey="PersonalInfo"
          staticTips={
            <div className="bg-[#faf9f8] rounded-lg p-5">
              <h3 className="text-base font-bold text-[#2d2d2d] mb-3">Tips</h3>
              <div className="border-t border-gray-300 mb-4"></div>
              <div className="space-y-4 text-sm text-[#3b3b3b] leading-relaxed">
                <p>
                  Always include your full name, professional email address, current phone number with voicemail, and city-state location to help recruiters contact you for interviews easily.
                </p>
                <p>
                  Add LinkedIn profile and portfolio links only when they are current, professional, relevant to your industry, and showcase your work effectively to potential employers consistently.
                </p>
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
};

export default PersonalInfo;
