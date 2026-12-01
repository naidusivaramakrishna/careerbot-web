import AdvancedWorkspace from './AdvancedWorkspace';

export default async function AdvancedProblemPage({
  params,
}: {
  params: Promise<{ topic: string; slug: string }>;
}) {
  const { topic, slug } = await params;
  return (
    <AdvancedWorkspace
      topicName={decodeURIComponent(topic)}
      topicSegment={topic}
      slug={slug}
    />
  );
}
