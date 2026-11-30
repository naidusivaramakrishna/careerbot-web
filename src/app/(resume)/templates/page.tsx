"use client";

import { Suspense, useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Search, LayoutTemplate, Sparkles, User, ChevronLeft, ChevronRight } from 'lucide-react';
import { getTemplatesForRegion, getTemplateCategories, type TemplateResponse } from '@/modules/candidate-features/resume-core/resumeApi';
import { createCataloguePersister } from '@/modules/candidate-features/resume-builder/templates/_utils/cataloguePersister';
import logger from '@/modules/foundation/logger/logger';
import CategorySidebar from '@/modules/candidate-features/resume-builder/templates/_components/CategorySidebar';
import DomainTemplatesModal from '@/modules/candidate-features/resume-builder/templates/_components/DomainTemplatesModal';
import DomainCard from '@/modules/candidate-features/resume-builder/templates/_components/DomainCard';
import { Skeleton } from '@/modules/foundation/ui/Skeleton';
import { STYLE_CATALOGUES, CATALOGUE_LAYOUT_MAP } from '@/modules/candidate-features/resume-builder/creation/_utils/templateStyles';
import type { HeaderLayout } from '@/modules/candidate-features/resume-builder/creation/_utils/templateStyles';
import CatalogueThumbnail, { CATALOGUE_PALETTES, CODE_THUMBNAIL_CATALOGUES } from '@/modules/candidate-features/resume-builder/browse-templates/_components/CatalogueThumbnail';
import { DOMAIN_DISPLAY_NAMES } from '@/modules/candidate-features/resume-builder/browse-templates/_data/constants';
import Template1 from '@/modules/candidate-features/resume-builder/templates/Template1';
import { type ResumeData, type ResumeStyle } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';
import { RESUME_BODY_FONT_SIZE, RESUME_NAME_FONT_SIZE, RESUME_SECTION_HEADING_FONT_SIZE } from '@/modules/candidate-features/resume-builder/creation/_utils/typography';
import { useCatalogues } from '@/modules/candidate-features/resume-core/hooks/useCatalogues';

const DOMAIN_NAMES: Record<string, string> = {
  core_engineering: 'Core Engineering',
  software_engineering: 'Software Engineering',
  healthcare: 'Healthcare',
  finance: 'Finance',
  education: 'Education',
  cybersecurity: 'Cybersecurity',
  electronics_and_vlsi: 'Electronics & VLSI',
  government_standard: 'Government Standard',
  legal: 'Legal',
  logistics_warehouse_operations: 'Logistics & Warehouse Operations',
  marine_merchant_navy: 'Marine & Merchant Navy',
  research_scholar: 'Research Scholar',
  sales_business_development: 'Sales & Business Development',
  customer_support_service: 'Customer Support & Account Management',
  product_engineering_leadership: 'Product & Engineering Leadership',
  marketing_creative: 'Marketing & Creative',
  operations_management: 'Operations & Management',
  human_resources: 'Human Resources & Talent'
};

import { DOMAIN_FAMILY_IMAGES, FALLBACK_TEMPLATE_IMAGE } from '@/modules/candidate-features/resume-builder/templates/_constants/templateImages';
import { resolveTemplateImageUrl } from '@/modules/foundation/utils/imageUtils';
import { DEFAULT_RESUME_REGION, RESUME_REGIONS, getSavedResumeRegion, saveResumeRegion, type ResumeRegion } from '@/modules/candidate-features/resume-core/resumeRegion';
import { trackRegionSave } from '@/modules/candidate-features/resume-core/resumeRegion';
import { applyRegionToAllResumes } from '@/modules/candidate-features/resume-core/doors/regionSync';
import { TemplatePreviewRenderer } from '@/modules/candidate-features/resume-core/components/templates';

const TRUST_BADGES = ['100% ATS Friendly', '18 Industries', '100+ Templates'];

// What each region changes in an export. Shown under the region picker.
const REGION_NOTES: Record<ResumeRegion, string> = {
  us: 'US resumes: Letter page. Dates show as month and year. No photo or date of birth.',
  uk: 'UK CVs: A4 page, a Personal Statement. No photo or date of birth. Degree classification is shown instead of numeric marks.',
  india: 'India resumes: A4 page. Date of birth and nationality appear only if you fill them in. Government templates end with a declaration.',
};

interface DomainModal {
  domainFamily: string;
  domainKey: string;
  domainName: string;
}

function TemplatesPageContent() {
  const searchParams = useSearchParams();
  const urlResumeId = searchParams.get("resumeId") || undefined;
  const urlSource = searchParams.get("source") || undefined;
  const isFromJobMatch = urlSource === 'jobmatch';
  const [categories, setCategories] = useState<string[]>([]);
  const [templates, setTemplates] = useState<TemplateResponse[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('Catalogues');
  // The server render has no localStorage, so start on the default and read the saved
  // region after mount; reading it in the initializer made the first client render differ
  // from the server HTML (hydration mismatch) for a saved US/UK pick.
  const [resumeRegion, setResumeRegion] = useState<ResumeRegion>(DEFAULT_RESUME_REGION);
  // True while a pick is being applied to every resume (the region buttons wait for it).
  const [regionBusy, setRegionBusy] = useState(false);
  const [regionLoaded, setRegionLoaded] = useState(false);
  useEffect(() => {
    setResumeRegion(getSavedResumeRegion());
    setRegionLoaded(true);
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [selectedDomainModal, setSelectedDomainModal] = useState<DomainModal | null>(null);
  const [loading, setLoading] = useState(true);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [selectedCatalogue, setSelectedCatalogue] = useState<string>('galaxy');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 12;
  // Per-catalogue section-header background / accent colour (only meaningful for code-thumbnail catalogues).
  const [hoverBg, setHoverBg] = useState<Record<string, string | undefined>>({});
  const [selectedBg, setSelectedBg] = useState<Record<string, string | undefined>>({});
  const [pendingCatalogue, setPendingCatalogue] = useState<string | null>(null);
  const [pendingColor, setPendingColor] = useState<string | null>(null);
  // One-step Undo: the style before the last confirmed choice, and the colours
  // that choice may have changed (the previous style's and the chosen one's).
  const [previousSelection, setPreviousSelection] = useState<{ catalogue: string; colors: Record<string, string | undefined> } | null>(null);
  const [catalogueSearchQuery, setCatalogueSearchQuery] = useState('');

  // Fetch catalogues from API
  const { catalogues, getCataloguesMap } = useCatalogues();

  // Use API catalogues with fallback to hardcoded STYLE_CATALOGUES during migration.
  // Only API keys with a local style are listed: previews (buildStyleForCatalogue)
  // and the export's catalogue template_id come from STYLE_CATALOGUES.
  const renderableApiCatalogues = catalogues.length > 0
    ? Object.fromEntries(Object.entries(getCataloguesMap()).filter(([key]) => key in STYLE_CATALOGUES))
    : {};
  const cataloguesMap = Object.keys(renderableApiCatalogues).length > 0 ? renderableApiCatalogues : STYLE_CATALOGUES;

  // Live preview state
  const [showLivePreview, setShowLivePreview] = useState(false);
  const [liveResumeData, setLiveResumeData] = useState<ResumeData | null>(null);
  const liveSectionOrder = ['Personal Info', 'Professional Summary', 'Skills', 'Work Experience', 'Projects', 'Education', 'Certifications'];
  const [cardScale, setCardScale] = useState(0.26);
  const cardScaleRef = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    setCardScale(node.offsetWidth / 595);
  }, []);

  const hasUserData = !!(liveResumeData?.personalInfo?.fullname || liveResumeData?.workExperience?.length);

  useEffect(() => {
    // Load all localStorage-dependent state after hydration to avoid SSR mismatch
    const savedCatalogue = localStorage.getItem('selected_catalogue');
    if (savedCatalogue) setSelectedCatalogue(savedCatalogue);

    const result: Record<string, string | undefined> = {};
    for (const key of Object.keys(CATALOGUE_PALETTES)) {
      const saved = localStorage.getItem(`selected_color_${key}`);
      if (saved) result[key] = saved;
    }
    const legacy = localStorage.getItem('selected_section_bg');
    if (legacy && !result.eclipse) result.eclipse = legacy;
    if (Object.keys(result).length > 0) setSelectedBg(result);

    const savedResume = localStorage.getItem('resumeData');
    if (savedResume) {
      try { setLiveResumeData(JSON.parse(savedResume)); } catch { }
    }
  }, []);

  const buildStyleForCatalogue = useCallback((key: string): ResumeStyle => {
    // API catalogues have no ResumeStyle-shaped `style`; use the local definition.
    const s = STYLE_CATALOGUES[key]?.style || STYLE_CATALOGUES.galaxy.style;
    const density = (typeof window !== 'undefined' ? localStorage.getItem('selected_density') : null) || s.lineSpacing || '1.45';
    const font = (typeof window !== 'undefined' ? localStorage.getItem('selected_font') : null) || s.fontFamily || 'arial';
    const savedColor = selectedBg[key] ?? CATALOGUE_PALETTES[key]?.defaultColor;
    const accent = savedColor || (s as Record<string, string | undefined>).accentColor;
    return {
      fontFamily: font,
      nameFontSize: RESUME_NAME_FONT_SIZE,
      headingFontSize: RESUME_SECTION_HEADING_FONT_SIZE,
      bodyFontSize: RESUME_BODY_FONT_SIZE,
      bold: false,
      italic: false,
      lineSpacing: density,
      headingColor: s.headingColor || '#1A1A1A',
      bodyColor: s.bodyColor || '#4b5563',
      accentColor: key !== 'eclipse' ? accent : undefined,
      sectionHeaderBg: key === 'eclipse' ? (savedColor || '#dbeafe') : undefined,
    };
  }, [selectedBg]);

  const getLayoutVariant = (key: string): HeaderLayout => {
    const catalogue = STYLE_CATALOGUES[key];
    return (CATALOGUE_LAYOUT_MAP[catalogue?.template_id || 'clean_simple'] as HeaderLayout) || 'centered';
  };

  const persistColorForBuilder = useCallback((catalogueKey: string, color: string | undefined) => {
    // Eclipse's chosen colour drives `selected_section_bg` (the builder reads it for the
    // classic-formal section-header background). Other catalogues persist per-key only.
    if (catalogueKey === 'eclipse') {
      if (color) localStorage.setItem('selected_section_bg', color);
      else localStorage.removeItem('selected_section_bg');
    }
  }, []);

  const [persistToResume] = useState(() =>
    createCataloguePersister((err) => logger.warn(`Failed to apply catalogue via API: ${err}`))
  );

  // From JobMatch the pick is handed back through the URL only. Nothing is
  // written to the Builder's localStorage or to the resume itself (JobMatch
  // resumes share the Builder's `resumes` collection), so the Builder is
  // untouched. A hard navigation, not router.push: a soft one restored
  // JobMatch's stale router-cached page and landed on view=results.
  // A custom colour confirmed with it goes back too, as JobMatch's accent colour.
  const returnToJobMatch = useCallback((catalogueKey: string, color?: string) => {
    window.location.href = `/jobmatch/app?view=details&appliedCatalogue=${encodeURIComponent(catalogueKey)}${color ? `&appliedColor=${encodeURIComponent(color)}` : ''}`;
  }, []);

  const handleCatalogueSelect = (key: string) => {
    setPendingCatalogue(key);
  };

  const confirmCatalogueSelection = useCallback(() => {
    if (!pendingCatalogue) return;

    if (isFromJobMatch) {
      returnToJobMatch(pendingCatalogue);
      return;
    }

    setPreviousSelection({ catalogue: selectedCatalogue, colors: { [selectedCatalogue]: selectedBg[selectedCatalogue] } });
    setSelectedCatalogue(pendingCatalogue);
    localStorage.setItem('selected_catalogue', pendingCatalogue);
    persistColorForBuilder(pendingCatalogue, selectedBg[pendingCatalogue]);

    const confirmedCatalogue = pendingCatalogue;
    setPendingCatalogue(null);

    // Success notification
    toast.success(`${cataloguesMap[confirmedCatalogue]?.label} selected!`, {
      description: 'Your resume style has been updated',
    });

    if (urlResumeId) {
      persistToResume(urlResumeId, confirmedCatalogue, urlSource === 'enhanced');
    }

    // Automatically switch to showing industry templates after catalogue selection
    setSelectedCategory('All');
  }, [pendingCatalogue, selectedCatalogue, selectedBg, urlResumeId, urlSource, isFromJobMatch, returnToJobMatch, cataloguesMap, persistColorForBuilder, persistToResume]);

  const cancelCatalogueSelection = () => {
    setPendingCatalogue(null);
    setPendingColor(null);
  };

  const undoLastSelection = () => {
    if (previousSelection) {
      const { catalogue, colors } = previousSelection;
      setSelectedCatalogue(catalogue);
      setSelectedBg(prev => ({ ...prev, ...colors }));
      localStorage.setItem('selected_catalogue', catalogue);
      // Restore every colour the undone choice changed; no saved colour means
      // the catalogue's default, so the stored one is removed.
      for (const [key, color] of Object.entries(colors)) {
        if (color) localStorage.setItem(`selected_color_${key}`, color);
        else localStorage.removeItem(`selected_color_${key}`);
        persistColorForBuilder(key, color);
      }
      if (urlResumeId) persistToResume(urlResumeId, catalogue, urlSource === 'enhanced');
      setPreviousSelection(null);
      toast.success('Undone! Back to previous style');
    }
  };

  const handleColorPick = (catalogueKey: string, color: string) => {
    setPendingCatalogue(catalogueKey);
    setPendingColor(color);
  };

  const confirmColorSelection = useCallback(() => {
    if (!pendingCatalogue || !pendingColor) return;

    if (isFromJobMatch) {
      // Eclipse's colour is a section background (see persistColorForBuilder), not an accent colour.
      returnToJobMatch(pendingCatalogue, pendingCatalogue === 'eclipse' ? undefined : pendingColor);
      return;
    }

    setPreviousSelection({
      catalogue: selectedCatalogue,
      colors: { [pendingCatalogue]: selectedBg[pendingCatalogue], [selectedCatalogue]: selectedBg[selectedCatalogue] },
    });
    setSelectedCatalogue(pendingCatalogue);
    setSelectedBg(prev => ({ ...prev, [pendingCatalogue]: pendingColor }));
    localStorage.setItem('selected_catalogue', pendingCatalogue);
    localStorage.setItem(`selected_color_${pendingCatalogue}`, pendingColor);
    persistColorForBuilder(pendingCatalogue, pendingColor);

    const confirmedCatalogue = pendingCatalogue;
    setPendingCatalogue(null);
    setPendingColor(null);

    // Success notification
    toast.success(`${cataloguesMap[confirmedCatalogue]?.label} with custom color selected!`, {
      description: 'Your resume style has been updated',
    });

    if (urlResumeId) {
      persistToResume(urlResumeId, confirmedCatalogue, urlSource === 'enhanced');
    }

    // Automatically switch to showing industry templates after colour selection
    setSelectedCategory('All');
  }, [pendingCatalogue, pendingColor, selectedCatalogue, selectedBg, urlResumeId, urlSource, isFromJobMatch, returnToJobMatch, cataloguesMap, persistColorForBuilder, persistToResume]);

  // Keyboard support: Enter to confirm, Escape to cancel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!pendingCatalogue) return;
      // Enter on a focused modal button (e.g. Cancel) is that button's own click.
      const onModalButton = e.target instanceof HTMLButtonElement && !!e.target.closest('[data-confirm-modal]');
      if (e.key === 'Enter' && !onModalButton) {
        e.preventDefault();
        pendingColor ? confirmColorSelection() : confirmCatalogueSelection();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelCatalogueSelection();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingCatalogue, pendingColor, confirmColorSelection, confirmCatalogueSelection]);

  // Reset pagination when category or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, searchQuery]);

  // Fetch categories on mount
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        setCategoriesLoading(true);
        const cats = await getTemplateCategories();
        setCategories(cats);
        logger.debug('Templates: categories fetched', { count: cats.length });
      } catch (err) {
        logger.error('Templates: failed to fetch categories', err);
        setCategories([]);
      } finally {
        setCategoriesLoading(false);
      }
    };
    fetchCategories();
  }, []);

  const isCataloguesView = selectedCategory === 'Catalogues';

  // Fetch every template once (client groups them into domain cards and filters by category).
  // Fetching only the selected category would hide other categories from search.
  // Skip fetch for Catalogues view (template style selection)
  useEffect(() => {
    // Wait for the saved region, so the first fetch is not an India one that a second fetch replaces.
    if (!regionLoaded) return;
    // A region change starts a new fetch; an older one that finishes later must not
    // replace the newer region's previews.
    let stale = false;
    const fetchTemplates = async () => {
      try {
        setLoading(true);

        // Skip fetching for Catalogues view - user selects template style, not browse templates
        if (isCataloguesView) {
          setTemplates([]);
          setLoading(false);
          return;
        }

        const allTemplates = await getTemplatesForRegion(resumeRegion);
        if (stale) return;

        logger.debug('Templates: fetched all templates', {
          count: allTemplates.length,
        });

        setTemplates(allTemplates);
      } catch (err) {
        if (stale) return;
        logger.error('Templates: failed to fetch templates', err);
        setTemplates([]);
      } finally {
        if (!stale) setLoading(false);
      }
    };

    fetchTemplates();
    return () => {
      stale = true;
    };
  }, [isCataloguesView, resumeRegion, regionLoaded]);

  // Debounce search query to avoid filtering on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300); // 300ms debounce

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Group templates by domain family and domain
  const groupedTemplates = useMemo(() => {
    const groups: Record<string, Record<string, TemplateResponse[]>> = {};

    templates.forEach((template) => {
      const family = ((template as unknown) as Record<string, unknown>).domain_family as string || 'other';
      const applicableDomains = ((template as unknown) as Record<string, unknown>).applicable_domains as string[] || [];

      if (!groups[family]) {
        groups[family] = {};
      }

      // Add template to each applicable domain
      if (applicableDomains.length > 0) {
        applicableDomains.forEach((domain) => {
          if (!groups[family][domain]) {
            groups[family][domain] = [];
          }
          groups[family][domain].push(template);
        });
      } else {
        if (!groups[family]['general']) {
          groups[family]['general'] = [];
        }
        groups[family]['general'].push(template);
      }
    });

    return groups;
  }, [templates]);

  // Filter templates by category (domain family) and search query (uses debounced query)
  const filteredTemplates = templates.filter((template) => {
    // Filter by domain family when browsing a category. A search looks across all categories.
    if (selectedCategory !== 'All' && !debouncedSearchQuery.trim()) {
      const family = ((template as unknown) as Record<string, unknown>).domain_family as string || 'other';
      if (family !== selectedCategory) {
        return false;
      }
    }

    // Filter by search query (debounced)
    const query = debouncedSearchQuery.toLowerCase();
    if (!query) return true; // If no search query, show all (already filtered by category)

    const name = (template.name || '').toLowerCase();
    const subtitle = (template.subtitle || '').toLowerCase();

    // Match by name or subtitle only. Descriptions are not searched: nearly every
    // template's description mentions "education", so a search for Education matched
    // almost all templates.
    const matchesBasicInfo =
      name.includes(query) ||
      subtitle.includes(query);

    // Also search by domain names (e.g., "Civil Engineering", "Mechanical Engineering")
    const applicableDomains = ((template as unknown) as Record<string, unknown>).applicable_domains as string[] || [];
    const matchesDomain = applicableDomains.some(domain => {
      const displayName = (DOMAIN_DISPLAY_NAMES[domain] || domain).toLowerCase();
      return displayName.includes(query);
    });

    return matchesBasicInfo || matchesDomain;
  });

  // Group filtered templates by domain (uses debounced search query)
  const filteredGroupedTemplates = useMemo(() => {
    const groups: Record<string, Record<string, TemplateResponse[]>> = {};
    const query = debouncedSearchQuery.toLowerCase();

    // Check if search query matches a family name (e.g., "Core Engineering")
    const matchingFamilyKey = Object.entries(DOMAIN_NAMES).find(
      ([, familyName]) => familyName.toLowerCase().includes(query)
    )?.[0];

    filteredTemplates.forEach((template) => {
      const family = ((template as unknown) as Record<string, unknown>).domain_family as string || 'other';
      const applicableDomains = ((template as unknown) as Record<string, unknown>).applicable_domains as string[] || [];
      // A template the search found by its own text stays in all of its domains.
      const matchesTemplateText = !!query && [template.name, template.subtitle, template.description]
        .some((text) => (text || '').toLowerCase().includes(query));

      if (!groups[family]) {
        groups[family] = {};
      }

      if (applicableDomains.length > 0) {
        applicableDomains.forEach((domain) => {
          const displayName = (DOMAIN_DISPLAY_NAMES[domain] || domain).toLowerCase();

          // If no search query, or the template's own text matches, show all its domains
          if (!query || matchesTemplateText) {
            if (!groups[family][domain]) {
              groups[family][domain] = [];
            }
            groups[family][domain].push(template);
          }
          // If search matches family name, show all domains in that family
          else if (matchingFamilyKey && family === matchingFamilyKey) {
            if (!groups[family][domain]) {
              groups[family][domain] = [];
            }
            groups[family][domain].push(template);
          }
          // If search matches domain name, only show that domain
          else if (displayName.includes(query)) {
            if (!groups[family][domain]) {
              groups[family][domain] = [];
            }
            groups[family][domain].push(template);
          }
        });
      } else {
        if (!groups[family]['general']) {
          groups[family]['general'] = [];
        }
        groups[family]['general'].push(template);
      }
    });

    return groups;
  }, [filteredTemplates, debouncedSearchQuery]);

  const openDomainModal = (family: string, domain: string) => {
    setSelectedDomainModal({
      domainFamily: family,
      domainKey: domain,
      domainName: DOMAIN_DISPLAY_NAMES[domain] || domain,
    });
  };

  // Filter catalogues by search query
  const filteredCatalogues = useMemo(() => {
    if (!catalogueSearchQuery.trim()) return Object.entries(cataloguesMap);

    const query = catalogueSearchQuery.toLowerCase();
    return Object.entries(cataloguesMap).filter(([, catalogue]) =>
      catalogue.label.toLowerCase().includes(query) ||
      catalogue.description.toLowerCase().includes(query)
    );
  }, [catalogueSearchQuery, cataloguesMap]);

  // Paginate results when showing "All Templates"
  const paginatedGroupedTemplates = useMemo(() => {
    if (selectedCategory !== 'All') {
      return filteredGroupedTemplates;
    }

    const allEntries = Object.entries(filteredGroupedTemplates).filter(([family]) => family !== 'other');
    const totalDomainCards = allEntries.reduce((sum, [, domains]) => sum + Object.keys(domains).length, 0);
    const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
    const endIdx = startIdx + ITEMS_PER_PAGE;

    let currentIdx = 0;
    const paginatedResult: typeof filteredGroupedTemplates = {};

    for (const [family, domains] of allEntries) {
      const familyDomainCount = Object.keys(domains).length;

      if (currentIdx + familyDomainCount > startIdx && currentIdx < endIdx) {
        const paginatedDomains: Record<string, TemplateResponse[]> = {};

        for (const [domain, templates] of Object.entries(domains)) {
          if (currentIdx >= startIdx && currentIdx < endIdx) {
            paginatedDomains[domain] = templates;
          }
          currentIdx++;

          if (currentIdx >= endIdx) break;
        }

        if (Object.keys(paginatedDomains).length > 0) {
          paginatedResult[family] = paginatedDomains;
        }
      } else {
        currentIdx += familyDomainCount;
      }

      if (currentIdx >= endIdx) break;
    }

    return paginatedResult;
  }, [filteredGroupedTemplates, selectedCategory, currentPage]);

  // Calculate total pages
  const totalPages = useMemo(() => {
    if (selectedCategory !== 'All') {
      return 1;
    }

    const allEntries = Object.entries(filteredGroupedTemplates).filter(([family]) => family !== 'other');
    const totalDomainCards = allEntries.reduce((sum, [, domains]) => sum + Object.keys(domains).length, 0);
    return Math.ceil(totalDomainCards / ITEMS_PER_PAGE);
  }, [filteredGroupedTemplates, selectedCategory]);

  return (
    <div className="min-h-screen bg-[#f8fafc] text-gray-900 overflow-x-hidden">

      {/* ── Hero ──────────────────────────────────────────────── */}
      <div className="relative overflow-hidden pt-10 pb-16 px-6">
        <div className="absolute inset-0 bg-linear-to-br from-blue-50 via-white to-teal-50/60" />
        <div className="absolute -top-32 -right-32 w-[550px] h-[550px] bg-gradient-to-bl from-blue-100/70 to-transparent rounded-full blur-3xl" />
        <div className="absolute -bottom-20 -left-20 w-[400px] h-[400px] bg-gradient-to-tr from-teal-100/60 to-transparent rounded-full blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-indigo-50/60 rounded-full blur-3xl" />

        <div className="max-w-7xl mx-auto relative">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-blue-50 border border-blue-100 rounded-full text-xs font-semibold text-[#2257a7] mb-5 shadow-sm">
            <Sparkles className="w-3.5 h-3.5" />
            ATS-Optimized · Professional · 100+ Templates
          </div>

          <h1 className="text-5xl lg:text-6xl font-extrabold tracking-tight mb-5 leading-[1.08]">
            <span className="text-gray-900">Find your </span>
            <span className="bg-linear-to-r from-[#2257a7] via-[#1a6abf] to-[#0d9488] bg-clip-text text-transparent">
              perfect resume style
            </span>
          </h1>

          <p className="text-lg text-slate-500 max-w-xl leading-relaxed mb-7">
            Beautiful templates for every industry and career level. Pick a colour theme, select your domain, and build in minutes.
          </p>

          <div className="flex flex-wrap items-center gap-5">
            {TRUST_BADGES.map(badge => (
              <div key={badge} className="flex items-center gap-2 text-sm text-slate-500">
                <div className="w-5 h-5 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                  <div className="w-2 h-2 rounded-full bg-emerald-500" />
                </div>
                {badge}
              </div>
            ))}
          </div>
        </div>
      </div>


      {/* ── Search + Content unified rail ─────────────────────── */}
      <div className="max-w-7xl mx-auto px-6">

        {/* Search */}
        <div className="py-8 bg-linear-to-b from-white to-[#f8fafc] border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#2257a7] bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
                <span className="w-1.5 h-1.5 bg-[#2257a7] rounded-full animate-pulse" />
                {selectedCategory === 'Catalogues' ? 'Choose a Style' : 'Browse Templates'}
              </div>
              <span className="text-sm font-semibold text-slate-700">
                {selectedCategory === 'Catalogues' ? 'Pick a colour theme' : 'Select your industry & career level'}
              </span>
              {/* Undo shows in every view: a confirm switches to the industry view. */}
              {previousSelection && (
                <button
                  onClick={undoLastSelection}
                  className="ml-auto flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-semibold hover:bg-slate-50 transition-colors"
                  title="Undo to previous catalogue"
                >
                  ↶ Undo
                </button>
              )}
            </div>

            {/* The industry search filters industry templates only; the Catalogues
              view has its own catalogue search below. */}
            {selectedCategory !== 'Catalogues' && (
              <>
                <div className="relative group max-w-2xl">
                  <div className="absolute inset-0 bg-linear-to-r from-blue-400/15 to-teal-400/15 rounded-xl opacity-0 group-focus-within:opacity-100 transition-opacity duration-300 blur-lg -m-1" />
                  <div className="relative flex items-center bg-white rounded-xl shadow-sm ring-1 ring-slate-200 group-focus-within:ring-[#2257a7]/50 group-focus-within:shadow-md transition-all duration-200">
                    <Search className="absolute left-3.5 w-4 h-4 text-slate-400 group-focus-within:text-[#2257a7] transition-colors" />
                    <input
                      data-testid="template-search-input"
                      type="text"
                      placeholder="Search by role, industry, or template..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-10 pr-9 py-3 bg-transparent border-0 focus:outline-none text-slate-900 placeholder-slate-400 text-sm"
                    />
                    {searchQuery && (
                      <button
                        data-testid="clear-search-btn"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 w-5 h-5 flex items-center justify-center rounded-full bg-slate-200 hover:bg-slate-300 text-slate-500 hover:text-slate-700 transition-colors"
                        aria-label="Clear search"
                      >
                        <span className="text-xs font-bold leading-none">✕</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 mt-3">
                  <span className="text-xs text-slate-400 font-medium mt-1">Try:</span>
                  {['Software Engineer', 'Healthcare', 'Finance', 'Legal', 'Education'].map(q => (
                    <button
                      key={q}
                      data-testid={`quick-search-${q.toLowerCase().replace(/\s+/g, '-')}`}
                      onClick={() => setSearchQuery(q)}
                      className="text-xs px-3 py-1.5 rounded-full bg-white border border-slate-200 text-slate-600 hover:border-[#2257a7] hover:text-[#2257a7] transition-colors font-medium shadow-sm"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* ── Resume region (page size and optional personal details in exports) ── */}
        <div className="flex items-center gap-3 pt-6 px-1">
          <span className="text-xs font-semibold text-slate-500">Resume region</span>
          <div className="inline-flex rounded-full border border-slate-200 bg-white p-0.5">
            {RESUME_REGIONS.map((r) => (
              <button
                key={r.value}
                type="button"
                data-testid={`region-${r.value}`}
                disabled={regionBusy}
                onClick={() => {
                  setResumeRegion(r.value);
                  saveResumeRegion(r.value);
                  // One region for every resume: the saved resumes take the pick too. Tracked, so an export waits
                  // for it, and the buttons stay disabled until it settles so a newer pick cannot overlap it.
                  setRegionBusy(true);
                  const all = applyRegionToAllResumes(r.value);
                  trackRegionSave(all);
                  void all.finally(() => setRegionBusy(false));
                }}
                className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors ${resumeRegion === r.value ? 'bg-[#2257a7] text-white' : 'text-slate-600 hover:text-[#2257a7]'}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <p data-testid="region-note" className="pt-2 px-1 text-xs text-slate-500 max-w-3xl">{REGION_NOTES[resumeRegion]}</p>

        {/* ── Content area ──────────────────────────────────────── */}
        <div className="flex gap-6 py-8">
          <div className="shrink-0">
            <CategorySidebar
              categories={categories}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              loading={categoriesLoading}
            />
          </div>

          <div className="flex-1 min-w-0">
            {selectedCategory === 'Catalogues' && (
              <div>
                {/* Search and Controls */}
                <div className="mb-8 space-y-4">
                  <div className="flex items-center gap-3">
                    {selectedCatalogue && cataloguesMap[selectedCatalogue] && (
                      <div className="hidden md:flex items-center gap-2.5 px-4 py-2.5 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 rounded-xl text-sm font-semibold text-[#2257a7] shadow-sm">
                        <span>{cataloguesMap[selectedCatalogue]?.label}</span>
                        <span className="text-blue-300">selected</span>
                      </div>
                    )}
                    <button
                      onClick={() => setShowLivePreview(v => !v)}
                      className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-all ${showLivePreview
                        ? 'bg-[#2257a7] text-white border-[#2257a7] shadow-sm'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-800'
                        }`}
                    >
                      <User className="w-3.5 h-3.5" />
                      {showLivePreview ? 'Your Data' : 'Preview with Your Data'}
                    </button>
                  </div>

                  {/* Search Input for Catalogues */}
                  <div className="relative max-w-md">
                    <input
                      type="text"
                      placeholder="Search catalogues..."
                      value={catalogueSearchQuery}
                      onChange={(e) => setCatalogueSearchQuery(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2257a7] focus:border-transparent"
                    />
                    {catalogueSearchQuery && (
                      <button
                        onClick={() => setCatalogueSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-5">
                  {filteredCatalogues.map(([key, catalogue]) => {
                    const isSelected = selectedCatalogue === key;
                    const hasCodeThumbnail = CODE_THUMBNAIL_CATALOGUES.has(key);
                    const paletteInfo = CATALOGUE_PALETTES[key];
                    const colorForThumbnail = hoverBg[key] ?? selectedBg[key] ?? paletteInfo?.defaultColor ?? catalogue.default_color;
                    const primarySwatch = catalogue.accent_swatches?.[0] || catalogue.swatches?.[0] || '#000000';

                    const isFirst = Object.keys(STYLE_CATALOGUES).indexOf(key) === 0;
                    return (
                      <div key={key} className="group flex flex-col">
                        <div
                          data-testid={`catalogue-card-${key}`}
                          className="relative rounded-2xl overflow-hidden cursor-pointer transition-all duration-300"
                          style={{
                            boxShadow: isSelected
                              ? `0 0 0 2.5px ${primarySwatch}, 0 16px 48px ${primarySwatch}30`
                              : '0 1px 6px rgba(0,0,0,0.07)',
                            transform: isSelected ? 'translateY(-3px)' : undefined,
                          }}
                          onClick={() => handleCatalogueSelect(key)}
                        >
                          <div className="relative w-full bg-slate-50 p-3 group-hover:bg-slate-100/80 transition-colors duration-200">
                            <div
                              ref={isFirst ? cardScaleRef : undefined}
                              className="relative w-full bg-white rounded-xl shadow-sm overflow-hidden transition-transform duration-300 group-hover:scale-[1.01]"
                              style={{ aspectRatio: '3/4' }}
                            >
                              {showLivePreview && liveResumeData ? (
                                <>
                                  <div
                                    style={{
                                      position: 'absolute',
                                      top: 0,
                                      left: 0,
                                      width: '595px',
                                      transform: `scale(${cardScale})`,
                                      transformOrigin: 'top left',
                                      pointerEvents: 'none',
                                    }}
                                  >
                                    <Template1
                                      data={liveResumeData}
                                      style={buildStyleForCatalogue(key)}
                                      layoutVariant={getLayoutVariant(key)}
                                      region={resumeRegion}
                                      sectionOrder={liveSectionOrder}
                                    />
                                  </div>
                                  {!hasUserData && (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/70 backdrop-blur-sm">
                                      <User className="w-6 h-6 text-slate-300 mb-1" />
                                      <p className="text-[10px] text-slate-400 font-medium text-center px-3">Build your resume to preview here</p>
                                    </div>
                                  )}
                                </>
                              ) : (
                                <CatalogueThumbnail catalogueKey={key} fallbackImage={FALLBACK_TEMPLATE_IMAGE} customColor={colorForThumbnail} />
                              )}
                            </div>

                            {isSelected && (
                              <div
                                className="absolute top-4 right-4 w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold shadow-lg"
                                style={{ backgroundColor: primarySwatch }}
                              >
                                ✓
                              </div>
                            )}

                            <div className="absolute inset-3 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-end justify-center pb-3 pointer-events-none">
                              <div
                                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
                                style={{ backgroundColor: isSelected ? primarySwatch : '#1e293b' }}
                              >
                                {isSelected ? '✓ Selected' : 'Select Style'}
                              </div>
                            </div>
                          </div>

                          <div className="px-3 py-2.5 bg-white border-t border-slate-100 flex items-center justify-between gap-2">
                            {hasCodeThumbnail && paletteInfo ? (
                              <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                {paletteInfo.palette.slice(0, 5).map(color => {
                                  const isSel = selectedBg[key] === color || (!selectedBg[key] && color === paletteInfo.defaultColor);
                                  return (
                                    <button
                                      key={color}
                                      aria-label={`Select colour ${color}`}
                                      onMouseEnter={() => setHoverBg(prev => ({ ...prev, [key]: color }))}
                                      onMouseLeave={() => setHoverBg(prev => ({ ...prev, [key]: undefined }))}
                                      onClick={e => { e.stopPropagation(); handleColorPick(key, color); }}
                                      className={`w-4 h-4 rounded-full cursor-pointer transition-all duration-150 ${isSel
                                        ? 'ring-2 ring-[#2257a7] ring-offset-1 scale-110'
                                        : 'ring-1 ring-slate-200 hover:scale-110 hover:ring-slate-400'
                                        }`}
                                      style={{ backgroundColor: color }}
                                    />
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">Monochrome</span>
                            )}
                            <div className="flex gap-1 shrink-0">
                              <span className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-semibold text-slate-600">PDF</span>
                              <span className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-semibold text-slate-600">DOCX</span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 px-0.5">
                          <p className={`text-xl font-bold tracking-tight transition-colors duration-200 ${isSelected ? 'text-[#2257a7]' : 'text-slate-900 group-hover:text-slate-700'}`}>
                            {catalogue?.label}
                          </p>
                          <p className="text-xs text-[#2e404a] mt-1 leading-relaxed line-clamp-2">{catalogue?.description}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedCategory !== 'Catalogues' && loading && (
              <div className="space-y-8">
                {[...Array(2)].map((_, familyIdx) => (
                  <div key={familyIdx}>
                    <Skeleton className="h-7 w-48 mb-4 rounded-lg" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {[...Array(8)].map((_, i) => (
                        <div key={i} className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                          <Skeleton className="w-full h-56 rounded-none" />
                          <div className="p-5 space-y-3">
                            <Skeleton className="h-4 w-3/4 rounded" />
                            <Skeleton className="h-3 w-1/2 rounded" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedCategory !== 'Catalogues' && !loading && filteredTemplates.length === 0 && (
              <div data-testid="no-templates-found" className="flex flex-col items-center justify-center py-12 text-center">
                <div className="w-16 h-16 rounded-2xl bg-linear-to-br from-blue-50 to-indigo-100 ring-1 ring-blue-200/60 flex items-center justify-center mb-3">
                  <LayoutTemplate className="w-8 h-8 text-[#2257a7]" />
                </div>
                <h3 className="text-xl font-semibold text-slate-800 mb-1">No templates found</h3>
                <p className="text-slate-500 text-sm max-w-md">
                  Try adjusting your search or filters. We have over 100 templates across all industries.
                </p>
              </div>
            )}

            {selectedCategory !== 'Catalogues' && !loading && filteredTemplates.length > 0 && (
              <div>
                {/* Popular Templates Section - Only show for "All" category, and only when not searching */}
                {selectedCategory === 'All' && !searchQuery.trim() && (
                <div className="mb-12">
                  <div className="mb-8">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="inline-block w-1 h-6 rounded-full bg-[#2257a7]" />
                      <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                        Popular Templates
                      </h2>
                      <span className="px-2.5 py-0.5 bg-[#c9dcf2] text-[#2257a7] text-xs font-semibold rounded-full ring-1 ring-[#a5c6eb]">
                        Trending
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {(() => {
                      // Most popular/in-demand applicable_domains (specific roles) based on real-world usage
                      const popularApplicableDomains = [
                        'software_engineering', 'data_science', 'cloud_computing', 'product_management',
                        'devops_engineering', 'full_stack_development', 'ux_ui_design', 'financial_analysis',
                        'doctor_physician', 'security_engineers'
                      ];
                      const selectedTemplates: TemplateResponse[] = [];
                      const usedTemplateIds = new Set<string | number>();

                      for (const applicableDomain of popularApplicableDomains) {
                        if (selectedTemplates.length >= 10) break;

                        // Find templates that have this applicable_domain and haven't been used yet
                        const templatesWithDomain = templates.filter(t => {
                          const templateId = t.id as string | number | undefined;
                          if (!templateId || usedTemplateIds.has(templateId)) return false;
                          const applicableDomains = ((t as unknown) as Record<string, unknown>).applicable_domains as string[] || [];
                          return applicableDomains.includes(applicableDomain);
                        });

                        // Prefer Early Career template, fall back to first
                        const earlyCareerTemplate = templatesWithDomain.find(t =>
                          t.name?.toLowerCase().includes('early') &&
                          t.name?.toLowerCase().includes('career')
                        ) || templatesWithDomain[0];

                        if (earlyCareerTemplate) {
                          const templateId = earlyCareerTemplate.id as string | number | undefined;
                          if (templateId) {
                            // Store both template and the matching applicable_domain for display
                            const templateWithDomain = earlyCareerTemplate as unknown as Record<string, unknown>;
                            templateWithDomain.__displayDomain = applicableDomain;
                            selectedTemplates.push(earlyCareerTemplate);
                            usedTemplateIds.add(templateId);
                          }
                        }
                      }

                      return selectedTemplates.map((template) => {
                        const family = ((template as unknown) as Record<string, unknown>).domain_family as string || 'other';
                        // Use the matching applicable_domain we stored, not the first one
                        const displayDomain = ((template as unknown) as Record<string, unknown>).__displayDomain as string || '';
                        // Use the same domain display pattern as DomainCard
                        const displayName = DOMAIN_DISPLAY_NAMES[displayDomain] || displayDomain;

                        return (
                          <button
                            key={template.id}
                            onClick={() => openDomainModal(family, displayDomain)}
                            className="relative bg-white rounded-xl ring-1 ring-slate-200 overflow-hidden shadow-sm hover:ring-[#2257a7] hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 group cursor-pointer text-left flex flex-col p-0"
                          >
                            <div className="absolute top-0 right-0 z-10">
                              <div className="px-3 py-1.5 bg-[#2257a7]/90 backdrop-blur text-white text-xs font-bold tracking-wide rounded-tr-xl rounded-bl-xl shadow-lg border-l border-b border-white/20">
                                ⭐ Trending
                              </div>
                            </div>

                            <div className="relative w-full bg-linear-to-br from-slate-50 to-slate-100/60 overflow-hidden flex-1" style={{ minHeight: "480px" }}>
                              <TemplatePreviewRenderer
                                previewHtml={((template as unknown) as Record<string, unknown>)?.preview_html as string | undefined}
                                previewCss={((template as unknown) as Record<string, unknown>)?.preview_css as string | undefined}
                                fallbackImage={resolveTemplateImageUrl(template.preview_url) || DOMAIN_FAMILY_IMAGES[family] || FALLBACK_TEMPLATE_IMAGE}
                                errorFallbackImage={DOMAIN_FAMILY_IMAGES[family] || FALLBACK_TEMPLATE_IMAGE}
                                title={template.name}
                                width="100%"
                                height="100%"
                                scale={0.65}
                                hideScroll={true}
                                fillContainer={true}
                              />
                              <div className="absolute inset-0 bg-linear-to-t from-slate-900/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>

                            <h3 className="absolute bottom-0 left-0 right-0 font-semibold text-slate-800 group-hover:text-[#2257a7] transition-colors text-xs leading-tight text-center py-2 px-2 border-t border-slate-100 bg-white">
                              {displayName}
                            </h3>
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>
                )}

                {/* Industry Templates Section */}
                <div className="space-y-10">
                  {Object.entries(paginatedGroupedTemplates).map(([family, domains], idx) => (
                    <div key={family} className="scroll-mt-20">
                      <div className="mb-5">
                        <div className="flex items-center gap-3 mb-2">
                          <span className="inline-block w-1 h-6 rounded-full bg-[#2257a7]" />
                          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                            {DOMAIN_NAMES[family] || family}
                          </h2>
                          <span className="px-2.5 py-0.5 bg-[#c9dcf2] text-[#2257a7] text-xs font-semibold rounded-full ring-1 ring-[#a5c6eb]">
                            {Object.keys(domains).length} templates
                          </span>
                        </div>
                        {idx > 0 && <div className="h-px bg-linear-to-r from-slate-200 via-slate-100 to-transparent mt-4 -mb-4" />}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {Object.entries(domains).map(([domain, domainTemplates]) => {
                          const earlyCareerTemplate = domainTemplates.find(t =>
                            t.name?.toLowerCase().includes('early') &&
                            t.name?.toLowerCase().includes('career')
                          ) || domainTemplates[0];
                          return (
                            <DomainCard
                              key={domain}
                              domainName={DOMAIN_DISPLAY_NAMES[domain] || domain}
                              templateCount={domainTemplates.length}
                              previewImage={resolveTemplateImageUrl(
                                earlyCareerTemplate?.preview_url
                              ) || DOMAIN_FAMILY_IMAGES[family] || FALLBACK_TEMPLATE_IMAGE}
                              previewHtml={((earlyCareerTemplate as unknown) as Record<string, unknown>)?.preview_html as string | undefined}
                              previewCss={((earlyCareerTemplate as unknown) as Record<string, unknown>)?.preview_css as string | undefined}
                              onClick={() => openDomainModal(family, domain)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {/* Pagination Controls */}
                  {selectedCategory !== 'Catalogues' && totalPages > 1 && (
                    <div className="flex items-center justify-center gap-3 pt-16 pb-8">
                      <button
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-medium hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 hover:border-blue-300 hover:text-[#2257a7] hover:shadow-md disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-slate-200 transition-all duration-200"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        Previous
                      </button>

                      <div className="flex items-center gap-2 bg-white px-4 py-3 rounded-xl border border-slate-200 shadow-sm">
                        {(() => {
                          const pages: (number | string)[] = [];
                          const leftSibling = currentPage - 1;
                          const rightSibling = currentPage + 1;

                          // Always show first page
                          pages.push(1);

                          // Add left ellipsis if needed
                          if (leftSibling > 2) {
                            pages.push('...');
                          }

                          // Add pages around current page
                          for (let i = Math.max(2, leftSibling); i <= Math.min(totalPages - 1, rightSibling); i++) {
                            if (!pages.includes(i)) {
                              pages.push(i);
                            }
                          }

                          // Add right ellipsis if needed
                          if (rightSibling < totalPages - 1) {
                            pages.push('...');
                          }

                          // Always show last page if more than 1
                          if (totalPages > 1 && !pages.includes(totalPages)) {
                            pages.push(totalPages);
                          }

                          return pages.map((page, idx) => (
                            page === '...' ? (
                              <div key={`ellipsis-${idx}`} className="w-9 h-9 flex items-center justify-center text-slate-300 font-bold text-lg">
                                ···
                              </div>
                            ) : (
                              <button
                                key={page}
                                onClick={() => setCurrentPage(page as number)}
                                className={`w-9 h-9 rounded-lg font-bold text-sm transition-all duration-200 ${page === currentPage
                                  ? 'bg-linear-to-br from-[#2257a7] to-[#1a4288] text-white shadow-lg shadow-blue-500/30 scale-105'
                                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#2257a7] hover:shadow-md'
                                  }`}
                              >
                                {page}
                              </button>
                            )
                          ));
                        })()}
                      </div>

                      <button
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-medium hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50 hover:border-blue-300 hover:text-[#2257a7] hover:shadow-md disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-slate-200 transition-all duration-200"
                      >
                        Next
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>{/* end unified rail */}

      {selectedDomainModal && (
        <DomainTemplatesModal
          domainName={selectedDomainModal.domainName}
          domainFamily={selectedDomainModal.domainFamily}
          templates={groupedTemplates[selectedDomainModal.domainFamily]?.[selectedDomainModal.domainKey] || []}
          onClose={() => setSelectedDomainModal(null)}
          sourceResumeId={urlResumeId}
          source={urlSource}
          region={resumeRegion}
        />
      )}

      {/* Enhanced Catalogue Confirmation Modal */}
      {pendingCatalogue && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div data-confirm-modal className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="sticky top-0 bg-white border-b border-slate-200 p-6">
              <h3 className="text-xl font-bold text-slate-900">
                {pendingColor ? 'Confirm Color Selection' : 'Confirm Catalogue Selection'}
              </h3>
              <p className="text-sm text-slate-500 mt-1">Review your selection before proceeding</p>
            </div>

            {/* Content */}
            <div className="p-6 space-y-6">
              {/* Catalogue Details */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-500 uppercase">Catalogue</p>
                  <p className="text-sm font-semibold text-slate-900">{cataloguesMap[pendingCatalogue]?.label}</p>
                  <p className="text-xs text-slate-600 line-clamp-2">{cataloguesMap[pendingCatalogue]?.description}</p>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-500 uppercase">ATS Level</p>
                  <p className="text-sm font-semibold text-slate-900 capitalize">{STYLE_CATALOGUES[pendingCatalogue]?.atsLevel || 'safe'}</p>
                  <p className="text-xs font-semibold text-slate-500 uppercase pt-2">Header Layout</p>
                  <p className="text-sm font-semibold text-slate-900 capitalize">{getLayoutVariant(pendingCatalogue)}</p>
                </div>
              </div>

              {/* Before/After Comparison */}
              {cataloguesMap[selectedCatalogue] && (
                <div className="bg-slate-50 rounded-lg p-4 space-y-2">
                  <p className="text-sm font-semibold text-slate-700">Previous Selection</p>
                  <p className="text-sm text-slate-600">{cataloguesMap[selectedCatalogue]?.label}</p>
                </div>
              )}

              {/* Keyboard Hints */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-slate-700">💡 Keyboard Shortcuts</p>
                <p>Press <kbd className="px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono">Enter</kbd> to confirm or <kbd className="px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono">Esc</kbd> to cancel</p>
              </div>
            </div>

            {/* Footer */}
            <div className="sticky bottom-0 bg-white border-t border-slate-200 p-6 flex gap-3">
              <button
                onClick={cancelCatalogueSelection}
                className="flex-1 px-4 py-2.5 rounded-lg border border-slate-200 text-slate-700 font-medium hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={pendingColor ? confirmColorSelection : confirmCatalogueSelection}
                className="flex-1 px-4 py-2.5 rounded-lg bg-[#2257a7] text-white font-medium hover:bg-[#1a4288] transition-colors"
              >
                Yes, Select
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// useSearchParams must be inside a Suspense boundary for static export (Next.js).
export default function TemplatesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
      <TemplatesPageContent />
    </Suspense>
  );
}
