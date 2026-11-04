import type { Metadata } from 'next';
import { ResumeLandingPage } from '@/modules/b2c/marketing';

export const metadata: Metadata = {
  title: 'AI Resume Builder - CareerBOT',
  description:
    'Create a professional, ATS-friendly resume with guided editing, AI-powered writing suggestions and easy customization.',
};

// Resume Builder home: the same page as `/`, with the same header and footer.
export default function ResumeBuilderPage() {
  return <ResumeLandingPage />;
}
