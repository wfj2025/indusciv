import type {
  AtlasData,
  AuditReport,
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
  'solar',
  'wind',
  'biomass',
  'geothermal',
  'other',
];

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
];

type RawPowerNodeTuple = [
  number,
  number,
  number,
  number,
  number,
  number,
  string?,
  RawPlantTuple[]?,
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
    return {
      id: idx,
      x: n[0] > 1.5 ? n[0] / scale : n[0],
      y: n[1] > 1.5 ? n[1] / scale : n[1],
      mw: n[2],
      clean_pct: n[3],
      coal_pct: n[4],
      count: n[5],
      iso3: typeof n[6] === 'string' ? n[6] : '',
      plants,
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
