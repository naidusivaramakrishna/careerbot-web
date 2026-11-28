import { createHiddenStore } from "./hiddenStore";

/** The personal details a user unchecked in the editor (field keys such as "phone"), per resume. */

/** Fired (in this tab) when a resume's unchecked details change, so the editor and the preview follow at once. */
export const HIDDEN_PERSONAL_EVENT = "hidden-personal-fields-changed";

const store = createHiddenStore("hiddenPersonalFields", HIDDEN_PERSONAL_EVENT);

export const hiddenPersonalKey = store.keyFor;
export const peekHiddenPersonal = store.peek;
export const setPersonalHidden = store.set;
export const useHiddenPersonal = store.useHidden;
