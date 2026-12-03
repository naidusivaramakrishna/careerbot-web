import { notFound } from 'next/navigation';
import { getLanguageConfig, SUPPORTED_LANGUAGE_SLUGS } from '@/modules/assessment-runner/coding/languageConfig';
import TopicsCatalogue from './TopicsCatalogue';

export function generateStaticParams() {
  return SUPPORTED_LANGUAGE_SLUGS.map((language) => ({ language }));
}

export default async function AllTopicsPage({
  params,
  searchParams,
}: {
  params: Promise<{ language: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { language } = await params;
  const config = getLanguageConfig(language);
  if (!config) notFound();
  const query = await searchParams;
  return <TopicsCatalogue config={config} query={query} />;
}
