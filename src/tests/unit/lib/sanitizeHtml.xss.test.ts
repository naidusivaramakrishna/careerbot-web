/**
 * Invariant: resume rich text keeps only the toolbar's formatting tags; no
 * script, event handler, dangerous URL or embedded document survives either
 * sanitizer.
 *
 * Added with the dompurify 3.4.12 -> 3.4.17 upgrade (ADO 2894, PR #375): the
 * upgrade had no automated XSS check. Both paths are covered: sanitizeHtml
 * (SafeHTML + rendered templates) and setSafeInnerHTML (contentEditable
 * editors).
 */
import { describe, expect, it } from "vitest";
import { sanitizeHtml } from "@/modules/foundation/utils/sanitizeHtml";
import { setSafeInnerHTML } from "@/modules/foundation/utils/setSafeInnerHTML";

const PAYLOADS: Array<[string, string]> = [
  ["script tag", 'Hello<script>alert(1)</script>'],
  ["img onerror", '<img src=x onerror="alert(1)">Hello'],
  ["svg onload", '<svg onload="alert(1)"><circle/></svg>Hello'],
  ["javascript: link", '<a href="javascript:alert(1)">Hello</a>'],
  ["iframe srcdoc", '<iframe srcdoc="<script>alert(1)</script>"></iframe>Hello'],
  ["object data", '<object data="javascript:alert(1)"></object>Hello'],
  ["embed", '<embed src="data:text/html,<script>alert(1)</script>">Hello'],
  ["style expression", '<style>body{background:url(javascript:alert(1))}</style>Hello'],
  ["onclick on allowed tag", '<b onclick="alert(1)">Hello</b>'],
  ["style attribute", '<span style="background:url(javascript:alert(1))">Hello</span>'],
  ["nested mXSS", '<p><svg><p><style><img src=x onerror=alert(1)></style></p></svg></p>Hello'],
  ["math mXSS", '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>Hello'],
];

const DANGER = [/<script/i, /onerror/i, /onload/i, /onclick/i, /javascript:/i, /<iframe/i, /<object/i, /<embed/i, /<style/i, /srcdoc/i, /<svg/i, /<math/i, /style=/i];

function renderSanitized(html: string): string {
  const el = document.createElement("div");
  setSafeInnerHTML(el, html);
  return el.innerHTML;
}

describe.each([
  ["sanitizeHtml", sanitizeHtml],
  ["setSafeInnerHTML", renderSanitized],
] as const)("%s blocks XSS payloads", (_name, clean) => {
  it.each(PAYLOADS)("%s", (_label, payload) => {
    const out = clean(payload);
    for (const pattern of DANGER) {
      expect(out).not.toMatch(pattern);
    }
  });
});

describe.each([
  ["sanitizeHtml", sanitizeHtml],
  ["setSafeInnerHTML", renderSanitized],
] as const)("%s keeps legitimate formatting", (_name, clean) => {
  it("keeps bold, italic, strong, em and lists", () => {
    const html = "<p><b>Lead</b> <i>engineer</i> <strong>Java</strong> <em>AWS</em></p><ul><li>One</li><li>Two</li></ul>";
    expect(clean(html)).toBe(html);
  });

  it("keeps line breaks and plain text", () => {
    expect(clean("Line one<br>Line two")).toBe("Line one<br>Line two");
  });

  it("drops attributes even on allowed tags", () => {
    expect(clean('<span class="x" id="y">Text</span>')).toBe("<span>Text</span>");
  });
});

describe("sanitizeHtml edge cases", () => {
  it("returns an empty string for null and undefined", () => {
    expect(sanitizeHtml(null)).toBe("");
    expect(sanitizeHtml(undefined)).toBe("");
  });

  it("keeps the visible text of a removed script payload", () => {
    expect(sanitizeHtml("Hello<script>alert(1)</script>")).toBe("Hello");
  });
});
