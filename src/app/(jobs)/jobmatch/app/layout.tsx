"use client";

import Header from "@/app/_wiring/CollegeHeader";
import Sidebar from "@/app/_wiring/CollegeSidebar";
import { DashboardProvider } from "@/modules/b2c/dashboard/DashboardContext";
import { useMemo, useState } from "react";
import { JobMatchShellContext } from "@/modules/b2c/jobmatch/JobMatchShellContext";

export default function JobMatchAppLayout({ children }: { readonly children: React.ReactNode }) {
  // Results pages hide the sidebar and use the Resume Builder's page background.
  const [focusMode, setFocusMode] = useState(false);
  const shell = useMemo(() => ({ setFocusMode }), []);
  return (
    <DashboardProvider>
      <div className={`flex min-h-screen ${focusMode ? "bg-[#EEF4FC]" : "bg-gray-50"}`}>
        <Header />
        {!focusMode && <Sidebar />}
        <JobMatchShellContext.Provider value={shell}>
        <main
          className="flex-1 mt-14"
          style={{
            marginLeft: focusMode ? 0 : "var(--sidebar-width, 64px)",
            transition: "margin 300ms",
            // "clip", not "hidden": with overflowX "hidden" the CSS overflow
            // spec computes overflowY as "auto" even if it is set to "visible",
            // which turns <main> into its own scroll container. That makes it
            // the containing block for any `position: sticky` descendant (e.g.
            // AnalysisContent's right column), so the sticky `top` offset is
            // measured from <main>'s scrollport, which already starts 56px
            // below the viewport via `mt-14`, and the header's height is
            // double-counted as a ~112px gap above the sticky content. "clip"
            // does not create a scroll container, so the viewport stays the
            // scrolling ancestor.
            overflowX: "clip",
            minWidth: 0,
          }}
        >
          {children}
        </main>
        </JobMatchShellContext.Provider>
      </div>
    </DashboardProvider>
  );
}
