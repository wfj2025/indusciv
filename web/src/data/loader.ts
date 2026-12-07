import type {
  AtlasData,
  AuditReport,
  ChainId,
  GemPlantStatus,
  PowerFuelFilter,
  PowerNode,
  PowerPlantDetail,
  PowerPlantOrigin,
  PowerUnitRecord,
  VectorCountry,
  VectorMapData,
  VectorMapMeta,
} from '../types/atlas';
import { resolveHsFilterCodes } from './hsTaxonomy';

const DEFAULT_FUEL_TYPES = [
  'coal',
  'gas',
  'oil',
  'nuclear',
  'hydro',
  'wind',
  'solar',
  'biomass',
  'waste',
  'geo_storage',
  'other',
];

const DEFAULT_ORIGIN_CODES: PowerPlantOrigin[] = ['wri', 'gem', 'both'];

const DEFAULT_STATUS_CODES: GemPlantStatus[] = [
  'operating',
  'construction',
  'pre-construction',
  'announced',
  'retired',
  'mothballed',
  'shelved',
  'cancelled',
];

export function latlonToWorld(lat: number, lon: number, latMin = -56, latMax = 74): [number, number] {
  const clamped = Math.max(Math.min(lat, 85), -85);
  const latRad = (clamped * Math.PI) / 180;
  const scaleX = 0.52 + 0.48 * Math.cos(latRad);
  const x = 0.5 + (lon / 180) * 0.5 * scaleX;
  const yNorm = (latMax - lat) / (latMax - latMin);
  const y = 0.02 + yNorm * 0.46;
  return [x, y];
}

export const DEFAULT_POWER_TIMELINE_YEARS = [1900, 1930, 1950, 1970, 1985, 2000, 2008, 2015, 2020, 2025];

const FUEL_BUILD_LIFE: Record<string, [number, number]> = {
  coal: [3, 45],
  gas: [2, 35],
  oil: [2, 35],
  nuclear: [6, 50],
  hydro: [5, 80],
  wind: [2, 28],
  solar: [1, 28],
  biomass: [2, 30],
  waste: [2, 30],
  geo_storage: [3, 35],
  other: [2, 35],
};

export const FUEL_FILTER_MEMBERS: Record<PowerFuelFilter, string[] | null> = {
  all: null,
  thermal: ['coal', 'gas', 'oil'],
  coal: ['coal'],
  gas: ['gas'],
  oil: ['oil'],
  hydro: ['hydro'],
  nuclear: ['nuclear'],
  non_hydro: ['wind', 'solar', 'biomass', 'waste', 'geo_storage'],
  wind: ['wind'],
  solar: ['solar'],
  biomass: ['biomass'],
  waste: ['waste'],
  geo_storage: ['geo_storage'],
};

export function plantMatchesFuelFilter(fuel: string, filter: PowerFuelFilter): boolean {
  const members = FUEL_FILTER_MEMBERS[filter];
  if (!members) return true;
  return members.includes(fuel);
}

export type PlantLifecycleStatus = 'planned' | 'building' | 'operating' | 'aging';

export function getPlantLifecycleAtYear(
  plant: PowerPlantDetail,
  year: number
): { status: PlantLifecycleStatus; buildStart: number; retireYear: number } {
  const comm = plant.year ?? 2000;
  const [buildYrs, lifeYrs] = FUEL_BUILD_LIFE[plant.fuel] ?? [2, 35];
  const buildStart = comm - buildYrs;
  const retireYear = plant.retire_year ?? comm + lifeYrs;

  // Respect real GEM lifecycle status when available for contemporary years
  if (plant.status && year >= 2022) {
    if (plant.status === 'retired' || plant.status === 'mothballed') {
      return { status: 'aging', buildStart, retireYear };
    }
    if (plant.status === 'construction') {
      return { status: 'building', buildStart, retireYear };
    }
    if (
      plant.status === 'pre-construction' ||
      plant.status === 'announced' ||
      plant.status === 'shelved' ||
      plant.status === 'cancelled'
    ) {
      return { status: 'planned', buildStart, retireYear };
    }
  }

  if (year < buildStart) return { status: 'planned', buildStart, retireYear };
  if (year < comm) return { status: 'building', buildStart, retireYear };
  if (year >= retireYear) return { status: 'aging', buildStart, retireYear };
  return { status: 'operating', buildStart, retireYear };
}

export function getNodeMwAtYear(
  node: PowerNode,
  year: number,
  timelineYears: number[] = DEFAULT_POWER_TIMELINE_YEARS
): number {
  const arr = node.timeline_mw;
  if (!arr || arr.length === 0) return node.mw;
  if (year < node.first_year) return 0;
  if (year >= timelineYears[timelineYears.length - 1]) return arr[arr.length - 1];
  if (year <= timelineYears[0]) return arr[0];
  for (let i = 1; i < timelineYears.length; i++) {
    const y0 = timelineYears[i - 1];
    const y1 = timelineYears[i];
    if (year <= y1) {
      const t = (year - y0) / Math.max(1, y1 - y0);
      return Math.round(arr[i - 1] + (arr[i] - arr[i - 1]) * t);
    }
  }
  return node.mw;
}

export interface NodeFuelView {
  visible: boolean;
  isBuilding: boolean;
  activeMw: number;
  totalMw: number;
  firstYear: number;
}

export function getNodeFuelView(
  node: PowerNode,
  filter: PowerFuelFilter,
  year: number,
  timelineYears: number[] = DEFAULT_POWER_TIMELINE_YEARS
): NodeFuelView {
  if (filter === 'all') {
    if (year < node.first_year - 3) {
      return { visible: false, isBuilding: false, activeMw: 0, totalMw: node.mw, firstYear: node.first_year };
    }
    const isBuilding = year < node.first_year;
    const activeMw = isBuilding ? Math.min(node.mw, 120) : getNodeMwAtYear(node, year, timelineYears);
    return {
      visible: isBuilding || activeMw > 0,
      isBuilding,
      activeMw,
      totalMw: node.mw,
      firstYear: node.first_year,
    };
  }

  const members = FUEL_FILTER_MEMBERS[filter] ?? [];
  let totalMw = 0;
  let firstYear = 9999;
  for (const f of members) {
    const fMw = node.fuel_mw[f] ?? 0;
    if (fMw > 0) {
      totalMw += fMw;
      const fy = node.fuel_first_year[f];
      if (fy != null && fy < firstYear) firstYear = fy;
    }
  }
  if (totalMw <= 0 || firstYear === 9999) {
    return { visible: false, isBuilding: false, activeMw: 0, totalMw: 0, firstYear: 9999 };
  }
  if (year < firstYear - 3) {
    return { visible: false, isBuilding: false, activeMw: 0, totalMw, firstYear };
  }
  const isBuilding = year < firstYear;
  if (isBuilding) {
    return { visible: true, isBuilding: true, activeMw: Math.min(totalMw, 120), totalMw, firstYear };
  }
  // Smooth ramp from firstYear -> 2021 capped by node's overall growth fraction
  const span = Math.max(4, 2021 - firstYear);
  const ramp = Math.min(1, 0.35 + 0.65 * ((year - firstYear) / span));
  const activeMw = Math.max(1, Math.round(totalMw * ramp));
  return { visible: true, isBuilding: false, activeMw, totalMw, firstYear };
}

type RawUnitTuple = [
  string,
  number,
  number,
  number | null,
  number | null,
  string | null,
  string | null,
  string | null,
];

interface RawPlantExtras {
  ry?: number;
  pa?: string;
  tc?: string;
  fd?: string;
  of?: string;
  sl?: string;
  la?: string;
  wk?: string;
  ur?: string;
  gi?: string;
  wi?: string;
  wp?: string;
  ln?: string;
  fl?: string;
  gs?: Record<string, number>;
  es?: Record<string, number>;
  un?: RawUnitTuple[];
  uc?: number;
}

type RawPlantTuple = [
  string,
  number,
  number,
  number,
  number?,
  number?,
  number?,
  string?,
  (string | number)?,
  number?,
  number?,
  number?,
  RawPlantExtras?,
];

type RawFuelStatTuple = [number, number, number];

type RawPowerNodeTuple = [
  number,
  number,
  number,
  number,
  number,
  number,
  string?,
  RawPlantTuple[]?,
  number?,
  number[]?,
  RawFuelStatTuple[]?,
];

interface RawPowerPlantsArchive {
  fuel_types: string[];
  sources: string[];
  total_plants: number;
  nodes: RawPlantTuple[][];
}

interface RawPowerShard {
  shard: number;
  start_id: number;
  end_id: number;
  fuel_types: string[];
  statuses?: string[];
  sources: string[];
  nodes: Record<string, RawPlantTuple[]>;
}

interface RawVectorCountry extends Omit<VectorCountry, 'rings'> {
  rings?: [number, number][][];
  drings?: number[][];
}

interface RawVectorMapPayload {
  meta: VectorMapMeta & { ring_scale?: number };
  countries: RawVectorCountry[];
  power_nodes: RawPowerNodeTuple[];
}

export interface LoadedBundle {
  vectorMap: VectorMapData;
  atlas: AtlasData;
  audit: AuditReport;
}

declare global {
  interface Window {
    __INDUSCIV_BUNDLE__?: {
      vectorMap: RawVectorMapPayload;
      atlas: AtlasData;
      audit: AuditReport;
    };
  }
}

function decodePlantTuple(
  p: RawPlantTuple,
  fuelTypes: string[],
  sourceTable?: string[],
  statusTable?: string[]
): PowerPlantDetail {
  const rawSrc = p[8];
  const source =
    typeof rawSrc === 'number'
      ? rawSrc >= 0 && sourceTable
        ? sourceTable[rawSrc]
        : undefined
      : rawSrc || undefined;
  const originIdx = typeof p[10] === 'number' ? p[10] : 0;
  const statusIdx = typeof p[11] === 'number' ? p[11] : 0;
  const statuses = (statusTable && statusTable.length > 0 ? statusTable : DEFAULT_STATUS_CODES) as GemPlantStatus[];
  const ex = p[12];

  let units: PowerUnitRecord[] | undefined;
  if (ex?.un && ex.un.length > 0) {
    units = ex.un.map((u) => ({
      name: u[0],
      mw: u[1],
      status: statuses[u[2]] ?? 'operating',
      start_year: u[3],
      retire_year: u[4],
      tech: u[5],
      fuel_detail: u[6],
      unit_id: u[7],
    }));
  }

  return {
    name: p[0],
    fuel: fuelTypes[p[1]] ?? 'other',
    mw: p[2],
    year: p[3] && p[3] > 0 ? p[3] : null,
    year_est: p[9] === 1,
    gen_gwh: typeof p[4] === 'number' && p[4] > 0 ? p[4] : null,
    lat: typeof p[5] === 'number' ? p[5] : null,
    lon: typeof p[6] === 'number' ? p[6] : null,
    owner: p[7] || undefined,
    source,
    origin: DEFAULT_ORIGIN_CODES[originIdx] ?? 'wri',
    status: statuses[statusIdx] ?? 'operating',
    retire_year: ex?.ry ?? null,
    parent: ex?.pa,
    tech: ex?.tc,
    fuel_detail: ex?.fd,
    other_fuels: ex?.of,
    subloc: ex?.sl,
    loc_acc: ex?.la,
    wiki_url: ex?.wk,
    url: ex?.ur,
    gem_id: ex?.gi,
    gppd_id: ex?.wi,
    wepp_id: ex?.wp,
    local_name: ex?.ln,
    flags: ex?.fl,
    gen_series: ex?.gs,
    est_gen_series: ex?.es,
    units,
    unit_count: ex?.uc ?? units?.length,
  };
}

function decodeDeltaRing(flat: number[], scale: number): [number, number][] {
  const out: [number, number][] = [];
  if (flat.length < 6) return out;
  let ix = flat[0];
  let iy = flat[1];
  out.push([ix / scale, iy / scale]);
  for (let i = 2; i < flat.length; i += 2) {
    ix += flat[i];
    iy += flat[i + 1];
    out.push([ix / scale, iy / scale]);
  }
  return out;
}

let activePowerShardSize = 0;

function decodeVectorMap(raw: RawVectorMapPayload): VectorMapData {
  const scale = raw.meta.ring_scale || 10000;
  const fuelTypes = raw.meta.fuel_types && raw.meta.fuel_types.length > 0 ? raw.meta.fuel_types : DEFAULT_FUEL_TYPES;
  const statusTable = raw.meta.power_statuses;
  activePowerShardSize = raw.meta.power_shard_size || 0;

  const countries: VectorCountry[] = raw.countries.map((c) => {
    const rings: [number, number][][] = c.rings
      ? c.rings
      : (c.drings || []).map((dr) => decodeDeltaRing(dr, scale));
    return {
      iso3: c.iso3,
      name: c.name,
      bbox: c.bbox,
      rings,
      era_power: c.era_power,
      era_rust: c.era_rust,
      era_chains: c.era_chains,
      low_carbon_pct: c.low_carbon_pct,
      rd_pct: c.rd_pct ?? null,
      mht_va_pct: c.mht_va_pct ?? null,
      pop_m: c.pop_m ?? null,
    };
  });

  const power_nodes: PowerNode[] = raw.power_nodes.map((n, idx) => {
    const rawPlants = Array.isArray(n[7]) ? n[7] : [];
    const plants: PowerPlantDetail[] = rawPlants.map((p) => decodePlantTuple(p, fuelTypes, undefined, statusTable));
    const mw = n[2];
    const first_year = typeof n[8] === 'number' && n[8] > 0 ? n[8] : 1995;
    const timeline_mw = Array.isArray(n[9]) && n[9].length > 0 ? n[9] : DEFAULT_POWER_TIMELINE_YEARS.map(() => mw);
    const fuel_mw: Record<string, number> = {};
    const fuel_first_year: Record<string, number> = {};
    const rawFuelStats = Array.isArray(n[10]) ? n[10] : [];
    for (const fs of rawFuelStats) {
      const fName = fuelTypes[fs[0]] ?? 'other';
      fuel_mw[fName] = (fuel_mw[fName] ?? 0) + fs[1];
      const prev = fuel_first_year[fName];
      if (prev == null || fs[2] < prev) fuel_first_year[fName] = fs[2];
    }
    return {
      id: idx,
      x: n[0] > 1.5 ? n[0] / scale : n[0],
      y: n[1] > 1.5 ? n[1] / scale : n[1],
      mw,
      clean_pct: n[3],
      coal_pct: n[4],
      count: n[5],
      iso3: typeof n[6] === 'string' ? n[6] : '',
      plants,
      first_year,
      timeline_mw,
      fuel_mw,
      fuel_first_year,
    };
  });

  return {
    meta: raw.meta,
    countries,
    power_nodes,
  };
}

const powerShardPromises = new Map<number, Promise<Map<number, PowerPlantDetail[]> | null>>();
const decodedClusterCache = new Map<number, PowerPlantDetail[]>();
let legacyPowerArchivePromise: Promise<RawPowerPlantsArchive | null> | null = null;

export function getPowerShardIndex(nodeId: number, shardSize?: number): number {
  const sz = shardSize || activePowerShardSize;
  if (!sz || sz <= 0) return -1;
  return Math.floor(nodeId / sz);
}

/** Synchronous cache lookup for individual plants in a cluster (for 60fps canvas rendering). */
export function getCachedClusterPlants(nodeId: number): PowerPlantDetail[] | null {
  return decodedClusterCache.get(nodeId) ?? null;
}

/** Lazy-load and decode a spatial power shard (~1 MB) into the cluster cache. */
export async function loadPowerShard(shardIdx: number): Promise<Map<number, PowerPlantDetail[]> | null> {
  if (window.__INDUSCIV_BUNDLE__ || shardIdx < 0) return null;
  let prom = powerShardPromises.get(shardIdx);
  if (!prom) {
    const base = import.meta.env.BASE_URL || './';
    const padded = String(shardIdx).padStart(2, '0');
    prom = fetch(`${base}data/power_shards/shard_${padded}.json`)
      .then((res) => (res.ok ? (res.json() as Promise<RawPowerShard>) : null))
      .then((shard) => {
        if (!shard) return null;
        const fuelTypes = shard.fuel_types?.length ? shard.fuel_types : DEFAULT_FUEL_TYPES;
        const result = new Map<number, PowerPlantDetail[]>();
        for (const [k, list] of Object.entries(shard.nodes)) {
          const nid = Number(k);
          const decoded = list.map((p) => decodePlantTuple(p, fuelTypes, shard.sources, shard.statuses));
          decodedClusterCache.set(nid, decoded);
          result.set(nid, decoded);
        }
        return result;
      })
      .catch(() => null);
    powerShardPromises.set(shardIdx, prom);
  }
  return prom;
}

/** Lazy-load all single-plant & unit-level records for a cluster node (from spatial shard, with legacy fallback). */
export async function loadClusterPlants(nodeId: number, shardSize?: number): Promise<PowerPlantDetail[] | null> {
  const cached = decodedClusterCache.get(nodeId);
  if (cached) return cached;
  if (window.__INDUSCIV_BUNDLE__) {
    return null;
  }

  const shardIdx = getPowerShardIndex(nodeId, shardSize);
  if (shardIdx >= 0) {
    await loadPowerShard(shardIdx);
    const after = decodedClusterCache.get(nodeId);
    if (after) return after;
  }

  // Fallback to legacy single power_plants.json if shards unavailable
  if (!legacyPowerArchivePromise) {
    const base = import.meta.env.BASE_URL || './';
    legacyPowerArchivePromise = fetch(`${base}data/power_plants.json`)
      .then((res) => (res.ok ? (res.json() as Promise<RawPowerPlantsArchive>) : null))
      .catch(() => null);
  }
  const archive = await legacyPowerArchivePromise;
  if (!archive || !archive.nodes[nodeId]) return null;
  const fuelTypes = archive.fuel_types?.length ? archive.fuel_types : DEFAULT_FUEL_TYPES;
  const decoded = archive.nodes[nodeId].map((p) => decodePlantTuple(p, fuelTypes, archive.sources));
  decodedClusterCache.set(nodeId, decoded);
  return decoded;
}

export async function loadAtlasBundle(): Promise<LoadedBundle> {
  if (window.__INDUSCIV_BUNDLE__) {
    const inline = window.__INDUSCIV_BUNDLE__;
    return {
      vectorMap: decodeVectorMap(inline.vectorMap),
      atlas: inline.atlas,
      audit: inline.audit,
    };
  }

  const base = import.meta.env.BASE_URL || '/';
  const [vecRes, atlasRes, auditRes] = await Promise.all([
    fetch(`${base}data/vectormap.json`),
    fetch(`${base}data/atlas.json`),
    fetch(`${base}data/audit_report.json`),
  ]);

  if (!vecRes.ok || !atlasRes.ok || !auditRes.ok) {
    throw new Error('Failed to load generated ETL datasets from /data/. Run `python3 etl/run_pipeline.py` first.');
  }

  const [rawVec, atlas, audit] = (await Promise.all([
    vecRes.json(),
    atlasRes.json(),
    auditRes.json(),
  ])) as [RawVectorMapPayload, AtlasData, AuditReport];

  return {
    vectorMap: decodeVectorMap(rawVec),
    atlas,
    audit,
  };
}

// ==================== SHARDED ANNUAL UN COMTRADE LOADER (2000–2023) ====================

export type RawTradeSeriesTuple = [string, string, string, Record<string, number>];

export interface TradeShardData {
  chain: ChainId;
  years: number[];
  hs_codes: string[];
  rows: RawTradeSeriesTuple[];
}

export interface AnnualTradeFlow {
  id: string;
  chain: ChainId;
  from: string;
  to: string;
  usd_b: number;
  base_usd_b: number;
  pct_change: number | null;
  hs_codes: string[];
  role: 'bilateral' | 'export' | 'import';
}

export interface AnnualTradeQueryResult {
  effectiveYear: number | null;
  flows: AnnualTradeFlow[];
  countryStats: {
    iso3: string;
    totalExportB: number;
    totalImportB: number;
    tradeBalanceB: number;
  } | null;
}

const tradeShardCache = new Map<ChainId, TradeShardData | null>();
const tradeShardPending = new Map<ChainId, Promise<TradeShardData | null>>();

export async function loadTradeShard(chain: ChainId): Promise<TradeShardData | null> {
  if (tradeShardCache.has(chain)) return tradeShardCache.get(chain) ?? null;
  if (tradeShardPending.has(chain)) return tradeShardPending.get(chain)!;

  const base = import.meta.env.BASE_URL || '/';
  const p = fetch(`${base}data/trade/${chain}.json`)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as TradeShardData;
      tradeShardCache.set(chain, data);
      return data;
    })
    .catch(() => {
      tradeShardCache.set(chain, null);
      return null;
    })
    .finally(() => {
      tradeShardPending.delete(chain);
    });

  tradeShardPending.set(chain, p);
  return p;
}

function getValueAtYear(yrMap: Record<string, number>, year: number): number {
  const exact = yrMap[String(year)];
  if (exact != null) return exact;
  const keys = Object.keys(yrMap)
    .map(Number)
    .filter((n) => !Number.isNaN(n))
    .sort((a, b) => a - b);
  if (keys.length === 0) return 0;
  if (year <= keys[0]) {
    return keys[0] - year <= 5 ? yrMap[String(keys[0])] : 0;
  }
  if (year >= keys[keys.length - 1]) {
    return yrMap[String(keys[keys.length - 1])];
  }
  let lo = keys[0];
  let hi = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (keys[i] <= year && year <= keys[i + 1]) {
      lo = keys[i];
      hi = keys[i + 1];
      break;
    }
  }
  const vLo = yrMap[String(lo)];
  const vHi = yrMap[String(hi)];
  const t = (year - lo) / Math.max(1, hi - lo);
  return vLo + (vHi - vLo) * t;
}

export function queryAnnualTradeFlows(
  shards: TradeShardData[],
  requestedYear: number,
  hsFilter: string, // 'all' | 'grp:50-55' | '61' ...
  focusCountryIso: string | null,
  direction: 'both' | 'export' | 'import',
  fallbackAtlas?: AtlasData
): AnnualTradeQueryResult {
  if (requestedYear < 2000) {
    return { effectiveYear: null, flows: [], countryStats: null };
  }
  const effectiveYear = Math.min(2023, Math.max(2000, requestedYear));
  const baseYear = Math.max(2000, effectiveYear - 5);

  // Resolve allowed HS codes across all 12 industries (L1 sub-groups or exact L2 HS chapters)
  const allowedHs = resolveHsFilterCodes(hsFilter);

  // Aggregate by (chain, from, to) across matching HS chapters
  const agg = new Map<
    string,
    { chain: ChainId; from: string; to: string; usd: number; base: number; hs: Set<string> }
  >();

  if (shards.length > 0) {
    for (const shard of shards) {
      for (const [fromIso, toIso, hs, yrMap] of shard.rows) {
        if (allowedHs && !allowedHs.has(hs)) continue;
        const val = getValueAtYear(yrMap, effectiveYear);
        if (val <= 0) continue;
        const bval = getValueAtYear(yrMap, baseYear);
        const key = `${shard.chain}|${fromIso}|${toIso}`;
        let entry = agg.get(key);
        if (!entry) {
          entry = { chain: shard.chain, from: fromIso, to: toIso, usd: 0, base: 0, hs: new Set() };
          agg.set(key, entry);
        }
        entry.usd += val;
        entry.base += bval;
        entry.hs.add(hs);
      }
    }
  } else if (fallbackAtlas?.comtrade) {
    // Graceful fallback when running standalone HTML offline
    for (const c of fallbackAtlas.comtrade.corridors) {
      const val = effectiveYear <= 2014 ? c.usd_2010_b : c.usd_2023_b;
      if (val <= 0) continue;
      const key = `${c.chain}|${c.from}|${c.to}`;
      agg.set(key, {
        chain: c.chain,
        from: c.from,
        to: c.to,
        usd: val,
        base: c.usd_2010_b,
        hs: new Set(c.hs),
      });
    }
  }

  let totalExportB = 0;
  let totalImportB = 0;
  const flows: AnnualTradeFlow[] = [];

  for (const e of agg.values()) {
    const usd = Number(e.usd.toFixed(2));
    const base = Number(e.base.toFixed(2));
    if (usd < 0.02) continue;

    if (focusCountryIso) {
      const isExp = e.from === focusCountryIso;
      const isImp = e.to === focusCountryIso;
      if (!isExp && !isImp) continue;
      if (isExp) totalExportB += usd;
      if (isImp) totalImportB += usd;
      if (direction === 'export' && !isExp) continue;
      if (direction === 'import' && !isImp) continue;
      const pct = base >= 0.05 ? Number((((usd - base) / base) * 100).toFixed(1)) : null;
      flows.push({
        id: `at_${e.chain}_${e.from}_${e.to}`,
        chain: e.chain,
        from: e.from,
        to: e.to,
        usd_b: usd,
        base_usd_b: base,
        pct_change: pct,
        hs_codes: Array.from(e.hs).sort(),
        role: isExp ? 'export' : 'import',
      });
    } else {
      const pct = base >= 0.05 ? Number((((usd - base) / base) * 100).toFixed(1)) : null;
      flows.push({
        id: `at_${e.chain}_${e.from}_${e.to}`,
        chain: e.chain,
        from: e.from,
        to: e.to,
        usd_b: usd,
        base_usd_b: base,
        pct_change: pct,
        hs_codes: Array.from(e.hs).sort(),
        role: 'bilateral',
      });
    }
  }

  flows.sort((a, b) => b.usd_b - a.usd_b);

  return {
    effectiveYear,
    flows,
    countryStats: focusCountryIso
      ? {
          iso3: focusCountryIso,
          totalExportB: Number(totalExportB.toFixed(2)),
          totalImportB: Number(totalImportB.toFixed(2)),
          tradeBalanceB: Number((totalExportB - totalImportB).toFixed(2)),
        }
      : null,
  };
}

// ==================== LAZY-LOADED HISTORICAL BASEMAPS (1783–1994) ====================

export const HISTORICAL_MAP_YEARS = [1783, 1815, 1880, 1914, 1938, 1945, 1960, 1994] as const;

export interface HistoricalPolity {
  name: string;
  name_zh: string;
  color: string;
  bbox: [number, number, number, number];
  cx: number;
  cy: number;
  area: number;
  rings: [number, number][][];
}

export interface HistoricalBasemapData {
  year: number;
  source: string;
  polities: HistoricalPolity[];
}

interface RawHistoricalPayload {
  year: number;
  ring_scale?: number;
  source: string;
  polities: (Omit<HistoricalPolity, 'rings'> & { drings: number[][] })[];
}

export function getHistoricalMapYear(currentYear: number): number {
  if (currentYear <= 1800) return 1783;
  if (currentYear <= 1850) return 1815;
  if (currentYear <= 1900) return 1880;
  if (currentYear <= 1928) return 1914;
  if (currentYear <= 1942) return 1938;
  if (currentYear <= 1954) return 1945;
  if (currentYear <= 1980) return 1960;
  return 1994;
}

const historicalMapCache = new Map<number, HistoricalBasemapData | null>();
const historicalMapPending = new Map<number, Promise<HistoricalBasemapData | null>>();

export async function loadHistoricalBasemap(year: number): Promise<HistoricalBasemapData | null> {
  if (historicalMapCache.has(year)) return historicalMapCache.get(year) ?? null;
  if (historicalMapPending.has(year)) return historicalMapPending.get(year)!;

  const base = import.meta.env.BASE_URL || '/';
  const p = fetch(`${base}data/history/world_${year}.json`)
    .then(async (res) => {
      if (!res.ok) return null;
      const raw = (await res.json()) as RawHistoricalPayload;
      const scale = raw.ring_scale || 10000;
      const polities: HistoricalPolity[] = raw.polities.map((pol) => ({
        name: pol.name,
        name_zh: pol.name_zh,
        color: pol.color,
        bbox: pol.bbox,
        cx: pol.cx,
        cy: pol.cy,
        area: pol.area,
        rings: pol.drings.map((dr) => decodeDeltaRing(dr, scale)),
      }));
      const decoded: HistoricalBasemapData = {
        year: raw.year,
        source: raw.source,
        polities,
      };
      historicalMapCache.set(year, decoded);
      return decoded;
    })
    .catch(() => {
      historicalMapCache.set(year, null);
      return null;
    })
    .finally(() => {
      historicalMapPending.delete(year);
    });

  historicalMapPending.set(year, p);
  return p;
}

import type { PoliticalAtlasData } from '../types/political';

let politicalAtlasCache: PoliticalAtlasData | null = null;
let politicalAtlasPending: Promise<PoliticalAtlasData | null> | null = null;

export async function loadPoliticalAtlas(): Promise<PoliticalAtlasData | null> {
  if (politicalAtlasCache) return politicalAtlasCache;
  const embedded = (window as unknown as { __INDUSCIV_BUNDLE__?: { politicalAtlas?: PoliticalAtlasData } })
    .__INDUSCIV_BUNDLE__?.politicalAtlas;
  if (embedded) {
    politicalAtlasCache = embedded;
    return embedded;
  }
  if (politicalAtlasPending) return politicalAtlasPending;
  const base = import.meta.env.BASE_URL || '/';
  politicalAtlasPending = fetch(`${base}data/political_atlas.json`)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as PoliticalAtlasData;
      politicalAtlasCache = data;
      return data;
    })
    .catch(() => null)
    .finally(() => {
      politicalAtlasPending = null;
    });
  return politicalAtlasPending;
}



