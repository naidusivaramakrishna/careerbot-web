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
  const topicName = decodeURIComponent(topic);
  if (!CANONICAL_TOPIC_NAMES.has(topicName)) notFound();
  const query = await searchParams;
  return <TopicQuestions config={config} topicName={topicName} query={query} />;
}
