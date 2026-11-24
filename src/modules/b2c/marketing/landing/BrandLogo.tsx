interface BrandLogoProps {
  /** `brand` is blue on light backgrounds; `light` is white on the blue footer. */
  tone?: 'brand' | 'light';
  iconSize?: number;
  textClassName?: string;
  /**
   * The mark's centre disc. `brand` (default) is the brand-blue disc with a white check; `white` is a white disc with a
   * brand-blue check, for a brand-blue background (the footer), where a brand-blue disc would not show.
   */
  disc?: 'brand' | 'white';
}

export default function BrandLogo({ tone = 'brand', iconSize = 30, textClassName = 'text-xl', disc = 'brand' }: BrandLogoProps) {
  const light = tone === 'light';
  const ring = light ? '#fff' : '#2557a7';
  const center = disc === 'white' ? '#fff' : '#2557a7';
  const check = disc === 'white' ? '#2557a7' : '#fff';

  return (
    <span className="flex items-center gap-2">
      <svg width={iconSize} height={iconSize} viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
        <circle cx="18" cy="18" r="16.5" stroke={ring} strokeWidth="2.2" strokeDasharray="8 2.5" />
        <circle cx="18" cy="18" r="11.5" fill={center} stroke={ring} strokeWidth="1.2" />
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
