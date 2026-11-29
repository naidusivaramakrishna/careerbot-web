import { createHiddenStore } from "./hiddenStore";

/** The section content a user unchecked in the editor (keys made by sectionContent.ts), per resume. */

/** Fired (in this tab) when a resume's unchecked content changes, so the editor and the preview follow at once. */
export const HIDDEN_CONTENT_EVENT = "hidden-content-changed";

const store = createHiddenStore("hiddenContent", HIDDEN_CONTENT_EVENT);

export const hiddenContentKey = store.keyFor;
export const peekHiddenContent = store.peek;
export const setContentHidden = store.set;
export const useHiddenContent = store.useHidden;
