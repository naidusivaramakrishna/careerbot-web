'use client';

import Link from 'next/link';
import LandingShell from './LandingShell';
import BuildResumeButton from './BuildResumeButton';
import TemplateShowcase from './TemplateShowcase';
import HomeHero from './home/HomeHero';
import ToolsOverview from './home/ToolsOverview';
import FeatureRow, { primaryButton, secondaryButton } from './home/FeatureRow';
import HowItWorks from './home/HowItWorks';
import HomeFaq from './home/HomeFaq';
import HomeCTA from './home/HomeCTA';
import { AtsScanMock, CodeMock, CoverLetterMock, InterviewMock, JobsMock, MockTestMock } from './home/mockups';

// The main landing page (`/`): the whole platform, one section per header menu in the same order. Routes match the header
// menus. The Resume Builder's own page is `/builder`.
export default function MainLandingPage() {
  return (
    <LandingShell>
      {({ onRequireLogin, onOpenSignup }) => (
        <>
          <HomeHero onOpenSignup={onOpenSignup} />
          <ToolsOverview />

          <FeatureRow
            id="resume-tools"
            icon="resume-builder"
            category="Resume Tools"
            title="Build a resume that passes the ATS"
            description="Create a professional resume with guided editing and AI writing suggestions, enhance the one you already have, and scan it against any job description to see exactly what recruiters and ATS systems will notice."
            points={['AI-powered writing suggestions', 'Instant ATS score with a detailed breakdown', 'Find and fix missing keywords']}
            chips={[
              { label: 'Resume Builder', href: '/builder', icon: 'resume-builder' },
              { label: 'Resume Enhancer', href: '/ats', icon: 'resume-enhancer' },
              { label: 'ATS Scanner', href: '/ats', icon: 'ats-scanner' },
              { label: 'Templates', href: '/browse-templates', icon: 'templates' },
            ]}
            actions={
              <>
                <BuildResumeButton onRequireLogin={onRequireLogin} className={primaryButton}>
                  Build Your Resume
                </BuildResumeButton>
                <Link href="/ats" className={secondaryButton}>
                  Scan My Resume
                </Link>
              </>
            }
            visual={<AtsScanMock />}
          />

          <TemplateShowcase onRequireLogin={onRequireLogin} paddingClassName="py-14 lg:py-[84px]" />

          <FeatureRow
            id="mock-interview"
            icon="technical-round"
            category="Mock Interview"
            title="Practice interviews with an AI interviewer"
            description="Rehearse the rounds you will actually face. Answer real questions, get instant feedback on clarity, depth and structure, and keep your key topics handy for quick revision."
            points={['Technical, managerial and HR rounds', 'A full technical round with live coding questions', 'Interview notes for quick revision']}
            chips={[
              { label: 'Technical', href: '/prep/technical', icon: 'technical-round' },
              { label: 'Managerial', href: '/prep/managerial', icon: 'managerial-round' },
              { label: 'HR', href: '/prep/hr', icon: 'hr-round' },
              { label: 'Technical + Coding', href: '/mock-interview', icon: 'technical-coding' },
              { label: 'Notes', href: '/prep/notes', icon: 'interview-notes' },
            ]}
            actions={
              <Link href="/mock-interview" className={primaryButton}>
                Start Mock Interview
              </Link>
            }
            visual={<InterviewMock />}
            reverse
          />

          <FeatureRow
            id="mock-test"
            tone="tint"
            icon="aptitude"
            category="Mock Test"
            title="Get exam-ready with timed mock tests"
            description="Practice with real exam-style questions under a timer. Test your numerical ability, aptitude, reasoning, communication and subject knowledge, then see where to improve."
            points={['Timed tests with instant results', 'Arithmetic, aptitude, reasoning and more', 'Subject-wise technical tests']}
            chips={[
              { label: 'Arithmetic', href: '/mock-test/custom?category=arithmetic', icon: 'arithmetic' },
              { label: 'Aptitude', href: '/mock-test/custom?category=aptitude', icon: 'aptitude' },
              { label: 'Communication', href: '/communication', icon: 'communication' },
              { label: 'Reasoning', href: '/mock-test/custom?category=reasoning', icon: 'reasoning' },
              { label: 'Technical', href: '/mock-test/custom?category=technical', icon: 'technical' },
            ]}
            actions={
              <Link href="/mock-test" className={primaryButton}>
                Take a Mock Test
              </Link>
            }
            visual={<MockTestMock />}
          />

          <FeatureRow
            id="coding-practice"
            icon="technical-coding"
            category="Coding Practice"
            title="Sharpen your coding, one problem at a time"
            description="Solve problems from the basics to advanced levels, run your code against test cases and build the problem-solving habits that technical interviews look for."
            points={['Problems from basic to advanced', 'Run and check against test cases', 'Python, Java, C and C++']}
            chips={[
              { label: 'Python', href: '/coding-test/problems?language=python', icon: 'python' },
              { label: 'Java', href: '/coding-test/problems?language=java', icon: 'java' },
              { label: 'C', href: '/coding-test/problems?language=c', icon: 'c' },
              { label: 'C++', href: '/coding-test/problems?language=cpp', icon: 'cpp' },
            ]}
            actions={
              <Link href="/coding-test/problems?language=python" className={primaryButton}>
                Start Coding
              </Link>
            }
            visual={<CodeMock />}
            reverse
          />

          <FeatureRow
            id="cover-letter"
            tone="tint"
            icon="ai-cover-letter"
            category="Cover Letter"
            title="Write a cover letter that fits the job"
            description="Generate a personalized cover letter matched to your resume and the job description in seconds, choose the tone that suits you, and edit every line before you send it."
            points={['Matched to the role and company', 'Choose your tone and edit freely', 'Professionally designed templates']}
            chips={[
              { label: 'AI Cover Letter Writer', href: '/cover-letter/new', icon: 'ai-cover-letter' },
              { label: 'Cover Letter Templates', href: '/cover-letter#templates', icon: 'cover-letter-templates' },
            ]}
            actions={
              <Link href="/cover-letter/new" className={primaryButton}>
                Write a Cover Letter
              </Link>
            }
            visual={<CoverLetterMock />}
          />

          <FeatureRow
            id="jobs"
            icon="job-search"
            category="Jobs"
            title="Find roles that match your skills"
            description="Explore the latest openings from top companies and get personalized matches based on your profile and skills, so you spend your time on roles you can actually win."
            points={['Fresh openings from top companies', 'A match score for every role', 'Discover roles that fit your career goals']}
            chips={[
              { label: 'Job Search', href: '/jobs', icon: 'job-search' },
              { label: 'Job Match', href: '/jobmatch', icon: 'job-match' },
            ]}
            actions={
              <>
                <Link href="/jobs" className={primaryButton}>
                  Search Jobs
                </Link>
                <Link href="/jobmatch" className={secondaryButton}>
                  Find My Matches
                </Link>
              </>
            }
            visual={<JobsMock />}
            reverse
          />

          <HowItWorks />
          <HomeFaq />
          <HomeCTA onOpenSignup={onOpenSignup} />
        </>
      )}
    </LandingShell>
  );
}
