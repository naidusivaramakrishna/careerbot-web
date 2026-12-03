/**
 * Append an AI suggestion into a contentEditable as a list bullet.
 *
 * ONE implementation, imported by every section editor. It used to be copied
 * into seven of them, and all seven carried the same sink:
 *
 *     const text = suggestion.replace(/<[^>]*>/g, '').trim();
 *     el.innerHTML = `<ul><li>${text}</li></ul>`;
 *
 * That regex only matches a '<' that HAS a closing '>', so an unclosed tag
 * survives it byte-for-byte. '<img src=x onerror=alert(document.cookie)' comes
 * out of .replace() unchanged, the template hands it to the HTML parser, and
 * the parser resolves it into a live <img> whose handler fires.
 *
 * The payload path is not theoretical: `suggestion` is AI text derived from an
 * uploaded resume, and the caller writes el.innerHTML straight back into the
 * SAVED resume afterwards, so it persisted rather than lasting one render.
 *
 * Nodes are built, never interpolated. Keeping this in one place is half the
 * fix: seven copies meant seven chances to reintroduce it, and the eighth
 * section someone adds would have copied a vulnerable one.
 */
export function appendSuggestionBullet(el: HTMLElement, suggestion: string): void {
  const text = suggestion.replace(/<[^>]*>/g, '').trim();

  const li = document.createElement('li');
  li.textContent = text;

  // A box that holds exactly one list (and nothing but whitespace around it) keeps that list: the point is appended to it,
  // so a numbered list stays numbered instead of being turned into bullets.
  const lists = Array.from(el.children).filter((child) => child.tagName === 'UL' || child.tagName === 'OL');
  const onlyOneList = lists.length === 1
    && Array.from(el.childNodes).every((node) => node === lists[0] || (node.nodeType === Node.TEXT_NODE && !(node.textContent ?? '').trim()));
  if (onlyOneList) {
    lists[0].appendChild(li);
    return;
  }

  // Everything already in the box becomes list items too. The templates draw a description that has no markup as
  // bullets, but once it holds a <ul> they draw only the list items as bullets and anything outside the list as a
  // plain paragraph. Appending a <ul> after plain text therefore turned the points that were bullets into a
  // paragraph (see toListItems). Nodes are moved or cloned, never re-parsed from a string.
  // A box whose every point came from numbered lists (one wrapped in a <div>, say) stays numbered.
  const { items: existing, ordered } = toListItems(el);
  el.innerHTML = '';
  const list = document.createElement(ordered ? 'ol' : 'ul');
  existing.forEach((item) => list.appendChild(item));
  list.appendChild(li);
  el.appendChild(list);
}

const BLOCK_TAGS = new Set(['DIV', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE']);

const hasText = (node: Node) => (node.textContent ?? '').trim() !== '';

/**
 * The points in a description box, as <li> elements, in order: one per list item, per line of plain text, per <br>
 * separated line (inside a block too) and per block (<div>/<p>). Inline formatting (bold, italic, underline) is kept.
 * Blank lines go. `ordered` is true when every point came from a numbered list (<ol>).
 */
export function toListItems(el: HTMLElement): { items: HTMLLIElement[]; ordered: boolean } {
  const items: HTMLLIElement[] = [];
  let current: HTMLLIElement | null = null;
  // How many points came from <ol> items; the box stays numbered only when that is all of them.
  let numbered = 0;
  const takeListItems = (list: Element) => {
    Array.from(list.children).forEach((child) => {
      if (child.tagName === 'LI' && hasText(child)) {
        items.push(child as HTMLLIElement);
        if (list.tagName === 'OL') numbered += 1;
      }
    });
  };

  const flush = () => {
    if (current && hasText(current)) items.push(current);
    current = null;
  };
  const line = () => (current ??= document.createElement('li'));

  Array.from(el.childNodes).forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      (node.textContent ?? '').split(/\r?\n/).forEach((part, index) => {
        if (index > 0) flush();
        if (part) line().appendChild(document.createTextNode(part));
      });
      return;
    }
    if (!(node instanceof HTMLElement)) return;   // comments and the like

    if (node.tagName === 'BR') {
      flush();
    } else if (node.tagName === 'UL' || node.tagName === 'OL') {
      flush();
      takeListItems(node);
    } else if (BLOCK_TAGS.has(node.tagName)) {
      flush();
      // A block that wraps a list (what contentEditable can produce) contributes the list's items, not one item that
      // holds a nested list.
      let block = document.createElement('li');
      const closeBlock = () => {
        if (hasText(block)) items.push(block);
        block = document.createElement('li');
      };
      Array.from(node.childNodes).forEach((child) => {
        if (child instanceof HTMLElement && (child.tagName === 'UL' || child.tagName === 'OL')) {
          closeBlock();
          takeListItems(child);
        } else if (child instanceof HTMLElement && child.tagName === 'BR') {
          closeBlock();   // a line break inside a block ends that point, as it does outside one
        } else {
          block.appendChild(child.cloneNode(true));
        }
      });
      closeBlock();
    } else {
      line().appendChild(node.cloneNode(true));   // inline formatting
    }
  });
  flush();

  // Whitespace left at the edges of a typed line is not part of the point.
  items.forEach((item) => {
    const first = item.firstChild;
    const last = item.lastChild;
    if (first && first.nodeType === Node.TEXT_NODE) first.textContent = (first.textContent ?? '').replace(/^\s+/, '');
    if (last && last.nodeType === Node.TEXT_NODE) last.textContent = (last.textContent ?? '').replace(/\s+$/, '');
  });
  return { items, ordered: numbered > 0 && numbered === items.length };
}

/**
 * Replace a contentEditable's content with an AI suggestion as plain paragraph text.
 *
 * For fields the templates print as a paragraph (the Professional Summary), where
 * wrapping the suggestion in a list would print a bullet the template never draws.
 * The text goes in through textContent, so it is never parsed as HTML (same reason
 * appendSuggestionBullet builds its nodes instead of interpolating them).
 */
export function setSuggestionParagraph(el: HTMLElement, suggestion: string): void {
  el.textContent = suggestion.replace(/<[^>]*>/g, '').trim();
}
