import AdvancedQuestions from './AdvancedQuestions';

interface Props {
  params: Promise<{ topic: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AdvancedTopicPage({ params, searchParams }: Props) {
  const { topic } = await params;
  const query = await searchParams;
  const topicName = decodeURIComponent(topic);
  return <AdvancedQuestions topicName={topicName} query={query} />;
}
