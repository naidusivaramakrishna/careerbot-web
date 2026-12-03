import { notFound } from 'next/navigation';
import AdvancedWorkspace from './AdvancedWorkspace';

export default async function AdvancedProblemPage({
  params,
}: {
  params: Promise<{ topic: string; slug: string }>;
}) {
  const { topic, slug } = await params;
  let topicName = '';
  try {
    topicName = decodeURIComponent(topic);
  } catch { /* a malformed escape (a lone "%") is a 404, not a 500 */ }
  if (!topicName) notFound();
  return (
    <AdvancedWorkspace
      topicName={topicName}
      topicSegment={encodeURIComponent(topicName)}
      slug={slug}
    />
  );
}
