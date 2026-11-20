import { detectCareerLevel as detectCareerLevelUtil } from '@/utils/careerLevelDetection';

export type CareerLevel =
  | 'Fresher' | 'Early Career' | 'Mid-Level' | 'Senior-Level' | 'Lead'
  | 'Architect' | 'Manager' | 'Director' | 'Vice President';

export const CAREER_LEVELS: CareerLevel[] = ['Fresher', 'Early Career', 'Mid-Level', 'Senior-Level', 'Lead', 'Architect', 'Manager', 'Director', 'Vice President'];

// Format backend level strings to display format
const formatBackendLevel = (backendLevel?: string): CareerLevel | undefined => {
  if (!backendLevel) return undefined;
  const level = backendLevel.toLowerCase();
  if (level === 'fresher' || level === 'entry_level') return 'Fresher';
  if (level === 'early_career') return 'Early Career';
  if (level === 'mid_level' || level === 'mid-level') return 'Mid-Level';
  if (level === 'senior_level' || level === 'senior-level') return 'Senior-Level';
  if (level === 'lead') return 'Lead';
  if (level === 'architect') return 'Architect';
  if (level === 'manager') return 'Manager';
  if (level === 'director') return 'Director';
  if (level === 'vice_president' || level === 'vp') return 'Vice President';
  return undefined;
};

// Canonical career-level detection — prefers the backend level, else the template name.
export const detectCareerLevel = (name: string, backendLevel?: string): CareerLevel | undefined => {
  if (backendLevel) {
    return formatBackendLevel(backendLevel);
  }

  const n = (name || '').toLowerCase();
  const detected = detectCareerLevelUtil(n);
  if (detected) {
    return detected.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') as CareerLevel;
  }
  if (n.includes('early') && n.includes('career')) return 'Early Career';
  if (n.includes('mid')) return 'Mid-Level';
  return undefined;
};
