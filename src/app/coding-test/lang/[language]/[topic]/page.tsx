import { notFound } from 'next/navigation';
import { CANONICAL_TOPIC_NAMES, getLanguageConfig } from '@/modules/assessment-runner/coding/languageConfig';
import TopicQuestions from './TopicQuestions';

export default async function TopicQuestionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ language: string; topic: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { language, topic } = await params;
  const config = getLanguageConfig(language);
  if (!config) notFound();
  let topicName = '';
  try {
    topicName = decodeURIComponent(topic);
  } catch {
    // a malformed escape (e.g. a lone "%") is an unknown topic: 404, not a 500
  }
  if (!CANONICAL_TOPIC_NAMES.has(topicName)) notFound();
  const query = await searchParams;
  return <TopicQuestions config={config} topicName={topicName} query={query} />;
}
