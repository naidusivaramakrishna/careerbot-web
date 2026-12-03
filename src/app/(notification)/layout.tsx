"use client";

import Header from "@/app/_wiring/CollegeHeader";
import Sidebar from "@/app/_wiring/CollegeSidebar";
import { DashboardProvider } from "@/modules/b2c/dashboard/DashboardContext";

export default function NotificationLayout({ children }: { children: React.ReactNode }) {
  return (
    <DashboardProvider>
      <Sidebar />
      <Header />
      <div
        className="pt-14 min-h-screen bg-gray-50 transition-[margin] duration-300"
        style={{ marginLeft: "var(--sidebar-width, 64px)" }}
      >
        {children}
      </div>
    </DashboardProvider>
  );
}
