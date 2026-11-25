"use client";

import React, { useRef, useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { mapResumeToProfile } from "../_utils/resumeMapper";
import { logger } from "@/modules/foundation/logger/doors/logger";
import type { ProfileData } from "../_types/ProfileData";

import {
    updateProfile,
    getEducation,
    getExperience,
    getSkills,
    deleteExperience,
    deleteSkill,
    deleteEducation,
    getProjects,
    deleteProject,
    addEducationAutoFill,
    addExperienceAutoFill,
    addSkillAutoFill,
    addProjectAutoFill,
    getCertification,
    deleteCertification,
    addCertificationAutoFill,
    uploadResume,
    updateEmploymentInfo,
    getEmploymentInfo,
} from "../userApi";

import { useProfileContext } from '../context/ProfileContext'
import { ResumeExtractResponse, extractResume } from "@/modules/candidate-features/resume-core/doors/resumeParsingApi";
import { useDashboardRefresh } from "@/modules/foundation/dashboard-refresh/doors/dashboardRefresh";
import { Crown, MessageSquare, Upload, User, CheckCircle } from "lucide-react";
import { notifyOcrOutOfTime } from "@/modules/candidate-features/resume-core/doors/parseWarnings";

interface RightSectionProps {
    completeness: number;
    missingFields: string[];
    /** The backend used the student formula (every membership a student one). */
    weightedForStudent?: boolean;
}

/** A non-blank string anywhere in the value (numbers and flags alone are not resume content). */
const hasText = (value: unknown): boolean =>
    typeof value === "string" ? value.trim() !== ""
        : Array.isArray(value) ? value.some(hasText)
            : value !== null && typeof value === "object" ? Object.values(value).some(hasText)
                : false;

// Values the mapper fills in by itself (resumeMapper.ts): a missing degree / stream becomes "Other",
// a phone gets a "+91 " prefix. On their own they are not resume content.
const EDUCATION_PLACEHOLDER = "Other";
const PHONE_PREFIX = /^\+91 /;

/**
 * True when the parsed resume brought something to import: a contact field or a section entry
 * with text. mapResumeToProfile returns {} for a failed parse (no parsed_data); importing that
 * deleted every section and wrote blank contact fields (issue #296).
 */
const hasImportableSection = (mapped: Partial<ProfileData>): boolean => {
    const { phone, ...contact } = mapped.personalInformation ?? {};
    return hasText(contact) || hasText(phone?.replace(PHONE_PREFIX, ""))
        || [mapped.workExperience, mapped.skills, mapped.projects, mapped.certifications].some(hasText)
        || (mapped.education ?? []).some(({ degree, stream, ...rest }) =>
            hasText(rest) || [degree, stream].some((value) => hasText(value) && value !== EDUCATION_PLACEHOLDER));
};

const RightSection = ({ completeness, missingFields, weightedForStudent = false }: RightSectionProps) => {
    const router = useRouter();
    const { setProfileData } = useProfileContext();
    const refreshDashboard = useDashboardRefresh();
    const completionPercentage = completeness;
    const [uploading, setUploading] = useState(false)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const mountedRef = useRef(true);
    useEffect(() => { return () => { mountedRef.current = false; }; }, []);

    const status = useMemo(() => {
        if (completionPercentage === 100) return {
            label: 'Complete!',
            color: 'text-green-600',
            ringColor: 'stroke-green-500',
            bgColor: 'bg-green-50',
            icon: <CheckCircle className="w-5 h-5 text-green-600" />,
        };
        if (completionPercentage >= 80) return {
            label: 'Almost There!',
            color: 'text-blue-600',
            ringColor: 'stroke-blue-500',
            bgColor: 'bg-blue-50',
            icon: <User className="w-5 h-5 text-blue-600" />,
        };
        if (completionPercentage >= 60) return {
            label: 'Good Progress',
            color: 'text-yellow-600',
            ringColor: 'stroke-yellow-500',
            bgColor: 'bg-yellow-50',
            icon: <User className="w-5 h-5 text-yellow-600" />,
        };
        if (completionPercentage >= 30) return {
            label: 'Getting Started',
            color: 'text-orange-600',
            ringColor: 'stroke-orange-500',
            bgColor: 'bg-orange-50',
            icon: <User className="w-5 h-5 text-orange-600" />,
        };
        return {
            label: 'Just Started',
            color: 'text-gray-600',
            ringColor: 'stroke-gray-400',
            bgColor: 'bg-gray-50',
            icon: <User className="w-5 h-5 text-gray-600" />,
        };
    }, [completionPercentage]);

    // Stores the uploaded file on the profile (fire-and-forget; a failure only warns).
    const storeResumeFile = (file: File) => {
        uploadResume(file)
            .then((res) => {
                if (mountedRef.current) setProfileData((prev) => ({ ...prev, resume_url: res.resume_url, filename: file.name }));
                localStorage.setItem('uploaded_resume_filename', file.name);
            })
            .catch((err) => {
                logger.warn("Resume file storage failed:", err);
                toast.warning("Resume parsed successfully but could not be saved to your profile.", { id: "resume-upload-store" });
            });
    };

    const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return

        // Validate file type
        const allowedTypes = [
            "application/pdf",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/msword"
        ]
        if (!allowedTypes.includes(file.type)) {
            toast.error("Please upload a PDF or DOCX file")
            if (fileInputRef.current) fileInputRef.current.value = '';
            return
        }

        // Validate file size (10MB max)
        if (file.size > 10 * 1024 * 1024) {
            toast.error("File size should be less than 10MB")
            if (fileInputRef.current) fileInputRef.current.value = '';
            return
        }

        try {
            setUploading(true)
            toast.loading("Uploading and parsing your resume...", { id: "resume-upload" })

            // 1️⃣ Extract resume first — some backends auto-save parsed data to profile
            const result: ResumeExtractResponse = await extractResume(file);
            notifyOcrOutOfTime(result.parsed_data);

            // 2️⃣ Map to ProfileData format
            const mapped = mapResumeToProfile(result);

            // Ensure mapped is defined BEFORE destroying anything.
            if (!mapped) {
                throw new Error('Failed to parse resume data');
            }

            // Nothing to import (a failed parse): change nothing on the profile and show the failure
            // toast. The file is still stored, as for every parse (see storeResumeFile).
            if (!hasImportableSection(mapped)) {
                storeResumeFile(file);
                toast.error("Failed to import resume. Please try again.", { id: "resume-upload" });
                if (fileInputRef.current) fileInputRef.current.value = '';
                return;
            }

            // =====================================================
            // 3️⃣ DELETE ALL existing data BEFORE adding new resume data
            //    Resume import is a full profile replacement, not a merge
            // =====================================================
            // Always delete all sections to prevent mixing data from different resumes.
            // Each new upload is a clean slate - we delete everything unconditionally,
            // then add only the sections that exist in the newly uploaded resume.

            // DELETE ALL EDUCATION
            try {
                const existingEducation = await getEducation();
                for (const edu of existingEducation) {
                    if (edu.id) await deleteEducation(edu.id);
                }
            } catch (err) {
                logger.warn("Error deleting education:", err);
            }

            // DELETE ALL EXPERIENCE
            try {
                const existingExperience = await getExperience();
                for (const exp of existingExperience) {
                    if (exp.id) await deleteExperience(exp.id);
                }
            } catch (err) {
                logger.warn("Error deleting experience:", err);
            }

            // DELETE ALL SKILLS
            try {
                const existingSkills = await getSkills();
                for (const skill of existingSkills) {
                    if (skill.id) await deleteSkill(skill.id);
                }
            } catch (err) {
                logger.warn("Error deleting skills:", err);
            }

            // DELETE ALL PROJECTS
            try {
                const existingProjects = await getProjects();
                for (const project of existingProjects) {
                    await deleteProject(project.id!);
                }
            } catch (err) {
                logger.warn("Error deleting projects:", err);
            }

            // DELETE ALL CERTIFICATIONS
            try {
                const existingCertifications = await getCertification();
                for (const cert of existingCertifications) {
                    if (cert.id) await deleteCertification(cert.id);
                }
            } catch (err) {
                logger.warn("Error deleting certifications:", err);
            }

            // Track which sections succeeded/failed/skipped for user feedback
            // 'ok' = succeeded, 'failed' = attempted but failed, 'skipped' = not in resume
            const sectionResults: Record<string, 'ok' | 'failed' | 'skipped'> = {
                personal: 'skipped',
                education: 'skipped',
                experience: 'skipped',
                skills: 'skipped',
                projects: 'skipped',
                certifications: 'skipped',
            };

            // ---------------------------------------
            // 3️⃣ UPDATE PERSONAL INFO IN DB
            // ---------------------------------------
            if (mapped?.personalInformation) {
                try {
                    const personalPayload = {
                        full_name: mapped.personalInformation.fullName,
                        phone_number: mapped.personalInformation.phone,
                        headline: mapped.personalInformation.headline || "Software developer",
                        location: mapped.personalInformation.location,
                        linkedin_url: mapped.personalInformation.linkedin,
                        github_url: mapped.personalInformation.github,
                        summary: mapped.personalInformation.summary,
                    };

                    await updateProfile(personalPayload);
                    sectionResults.personal = 'ok';
                } catch (err) {
                    logger.error("Error updating personal information:", err);
                    sectionResults.personal = 'failed';
                }
            }

            // ---------------------------------------
            // 4️⃣ STORE EDUCATION IN DB
            // ---------------------------------------
            if (mapped.education?.length) {
                try {
                    for (const edu of mapped.education) {
                        await addEducationAutoFill({
                            institution: edu.institution || '',
                            degree: edu.degree || '',
                            stream: edu.stream || '',
                            cgpa: edu.cgpa,
                            start_date: edu.start_date || '',
                            end_date: edu.end_date,
                        });
                    }
                    sectionResults.education = 'ok';
                } catch (err) {
                    logger.error("Error adding education:", err);
                    sectionResults.education = 'failed';
                }
            }

            // ---------------------------------------
            // 5️⃣ STORE EXPERIENCE IN DB
            // ---------------------------------------
            if (mapped.workExperience?.length) {
                try {
                    for (const exp of mapped.workExperience) {
                        await addExperienceAutoFill({
                            job_title: exp.job_title || '',
                            company: exp.company || '',
                            job_type: exp.job_type || "full_time",
                            location: exp.location || "India",
                            start_date: exp.start_date || '',
                            end_date: exp.end_date,
                            description: exp.description,
                        });
                    }
                    sectionResults.experience = 'ok';

                    // Auto-fill employment status from the mapper's currently_working
                    // flag (explicit "Present"/"Current" only). A missing end_date is
                    // not evidence of a current job: treating it as one overwrote a
                    // student's status with 'employed' for any undated internship.
                    try {
                        const hasCurrentJob = mapped.workExperience.some((exp) => exp.currently_working === true);

                        if (hasCurrentJob) {
                            const existingInfo = await getEmploymentInfo();
                            if (existingInfo.employment_status !== 'employed') {
                                await updateEmploymentInfo({
                                    ...existingInfo,
                                    employment_status: 'employed',
                                });
                            }
                        }
                    } catch (err) {
                        logger.warn("Could not update employment status:", err);
                    }
                } catch (err) {
                    logger.error("Error adding experience:", err);
                    sectionResults.experience = 'failed';
                }
            }

            // ---------------------------------------
            // 6️⃣ STORE SKILLS IN DB
            // ---------------------------------------
            if (mapped.skills?.length) {
                try {
                    for (const skill of mapped.skills) {
                        await addSkillAutoFill({ name: skill });
                    }
                    sectionResults.skills = 'ok';
                } catch (err) {
                    logger.error("Error adding skills:", err);
                    sectionResults.skills = 'failed';
                }
            }

            // ---------------------------------------
            // 7️⃣ STORE PROJECTS IN DB
            // ---------------------------------------
            if (mapped.projects?.length) {
                try {
                    for (const project of mapped.projects) {
                        await addProjectAutoFill({
                            project_name: project.project_name,
                            role: project.role,
                            technologies: project.technologies || '',
                            start_date: project.start_date || '',
                            end_date: project.end_date,
                            description: project.description,
                            project_link: project.project_link,
                        });
                    }
                    sectionResults.projects = 'ok';
                } catch (err) {
                    logger.error("Error adding projects:", err);
                    sectionResults.projects = 'failed';
                }
            }

            // ---------------------------------------
            // 8️⃣ STORE CERTIFICATIONS IN DB
            // ---------------------------------------
            if (mapped.certifications?.length) {
                try {
                    for (const cert of mapped.certifications) {
                        await addCertificationAutoFill({
                            certification_name: cert.certification_name || '',
                            issuer: cert.issuer || '',
                            start_date: cert.start_date || '',
                            end_date: cert.end_date,
                        });
                    }
                    sectionResults.certifications = 'ok';
                } catch (err) {
                    logger.error("Error adding certifications:", err);
                    sectionResults.certifications = 'failed';
                }
            }

            // 🔄 1️⃣0️⃣ RE-FETCH UPDATED DATA FROM DB (in parallel with graceful error handling)
            const results = await Promise.allSettled([
                getEducation(),
                getExperience(),
                getSkills(),
                getProjects(),
                getCertification(),
            ]);

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            let fetchedEducation: Record<string, any>[] = [];
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            let updatedExp: Record<string, any>[] = [];
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            let updatedSkills: Record<string, any>[] = [];
            // Stays undefined when the refresh fails. ProjectsSection fetches only while
            // `projects` is unset, so writing [] here would hide the imported projects
            // until a page reload. Unset, the Projects tab fetches them again (and
            // Preview shows them once it has).
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            let updatedProjects: Record<string, any>[] | undefined;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            let updatedCertifications: Record<string, any>[] = [];

            if (results[0].status === 'fulfilled') {
                fetchedEducation = results[0].value;
            } else {
                logger.warn("Error fetching education:", results[0].reason);
            }

            if (results[1].status === 'fulfilled') {
                updatedExp = results[1].value;
            } else {
                logger.warn("Error fetching experience:", results[1].reason);
            }

            if (results[2].status === 'fulfilled') {
                updatedSkills = results[2].value;
            } else {
                logger.warn("Error fetching skills:", results[2].reason);
            }

            if (results[3].status === 'fulfilled') {
                updatedProjects = results[3].value;
            } else {
                logger.warn("Error fetching projects:", results[3].reason);
            }

            if (results[4].status === 'fulfilled') {
                updatedCertifications = results[4].value;
            } else {
                logger.warn("Error fetching certifications:", results[4].reason);
            }

            // ✅ FIRST: Update profile context with all new data BEFORE refreshing dashboard
            // This prevents multiple re-renders and toast notifications

            // ✅ SORT EDUCATION BY RECENCY (most recent first)
            // First maintain resume order from mapped.education, then sort by end_date
            const educationOrder = new Map(
                (mapped?.education || []).map((edu, index) => [
                    `${edu?.institution || ''}|${edu?.degree || ''}`,
                    index
                ]) || []
            );

            const updatedEducation = [...(fetchedEducation || [])].sort((a, b) => {
                const aKey = `${a?.institution || ''}|${a?.degree || ''}`;
                const bKey = `${b?.institution || ''}|${b?.degree || ''}`;
                const aIndex = educationOrder.get(aKey) ?? Infinity;
                const bIndex = educationOrder.get(bKey) ?? Infinity;

                // If both have indices from mapped education, maintain that order
                if (aIndex !== Infinity && bIndex !== Infinity) {
                    return aIndex - bIndex;
                }

                // Otherwise sort by end_date (most recent first)
                if (!a?.end_date && !b?.end_date) return 0;
                if (!a?.end_date) return -1; // Ongoing education first
                if (!b?.end_date) return 1;
                return new Date(b?.end_date || '').getTime() - new Date(a?.end_date || '').getTime();
            });

            // ---------------------------------------
            // 9️⃣ UPDATE CONTEXT → UI auto-fills
            // ---------------------------------------
            setProfileData((prev) => ({
                ...prev,
                personalInformation: {
                    ...prev?.personalInformation,
                    ...(mapped?.personalInformation || {}),
                },
                education: updatedEducation,
                workExperience: updatedExp || [],
                skills: (updatedSkills || []).map((s) => s?.name || ''),
                projects: updatedProjects?.map((p) => ({
                    id: p?.id,
                    project_name: p?.project_name || '',
                    role: p?.role || '',
                    technologies: p?.technologies || '',
                    start_date: p?.start_date || '',
                    end_date: p?.end_date || '',
                    description: p?.description || '',
                    project_link: p?.project_link || '',
                })),
                certifications: updatedCertifications || [],
            }));

            if (mapped?.personalInformation?.fullName && typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('profileUpdated', {
                    detail: { full_name: mapped.personalInformation.fullName },
                }));
            }

            // Show detailed success/failure message
            const successSections = Object.entries(sectionResults)
                .filter(([, status]) => status === 'ok')
                .map(([section]) => section);

            const failedSections = Object.entries(sectionResults)
                .filter(([, status]) => status === 'failed')
                .map(([section]) => section);

            // Store the parsed file itself. This runs BEFORE the success/failure
            // branch below because the file belongs on the profile whenever the
            // parse succeeded -- independent of how many profile SECTIONS the
            // resume happened to populate. The branch's early return for
            // "no sections imported" skipped this entirely, so a resume that
            // parsed but yielded no sections was never stored.
            storeResumeFile(file);

            if (successSections.length > 0) {
                const message = failedSections.length > 0
                    ? `Resume imported partially. Loaded: ${successSections.join(", ")}. Failed: ${failedSections.join(", ")}`
                    : "Resume imported successfully!";
                toast.success(message, { id: "resume-upload" });
            } else {
                toast.error("Failed to import resume. Please try again.", { id: "resume-upload" });
                setUploading(false);
                if (fileInputRef.current) fileInputRef.current.value = '';
                return;
            }

            // ✅ FINAL: Refresh dashboard AFTER all profile updates complete
            // Use setTimeout to ensure profile context has updated first
            setTimeout(() => {
                refreshDashboard();
            }, 100);
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            logger.error("Error during resume import:", errorMessage, err);
            toast.error(errorMessage || "Failed to extract resume", { id: "resume-upload" });
        } finally {
            setUploading(false);
        }
    };


    return (
        <div className="w-72 shrink-0 flex flex-col gap-4 my-4">

            {/* ── Quick Actions ── */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
                <p className="text-sm font-semibold text-gray-800 mb-0.5">Quick Actions</p>
                <p className="text-xs text-gray-400 mb-4">Auto-fill your profile in seconds.</p>

                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.doc"
                    onChange={handleResumeUpload}
                    className="hidden"
                    disabled={uploading}
                    id="quick-resume-upload"
                    name="resume"
                    data-testid="quick-resume-upload-input"
                />
                <button
                    type="button"
                    onClick={() => !uploading && fileInputRef.current?.click()}
                    data-testid="upload-resume-area"
                    disabled={uploading}
                    className="w-full flex items-center justify-center cursor-pointer gap-2 border border-[#2257a7] text-[#2257a7] bg-[#EEF3FB] hover:bg-[#dde8f7] rounded-lg px-4 py-2.5 text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {uploading ? (
                        <>
                            <div className="w-4 h-4 border-2 border-[#2257a7] border-t-transparent rounded-full animate-spin" />
                            Uploading…
                        </>
                    ) : (
                        <>
                            <Upload className="w-4 h-4" />
                            Upload Resume
                        </>
                    )}
                </button>
            </div>

            {/* ── Profile Completeness ── */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
                <div className="flex items-center justify-between mb-4">
                    <div>
                        <p className="text-sm font-semibold text-gray-800">Profile Completeness</p>
                        {weightedForStudent && (
                            <p className="text-xs text-gray-600 mt-0.5" data-testid="weighted-for-student">
                                Weighted for a student, not a job hunter
                            </p>
                        )}
                    </div>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${status.color} ${status.bgColor}`}>
                        {status.label}
                    </span>
                </div>

                {/* Ring + bar */}
                <div className="flex items-center gap-4 mb-4">
                    <div className="relative shrink-0">
                        <svg className="w-16 h-16 -rotate-90">
                            <circle cx="32" cy="32" r="26" stroke="#E5E7EB" strokeWidth="5" fill="none" />
                            <circle
                                cx="32" cy="32" r="26"
                                stroke="currentColor" strokeWidth="5" fill="none"
                                strokeLinecap="round"
                                className={status.ringColor}
                                style={{
                                    strokeDasharray: `${2 * Math.PI * 26}`,
                                    strokeDashoffset: `${2 * Math.PI * 26 * (1 - completionPercentage / 100)}`,
                                    transition: 'stroke-dashoffset 0.6s ease-out',
                                }}
                            />
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center">
                            <span className="text-sm font-bold text-gray-800">{completionPercentage}%</span>
                        </div>
                    </div>

                    <div className="flex-1 min-w-0">
                        {missingFields.length > 0 ? (
                            <>
                                <p className="text-xs text-gray-400 mb-1.5">Still missing:</p>
                                <ul className="space-y-1">
                                    {missingFields.slice(0, 4).map((field) => (
                                        <li key={field} className="flex items-center gap-1.5 text-xs text-gray-600">
                                            <span className="w-1 h-1 bg-gray-400 rounded-full shrink-0" />
                                            {field}
                                        </li>
                                    ))}
                                    {missingFields.length > 4 && (
                                        <li className="text-xs text-gray-400">+{missingFields.length - 4} more</li>
                                    )}
                                </ul>
                            </>
                        ) : (
                            <div className="flex items-center gap-2 text-green-600">
                                <CheckCircle className="w-4 h-4" />
                                <p className="text-xs font-medium">All fields complete!</p>
                            </div>
                        )}
                    </div>
                </div>

            </div>

            {/* ── Upgrade Plan ── */}
            <div className="bg-[#1E3A5F] rounded-xl p-5 text-white">
                <div className="flex items-center gap-3 mb-3">
                    <div className="w-9 h-9 bg-white/10 rounded-lg flex items-center justify-center shrink-0">
                        <Crown className="w-5 h-5 text-yellow-300" />
                    </div>
                    <p className="font-semibold text-sm">Upgrade Your Plan</p>
                </div>
                <p className="text-xs text-blue-200 leading-relaxed mb-4">
                    Unlock unlimited ATS scans, AI resume optimization, job applications, and priority support.
                </p>
                <button
                    type="button"
                    onClick={() => router.push('/payments')}
                    data-testid="upgrade-now-btn"
                    className="w-full cursor-pointer bg-white text-[#1E3A5F] text-sm font-semibold rounded-lg px-4 py-2.5 hover:bg-blue-50 transition"
                >
                    Upgrade Now
                </button>
            </div>

            {/* ── Need Help ── */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
                <div className="flex items-center gap-3 mb-2">
                    <div className="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center shrink-0">
                        <MessageSquare className="w-4 h-4 text-gray-500" />
                    </div>
                    <p className="text-sm font-semibold text-gray-800">Need Help?</p>
                </div>
                <p className="text-xs text-gray-400 mb-4 leading-relaxed">
                    Get expert advice on building and optimising your profile.
                </p>
                <a
                    href="mailto:support@careerbot.ai"
                    data-testid="contact-support-btn"
                    className="w-full inline-block cursor-pointer text-center text-sm font-medium text-gray-700 border border-gray-200 bg-gray-50 hover:bg-gray-100 rounded-lg px-4 py-2.5 transition"
                >
                    Contact Support
                </a>
            </div>
        </div>
    );
};

export default RightSection;
