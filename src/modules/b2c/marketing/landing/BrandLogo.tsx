interface BrandLogoProps {
  /** `brand` is blue on light backgrounds; `light` is white on the blue footer. */
  tone?: 'brand' | 'light';
  iconSize?: number;
  textClassName?: string;
}

export default function BrandLogo({ tone = 'brand', iconSize = 30, textClassName = 'text-xl' }: BrandLogoProps) {
  const light = tone === 'light';
  const mark = light ? '#fff' : '#2557a7';
  const check = light ? '#2557a7' : '#fff';

  return (
    <span className="flex items-center gap-2">
      <svg width={iconSize} height={iconSize} viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
        <circle cx="18" cy="18" r="16.5" stroke={mark} strokeWidth="1.8" strokeDasharray="4 3" />
        <circle cx="18" cy="18" r="11.5" fill={mark} />
        <path d="M12.8 18.4l3.8 3.8 6.8-7.6" stroke={check} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span
        className={`whitespace-nowrap font-bold leading-none tracking-tight ${textClassName} ${light ? 'text-white' : 'text-[#2557a7]'}`}
      >
        CareerBOT
      </span>
    </span>
  );
}
