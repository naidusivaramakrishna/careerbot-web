"use client";

import NotesSidebar from "@/modules/candidate-features/practice/prep/_components/NotesSidebar";
import { MockInterviewProvider } from "@/modules/candidate-features/practice/mock-interview/_context/MockInterviewContext";
import { DashboardProvider } from "@/modules/b2c/dashboard/DashboardContext";
import Sidebar from "@/app/_wiring/CollegeSidebar";
import Header from "@/app/_wiring/CollegeHeader";
import { usePathname } from "next/navigation";
import CollegeFeatureGate from "@/components/college/CollegeFeatureGate";

export default function NotesLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLandingPage = pathname === "/prep";

  return (
    <DashboardProvider>
      <MockInterviewProvider>
        {isLandingPage ? (
          <div className="min-h-screen bg-white antialiased">
            {children}
          </div>
        ) : (
        <div className="antialiased">
          <Sidebar />
          <Header />
          <div
            className="pt-14 min-h-screen bg-gray-50"
            style={{ marginLeft: "var(--sidebar-width, 56px)" }}
          >
            <NotesSidebar />
            <CollegeFeatureGate feature="mock_interview">{children}</CollegeFeatureGate>
          </div>
        </div>
        )}
      </MockInterviewProvider>
    </DashboardProvider>
  );
}
