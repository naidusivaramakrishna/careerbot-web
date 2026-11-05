import type { CSSProperties } from 'react';
import Image from 'next/image';
import FeatureCopy from './FeatureCopy';
import { Bold, ChevronRight, Italic, Link2, List, ListOrdered, Sparkles, Underline, X } from 'lucide-react';

const points = ['Guided editing with helpful tips', 'Add standard or custom sections', 'AI-powered writing suggestions'];

const suggestions = [
  ['Results-driven Software Developer with 3+ years of', 'experience in building scalable web applications using', 'Java, Python, and modern front-end technologies.'],
  ['Detail-oriented Software Developer skilled in full-stack', 'development, creating user-centric and high-performance', 'web applications.'],
  ['Passionate Software Developer with strong problem-', 'solving skills and experience in designing and delivering', 'scalable software solutions.'],
];

// The two popups are drawn as live markup over the (blurred) screenshot so their text stays sharp. Everything is
// sized in cqw against a 544px-wide frame (the screenshot's native size), so the overlay scales with the image.
const q = (px: number) => `${(px / 5.44).toFixed(3)}cqw`;
const at = (left: number, top: number, width?: number, height?: number): CSSProperties => ({
  position: 'absolute',
  left: q(left),
  top: q(top),
  ...(width !== undefined && { width: q(width) }),
  ...(height !== undefined && { height: q(height) }),
});
const text = (size: number, lineHeight: number): CSSProperties => ({ fontSize: q(size), lineHeight: q(lineHeight) });
const cardShadow = '0 0 0 1px #fff, 0 6px 16px rgba(37, 87, 167, 0.14)';

function EditorPopup() {
  return (
    <div style={{ ...at(21, 174, 257, 108), borderRadius: q(8), boxShadow: cardShadow }} className="bg-white">
      <span style={{ ...at(7, 5), ...text(7.2, 14) }} className="font-semibold text-gray-900">Summary</span>
      <span
        style={{ ...at(199, 6, 51, 15), borderRadius: q(2.5), gap: q(2.5) }}
        className="flex items-center justify-center bg-[#2557a7] font-medium text-white"
      >
        <Sparkles style={{ width: q(6.5), height: q(6.5) }} strokeWidth={2} aria-hidden="true" />
        <span style={text(6, 8)}>AI Writer</span>
      </span>

      <div style={at(0, 23, 257, 19)} className="bg-[#f6f8fc]">
        {[Bold, Italic, Underline, List, ListOrdered, Link2].map((Icon, i) => (
          <Icon
            key={i}
            style={{ ...at([14, 30, 46, 63, 79, 97][i], 6.5), width: q(6), height: q(6) }}
            strokeWidth={2.2}
            className="text-gray-700"
            aria-hidden="true"
          />
        ))}
      </div>

      <div style={{ ...at(7.5, 43, 242, 47.5), borderRadius: q(2.5), borderWidth: q(0.6), padding: `${q(5)} ${q(8)}` }} className="border-[#dbe0ea] bg-white text-gray-800">
        <p style={text(7.7, 12)} className="whitespace-nowrap">
          Motivated and detail oriented Software Developer
          <br />
          with experience in building web applications. Skilled
          <br />
          in Java, Python and front-end technologies.
        </p>
      </div>
      <span style={{ ...at(222, 94), ...text(6.2, 7) }} className="text-gray-500">123/1000</span>
    </div>
  );
}

function SuggestionsPopup() {
  return (
    <div style={{ ...at(284.5, 90, 193, 175.5), borderRadius: q(8), boxShadow: cardShadow }} className="bg-white">
      <Sparkles style={{ ...at(8.5, 8), width: q(9), height: q(9) }} strokeWidth={1.8} className="text-[#2557a7]" aria-hidden="true" />
      <span style={{ ...at(25.5, 6), ...text(7, 13) }} className="font-semibold text-gray-900">AI Suggestions</span>
      <X style={{ ...at(176.5, 9.5), width: q(6), height: q(6) }} strokeWidth={2} className="text-gray-600" aria-hidden="true" />

      {suggestions.map((lines, i) => (
        <div
          key={i}
          style={{ ...at(6.5, 24.5 + i * 40, 179.5, 36), borderRadius: q(3.5), borderWidth: q(0.6), padding: `${q(4.5)} ${q(7.5)}` }}
          className={i === 0 ? 'border-[#b8cdf0] bg-[#ecf3fe]' : 'border-[#e2e6ee] bg-white'}
        >
          <p style={text(5.7, 8.7)} className="whitespace-nowrap text-gray-800">
            {lines.map((line, n) => (
              <span key={n}>
                {n > 0 && <br />}
                {line}
              </span>
            ))}
          </p>
          <ChevronRight style={{ ...at(168, 15.5), width: q(5), height: q(5) }} strokeWidth={2.4} className="text-gray-600" aria-hidden="true" />
        </div>
      ))}

      <span
        style={{ ...at(6.5, 147.5, 179.5, 21), borderRadius: q(3.5), ...text(7.2, 21) }}
        className="block bg-[#2557a7] text-center font-semibold text-white"
      >
        Use This Suggestion
      </span>
    </div>
  );
}

// One row of FeatureShowcase. Columns are proportional to the shared container (measured from the Figma frame:
// copy block starts at 2% and the screenshot at 52.5% of the container width).
export default function BuildWithAI() {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[52.5%_minmax(0,1fr)] lg:gap-x-0">
      <div className="lg:pl-[3.81%] lg:pr-6">
        <FeatureCopy
          title="Build &amp; edit your resume with AI"
          body="Create a professional resume with guided editing. Add standard or custom sections, get AI-powered writing suggestions, and follow helpful tips as you improve your content. Preview your resume in real time as you make changes."
          points={points}
        />
      </div>

      <div
        role="img"
        aria-label="Resume builder with an AI Suggestions panel open beside the summary editor"
        className="relative w-full max-w-[544px] select-none [container-type:inline-size] lg:w-[92.4%]"
      >
        <Image
          src="/assets/landing/images/build-edit-with-ai.png"
          alt=""
          width={544}
          height={332}
          sizes="(min-width: 1024px) 44vw, 100vw"
          className="h-auto w-full"
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <EditorPopup />
          <SuggestionsPopup />
        </div>
      </div>
    </div>
  );
}
