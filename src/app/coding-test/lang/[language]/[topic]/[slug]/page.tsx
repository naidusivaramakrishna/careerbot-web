import { notFound } from 'next/navigation';
import { getLanguageConfig } from '@/modules/assessment-runner/coding/languageConfig';
import PracticeWorkspace from './PracticeWorkspace';

export default async function ProblemWorkspacePage({
  params,
}: {
  params: Promise<{ language: string; topic: string; slug: string }>;
}) {
  const { language, topic, slug } = await params;
  const config = getLanguageConfig(language);
  if (!config) notFound();
  return (
    <PracticeWorkspace
      config={config}
      topicName={decodeURIComponent(topic)}
      topicSegment={topic}
      slug={slug}
    />
  );
}
