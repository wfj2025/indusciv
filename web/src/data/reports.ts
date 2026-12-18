import type { PowerFuelFilter } from '../types/atlas';

export interface ReportKpiHighlight {
  label_zh: string;
  label_en: string;
  value: string;
  accent: string;
}

export interface RegionalBookmark {
  id: string;
  title_zh: string;
  title_en: string;
  tag_zh: string;
  tag_en: string;
  summary_zh: string;
  summary_en: string;
  lat: number;
  lon: number;
  zoom: number;
  fuel_filter: PowerFuelFilter;
}

export interface LinkedReportProject {
  gem_id: string;
  plant_name_match: string;
  case_title_zh: string;
  case_title_en: string;
  role_zh: string;
  role_en: string;
  lat: number;
  lon: number;
  mw: number;
  fuel: string;
  iso3?: string;
  country_zh?: string;
  country_en?: string;
}

export interface LinkedProjectProDetail {
  scale_tech: string;
  equity: string;
  financing: string;
  ppa_structure: string;
  lessons: string;
}

export interface CountryReportSummary {
  iso3: string;
  country_zh: string;
  country_en: string;
  title_zh: string;
  title_en: string;
  subtitle_zh: string;
  subtitle_en: string;
  updated_at: string;
  map_focus: { lat: number; lon: number; zoom: number };
  kpi_highlights: ReportKpiHighlight[];
  chapter_count: number;
  project_count: number;
  regional_bookmarks: RegionalBookmark[];
  linked_projects: LinkedReportProject[];
}

export interface ReportsIndex {
  version: string;
  countries: Record<string, CountryReportSummary>;
  linked_projects_by_gem_id: Record<string, LinkedReportProject>;
}

export interface ReportTocItem {
  id: string;
  title: string;
  is_free: boolean;
}

export interface CountryReportPublic {
  iso3: string;
  country_zh: string;
  country_en: string;
  title_zh: string;
  title_en: string;
  subtitle_zh: string;
  subtitle_en: string;
  updated_at: string;
  kpi_highlights: ReportKpiHighlight[];
  exec_summary_md: string;
  toc: ReportTocItem[];
  regional_bookmarks: RegionalBookmark[];
  linked_projects: LinkedReportProject[];
  html_public_url: string;
}

export interface ReportChapter {
  id: string;
  title: string;
  content: string;
}

export interface CountryReportPro {
  iso3: string;
  chapters: ReportChapter[];
  linked_projects_pro: Record<string, LinkedProjectProDetail>;
  html_pro_url: string;
}

// Optional authenticated Pro API endpoint (e.g., Supabase Edge Function / Cloudflare Worker).
// When unset, falls back to local static preview bundles so the full 3-tier UX can be evaluated.
const PRO_API_BASE = (import.meta.env.VITE_PRO_REPORT_API as string | undefined) || '';

let indexPromise: Promise<ReportsIndex | null> | null = null;
const publicCache = new Map<string, Promise<CountryReportPublic | null>>();
const proCache = new Map<string, Promise<CountryReportPro | null>>();

export function loadReportsIndex(): Promise<ReportsIndex | null> {
  if (!indexPromise) {
    const base = import.meta.env.BASE_URL || './';
    indexPromise = fetch(`${base}data/reports/index.json`)
      .then((res) => (res.ok ? (res.json() as Promise<ReportsIndex>) : null))
      .catch(() => null);
  }
  return indexPromise;
}

export function loadCountryReportPublic(iso3: string): Promise<CountryReportPublic | null> {
  const key = iso3.toUpperCase();
  let prom = publicCache.get(key);
  if (!prom) {
    const base = import.meta.env.BASE_URL || './';
    prom = fetch(`${base}data/reports/power_${key}_public.json`)
      .then((res) => (res.ok ? (res.json() as Promise<CountryReportPublic>) : null))
      .catch(() => null);
    publicCache.set(key, prom);
  }
  return prom;
}

export function loadCountryReportPro(iso3: string, authToken?: string | null): Promise<CountryReportPro | null> {
  const key = iso3.toUpperCase();
  let prom = proCache.get(key);
  if (!prom) {
    const base = import.meta.env.BASE_URL || './';
    const url = PRO_API_BASE
      ? `${PRO_API_BASE.replace(/\/$/, '')}/reports/power_${key}_pro.json`
      : `${base}data/reports/power_${key}_pro.json`;
    const headers: Record<string, string> = {};
    if (PRO_API_BASE && authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    prom = fetch(url, { headers })
      .then((res) => (res.ok ? (res.json() as Promise<CountryReportPro>) : null))
      .catch(() => null);
    proCache.set(key, prom);
  }
  return prom;
}

export function getReportDashboardUrl(iso3: string, isPro: boolean): string {
  const key = iso3.toUpperCase();
  const base = import.meta.env.BASE_URL || './';
  if (isPro) {
    return PRO_API_BASE
      ? `${PRO_API_BASE.replace(/\/$/, '')}/reports/power_${key}_pro.html`
      : `${base}data/reports/power_${key}_pro.html`;
  }
  return `${base}data/reports/power_${key}_public.html`;
}
