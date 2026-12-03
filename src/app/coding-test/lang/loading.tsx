import { PracticeRouteLoading } from '../_components/PracticeLoadingSkeleton';
import { LanguageHomeSkeleton } from './[language]/loading';
import { TopicQuestionsSkeleton } from './[language]/[topic]/loading';

// Shown on a language switch (/coding-test/lang/<a>/... to /coding-test/lang/<b>/...): the skeleton of the page being opened.
export default function LangLoading() {
  return <PracticeRouteLoading language={<LanguageHomeSkeleton />} topic={<TopicQuestionsSkeleton />} />;
}
