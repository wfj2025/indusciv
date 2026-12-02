import type {
  AtlasData,
  AuditReport,
  PowerFuelFilter,
  PowerNode,
  PowerPlantDetail,
  VectorCountry,
  VectorMapData,
  VectorMapMeta,
} from '../types/atlas';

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
  const retireYear = comm + lifeYrs;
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
  sourceTable?: string[]
): PowerPlantDetail {
  const rawSrc = p[8];
  const source =
    typeof rawSrc === 'number'
      ? rawSrc >= 0 && sourceTable
        ? sourceTable[rawSrc]
        : undefined
      : rawSrc || undefined;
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

function decodeVectorMap(raw: RawVectorMapPayload): VectorMapData {
  const scale = raw.meta.ring_scale || 10000;
  const fuelTypes = raw.meta.fuel_types && raw.meta.fuel_types.length > 0 ? raw.meta.fuel_types : DEFAULT_FUEL_TYPES;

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
    const plants: PowerPlantDetail[] = rawPlants.map((p) => decodePlantTuple(p, fuelTypes));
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

let powerArchivePromise: Promise<RawPowerPlantsArchive | null> | null = null;

/** Lazy-load the complete 33,797-plant WRI archive on first cluster click (cached in memory). */
export async function loadClusterPlants(nodeId: number): Promise<PowerPlantDetail[] | null> {
  if (window.__INDUSCIV_BUNDLE__) {
    // Offline single-file HTML mode cannot fetch external JSON over file://
    return null;
  }
  if (!powerArchivePromise) {
    const base = import.meta.env.BASE_URL || './';
    powerArchivePromise = fetch(`${base}data/power_plants.json`)
      .then((res) => (res.ok ? (res.json() as Promise<RawPowerPlantsArchive>) : null))
      .catch(() => null);
  }
  const archive = await powerArchivePromise;
  if (!archive || !archive.nodes[nodeId]) return null;
  const fuelTypes = archive.fuel_types?.length ? archive.fuel_types : DEFAULT_FUEL_TYPES;
  return archive.nodes[nodeId].map((p) => decodePlantTuple(p, fuelTypes, archive.sources));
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
