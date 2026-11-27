"use client";
import { ResumeProvider } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { ScoreProvider } from "@/modules/candidate-features/resume-builder/creation/_context/ScoreContext";
import Header from "../../../../components/layout/Header";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { useEffect, Suspense } from "react";
import { DashboardProvider } from "@/modules/b2c/dashboard/DashboardContext";
import { recordResumeVisit } from "@/modules/candidate-features/ats/store/resumeNavMemory";

function BuilderLayoutInner({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const source = searchParams.get("source") ?? undefined;

  // Derive resumeId synchronously so ResumeProvider gets it on first render
  const resumeId = (params?.resumeId && typeof params.resumeId === "string")
    ? params.resumeId
    : undefined;

  // Keep localStorage in sync for components that still read it
  useEffect(() => {
    if (resumeId) {
      localStorage.setItem("current_resume_id", resumeId);
    }
  }, [resumeId]);

  // The editor has no app sidebar, so the sidebar cannot record that the user is here. Record it
  // ourselves: the Resume item reopens the last resume's editor (the list is not remembered: this editor's only way to another
  // feature is Back to the list), for this signed-in account only (read fresh, as the sidebar's restore does). Leaving before the account check answers keeps
  // the visit; a newer resume page replaces it (recordResumeVisit).
  useEffect(() => {
    if (!resumeId) return;
    const path = pathname ?? `/builder/creation/${encodeURIComponent(resumeId)}`;
    recordResumeVisit(path, window.location.search);
  }, [resumeId, pathname, source]);

  return (
    <DashboardProvider>
      <ResumeProvider resumeId={resumeId} source={source}>
        <ScoreProvider>
          <Header />
          {/* The builder is a focused workspace: no app sidebar here (the resume list keeps it). */}
          <div className="flex pt-14 bg-[#f1f6fc]">
            <div className="flex-1 overflow-auto">
              {children}
            </div>
          </div>
        </ScoreProvider>
      </ResumeProvider>
    </DashboardProvider>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <BuilderLayoutInner>{children}</BuilderLayoutInner>
    </Suspense>
  );
}