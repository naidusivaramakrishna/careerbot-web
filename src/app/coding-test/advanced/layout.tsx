import ClientLayout from '@/app/_wiring/DashboardClientLayout';

export default function AdvancedLayout({ children }: { children: React.ReactNode }) {
  return <ClientLayout>{children}</ClientLayout>;
}
