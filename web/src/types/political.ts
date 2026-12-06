export type AppMode = 'industrial' | 'political' | 'fusion';

export type PoliticalLensId = 'blocs' | 'bilateral' | 'institutions' | 'polar_shift';

export type PoliticalMetric =
  | 'relation_valence'
  | 'cooperation_strength'
  | 'conflict_pressure'
  | 'interaction_intensity'
  | 'structural_depth'
  | 'confidence';

export type PoliticalColorMode = 'relation' | 'observer';

export type PoliticalRelationFilter = 'all' | 'cooperation' | 'mixed' | 'tension';

export interface PoliticalEraDef {
  id: string;
  index: number;
  year_start: number;
  year_end: number;
  anchor_year: number;
  title_en: string;
  title_zh: string;
  subtitle_en: string;
  subtitle_zh: string;
  paradigm_en: string;
  paradigm_zh: string;
  headline_stat_en: string;
  headline_stat_zh: string;
  briefing_en: string;
  briefing_zh: string;
}

export interface PoliticalCountry {
  iso3: string;
  iso2: string;
  name_zh: string;
  name_en: string;
  region: string;
  lat: number;
  lon: number;
  x: number;
  y: number;
}

export interface PoliticalInstitution {
  id: string;
  name_zh: string;
  name_en: string;
  kind: string;
  color: string;
  founded: number;
  dissolved: number | null;
  summary_zh: string;
  summary_en: string;
  members_by_year: Record<string, string[]>;
}

export interface PoliticalEventItem {
  date: string;
  event_code: string;
  quad_class: string;
  impact: number;
  subject_zh: string;
  subject_en: string;
  source_tier: string;
}

export interface PoliticalEdge {
  id: string;
  a: string;
  b: string;
  relation_valence: number;
  cooperation_strength: number;
  conflict_pressure: number;
  interaction_intensity: number;
  structural_depth: number;
  confidence: number;
  relation_band: 'cooperation' | 'mixed' | 'tension';
  relation_label_zh: string;
  relation_label_en: string;
  event_count: number;
  intra_community: boolean;
  events: PoliticalEventItem[];
}

export interface PoliticalCommunity {
  community_id: number;
  label_zh: string;
  label_en: string;
  color: string;
  member_count: number;
  members: string[];
  internal_density: number;
  external_edge_count: number;
}

export interface PoliticalNodeMetric {
  iso3: string;
  community_id: number;
  degree: number;
  weighted_degree: number;
  betweenness: number;
  bridge_index: number;
  multi_directional_index: number;
}

export interface PoliticalStructure {
  algorithm_version: string;
  density_total: number;
  density_positive: number;
  density_negative: number;
  density_high_confidence: number;
  community_count: number;
  modularity: number;
  communities: PoliticalCommunity[];
  node_metrics: PoliticalNodeMetric[];
}

export interface PoliticalSnapshot {
  key: string;
  year: number;
  month: number | null;
  era_index: number;
  source_mode: 'historical_curated' | 'empirical_composite' | 'gpra_compatible' | 'gpra_snapshot';
  coverage: {
    country_count: number;
    possible_pair_count: number;
    covered_pair_count: number;
    coverage_percent: number;
    avg_confidence: number;
  };
  structure: PoliticalStructure;
  edges: PoliticalEdge[];
}

export interface PoliticalTimelinePoint {
  year: number;
  modularity: number;
  community_count: number;
  density_positive: number;
  density_negative: number;
  covered_pairs: number;
}

export interface PoliticalAtlasData {
  meta: {
    schema_version: string;
    gpra_contract: string;
    year_min: number;
    year_max: number;
    country_count: number;
    institution_count: number;
    snapshot_keys: string[];
    provenance_note_zh: string;
    provenance_note_en: string;
  };
  eras: PoliticalEraDef[];
  countries: PoliticalCountry[];
  institutions: PoliticalInstitution[];
  timeline: PoliticalTimelinePoint[];
  snapshots: Record<string, PoliticalSnapshot>;
}
