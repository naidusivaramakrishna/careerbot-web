"use client";

import Header from "@/app/_wiring/CollegeHeader";
import Sidebar from "@/app/_wiring/CollegeSidebar";
import { Toaster } from "sonner";
import { DashboardProvider } from "@/modules/b2c/dashboard/DashboardContext";

export default function TrackerLayout({
  children,
}: {
  readonly children: React.ReactNode;
}) {
  return (
    <DashboardProvider>
      <Sidebar />
      <Header />
      <div
        className="pt-14 min-h-screen transition-[margin] duration-300"
        style={{ backgroundColor: "#eef2fb", marginLeft: "var(--sidebar-width, 64px)" }}
      >
        {children}
        <Toaster richColors position="bottom-right" />
      </div>
    </DashboardProvider>
  );
}
