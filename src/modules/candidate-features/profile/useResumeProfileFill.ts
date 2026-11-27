"use client";

import { useState, useEffect } from "react";
import { extractResume } from "@/modules/candidate-features/resume-core/doors/resumeParsingApi";
import { mapResumeToProfile } from "./_utils/resumeMapper";
import {
  updateProfile,
  addEducationAutoFill,
  addExperienceAutoFill,
  addSkillAutoFill,
  addCertificationAutoFill,
  addProjectAutoFill,
  uploadResume,
  updateEmploymentInfo,
  getEmploymentInfo,
} from "./userApi";
import { notifyOcrOutOfTime } from "@/modules/candidate-features/resume-core/doors/parseWarnings";

export type FillStep = "idle" | "parsing" | "saving" | "done" | "error";

export interface FillResult {
  personalInfo: boolean;
  education: number;
  experience: number;
  skills: number;
  certifications: number;
  projects: number;
}

const RESUME_ID_KEY = "dashboard_resume_id";

export function useResumeProfileFill(userId?: string) {
  // When userId is provided (dashboard) use a per-user key to prevent cross-account
  // leakage. When userId is absent (onboarding, pre-auth context) fall back to the
  // unscoped key so the resume_id is still persisted and available after navigation.
  const storageKey = userId ? `${RESUME_ID_KEY}_${userId}` : RESUME_ID_KEY;

  const [step, setStep] = useState<FillStep>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FillResult | null>(null);
  const [resumeId, setResumeId] = useState<string | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      setResumeId(stored);
      return;
    }
    // First scoped read after dashboard loads: migrate any value written under the
    // unscoped key (e.g. during onboarding) into the scoped key, then remove the
    // unscoped entry so it cannot leak to a different account on the same browser.
    if (userId) {
      const legacy = localStorage.getItem(RESUME_ID_KEY);
      if (legacy) {
        setResumeId(legacy);
        localStorage.setItem(storageKey, legacy);
        localStorage.removeItem(RESUME_ID_KEY);
      }
    }
  }, [storageKey, userId]);

  const fill = async (file: File): Promise<boolean> => {
    setError(null);
    setResult(null);

    try {
      // ── Step 1: Parse resume + store file in profile concurrently ───
      setStep("parsing");
      const [parsed, uploadResult] = await Promise.all([
        extractResume(file),
        uploadResume(file).catch(() => { /* non-fatal — profile tab will be missing but parse continues */ }),
      ]);

      notifyOcrOutOfTime(parsed.parsed_data);

      // Persist resume_id for the ATS scan step (scoped or unscoped key)
      if (parsed.resume_id) {
        setResumeId(parsed.resume_id);
        localStorage.setItem(storageKey, parsed.resume_id);
      }

      // The picked name for the profile's resume section (ResumeSection reads it
      // until the api returns it); only when the file was actually stored.
      if (uploadResult) localStorage.setItem('uploaded_resume_filename', file.name);

      const profileData = mapResumeToProfile(parsed);

      // ── Step 2: Save to backend ───────────────────────────
      setStep("saving");

      const counts: FillResult = {
        personalInfo: false,
        education: 0,
        experience: 0,
        skills: 0,
        certifications: 0,
        projects: 0,
      };

      // Personal info — skip email (auth credential)
      const pi = profileData.personalInformation;
      if (pi) {
        try {
          await updateProfile({
            full_name: pi.fullName || undefined,
            headline: pi.headline || undefined,
            phone_number: pi.phone || undefined,
            location: pi.location || undefined,
            linkedin_url: pi.linkedin || undefined,
            github_url: pi.github || undefined,
            summary: pi.summary || undefined,
          });
          counts.personalInfo = true;
        } catch {
          // non-fatal: continue with other sections
        }
      }

      // Education — run sequentially to avoid race conditions
      if (profileData.education?.length) {
        for (const edu of profileData.education) {
          try {
            await addEducationAutoFill({
              degree: edu.degree,
              institution: edu.institution,
              stream: edu.stream,
              cgpa: edu.cgpa,
              start_date: edu.start_date,
              end_date: edu.end_date,
            });
            counts.education++;
          } catch {
            // continue
          }
        }
      }

      // Work experience
      if (profileData.workExperience?.length) {
        for (const exp of profileData.workExperience) {
          try {
            await addExperienceAutoFill({
              job_title: exp.job_title,
              company: exp.company,
              job_type: exp.job_type,
              location: exp.location,
              start_date: exp.start_date,
              end_date: exp.end_date,
              description: exp.description,
            });
            counts.experience++;
          } catch {
            // continue
          }
        }

        // Auto-fill employment status based on current work experience
        // Only set 'employed' if there's an active job (currently_working flag from mapper)
        try {
          const hasCurrentJob = profileData.workExperience.some(exp => exp.currently_working);

          const existingInfo = await getEmploymentInfo();
          const newStatus = hasCurrentJob ? 'employed' : existingInfo.employment_status;

          // Skip update if status hasn't changed
          if (newStatus !== existingInfo.employment_status) {
            await updateEmploymentInfo({
              ...existingInfo,
              employment_status: newStatus
            });
          }
        } catch {
          // non-fatal: continue with other sections
        }
      }

      // Skills — batch individually (auto-fill accepts { name })
      if (profileData.skills?.length) {
        for (const skill of profileData.skills) {
          try {
            await addSkillAutoFill({ name: skill });
            counts.skills++;
          } catch {
            // continue
          }
        }
      }

      // Certifications
      if (profileData.certifications?.length) {
        for (const cert of profileData.certifications) {
          try {
            await addCertificationAutoFill({
              certification_name: cert.certification_name,
              issuer: cert.issuer,
              start_date: cert.start_date,
              end_date: cert.end_date,
            });
            counts.certifications++;
          } catch {
            // continue
          }
        }
      }

      // Projects
      if (profileData.projects?.length) {
        for (const proj of profileData.projects) {
          try {
            await addProjectAutoFill({
              project_name: proj.project_name,
              role: proj.role,
              technologies: proj.technologies,
              description: proj.description,
              project_link: proj.project_link,
            });
            counts.projects++;
          } catch {
            // continue
          }
        }
      }

      setResult(counts);
      setStep("done");
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process resume");
      setStep("error");
      return false;
    }
  };

  const reset = () => {
    setStep("idle");
    setError(null);
    setResult(null);
  };

  return { step, error, result, resumeId, fill, reset };
}
