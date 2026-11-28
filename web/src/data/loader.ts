import type { AtlasData, AuditReport, HexGridData, HexGridMeta, HexTile } from '../types/atlas';

interface RawHexGridPayload {
  meta: HexGridMeta;
  hexes: [
    number, // x
    number, // y
    string, // iso3
    number, // biome
    number, // coastal
    number, // pw_mw
    number, // pw_coal
    number, // pw_clean_pct
    number[], // era_power
    number[], // era_rust
    number[], // era_dom_chain
  ][];
}

export interface LoadedBundle {
  hexGrid: HexGridData;
  atlas: AtlasData;
  audit: AuditReport;
}

export async function loadAtlasBundle(): Promise<LoadedBundle> {
  const base = import.meta.env.BASE_URL || '/';
  const [hexRes, atlasRes, auditRes] = await Promise.all([
    fetch(`${base}data/hexgrid.json`),
    fetch(`${base}data/atlas.json`),
    fetch(`${base}data/audit_report.json`),
  ]);

  if (!hexRes.ok || !atlasRes.ok || !auditRes.ok) {
    throw new Error('Failed to load generated ETL datasets from /data/. Run `python3 etl/run_pipeline.py` first.');
  }

  const [rawHex, atlas, audit] = (await Promise.all([
    hexRes.json(),
    atlasRes.json(),
    auditRes.json(),
  ])) as [RawHexGridPayload, AtlasData, AuditReport];

  const tiles: HexTile[] = rawHex.hexes.map((row, idx) => ({
    idx,
    x: row[0],
    y: row[1],
    iso3: row[2],
    biome: row[3],
    coastal: row[4],
    pw_mw: row[5],
    pw_coal: row[6],
    pw_clean_pct: row[7],
    era_power: row[8],
    era_rust: row[9],
    era_dom_chain: row[10],
  }));

  return {
    hexGrid: { meta: rawHex.meta, tiles },
    atlas,
    audit,
  };
}
