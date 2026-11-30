"use client";
import { usePathname } from "next/navigation";
import { VideoRecordingProvider } from "@/modules/assessment-runner/kit/VideoRecordingContext";
import { DashboardProvider } from "@/modules/b2c/dashboard/DashboardContext";
import CommunicationHeader from "@/modules/candidate-features/practice/communication/components/CommunicationHeader";
import LandingNavbar from "@/modules/b2c/marketing/landing/LandingNavbar";
import CollegeFeatureGate from "@/components/college/CollegeFeatureGate";

export default function CommunicationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isLandingPage = pathname === "/communication";

  // All communication pages: h-screen flex-col keeps everything within viewport, no browser scroll
  return (
    <DashboardProvider>
      <VideoRecordingProvider>
        <div className={`antialiased font-sans h-screen flex flex-col overflow-hidden`}>
          {isLandingPage ? <LandingNavbar /> : <CommunicationHeader />}
          <div className={`flex-1 min-h-0 ${isLandingPage ? "overflow-auto" : "overflow-hidden"}`}>
            <CollegeFeatureGate feature="english_assessment">{children}</CollegeFeatureGate>
          </div>
        </div>
      </VideoRecordingProvider>
    </DashboardProvider>
  );

  // Old layout with global Sidebar + Header (kept for reference)
  // const pathname = usePathname();
  // const showLayout = pathname === "/communication" || pathname === "/communication/sections";
  // if (showLayout) return (
  //   <DashboardProvider>
  //     <VideoRecordingProvider>
  //       <div className={`antialiased font-sans`}>
  //         <Header />
  //         <div className="flex pt-14 bg-gray-50">
  //           <Sidebar />
  //           <div className="flex-1 overflow-auto min-h-screen" style={{ marginLeft: "var(--sidebar-width, 64px)", transition: "margin 300ms" }}>{children}</div>
  //         </div>
  //       </div>
  //     </VideoRecordingProvider>
  //   </DashboardProvider>
  // );
}
