import type { AtlasData, ChainId } from '../types/atlas';

export type ShockMode = 'tariff' | 'disruption';
export type TargetImporter = 'ALL' | 'USA' | 'EU' | 'CHN' | 'JPN' | 'GBR';

export interface ShockConfig {
  presetId: string | null;
  mode: ShockMode;
  exporter: string; // ISO3 e.g. CHN, MEX, TWN, DEU, KOR, JPN, VNM
  importer: TargetImporter;
  chain: 'all' | ChainId;
  intensity: number; // Tariff % (0..100) or Disruption severity % (10..95)
}

export interface ShockDisruptedFlow {
  id: string;
  chain: ChainId;
  from: string;
  to: string;
  baseline_b: number;
  displaced_b: number;
  rerouted_b: number;
  unmet_b: number;
}

export interface ShockReroutedFlow {
  id: string;
  chain: ChainId;
  from: string;
  to: string;
  gain_b: number;
  baseline_b: number;
}

export interface ShockResult {
  exposed_b: number;
  displaced_b: number;
  rerouted_b: number;
  unmet_gap_b: number;
  avg_price_shock_pct: number;
  disrupted_flows: ShockDisruptedFlow[];
  rerouted_flows: ShockReroutedFlow[];
  beneficiaries: { iso3: string; gain_b: number; top_chain: ChainId }[];
  country_net_delta: Record<string, number>; // negative = export loss, positive = diverted gain
}

export interface ShockPreset {
  id: string;
  title_zh: string;
  title_en: string;
  desc_zh: string;
  desc_en: string;
  config: Omit<ShockConfig, 'presetId'>;
}

export const EU_ISOS = new Set(['DEU', 'FRA', 'NLD', 'ITA', 'POL']);

// Armington trade substitution elasticities & short-run replaceability by HS industrial chain
export const CHAIN_ELASTICITY: Record<
  ChainId,
  { sigma: number; replaceability: number; passThrough: number; note_zh: string; note_en: string }
> = {
  textiles: {
    sigma: 3.2,
    replaceability: 0.88,
    passThrough: 0.35,
    note_zh: '高替代弹性：孟加拉/越南/印度可较快承接',
    note_en: 'High substitutability: BGD/VNM/IND absorb quickly',
  },
  steel_ship: {
    sigma: 2.5,
    replaceability: 0.72,
    passThrough: 0.45,
    note_zh: '中高替代弹性：韩/日/德/印具备过剩产能缓冲',
    note_en: 'Medium-high: KOR/JPN/DEU/IND capacity buffer',
  },
  electronics: {
    sigma: 2.4,
    replaceability: 0.68,
    passThrough: 0.52,
    note_zh: '中等替代：整机可转越南/墨西哥/印度，上游件滞后',
    note_en: 'Medium: final assembly shifts to VNM/MEX/IND',
  },
  automotive: {
    sigma: 2.1,
    replaceability: 0.62,
    passThrough: 0.58,
    note_zh: '重资产制约：模具与认证周期约 2–4 年',
    note_en: 'Capex heavy: tooling & qualification takes 2–4 yrs',
  },
  cleantech_ai: {
    sigma: 1.8,
    replaceability: 0.44,
    passThrough: 0.72,
    note_zh: '高度集中：动力电池与光伏上游替代壁垒高',
    note_en: 'Concentrated: Li-ion & PV upstream hard to replace',
  },
  semiconductors: {
    sigma: 1.1,
    replaceability: 0.24,
    passThrough: 0.88,
    note_zh: '极低短期替代：先进晶圆与EUV存在硬缺口',
    note_en: 'Rigid bottleneck: sub-5nm fabs cannot be replaced fast',
  },
  chemicals_petro: {
    sigma: 2.2,
    replaceability: 0.65,
    passThrough: 0.54,
    note_zh: '能源原料约束：中东/美国页岩气与亚洲炼化互为缓冲',
    note_en: 'Feedstock-bound: Gulf/US shale & Asian crackers buffer supply',
  },
  machinery_robotics: {
    sigma: 1.7,
    replaceability: 0.48,
    passThrough: 0.66,
    note_zh: '精密装备壁垒：德日瑞高端数控与机器人认证周期长',
    note_en: 'Precision moat: DEU/JPN/CHE CNC & robotics take years to qualify',
  },
  aerospace_defense: {
    sigma: 1.2,
    replaceability: 0.28,
    passThrough: 0.84,
    note_zh: '双寡头适航壁垒：航发与复材供应链极难短期替代',
    note_en: 'Certification moat: aero-engine & airframe tiers highly rigid',
  },
  pharma_biotech: {
    sigma: 1.5,
    replaceability: 0.42,
    passThrough: 0.75,
    note_zh: '法规与原料药壁垒：FDA/EMA合规与原料药产能集中度高',
    note_en: 'Regulatory moat: API & CDMO sites face strict GMP transfer timelines',
  },
  food_agri: {
    sigma: 2.8,
    replaceability: 0.78,
    passThrough: 0.42,
    note_zh: '较高替代：南美/北美/大洋洲产区跨季节互补性强',
    note_en: 'High substitutability: Americas & Oceania harvest zones rebalance',
  },
  minerals_metals: {
    sigma: 1.4,
    replaceability: 0.36,
    passThrough: 0.78,
    note_zh: '资源刚性约束：铜锂镍钴稀土矿山与冶炼建设周期长达 5–8 年',
    note_en: 'Resource-bound: mines & refineries require 5–8 year lead times',
  },
};

export const SHOCK_PRESETS: ShockPreset[] = [
  {
    id: 'us_cn_60',
    title_zh: '中美全面 60% 关税冲击',
    title_en: 'US–China 60% Tariff Wall',
    desc_zh: '模拟美国对华 6 大 HS 工业品全面加征 60% 关税，测算向越南/墨西哥/印度/韩国的贸易转移与涨价传导。',
    desc_en: 'Simulates a blanket +60% US tariff across all 6 HS chains from China, estimating diversion to Vietnam, Mexico, India & Korea.',
    config: { mode: 'tariff', exporter: 'CHN', importer: 'USA', chain: 'all', intensity: 60 },
  },
  {
    id: 'usmca_mex_25',
    title_zh: '北美墨美 25% 汽车关税',
    title_en: 'USMCA Mexico 25% Auto Tariff',
    desc_zh: '模拟美国对墨西哥汽车与零部件（HS 87，$130B 核心走廊）加征 25% 关税的北美产业链震荡。',
    desc_en: 'Tests a +25% tariff on the $130B Mexico→US automotive corridor (HS 87).',
    config: { mode: 'tariff', exporter: 'MEX', importer: 'USA', chain: 'automotive', intensity: 25 },
  },
  {
    id: 'taiwan_silicon_75',
    title_zh: '台海先进芯片断链 75%',
    title_en: 'Taiwan Silicon 75% Disruption',
    desc_zh: '模拟台湾集成电路（HS 8542）全球出口受阻 75% 时的短期不可替代硬缺口与日韩/东南亚应急分流。',
    desc_en: 'Stress-tests a 75% disruption to Taiwan HS 8542 chip exports, highlighting the acute short-run unmet supply gap.',
    config: { mode: 'disruption', exporter: 'TWN', importer: 'ALL', chain: 'semiconductors', intensity: 75 },
  },
  {
    id: 'eu_cn_ev_35',
    title_zh: '欧中新能源与汽车 35% 关税',
    title_en: 'EU–China 35% EV & Battery Tariff',
    desc_zh: '模拟欧盟对中国电池与光伏（HS 8507+8541）加征 35% 关税后，向韩国、波兰及东南亚的供应链改道。',
    desc_en: 'Simulates a +35% EU tariff on Chinese Li-ion batteries & solar PV (HS 8507+8541).',
    config: { mode: 'tariff', exporter: 'CHN', importer: 'EU', chain: 'cleantech_ai', intensity: 35 },
  },
];

// Regional proximity bonus when reallocating diverted trade toward an importer
function proximityBonus(candidateFrom: string, importer: string): number {
  if (importer === 'USA') {
    if (candidateFrom === 'MEX') return 1.65;
    if (['VNM', 'KOR', 'JPN', 'TWN', 'IND', 'MYS'].includes(candidateFrom)) return 1.25;
  }
  if (EU_ISOS.has(importer)) {
    if (['POL', 'DEU', 'ITA', 'FRA', 'NLD', 'GBR'].includes(candidateFrom)) return 1.5;
    if (['KOR', 'JPN', 'VNM', 'IND'].includes(candidateFrom)) return 1.15;
  }
  if (importer === 'CHN') {
    if (['KOR', 'JPN', 'TWN', 'VNM', 'MYS', 'SGP', 'THA'].includes(candidateFrom)) return 1.35;
  }
  return 1.0;
}

export function runShockSimulation(atlas: AtlasData, cfg: ShockConfig): ShockResult {
  const corridors = atlas.comtrade?.corridors ?? [];
  const anchors = atlas.comtrade?.anchors ?? {};

  const matchesImporter = (toIso: string): boolean => {
    if (cfg.importer === 'ALL') return true;
    if (cfg.importer === 'EU') return EU_ISOS.has(toIso);
    return toIso === cfg.importer;
  };

  // Precompute global 2023 export capacity by (chain, exporter) for empirical substitution weighting
  const exportCap: Record<string, Record<string, number>> = {};
  const baselinePair: Record<string, number> = {};
  for (const c of corridors) {
    exportCap[c.chain] = exportCap[c.chain] || {};
    exportCap[c.chain][c.from] = (exportCap[c.chain][c.from] || 0) + c.usd_2023_b;
    baselinePair[`${c.chain}|${c.from}|${c.to}`] = c.usd_2023_b;
  }

  const disrupted: ShockDisruptedFlow[] = [];
  const reroutedAgg: Record<string, ShockReroutedFlow> = {};
  const countryNet: Record<string, number> = {};
  const benByChain: Record<string, Record<string, number>> = {};

  let exposed_b = 0;
  let displaced_b = 0;
  let rerouted_b = 0;
  let unmet_gap_b = 0;
  let weightedPriceSum = 0;

  for (const c of corridors) {
    if (c.from !== cfg.exporter) continue;
    if (!matchesImporter(c.to)) continue;
    if (cfg.chain !== 'all' && c.chain !== cfg.chain) continue;
    if (c.usd_2023_b <= 0.1) continue;

    const params = CHAIN_ELASTICITY[c.chain];
    const base = c.usd_2023_b;
    exposed_b += base;

    // Trade contraction via Armington elasticity (tariff) or direct physical disruption
    let shrinkFrac = 0;
    let pricePct = 0;
    if (cfg.mode === 'tariff') {
      const tau = Math.max(0, cfg.intensity) / 100;
      shrinkFrac = Math.min(0.92, 1 - Math.pow(1 + tau, -params.sigma * 0.65));
      pricePct = cfg.intensity * params.passThrough * 0.72;
    } else {
      shrinkFrac = Math.min(0.95, Math.max(0.05, cfg.intensity / 100));
      pricePct = cfg.intensity * (1 - params.replaceability) * 0.95;
    }

    const disp = base * shrinkFrac;
    const reroute = disp * params.replaceability;
    const unmet = disp - reroute;

    displaced_b += disp;
    rerouted_b += reroute;
    unmet_gap_b += unmet;
    weightedPriceSum += pricePct * base;

    countryNet[c.from] = (countryNet[c.from] || 0) - disp;

    disrupted.push({
      id: `shk_${c.id}`,
      chain: c.chain,
      from: c.from,
      to: c.to,
      baseline_b: Number(base.toFixed(2)),
      displaced_b: Number(disp.toFixed(2)),
      rerouted_b: Number(reroute.toFixed(2)),
      unmet_b: Number(unmet.toFixed(2)),
    });

    // Allocate rerouted volume to top empirical alternative exporters for this HS chain
    const chainCaps = exportCap[c.chain] || {};
    const candidates = Object.entries(chainCaps)
      .filter(([iso, cap]) => iso !== c.from && iso !== c.to && cap > 0.3 && Boolean(anchors[iso]))
      .map(([iso, cap]) => {
        // Weight by sqrt(export capacity) * regional proximity + existing bilateral link bonus
        const existing = baselinePair[`${c.chain}|${iso}|${c.to}`] || 0;
        const score = (Math.sqrt(cap) + Math.sqrt(existing) * 0.9) * proximityBonus(iso, c.to);
        return { iso, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    const totalScore = candidates.reduce((acc, x) => acc + x.score, 0);
    if (totalScore > 0 && reroute > 0.05) {
      for (const cand of candidates) {
        const share = cand.score / totalScore;
        const gain = reroute * share;
        if (gain < 0.08) continue;
        const rKey = `${c.chain}|${cand.iso}|${c.to}`;
        if (!reroutedAgg[rKey]) {
          reroutedAgg[rKey] = {
            id: `rer_${c.chain}_${cand.iso}_${c.to}`,
            chain: c.chain,
            from: cand.iso,
            to: c.to,
            gain_b: 0,
            baseline_b: Number((baselinePair[rKey] || 0).toFixed(2)),
          };
        }
        reroutedAgg[rKey].gain_b += gain;
        countryNet[cand.iso] = (countryNet[cand.iso] || 0) + gain;
        benByChain[cand.iso] = benByChain[cand.iso] || {};
        benByChain[cand.iso][c.chain] = (benByChain[cand.iso][c.chain] || 0) + gain;
      }
    }
  }

  const reroutedList = Object.values(reroutedAgg)
    .map((r) => ({ ...r, gain_b: Number(r.gain_b.toFixed(2)) }))
    .filter((r) => r.gain_b >= 0.25)
    .sort((a, b) => b.gain_b - a.gain_b)
    .slice(0, 32);

  disrupted.sort((a, b) => b.displaced_b - a.displaced_b);

  const beneficiaries = Object.entries(benByChain)
    .map(([iso3, chMap]) => {
      const entries = Object.entries(chMap).sort((a, b) => b[1] - a[1]);
      const total = entries.reduce((acc, [, v]) => acc + v, 0);
      return {
        iso3,
        gain_b: Number(total.toFixed(2)),
        top_chain: (entries[0]?.[0] as ChainId) || 'electronics',
      };
    })
    .sort((a, b) => b.gain_b - a.gain_b)
    .slice(0, 8);

  return {
    exposed_b: Number(exposed_b.toFixed(1)),
    displaced_b: Number(displaced_b.toFixed(1)),
    rerouted_b: Number(rerouted_b.toFixed(1)),
    unmet_gap_b: Number(unmet_gap_b.toFixed(1)),
    avg_price_shock_pct: exposed_b > 0 ? Number((weightedPriceSum / exposed_b).toFixed(1)) : 0,
    disrupted_flows: disrupted,
    rerouted_flows: reroutedList,
    beneficiaries,
    country_net_delta: countryNet,
  };
}
