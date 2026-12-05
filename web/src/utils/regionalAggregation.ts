import type { AnnualTradeFlow } from '../data/loader';
import type { ChainId, FlowType, IndustrialHub, MigrationArc } from '../types/atlas';

export type MacroRegionId =
  | 'europe'
  | 'north_america'
  | 'east_asia'
  | 'south_se_asia'
  | 'latin_america'
  | 'mena_africa'
  | 'oceania';

export interface MacroRegionDef {
  id: MacroRegionId;
  name_zh: string;
  name_en: string;
  short_zh: string;
  short_en: string;
  x: number;
  y: number;
  focusZoom: number;
  color: string;
}

export const MACRO_REGIONS: Record<MacroRegionId, MacroRegionDef> = {
  europe: {
    id: 'europe',
    name_zh: '欧洲工业带',
    name_en: 'Europe',
    short_zh: '欧洲',
    short_en: 'Europe',
    x: 0.528,
    y: 0.105,
    focusZoom: 2650,
    color: '#5b9bd5',
  },
  north_america: {
    id: 'north_america',
    name_zh: '北美工业带',
    name_en: 'North America',
    short_zh: '北美',
    short_en: 'N. America',
    x: 0.255,
    y: 0.142,
    focusZoom: 2350,
    color: '#38a3b8',
  },
  east_asia: {
    id: 'east_asia',
    name_zh: '东亚制造极',
    name_en: 'East Asia',
    short_zh: '东亚',
    short_en: 'East Asia',
    x: 0.822,
    y: 0.168,
    focusZoom: 2650,
    color: '#e2b144',
  },
  south_se_asia: {
    id: 'south_se_asia',
    name_zh: '南亚与东盟',
    name_en: 'South & SE Asia',
    short_zh: '南亚/东盟',
    short_en: 'S & SE Asia',
    x: 0.742,
    y: 0.232,
    focusZoom: 2550,
    color: '#3ba57a',
  },
  latin_america: {
    id: 'latin_america',
    name_zh: '拉美资源与制造带',
    name_en: 'Latin America',
    short_zh: '拉美',
    short_en: 'LatAm',
    x: 0.345,
    y: 0.345,
    focusZoom: 2250,
    color: '#d97742',
  },
  mena_africa: {
    id: 'mena_africa',
    name_zh: '中东与非洲',
    name_en: 'MENA & Africa',
    short_zh: '中东/非洲',
    short_en: 'MENA & Africa',
    x: 0.582,
    y: 0.215,
    focusZoom: 2250,
    color: '#c084fc',
  },
  oceania: {
    id: 'oceania',
    name_zh: '大洋洲资源带',
    name_en: 'Oceania',
    short_zh: '大洋洲',
    short_en: 'Oceania',
    x: 0.848,
    y: 0.365,
    focusZoom: 2400,
    color: '#6ec4c4',
  },
};

export const MACRO_REGION_LIST: MacroRegionDef[] = Object.values(MACRO_REGIONS);

const ISO3_TO_REGION: Record<string, MacroRegionId> = {
  // Europe (incl. Russia / Ukraine / Turkey as Euro-industrial periphery)
  GBR: 'europe', DEU: 'europe', FRA: 'europe', ITA: 'europe', ESP: 'europe', NLD: 'europe',
  BEL: 'europe', CHE: 'europe', AUT: 'europe', SWE: 'europe', NOR: 'europe', DNK: 'europe',
  FIN: 'europe', POL: 'europe', CZE: 'europe', HUN: 'europe', SVK: 'europe', ROU: 'europe',
  BGR: 'europe', PRT: 'europe', IRL: 'europe', GRC: 'europe', UKR: 'europe', RUS: 'europe',
  BLR: 'europe', SRB: 'europe', HRV: 'europe', SVN: 'europe', LTU: 'europe', LVA: 'europe',
  EST: 'europe', LUX: 'europe', ISL: 'europe', TUR: 'europe',
  // North America (USMCA)
  USA: 'north_america', CAN: 'north_america', MEX: 'north_america',
  // East Asia
  CHN: 'east_asia', JPN: 'east_asia', KOR: 'east_asia', TWN: 'east_asia', HKG: 'east_asia',
  MNG: 'east_asia', PRK: 'east_asia', MAC: 'east_asia',
  // South & Southeast Asia
  IND: 'south_se_asia', VNM: 'south_se_asia', THA: 'south_se_asia', MYS: 'south_se_asia',
  SGP: 'south_se_asia', IDN: 'south_se_asia', PHL: 'south_se_asia', BGD: 'south_se_asia',
  PAK: 'south_se_asia', KHM: 'south_se_asia', MMR: 'south_se_asia', LKA: 'south_se_asia',
  LAO: 'south_se_asia', BRN: 'south_se_asia', NPL: 'south_se_asia',
  // Latin America & Caribbean
  BRA: 'latin_america', ARG: 'latin_america', CHL: 'latin_america', COL: 'latin_america',
  PER: 'latin_america', BOL: 'latin_america', ECU: 'latin_america', VEN: 'latin_america',
  URY: 'latin_america', PRY: 'latin_america', CRI: 'latin_america', PAN: 'latin_america',
  DOM: 'latin_america', GTM: 'latin_america', HND: 'latin_america', SLV: 'latin_america',
  CUB: 'latin_america', JAM: 'latin_america', TTO: 'latin_america',
  // MENA & Africa (+ Central Asia resource corridor)
  SAU: 'mena_africa', ARE: 'mena_africa', QAT: 'mena_africa', KWT: 'mena_africa',
  OMN: 'mena_africa', BHR: 'mena_africa', ISR: 'mena_africa', EGY: 'mena_africa',
  MAR: 'mena_africa', DZA: 'mena_africa', TUN: 'mena_africa', ZAF: 'mena_africa',
  NGA: 'mena_africa', KEN: 'mena_africa', ETH: 'mena_africa', COD: 'mena_africa',
  ZMB: 'mena_africa', GHA: 'mena_africa', AGO: 'mena_africa', TZA: 'mena_africa',
  GIN: 'mena_africa', MOZ: 'mena_africa', NAM: 'mena_africa', BWA: 'mena_africa',
  IRN: 'mena_africa', IRQ: 'mena_africa', JOR: 'mena_africa', KAZ: 'mena_africa',
  UZB: 'mena_africa', AZE: 'mena_africa',
  // Oceania
  AUS: 'oceania', NZL: 'oceania', PNG: 'oceania', NCL: 'oceania',
};

export function getMacroRegionForIso(iso3?: string, x?: number, y?: number): MacroRegionId {
  if (iso3 && ISO3_TO_REGION[iso3]) return ISO3_TO_REGION[iso3];
  if (x != null && y != null) {
    if (x < 0.42) return y < 0.23 ? 'north_america' : 'latin_america';
    if (x < 0.67) return y < 0.165 ? 'europe' : 'mena_africa';
    if (y > 0.32) return 'oceania';
    return y < 0.195 ? 'east_asia' : 'south_se_asia';
  }
  return 'europe';
}

export interface AggregatedMigrationTrunk {
  id: string;
  from: MacroRegionId;
  to: MacroRegionId;
  count: number;
  totalWeight: number;
  dominantChain: ChainId;
  dominantFlowType: FlowType;
  isCurrentEra: boolean;
  arcs: MigrationArc[];
}

export interface AggregatedRegionNodeStats {
  region: MacroRegionDef;
  internalCount: number;
  internalWeight: number;
  outboundCount: number;
  inboundCount: number;
  internalUsdB: number;
  outboundUsdB: number;
  inboundUsdB: number;
}

export interface AggregatedTradeTrunk {
  id: string;
  from: MacroRegionId;
  to: MacroRegionId;
  usd_b: number;
  corridorCount: number;
  dominantChain: ChainId;
  topFlows: AnnualTradeFlow[];
}

export const AUTO_EXPAND_ZOOM_THRESHOLD = 1850;

export function aggregateMigrationArcs(
  arcs: MigrationArc[],
  hubMap: Map<string, IndustrialHub>,
  eraIndex: number
): {
  trunks: AggregatedMigrationTrunk[];
  nodes: Record<MacroRegionId, AggregatedRegionNodeStats>;
} {
  const nodes = {} as Record<MacroRegionId, AggregatedRegionNodeStats>;
  for (const reg of MACRO_REGION_LIST) {
    nodes[reg.id] = {
      region: reg,
      internalCount: 0,
      internalWeight: 0,
      outboundCount: 0,
      inboundCount: 0,
      internalUsdB: 0,
      outboundUsdB: 0,
      inboundUsdB: 0,
    };
  }

  const map = new Map<
    string,
    {
      from: MacroRegionId;
      to: MacroRegionId;
      arcs: MigrationArc[];
      totalWeight: number;
      chainWeights: Record<string, number>;
      flowTypeWeights: Record<string, number>;
      hasCurrentEra: boolean;
    }
  >();

  for (const arc of arcs) {
    const fHub = hubMap.get(arc.from);
    const tHub = hubMap.get(arc.to);
    if (!fHub || !tHub) continue;
    const fReg = getMacroRegionForIso(fHub.iso3, fHub.x, fHub.y);
    const tReg = getMacroRegionForIso(tHub.iso3, tHub.x, tHub.y);
    const w = arc.weight ?? 1;

    if (fReg === tReg) {
      nodes[fReg].internalCount += 1;
      nodes[fReg].internalWeight += w;
      continue;
    }

    nodes[fReg].outboundCount += 1;
    nodes[tReg].inboundCount += 1;

    const key = `${fReg}__${tReg}`;
    let entry = map.get(key);
    if (!entry) {
      entry = {
        from: fReg,
        to: tReg,
        arcs: [],
        totalWeight: 0,
        chainWeights: {},
        flowTypeWeights: {},
        hasCurrentEra: false,
      };
      map.set(key, entry);
    }
    entry.arcs.push(arc);
    entry.totalWeight += w;
    entry.chainWeights[arc.chain] = (entry.chainWeights[arc.chain] ?? 0) + w;
    const ft = arc.flow_type ?? 'cost_offshoring';
    entry.flowTypeWeights[ft] = (entry.flowTypeWeights[ft] ?? 0) + w;
    if (arc.era === eraIndex) entry.hasCurrentEra = true;
  }

  const trunks: AggregatedMigrationTrunk[] = [];
  for (const [id, entry] of map.entries()) {
    let dominantChain: ChainId = entry.arcs[0].chain;
    let bestCw = -1;
    for (const [ch, cw] of Object.entries(entry.chainWeights)) {
      if (cw > bestCw) {
        bestCw = cw;
        dominantChain = ch as ChainId;
      }
    }
    let dominantFlowType: FlowType = entry.arcs[0].flow_type ?? 'cost_offshoring';
    let bestFw = -1;
    for (const [ft, fw] of Object.entries(entry.flowTypeWeights)) {
      if (fw > bestFw) {
        bestFw = fw;
        dominantFlowType = ft as FlowType;
      }
    }
    trunks.push({
      id: `reg_arc_${id}`,
      from: entry.from,
      to: entry.to,
      count: entry.arcs.length,
      totalWeight: entry.totalWeight,
      dominantChain,
      dominantFlowType,
      isCurrentEra: entry.hasCurrentEra,
      arcs: entry.arcs,
    });
  }

  trunks.sort((a, b) => b.totalWeight - a.totalWeight);
  return { trunks, nodes };
}

export function aggregateTradeFlows(
  flows: AnnualTradeFlow[],
  anchors: Record<string, { x: number; y: number }>
): {
  trunks: AggregatedTradeTrunk[];
  nodes: Record<MacroRegionId, AggregatedRegionNodeStats>;
} {
  const nodes = {} as Record<MacroRegionId, AggregatedRegionNodeStats>;
  for (const reg of MACRO_REGION_LIST) {
    nodes[reg.id] = {
      region: reg,
      internalCount: 0,
      internalWeight: 0,
      outboundCount: 0,
      inboundCount: 0,
      internalUsdB: 0,
      outboundUsdB: 0,
      inboundUsdB: 0,
    };
  }

  const map = new Map<
    string,
    {
      from: MacroRegionId;
      to: MacroRegionId;
      usd_b: number;
      flows: AnnualTradeFlow[];
      chainTotals: Record<string, number>;
    }
  >();

  for (const fl of flows) {
    const a0 = anchors[fl.from];
    const a1 = anchors[fl.to];
    const fReg = getMacroRegionForIso(fl.from, a0?.x, a0?.y);
    const tReg = getMacroRegionForIso(fl.to, a1?.x, a1?.y);

    if (fReg === tReg) {
      nodes[fReg].internalCount += 1;
      nodes[fReg].internalUsdB += fl.usd_b;
      continue;
    }

    nodes[fReg].outboundCount += 1;
    nodes[fReg].outboundUsdB += fl.usd_b;
    nodes[tReg].inboundCount += 1;
    nodes[tReg].inboundUsdB += fl.usd_b;

    const key = `${fReg}__${tReg}`;
    let entry = map.get(key);
    if (!entry) {
      entry = {
        from: fReg,
        to: tReg,
        usd_b: 0,
        flows: [],
        chainTotals: {},
      };
      map.set(key, entry);
    }
    entry.usd_b += fl.usd_b;
    entry.flows.push(fl);
    entry.chainTotals[fl.chain] = (entry.chainTotals[fl.chain] ?? 0) + fl.usd_b;
  }

  const trunks: AggregatedTradeTrunk[] = [];
  for (const [id, entry] of map.entries()) {
    entry.flows.sort((a, b) => b.usd_b - a.usd_b);
    let dominantChain: ChainId = entry.flows[0].chain;
    let bestVal = -1;
    for (const [ch, val] of Object.entries(entry.chainTotals)) {
      if (val > bestVal) {
        bestVal = val;
        dominantChain = ch as ChainId;
      }
    }
    trunks.push({
      id: `reg_trade_${id}`,
      from: entry.from,
      to: entry.to,
      usd_b: Number(entry.usd_b.toFixed(1)),
      corridorCount: entry.flows.length,
      dominantChain,
      topFlows: entry.flows.slice(0, 4),
    });
  }

  trunks.sort((a, b) => b.usd_b - a.usd_b);
  return { trunks, nodes };
}
