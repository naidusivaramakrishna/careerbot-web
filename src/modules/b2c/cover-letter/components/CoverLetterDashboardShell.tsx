'use client';

import type { ReactNode } from 'react';
import Header from '@/modules/b2c/app-shell/doors/Header';
import Sidebar from '@/modules/b2c/app-shell/doors/Sidebar';
import { DashboardProvider } from '@/modules/b2c/dashboard/doors/DashboardContext';

export default function CoverLetterDashboardShell({ children }: { children: ReactNode }) {
  return (
    <DashboardProvider>
      <Header />
      <div className="flex h-screen overflow-hidden pt-14" style={{ backgroundColor: '#eef2fb' }}>
        <Sidebar />
        <div
          className="h-[calc(100vh-3.5rem)] flex-1 overflow-y-auto overflow-x-hidden"
          style={{ marginLeft: 'var(--sidebar-width, 64px)', transition: 'margin 300ms' }}
        >
          {children}
        </div>
      </div>
    </DashboardProvider>
  );
}
