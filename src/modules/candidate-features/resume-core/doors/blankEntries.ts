// Split door of candidate-features/resume-core (AB#3663, AB#3717): only withoutBlankEntries and LIST_SECTION_KEYS, so importing it pulls in one leaf, not the module.
export { LIST_SECTION_KEYS } from '../blankEntries';
export { withoutBlankEntries } from '../blankEntries';
