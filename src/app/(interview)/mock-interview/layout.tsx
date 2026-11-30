"use client";

import type { CSSProperties } from "react";
import MockSidebar from "@/modules/candidate-features/practice/mock-interview/_components/MockSidebar";
import { MockInterviewProvider } from "@/modules/candidate-features/practice/mock-interview/_context/MockInterviewContext";
import { usePathname } from "next/navigation";
import CollegeFeatureGate from "@/components/college/CollegeFeatureGate";

// Inter Variable is already registered globally via @fontsource-variable in
// src/app/layout.tsx — this just points --font-inter at that family for the
// font-(family-name:--font-inter) utility below.
const INTER_VARIABLE_STYLE = { "--font-inter": "'Inter Variable', sans-serif" } as CSSProperties;

export default function MockInterviewLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isStartingRoute = pathname === "/mock-interview/live/starting";
  const isRoomRoute = /^\/mock-interview\/live\/[^/]+$/.test(pathname) && !isStartingRoute;
  const hideSidebar = isRoomRoute || isStartingRoute;
  const isPrivateMockRoute = pathname !== "/mock-interview";

  return (
    <MockInterviewProvider>
      <div
        data-mock-interview={isPrivateMockRoute ? "private" : undefined}
        style={INTER_VARIABLE_STYLE}
        data-room={isRoomRoute || undefined}
        className="mi-workspace antialiased font-(family-name:--font-inter)"
      >
        <div className="mi-shell">
          {!hideSidebar && <MockSidebar />}
          {/* relative: makes this scroller the containing block for absolutely
              positioned descendants (e.g. sr-only text). Without it they are
              placed against the viewport, escape overflow-hidden above, and
              stretch the document into a blank scroll area below the layout. */}
          <div className="mi-content">
            <CollegeFeatureGate feature="mock_interview">{children}</CollegeFeatureGate>
          </div>
        </div>
      </div>
    </MockInterviewProvider>
  );
}
