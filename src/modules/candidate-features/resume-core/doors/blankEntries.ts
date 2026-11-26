// Split door of candidate-features/resume-core (AB#3663, AB#3717; hasEntryContent AB#3850, develop2 #636): only withoutBlankEntries, LIST_SECTION_KEYS and hasEntryContent, so importing it pulls in one leaf, not the module.
export { LIST_SECTION_KEYS } from '../blankEntries';
export { withoutBlankEntries } from '../blankEntries';
export { hasEntryContent } from '../blankEntries';
