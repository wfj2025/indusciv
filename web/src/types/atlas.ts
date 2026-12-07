export type Lang = 'zh' | 'en';

export type LifecycleState = 'dormant' | 'emerging' | 'peak' | 'rust' | 'reborn';

export type ChainId =
  | 'textiles'
  | 'steel_ship'
  | 'automotive'
  | 'electronics'
  | 'semiconductors'
  | 'cleantech_ai'
  | 'chemicals_petro'
  | 'machinery_robotics'
  | 'aerospace_defense'
  | 'pharma_biotech'
  | 'food_agri'
  | 'minerals_metals';

export type FlowType =
  | 'cost_offshoring'
  | 'outbound_expansion'
  | 'nearshoring'
  | 'reshoring'
  | 'resource_upstream';

export type LensId =
  | 'overview'
  | 'trade'
  | 'shock'
  | 'energy'
  | 'unido'
  | 'rd'
  | 'rust'
  | 'maritime'
  | `chain:${ChainId}`;

export type PowerFuelFilter =
  | 'all'
  | 'thermal'
  | 'coal'
  | 'gas'
  | 'oil'
  | 'hydro'
  | 'nuclear'
  | 'non_hydro'
  | 'wind'
  | 'solar'
  | 'biomass'
  | 'waste'
  | 'geo_storage';

export type MapDisplayMode = 'both' | 'layout' | 'flows';

export interface EraDef {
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
  energy_dominant_en: string;
  energy_dominant_zh: string;
  headline_stat_en: string;
  headline_stat_zh: string;
  briefing_en: string;
  briefing_zh: string;
}

export interface ChainDef {
  id: ChainId;
  name_en: string;
  name_zh: string;
  short_en: string;
  short_zh: string;
  color: string;
  summary_en: string;
  summary_zh: string;
}

export interface HubEraState {
  state: LifecycleState;
  power: number;
  chains: ChainId[];
}

export interface HubYields {
  production: number;
  gold: number;
  science: number;
  energy: number;
  logistics: number;
}

export interface HubWonder {
  name_en: string;
  name_zh: string;
  era: number;
  rule_en: string;
  rule_zh: string;
}

export interface IndustrialHub {
  id: string;
  name_en: string;
  name_zh: string;
  iso3: string;
  region: string;
  lat: number;
  lon: number;
  x: number;
  y: number;
  hex_idx: number;
  founded_year?: number;
  founded_event_zh?: string;
  founded_event_en?: string;
  tagline_en: string;
  tagline_zh: string;
  districts: string[];
  wonder?: HubWonder;
  story_en: string;
  story_zh: string;
  eras: HubEraState[];
  yields: HubYields[];
}

export interface MigrationArc {
  id: string;
  chain: ChainId;
  era: number;
  year_span: string;
  year_start?: number;
  year_end?: number;
  flow_type?: FlowType;
  from: string;
  to: string;
  weight: number;
  title_en: string;
  title_zh: string;
  summary_en: string;
  summary_zh: string;
  drivers: {
    labor_cost: number;
    energy_tech: number;
    logistics: number;
    geopolitics: number;
  };
}

export interface MaritimeChokepoint {
  id: string;
  name_en: string;
  name_zh: string;
  lat: number;
  lon: number;
  x: number;
  y: number;
  era_open: number;
  share_en: string;
  share_zh: string;
}

export interface MaritimeRoute {
  id: string;
  name_en: string;
  name_zh: string;
  era_open: number;
  points: [number, number][];
  xy: [number, number][];
}

export interface CountryEraSnap {
  era: number;
  year: number;
  gdp_pc: number | null;
  pop_m: number | null;
  hist_gdp_b: number | null;
  manf_usd_b: number | null;
  manf_pct: number | null;
  wb_gdp_b: number | null;
  rd_pct: number | null;
  port_m_teu: number | null;
  mht_va_pct?: number | null;
  primary_twh: number | null;
  elec_twh: number | null;
  coal_twh: number | null;
  low_carbon_pct: number | null;
}

export interface UnidoSectors {
  mach: number;
  chem: number;
  txtl: number;
  food: number;
  other: number;
}

export interface CountryProfile {
  iso3: string;
  name_en: string;
  name_zh: string;
  eras: CountryEraSnap[];
  latest: {
    manf_usd_b: number | null;
    manf_year: number | null;
    manf_pct: number | null;
    mva_pc?: number | null;
    gdp_usd_b: number | null;
    gdp_pc: number | null;
    pop_m: number | null;
    rd_pct: number | null;
    port_m_teu: number | null;
    unido_mht_va_pct?: number | null;
    unido_mht_exp_pct?: number | null;
    unido_mht_year?: number | null;
    unido_sectors?: UnidoSectors | null;
    elec_twh: number | null;
    low_carbon_pct: number | null;
  };
}

export interface GlobalTimelinePoint {
  year: number;
  gdp_shares: Record<string, number>;
  manf_shares: Record<string, number>;
  pop_shares?: Record<string, number>;
  tracked_pop_b?: number;
}

export interface ComtradeCorridor {
  id: string;
  chain: ChainId;
  from: string;
  to: string;
  usd_2010_b: number;
  usd_2023_b: number;
  y2010: number;
  y2023: number;
  pct_change: number | null;
  hs: string[];
  mode: 'direct_export' | 'mirror_import';
}

export interface ComtradeAnchor {
  hub_id: string;
  x: number;
  y: number;
  exp_2023_b: number;
  imp_2023_b: number;
}

export interface ComtradePayload {
  fetched_at_utc?: string;
  hs_labels: Record<string, { code: string; zh: string; en: string }>;
  anchors: Record<string, ComtradeAnchor>;
  corridors: ComtradeCorridor[];
}

export interface AtlasData {
  eras: EraDef[];
  chains: ChainDef[];
  hubs: IndustrialHub[];
  arcs: MigrationArc[];
  chokepoints: MaritimeChokepoint[];
  routes: MaritimeRoute[];
  countries: Record<string, CountryProfile>;
  global_timeline: GlobalTimelinePoint[];
  comtrade?: ComtradePayload;
}

export interface VectorCountry {
  iso3: string;
  name: string;
  bbox: [number, number, number, number];
  rings: [number, number][][];
  era_power: number[];
  era_rust: number[];
  era_chains: number[][];
  low_carbon_pct: number | null;
  rd_pct: number | null;
  mht_va_pct?: number | null;
  pop_m?: number | null;
}

export type PowerPlantOrigin = 'wri' | 'gem' | 'both';

export type GemPlantStatus =
  | 'operating'
  | 'construction'
  | 'pre-construction'
  | 'announced'
  | 'retired'
  | 'mothballed'
  | 'shelved'
  | 'cancelled';

export interface PowerUnitRecord {
  name: string;
  mw: number;
  status: GemPlantStatus;
  start_year: number | null;
  retire_year: number | null;
  tech: string | null;
  fuel_detail: string | null;
  unit_id: string | null;
}

export interface PowerPlantDetail {
  name: string;
  fuel: string;
  mw: number;
  year: number | null;
  year_est?: boolean;
  gen_gwh?: number | null;
  lat?: number | null;
  lon?: number | null;
  owner?: string;
  source?: string;
  // Unified WRI v1.3 + GEM GIPT fields
  origin?: PowerPlantOrigin;
  status?: GemPlantStatus;
  retire_year?: number | null;
  parent?: string;
  tech?: string;
  fuel_detail?: string;
  other_fuels?: string;
  subloc?: string;
  loc_acc?: string;
  wiki_url?: string;
  url?: string;
  gem_id?: string;
  gppd_id?: string;
  wepp_id?: string;
  local_name?: string;
  flags?: string;
  gen_series?: Record<string, number>;
  est_gen_series?: Record<string, number>;
  units?: PowerUnitRecord[];
  unit_count?: number;
}

export interface PowerNode {
  id: number;
  x: number;
  y: number;
  mw: number;
  clean_pct: number;
  coal_pct: number;
  count: number;
  iso3: string;
  plants: PowerPlantDetail[];
  first_year: number;
  timeline_mw: number[];
  fuel_mw: Record<string, number>;
  fuel_first_year: Record<string, number>;
}

export interface VectorMapMeta {
  source: string;
  projection: string;
  lat_min: number;
  lat_max: number;
  territory_count: number;
  polygon_count: number;
  vertex_count: number;
  power_plants_total: number;
  power_plants_matched: number;
  power_capacity_gw: number;
  power_node_count: number;
  power_wri_plants?: number;
  power_gem_plants?: number;
  power_gem_units?: number;
  power_fused_plants?: number;
  power_shard_size?: number;
  power_shard_count?: number;
  fuel_types?: string[];
  power_statuses?: string[];
  power_timeline_years?: number[];
}

export interface VectorMapData {
  meta: VectorMapMeta;
  countries: VectorCountry[];
  power_nodes: PowerNode[];
}

export interface PublicSourceMeta {
  name: string;
  provider: string;
  url: string;
  filename: string;
  license: string;
  coverage: string;
}

export interface AuditReport {
  generated_at_utc: string;
  pipeline_duration_sec: number;
  status: 'PASS' | 'WARN';
  spatial_backbone: VectorMapMeta;
  public_sources: Record<string, PublicSourceMeta>;
  ingested_counts: {
    natural_earth_territories: number;
    natural_earth_polygons: number;
    natural_earth_vertices: number;
    owid_maddison_gdp_points: number;
    owid_population_points: number;
    owid_energy_country_years: number;
    wri_power_plants_matched: number;
    wri_power_capacity_gw: number;
    gem_power_plants?: number;
    gem_power_units?: number;
    power_fused_wri_gem?: number;
    worldbank_records: Record<string, number>;
    unido_records?: Record<string, number>;
    un_comtrade_records?: number;
    un_comtrade_corridors?: number;
  };
  atlas_coverage: {
    eras: number;
    chains: number;
    industrial_hubs: number;
    wonders: number;
    migration_arcs: number;
    arcs_by_chain: Record<string, number>;
    arcs_by_era: Record<string, number>;
    maritime_chokepoints: number;
    tracked_economies: number;
    economies_with_worldbank_manf: number;
    economies_without_worldbank_manf: string[];
  };
  integrity_checks: {
    arc_reference_errors: string[];
    hub_spatial_warnings: string[];
    data_layers_disclosure: {
      official_statistics_en: string;
      official_statistics_zh: string;
      historical_reconstruction_en: string;
      historical_reconstruction_zh: string;
    };
  };
}
