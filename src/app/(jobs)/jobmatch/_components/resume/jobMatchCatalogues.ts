// The 10 real style catalogues the Resume Builder offers, transcribed
// faithfully from the backend's app/db/seeds/data/catalogues.json so
// JobMatch's template picker is "same to same" as the Builder's, not a
// guess. Keep this file a literal transcription — if the backend adds or
// changes a catalogue, diff against catalogues.json and update here.
//
// Used by both the live-preview renderer (JobMatchTemplateCatalogue.tsx)
// and the download merge (customization.ts's applyCatalogueToTemplate).

export interface JobMatchCatalogueTypography {
  font_family: string;
  name_font_size: string;
  heading_font_size: string;
  body_font_size: string;
  line_spacing: string;
}

export interface JobMatchCatalogueColors {
  heading: string;
  body: string;
  accent: string;
}

// Every flag any of the 10 catalogues.json entries actually sets, across
// `styling`. Each catalogue only sets a subset — the renderer treats a
// missing flag as "use the sensible default for that aspect".
export interface JobMatchCatalogueStyling {
  name_alignment?: "left" | "center" | "right";
  name_transform?: "" | "uppercase";
  headline_alignment?: "left" | "center" | "right";
  header_bottom_divider?: boolean;
  header_divider_color?: string;
  header_divider_thickness?: number;
  header_divider_after_name?: boolean;
  header_divider_after_role?: boolean;
  header_bar_width?: number;
  header_bar_color?: string;
  header_padding_left?: number;
  contact_layout?:
    | "inline" | "two_column" | "name_left_contact_right" | "location_then_inline"
    | "left_right_email" | "two_line" | "stacked";
  contact_alignment?: "left" | "center" | "right";
  contact_separator?: string;
  left_contact_separator?: string;
  section_dividers?: boolean;
  divider_position?: "above_heading" | "below_heading";
  divider_with_text?: boolean;
  divider_text_position?: "left" | "right";
  divider_color?: string;
  section_heading_padding?: number;
  section_heading_transform?: "title" | "upper";
  section_heading_space_before?: number;
  section_heading_space_after?: number;
  section_spacing?: number;
  date_color?: string;
  company_placement?: "own_line_below_role" | "company_first";
  company_emphasis?: "normal" | "italic" | "bold";
  company_location_separator?: string;
  company_use_heading_color?: boolean;
  role_use_heading_color?: boolean;
  role_date_inline?: boolean;
  role_date_separator?: string;
  job_title_emphasis?: "normal" | "bold";
  date_with_company?: boolean;
  date_below_company?: boolean;
  university_placement?: "own_line_below_degree";
  university_emphasis?: "normal" | "italic";
  university_use_heading_color?: boolean;
  degree_emphasis?: "normal" | "bold";
  degree_bold?: boolean;
  degree_date_inline?: boolean;
  degree_date_separator?: string;
  degree_date_below_school?: boolean;
  education_school_degree_combined?: boolean;
  education_school_degree_separator?: string;
  education_score_date_inline?: boolean;
  education_use_heading_color?: boolean;
  location_use_heading_color?: boolean;
  location_emphasis?: "normal" | "italic";
  certification_format?: "name_pipe_issuer_pipe_year";
}

export interface JobMatchCatalogueSpec {
  key: string;
  label: string;
  description: string;
  /** Backend's own template_id for this catalogue — kept for reference/logging, not used for API lookups (see customization.ts). */
  template_id: string;
  typography: JobMatchCatalogueTypography;
  colors: JobMatchCatalogueColors;
  styling: JobMatchCatalogueStyling;
}

export const JOBMATCH_CATALOGUES: JobMatchCatalogueSpec[] = [
  {
    key: "eclipse",
    label: "Eclipse",
    description: "Centered header with highlighted section backgrounds — a structured, formal look for any industry.",
    template_id: "classic_formal",
    typography: { font_family: "arial", name_font_size: "15px", heading_font_size: "10px", body_font_size: "9px", line_spacing: "1.4" },
    colors: { heading: "#000000", body: "#374151", accent: "#0369a1" },
    styling: {
      name_alignment: "center", name_transform: "",
      header_bottom_divider: true, header_divider_color: "#4b5563", header_divider_thickness: 0.5,
      contact_layout: "location_then_inline",
      section_dividers: false, divider_position: "above_heading",
      section_heading_padding: 6, section_spacing: 20, section_heading_space_before: 20,
      date_color: "#374151",
      company_placement: "own_line_below_role", company_emphasis: "italic",
      degree_emphasis: "bold",
    },
  },
  {
    key: "crimson",
    label: "Crimson",
    description: "Executive-style header with bold red accents and strong typography — commands attention at every level.",
    template_id: "crimson_executive",
    typography: { font_family: "arial", name_font_size: "16px", heading_font_size: "11px", body_font_size: "9px", line_spacing: "1.3" },
    colors: { heading: "#000000", body: "#374151", accent: "#dc2626" },
    styling: {
      name_alignment: "center", name_transform: "",
      contact_layout: "inline", contact_alignment: "center", contact_separator: " • ",
      header_divider_after_name: false, header_divider_after_role: true, header_bottom_divider: false, header_divider_thickness: 2,
      section_spacing: 12, section_heading_space_before: 18, section_heading_space_after: 5, section_heading_transform: "title",
      section_dividers: false,
      date_color: "#374151",
      company_placement: "own_line_below_role", company_emphasis: "bold", company_location_separator: ", ",
      role_date_inline: true, role_date_separator: ", ",
      university_placement: "own_line_below_degree", degree_date_inline: true, degree_date_separator: ", ",
    },
  },
  {
    key: "galaxy",
    label: "Galaxy",
    description: "Sleek two-column header with bold name and clean section lines — great for tech and finance roles.",
    template_id: "clean_simple",
    typography: { font_family: "times new roman", name_font_size: "14px", heading_font_size: "10px", body_font_size: "9px", line_spacing: "1.4" },
    colors: { heading: "#000000", body: "#374151", accent: "#1d4ed8" },
    styling: {
      company_placement: "company_first", company_emphasis: "bold", job_title_emphasis: "bold", company_location_separator: "  |  ",
      university_placement: "own_line_below_degree", university_emphasis: "italic", degree_bold: true,
      date_color: "#374151",
    },
  },
  {
    key: "forest",
    label: "Forest",
    description: "Stacked classic layout with earthy green tones — a calm, credible look for healthcare, education, and research.",
    template_id: "forest_classic",
    typography: { font_family: "helvetica", name_font_size: "15px", heading_font_size: "10px", body_font_size: "9px", line_spacing: "1.5" },
    colors: { heading: "#000000", body: "#374151", accent: "#16a34a" },
    styling: {
      name_alignment: "center", name_transform: "",
      contact_layout: "location_then_inline", contact_alignment: "center", location_use_heading_color: false,
      header_bottom_divider: true, header_divider_color: "#d1d5db", header_divider_thickness: 0.5,
      section_spacing: 12, section_dividers: false,
      date_color: "#374151",
      company_placement: "own_line_below_role", company_emphasis: "normal", company_location_separator: " - ",
      company_use_heading_color: false, role_use_heading_color: false, role_date_inline: true, role_date_separator: " | ",
      section_heading_space_before: 20, section_heading_space_after: 2,
      education_school_degree_combined: true, education_school_degree_separator: " | ", education_use_heading_color: false,
    },
  },
  {
    key: "ocean",
    label: "Ocean",
    description: "Compact side-by-side header with cool blue accents — perfect for corporate and operations roles.",
    template_id: "compact_professional",
    typography: { font_family: "arial", name_font_size: "15px", heading_font_size: "10px", body_font_size: "9px", line_spacing: "1.4" },
    colors: { heading: "#000000", body: "#374151", accent: "#0369a1" },
    styling: {
      name_alignment: "left", name_transform: "uppercase",
      contact_layout: "name_left_contact_right", contact_alignment: "right",
      header_bottom_divider: true, header_divider_color: "#1A1A1A", header_divider_thickness: 2,
      section_spacing: 12, divider_position: "above_heading",
      date_color: "#374151",
      company_placement: "own_line_below_role", company_emphasis: "normal", company_location_separator: " | ", company_use_heading_color: false,
      university_placement: "own_line_below_degree", degree_bold: true, degree_date_inline: false,
    },
  },
  {
    key: "slate",
    label: "Slate",
    description: "Understated slate tones with a clean divider layout — timeless and recruiter-friendly for any profession.",
    template_id: "slate_professional",
    typography: { font_family: "helvetica", name_font_size: "15px", heading_font_size: "10px", body_font_size: "9px", line_spacing: "1.5" },
    colors: { heading: "#000000", body: "#374151", accent: "#475569" },
    styling: {
      name_alignment: "left", headline_alignment: "left", name_transform: "",
      contact_layout: "left_right_email", contact_alignment: "left", left_contact_separator: "      ",
      header_bottom_divider: false,
      section_spacing: 12, section_heading_transform: "title", section_dividers: true, divider_position: "below_heading",
      date_color: "#374151",
      company_placement: "own_line_below_role", company_emphasis: "italic", location_emphasis: "italic",
      company_location_separator: ", ", company_use_heading_color: false, role_use_heading_color: false,
      role_date_inline: false, date_with_company: true,
      university_placement: "own_line_below_degree", education_school_degree_combined: false,
      degree_date_inline: true, degree_date_separator: ", ", degree_bold: false, university_use_heading_color: false,
    },
  },
  {
    key: "amber",
    label: "Amber",
    description: "Elegant serif font with warm accent tones — ideal for business, consulting, and management profiles.",
    template_id: "classic_professional",
    typography: { font_family: "cambria", name_font_size: "18px", heading_font_size: "12px", body_font_size: "11px", line_spacing: "1.6" },
    colors: { heading: "#000000", body: "#374151", accent: "#b45309" },
    styling: {
      name_alignment: "left", name_transform: "uppercase",
      header_bottom_divider: true, header_divider_color: "#1A1A1A", header_divider_thickness: 2,
      contact_layout: "two_column", contact_alignment: "left",
      section_dividers: true, divider_position: "above_heading", section_spacing: 16,
      date_color: "#374151",
      company_placement: "own_line_below_role", company_emphasis: "italic",
      university_placement: "own_line_below_degree", university_emphasis: "italic", degree_bold: true,
      certification_format: "name_pipe_issuer_pipe_year",
    },
  },
  {
    key: "aether",
    label: "Aether",
    description: "Ultra-minimal with ruled section dividers — no distraction, just content. Great for design and research roles.",
    template_id: "aether_clean",
    typography: { font_family: "helvetica", name_font_size: "14px", heading_font_size: "10px", body_font_size: "9px", line_spacing: "1.4" },
    colors: { heading: "#000000", body: "#374151", accent: "#475569" },
    styling: {
      name_alignment: "left", headline_alignment: "left", name_transform: "uppercase",
      contact_layout: "two_line", contact_alignment: "left", contact_separator: " | ",
      header_bottom_divider: false,
      section_spacing: 12, section_heading_transform: "upper", section_dividers: true,
      divider_with_text: true, divider_text_position: "left", divider_position: "below_heading",
      date_color: "#374151",
      company_placement: "own_line_below_role", company_emphasis: "normal", company_location_separator: " | ",
      company_use_heading_color: false, role_use_heading_color: false, role_date_inline: false, date_with_company: false,
      university_placement: "own_line_below_degree", education_school_degree_combined: false,
      degree_date_inline: false, degree_bold: true, university_use_heading_color: false, university_emphasis: "italic",
    },
  },
  {
    key: "pillar",
    label: "Pillar",
    description: "Strong left accent bar with bold section titles — visually striking and structured for leadership and tech roles.",
    template_id: "pillar_accent",
    typography: { font_family: "calibri", name_font_size: "16px", heading_font_size: "11px", body_font_size: "9px", line_spacing: "1.4" },
    colors: { heading: "#000000", body: "#374151", accent: "#1d4ed8" },
    styling: {
      name_alignment: "left", headline_alignment: "left", name_transform: "",
      header_bar_width: 4, header_bar_color: "#1d4ed8", header_padding_left: 8,
      contact_layout: "stacked", contact_alignment: "left",
      section_spacing: 12, section_heading_transform: "title", section_dividers: true, divider_position: "above_heading", divider_color: "#d1d5db",
      date_color: "#374151",
      company_placement: "own_line_below_role", company_emphasis: "normal", company_location_separator: " | ",
      company_use_heading_color: false, role_use_heading_color: false, role_date_inline: false, date_with_company: false, date_below_company: true,
      university_placement: "own_line_below_degree", education_school_degree_combined: false,
      degree_date_inline: false, degree_bold: true, degree_date_below_school: true, university_use_heading_color: false,
      education_score_date_inline: true,
    },
  },
  {
    key: "ember",
    label: "Ember",
    description: "Right-aligned name and contact block with warm orange highlights — energetic and distinctive for creative fields.",
    template_id: "ember_right",
    typography: { font_family: "arial", name_font_size: "16px", heading_font_size: "11px", body_font_size: "9px", line_spacing: "1.4" },
    colors: { heading: "#000000", body: "#374151", accent: "#ea580c" },
    styling: {
      name_alignment: "right", headline_alignment: "right", name_transform: "",
      contact_layout: "stacked", contact_alignment: "right",
      header_bottom_divider: false,
      section_spacing: 12, section_heading_transform: "title", section_dividers: true, divider_position: "above_heading", divider_color: "#d1d5db",
      date_color: "#374151",
      company_placement: "own_line_below_role", company_emphasis: "normal", company_location_separator: " | ",
      company_use_heading_color: false, role_use_heading_color: false, role_date_inline: false, date_with_company: false, date_below_company: true,
      university_placement: "own_line_below_degree", education_school_degree_combined: false,
      degree_date_inline: false, degree_bold: true, degree_date_below_school: true, university_use_heading_color: false,
      education_score_date_inline: true,
    },
  },
];

export function getJobMatchCatalogue(key: string | undefined | null): JobMatchCatalogueSpec {
  return JOBMATCH_CATALOGUES.find((c) => c.key === key) ?? JOBMATCH_CATALOGUES.find((c) => c.key === "amber")!;
}
