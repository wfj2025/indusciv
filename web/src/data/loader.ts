import type { AtlasData, AuditReport, PowerNode, VectorCountry, VectorMapData, VectorMapMeta } from '../types/atlas';

interface RawVectorMapPayload {
  meta: VectorMapMeta;
  countries: VectorCountry[];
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

function decodeVectorMap(raw: RawVectorMapPayload): VectorMapData {
  const power_nodes: PowerNode[] = raw.power_nodes.map((n) => ({
    x: n[0],
    y: n[1],
    mw: n[2],
    clean_pct: n[3],
    coal_pct: n[4],
    count: n[5],
  }));
  return {
    meta: raw.meta,
    countries: raw.countries,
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
