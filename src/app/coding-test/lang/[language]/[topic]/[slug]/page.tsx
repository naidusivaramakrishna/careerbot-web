import { notFound } from 'next/navigation';
import { CANONICAL_TOPIC_NAMES, getLanguageConfig } from '@/modules/assessment-runner/coding/languageConfig';
import PracticeWorkspace from './PracticeWorkspace';

export default async function ProblemWorkspacePage({
  params,
}: {
  params: Promise<{ language: string; topic: string; slug: string }>;
}) {
  const { language, topic, slug } = await params;
  const config = getLanguageConfig(language);
  if (!config) notFound();
  // The topic page's rule: a malformed escape (a lone "%") or a topic that is not a canonical one is a 404, not a 500.
  let topicName = '';
  try {
    topicName = decodeURIComponent(topic);
  } catch { /* unknown topic below */ }
  if (!CANONICAL_TOPIC_NAMES.has(topicName)) notFound();
  return (
    <PracticeWorkspace
      config={config}
      topicName={topicName}
      topicSegment={encodeURIComponent(topicName)}
      slug={slug}
    />
  );
}
