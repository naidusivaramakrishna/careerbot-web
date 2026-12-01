import { notFound } from 'next/navigation';
import { getLanguageConfig, SUPPORTED_LANGUAGE_SLUGS } from '@/modules/assessment-runner/coding/languageConfig';
import LanguageHome from './LanguageHome';

export function generateStaticParams() {
  return SUPPORTED_LANGUAGE_SLUGS.map((language) => ({ language }));
}

export default async function LanguageHomePage({
  params,
}: {
  params: Promise<{ language: string }>;
}) {
  const { language } = await params;
  const config = getLanguageConfig(language);
  if (!config) notFound();
  return <LanguageHome config={config} />;
}
