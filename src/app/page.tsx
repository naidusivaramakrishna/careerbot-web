import type { Metadata } from 'next';
import { MainLandingPage } from '@/modules/b2c/marketing';

export const metadata: Metadata = {
  title: 'CareerBOT - AI Resume Builder, Mock Interviews, Mock Tests, Coding Practice & Jobs',
  description:
    'Build an ATS-friendly resume, practice mock interviews and tests, sharpen your coding, write cover letters and find matching jobs - all in one place.',
};

// The main landing page: the whole platform. The Resume Builder's own home page is `/builder`.
export default function Home() {
  return <MainLandingPage />;
}
