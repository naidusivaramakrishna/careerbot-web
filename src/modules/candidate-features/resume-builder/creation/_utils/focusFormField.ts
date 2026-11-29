/** The attribute that draws the highlight on the field a pencil opened (globals.css). */
export const EDIT_TARGET_ATTRIBUTE = "data-edit-target";

/** Any field a user types into, for a pencil that opens a whole entry: its form's first field. */
export const FIRST_FIELD =
  'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([readonly]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"]';

const FRAMES = 60;

/** "label=Degree": the field under the form's label that starts with "Degree". */
const BY_LABEL = "label=";
const CONTROL = 'input:not([type="hidden"]):not([type="checkbox"]), textarea, select, [contenteditable="true"], button';

function fieldLabelled(form: HTMLElement, name: string): HTMLElement | null {
  const wanted = name.toLowerCase();
  const label = Array.from(form.querySelectorAll("label"))
    .find((element) => (element.textContent ?? "").replace(/\*/g, "").trim().toLowerCase().startsWith(wanted));
  // The control is next to its label, or inside the block around both
  for (let holder = label?.parentElement; holder && holder !== form; holder = holder.parentElement) {
    const control = holder.querySelector<HTMLElement>(CONTROL);
    if (control) return control;
  }
  return null;
}

/**
 * Puts the cursor in the field `selector` of the open section editor, at the end of its text, with a highlighted
 * border until the cursor leaves it. The form may still be mounting (a template's own fields appear a render later, an
 * entry's form after its editor opens it), so it is looked for over a number of frames, starting after `delay` ms.
 * Returns a function that stops looking.
 */
export function focusFormField(selector: string = FIRST_FIELD, delay = 0): () => void {
  let frame = 0;
  let tries = 0;
  const look = () => {
    const form = document.querySelector<HTMLElement>(".inline-section-editor");
    const field = selector.startsWith(BY_LABEL)
      ? form && fieldLabelled(form, selector.slice(BY_LABEL.length))
      : form?.querySelector<HTMLElement>(selector);
    if (!field) {
      if ((tries += 1) < FRAMES) frame = window.requestAnimationFrame(look);
      return;
    }
    // The phone number sits in a box with the country code: the box carries the border
    const framed: HTMLElement = field.closest<HTMLElement>("[data-phone-field]") ?? field;
    framed.setAttribute(EDIT_TARGET_ATTRIBUTE, "true");
    field.addEventListener("blur", () => framed.removeAttribute(EDIT_TARGET_ATTRIBUTE), { once: true });
    field.scrollIntoView?.({ block: "center", behavior: "smooth" });
    field.focus({ preventScroll: true });
    moveCursorToEnd(field);
  };
  const timer = window.setTimeout(() => { frame = window.requestAnimationFrame(look); }, delay);
  return () => {
    window.clearTimeout(timer);
    window.cancelAnimationFrame(frame);
  };
}

function moveCursorToEnd(field: HTMLElement): void {
  try {
    if (field.isContentEditable || field.getAttribute("contenteditable") === "true") {
      const range = document.createRange();
      range.selectNodeContents(field);
      range.collapse(false);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    } else if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      field.setSelectionRange(field.value.length, field.value.length);
    }
  } catch {
    // email, date and some other input types have no text cursor to move; focus is enough
  }
}
