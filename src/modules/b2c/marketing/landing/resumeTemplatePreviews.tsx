import { resolveTemplateImageUrl } from '@/modules/foundation/utils/doors/imageUtils';

export type ResumeTemplatePreview = {
  key: string;
  label: string;
  preview: string;
  fallback: string;
};

// Backend-served previews with local thumbnails as a resilient fallback.
export const resumeTemplatePreviews: ResumeTemplatePreview[] = [
  { key: 'software_engineering', label: 'Software Engineering', preview: '/assets/templates/previews/software_engineering_early_career_resume.png', fallback: '/assets/templates/software_engineering.png' },
  { key: 'finance', label: 'Finance', preview: '/assets/templates/previews/finance_early_career_resume.png', fallback: '/assets/templates/finance.png' },
  { key: 'healthcare', label: 'Healthcare', preview: '/assets/templates/previews/healthcare_early_career_resume.png', fallback: '/assets/templates/healthcare.png' },
  { key: 'marketing_creative', label: 'Marketing & Creative', preview: '/assets/templates/previews/marketing_creative_early_career.png', fallback: '/assets/templates/marketing_creative.png' },
  { key: 'legal', label: 'Legal', preview: '/assets/templates/previews/legal_early_career.png', fallback: '/assets/templates/legal.png' },
  { key: 'product_engineering_leadership', label: 'Product & Engineering Leadership', preview: '/assets/templates/previews/product_engineering_leadership_early_career.png', fallback: '/assets/templates/product_engineering_leadership.png' },
];

type TemplatePreviewImgProps = {
  template: ResumeTemplatePreview;
  className: string;
  loading: 'eager' | 'lazy';
};

export function TemplatePreviewImg({ template, className, loading }: TemplatePreviewImgProps) {
  const showFallback = (image: HTMLImageElement) => {
    if (!image.src.endsWith(template.fallback)) image.src = template.fallback;
  };

  return (
    // The preview URL is backend-served and can fail over to a local image at runtime.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolveTemplateImageUrl(template.preview)}
      alt={`${template.label} resume template`}
      draggable={false}
      loading={loading}
      ref={(image) => {
        if (image?.complete && image.naturalWidth === 0) showFallback(image);
      }}
      onError={(event) => showFallback(event.currentTarget)}
      className={className}
    />
  );
}
