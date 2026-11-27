import type { ComponentType } from "react";
import JobMatchTemplateCatalogue from "./JobMatchTemplateCatalogue";
import { JOBMATCH_CATALOGUES, getJobMatchCatalogue, type JobMatchCatalogueSpec } from "./jobMatchCatalogues";
import type { JobMatchTemplateProps } from "./useResolvedResumeData";

export interface JobMatchTemplateDef {
  key: string;
  label: string;
  description: string;
  Component: ComponentType<JobMatchTemplateProps>;
  catalogue: JobMatchCatalogueSpec;
}

/**
 * The default/first-ever template — a user who never opens the picker
 * still sees a real catalogue (Amber), the closest continuity with the
 * bespoke look this feature originally had. See AnalysisContent.tsx's
 * download handler: every pick, including this default, now applies its
 * catalogue consistently, so preview and download never disagree.
 */
export const DEFAULT_TEMPLATE_KEY = "amber";

export const JOBMATCH_TEMPLATES: Record<string, JobMatchTemplateDef> = Object.fromEntries(
  JOBMATCH_CATALOGUES.map((catalogue) => [
    catalogue.key,
    {
      key: catalogue.key,
      label: catalogue.label,
      description: catalogue.description,
      Component: (props: JobMatchTemplateProps) => (
        <JobMatchTemplateCatalogue {...props} catalogue={catalogue} />
      ),
      catalogue,
    } satisfies JobMatchTemplateDef,
  ])
);

export function getJobMatchTemplate(key: string | undefined | null): JobMatchTemplateDef {
  return JOBMATCH_TEMPLATES[key ?? ""] ?? JOBMATCH_TEMPLATES[DEFAULT_TEMPLATE_KEY];
}

export { getJobMatchCatalogue };
