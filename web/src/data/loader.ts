import type { AtlasData, AuditReport, PowerNode, VectorCountry, VectorMapData, VectorMapMeta } from '../types/atlas';

interface RawVectorCountry extends Omit<VectorCountry, 'rings'> {
  rings?: [number, number][][];
  drings?: number[][];
}

interface RawVectorMapPayload {
  meta: VectorMapMeta & { ring_scale?: number };
  countries: RawVectorCountry[];
  power_nodes: [number, number, number, number, number, number][];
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
    };
  });

  const power_nodes: PowerNode[] = raw.power_nodes.map((n) => ({
    x: n[0] > 1.5 ? n[0] / scale : n[0],
    y: n[1] > 1.5 ? n[1] / scale : n[1],
    mw: n[2],
    clean_pct: n[3],
    coal_pct: n[4],
    count: n[5],
  }));

  return {
    meta: raw.meta,
    countries,
    power_nodes,
  };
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
