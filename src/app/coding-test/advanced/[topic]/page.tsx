import { notFound } from 'next/navigation';
import AdvancedQuestions from './AdvancedQuestions';

interface Props {
  params: Promise<{ topic: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AdvancedTopicPage({ params, searchParams }: Props) {
  const { topic } = await params;
  const query = await searchParams;
  let topicName = '';
  try {
    topicName = decodeURIComponent(topic);
  } catch { /* a malformed escape (a lone "%") is a 404, not a 500 */ }
  if (!topicName) notFound();
  return <AdvancedQuestions topicName={topicName} query={query} />;
}
