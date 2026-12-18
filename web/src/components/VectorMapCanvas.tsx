import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_POWER_TIMELINE_YEARS,
  getCachedClusterPlants,
  getNodeFuelView,
  getPlantLifecycleAtYear,
  getPowerShardIndex,
  latlonToWorld,
  loadPowerShard,
  plantMatchesFuelFilter,
  type AnnualTradeFlow,
  type HistoricalBasemapData,
  type HistoricalPolity,
} from '../data/loader';
import {
  FLOW_TYPE_META,
  FUEL_LABELS,
  LIFECYCLE_LABELS,
  POWER_FILTER_META,
  formatCapacityMw,
  formatPopulation,
  pickText,
} from '../i18n/translations';
import type {
  AtlasData,
  ChainDef,
  ChainId,
  FlowType,
  IndustrialHub,
  Lang,
  LensId,
  MapDisplayMode,
  MigrationArc,
  PowerFuelFilter,
  PowerNode,
  PowerPlantDetail,
  VectorCountry,
  VectorMapData,
} from '../types/atlas';

import type { ShockDisruptedFlow, ShockReroutedFlow, ShockResult } from '../utils/shockEngine';
import {
  AUTO_EXPAND_ZOOM_THRESHOLD,
  MACRO_REGIONS,
  aggregateMigrationArcs,
  aggregateTradeFlows,
  type AggregatedMigrationTrunk,
  type AggregatedRegionNodeStats,
  type AggregatedTradeTrunk,
  type MacroRegionId,
} from '../utils/regionalAggregation';
import type {
  AppMode,
  PoliticalAtlasData,
  PoliticalColorMode,
  PoliticalCountry,
  PoliticalEdge,
  PoliticalLensId,
  PoliticalMetric,
  PoliticalSnapshot,
} from '../types/political';
import {
  getEdgeMetricValue,
  getInstitutionMembersAtYear,
  getPoliticalEdgeColor,
  OBSERVER_PALETTE,
} from '../utils/gpraAdapter';

const SINGLE_PLANT_ZOOM_THRESHOLD = 3800;

export interface CameraTarget {
  x: number;
  y: number;
  zoom: number;
  nonce: number;
}

interface VectorMapCanvasProps {
  vectorMap: VectorMapData;
  atlas: AtlasData;
  eraIndex: number;
  currentYear: number;
  lens: LensId;
  lang: Lang;
  appMode: AppMode;
  politicalAtlas: PoliticalAtlasData | null;
  politicalSnapshot: PoliticalSnapshot | null;
  politicalEdges: PoliticalEdge[];
  politicalLens: PoliticalLensId;
  politicalMetric: PoliticalMetric;
  politicalColorMode: PoliticalColorMode;
  politicalFocalCountries: string[];
  politicalInstitutionId: string | null;
  selectedPoliticalCountry: string | null;
  selectedPoliticalEdgeId: string | null;
  cumulativeTrails: boolean;
  tradeYear: 2010 | 2023;
  tradeChainFilter: 'all' | ChainId;
  powerFuelFilter: PowerFuelFilter;
  mapDisplayMode: MapDisplayMode;
  flowAggregation: 'detailed' | 'regional';
  flowTypeFilter: 'all' | FlowType;
  overlayTrade: boolean;
  annualTradeFlows: AnnualTradeFlow[];
  annualTradeYear: number | null;
  tradeFocusCountry: string | null;
  historicalBasemap: HistoricalBasemapData | null;
  shockResult: ShockResult | null;
  selectedHubId: string | null;
  compareHubId: string | null;
  selectedArcId: string | null;
  selectedTradeId: string | null;
  selectedPowerNodeId: number | null;
  selectedPowerCountryIso: string | null;
  reportProjectGemIds?: Set<string>;
  cameraTarget: CameraTarget | null;
  onFlyToRegion: (x: number, y: number, zoom: number) => void;
  onSelectHub: (hubId: string | null) => void;
  onSelectArc: (arcId: string | null) => void;
  onSelectTrade: (tradeId: string | null) => void;
  onSelectPowerNode: (nodeId: number | null) => void;
  onSelectPowerCountry: (iso3: string | null) => void;
  onSelectPowerPlant?: (plant: PowerPlantDetail, iso3?: string) => void;
  onSelectTradeFocusCountry: (iso3: string | null) => void;
  onSelectPoliticalCountry: (iso3: string | null) => void;
  onSelectPoliticalEdge: (edgeId: string | null) => void;
}

interface CameraState {
  cx: number;
  cy: number;
  zoom: number;
}

interface HoverInfo {
  screenX: number;
  screenY: number;
  title: string;
  lines: string[];
  plants?: PowerPlantDetail[];
  footer?: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixRgbTuple(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  const cl = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * cl),
    Math.round(a[1] + (b[1] - a[1]) * cl),
    Math.round(a[2] + (b[2] - a[2]) * cl),
  ];
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): string {
  const [r, g, bl] = mixRgbTuple(a, b, t);
  return `rgb(${r},${g},${bl})`;
}

// Ray-casting point-in-polygon check in normalized world coordinates
function pointInRing(wx: number, wy: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > wy !== yj > wy && wx < ((xj - xi) * (wy - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const ERA_ANCHOR_YEARS = [1820, 1913, 1980, 2010, 2024];

function getHubStateAtYear(hub: IndustrialHub, currentYear: number, eraIndex: number) {
  const es = hub.eras[eraIndex] ?? hub.eras[hub.eras.length - 1];
  const fy = hub.founded_year;
  if (fy != null) {
    if (currentYear < fy - 5) {
      return { visible: false, isFounding: false, power: 0, state: 'dormant' as const, chains: [] as ChainId[] };
    }
    if (currentYear < fy) {
      return { visible: true, isFounding: true, power: 16, state: 'emerging' as const, chains: es.chains };
    }
  }

  // Smooth linear interpolation across era anchor years
  let interpPower = es.power;
  if (currentYear <= ERA_ANCHOR_YEARS[0]) {
    interpPower = hub.eras[0].power;
  } else if (currentYear >= ERA_ANCHOR_YEARS[ERA_ANCHOR_YEARS.length - 1]) {
    interpPower = hub.eras[hub.eras.length - 1].power;
  } else {
    for (let i = 0; i < ERA_ANCHOR_YEARS.length - 1; i++) {
      const y0 = ERA_ANCHOR_YEARS[i];
      const y1 = ERA_ANCHOR_YEARS[i + 1];
      if (currentYear >= y0 && currentYear <= y1) {
        const t = (currentYear - y0) / (y1 - y0);
        const p0 = hub.eras[i]?.power ?? es.power;
        const p1 = hub.eras[i + 1]?.power ?? es.power;
        interpPower = Math.round(p0 + (p1 - p0) * t);
        break;
      }
    }
  }

  // Gentle 10-year ramp-up right after founding year so new hubs emerge organically
  if (fy != null && currentYear >= fy && currentYear < fy + 10) {
    const ramp = 0.45 + 0.55 * ((currentYear - fy) / 10);
    interpPower = Math.max(18, Math.round(interpPower * ramp));
  }

  return {
    visible: true,
    isFounding: false,
    power: Math.max(4, Math.min(100, interpPower)),
    state: es.state,
    chains: es.chains,
  };
}

export const VectorMapCanvas: React.FC<VectorMapCanvasProps> = ({
  vectorMap,
  atlas,
  eraIndex,
  currentYear,
  lens,
  lang,
  appMode,
  politicalAtlas,
  politicalSnapshot,
  politicalEdges,
  politicalLens,
  politicalMetric,
  politicalColorMode,
  politicalFocalCountries,
  politicalInstitutionId,
  selectedPoliticalCountry,
  selectedPoliticalEdgeId,
  cumulativeTrails,
  tradeYear,
  tradeChainFilter,
  powerFuelFilter,
  mapDisplayMode,
  flowAggregation,
  flowTypeFilter,
  overlayTrade,
  annualTradeFlows,
  annualTradeYear,
  tradeFocusCountry,
  historicalBasemap,
  shockResult,
  selectedHubId,
  compareHubId,
  selectedArcId,
  selectedTradeId,
  selectedPowerNodeId,
  selectedPowerCountryIso,
  reportProjectGemIds,
  cameraTarget,
  onFlyToRegion,
  onSelectHub,
  onSelectArc,
  onSelectTrade,
  onSelectPowerNode,
  onSelectPowerCountry,
  onSelectPowerPlant,
  onSelectTradeFocusCountry,
  onSelectPoliticalCountry,
  onSelectPoliticalEdge,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const [zoomAutoExpanded, setZoomAutoExpanded] = useState<boolean>(false);
  const requestedPowerShardsRef = useRef<Set<number>>(new Set());
  const renderedSinglePlantsRef = useRef<
    Array<{ sx: number; sy: number; r: number; plant: PowerPlantDetail; iso3: string }>
  >([]);
  const politicalCountryMap = useMemo(() => {
    const m = new Map<string, PoliticalCountry>();
    if (politicalAtlas) {
      for (const c of politicalAtlas.countries) m.set(c.iso3, c);
    }
    return m;
  }, [politicalAtlas]);
  const zoomAutoExpandedRef = useRef<boolean>(false);

  const initZoom = typeof window !== 'undefined' && window.innerWidth <= 820 ? Math.max(460, window.innerWidth * 1.18) : 980;
  const camRef = useRef<CameraState>({ cx: 0.565, cy: 0.225, zoom: initZoom });
  const targetCamRef = useRef<CameraState | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; cx: number; cy: number; moved: boolean }>({
    active: false,
    startX: 0,
    startY: 0,
    cx: 0.565,
    cy: 0.225,
    moved: false,
  });
  const touchRef = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    cx: number;
    cy: number;
    startDist: number;
    startZoom: number;
    midWorldX: number;
    midWorldY: number;
    moved: boolean;
    wasPinch: boolean;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    cx: 0.565,
    cy: 0.225,
    startDist: 0,
    startZoom: initZoom,
    midWorldX: 0.565,
    midWorldY: 0.225,
    moved: false,
    wasPinch: false,
  });

  const hoveredHubRef = useRef<string | null>(null);
  const hoveredArcRef = useRef<string | null>(null);
  const hoveredTradeRef = useRef<string | null>(null);
  const hoveredPowerIdRef = useRef<number | null>(null);
  const hoveredIsoRef = useRef<string | null>(null);
  const hoveredPolityRef = useRef<string | null>(null);
  const hoveredRegionIdRef = useRef<MacroRegionId | null>(null);
  const hoveredRegionTrunkIdRef = useRef<string | null>(null);

  const hubMap = useMemo(() => new Map<string, IndustrialHub>(atlas.hubs.map((h) => [h.id, h])), [atlas.hubs]);
  const chainMap = useMemo(() => new Map<string, ChainDef>(atlas.chains.map((c) => [c.id, c])), [atlas.chains]);
  const chainIdxMap = useMemo(() => {
    const m = new Map<string, number>();
    atlas.chains.forEach((c, idx) => m.set(c.id, idx));
    return m;
  }, [atlas.chains]);

  // Pre-build cached Path2D vector paths in world coordinates for crisp 60fps zooming
  const { countryPaths, combinedLandPath } = useMemo(() => {
    const paths: { country: VectorCountry; path: Path2D }[] = [];
    const land = new Path2D();

    for (const country of vectorMap.countries) {
      const p = new Path2D();
      for (const ring of country.rings) {
        if (ring.length < 3) continue;
        p.moveTo(ring[0][0], ring[0][1]);
        land.moveTo(ring[0][0], ring[0][1]);
        for (let i = 1; i < ring.length; i++) {
          p.lineTo(ring[i][0], ring[i][1]);
          land.lineTo(ring[i][0], ring[i][1]);
        }
        p.closePath();
        land.closePath();
      }
      paths.push({ country, path: p });
    }
    return { countryPaths: paths, combinedLandPath: land };
  }, [vectorMap.countries]);

  // Pre-build cached Path2D vector paths for the active Historical Basemap snapshot (1783–1994)
  const historicalPaths = useMemo(() => {
    if (!historicalBasemap) return null;
    const out: { polity: HistoricalPolity; path: Path2D }[] = [];
    for (const polity of historicalBasemap.polities) {
      const p = new Path2D();
      for (const ring of polity.rings) {
        if (ring.length < 3) continue;
        p.moveTo(ring[0][0], ring[0][1]);
        for (let i = 1; i < ring.length; i++) {
          p.lineTo(ring[i][0], ring[i][1]);
        }
        p.closePath();
      }
      out.push({ polity, path: p });
    }
    return out;
  }, [historicalBasemap]);

  const visibleArcs = useMemo(() => {
    if (lens === 'trade' || lens === 'shock') return [];
    const activeChain = lens.startsWith('chain:') ? lens.slice(6) : null;
    return atlas.arcs.filter((arc) => {
      if (activeChain && arc.chain !== activeChain) return false;
      if (flowTypeFilter !== 'all' && (arc.flow_type ?? 'cost_offshoring') !== flowTypeFilter) return false;
      const ys = arc.year_start ?? atlas.eras[arc.era].year_start;
      if (cumulativeTrails) return ys <= currentYear;
      return arc.era === eraIndex && ys <= currentYear + 8;
    });
  }, [atlas.arcs, atlas.eras, eraIndex, currentYear, lens, cumulativeTrails, flowTypeFilter]);

  const visibleTradeFlows = useMemo(() => {
    if (lens !== 'trade' || !atlas.comtrade) return [];
    const list = atlas.comtrade.corridors.filter((c) => {
      if (tradeChainFilter !== 'all' && c.chain !== tradeChainFilter) return false;
      const val = tradeYear === 2023 ? c.usd_2023_b : c.usd_2010_b;
      return val >= (tradeChainFilter === 'all' ? 4.5 : 0.8);
    });
    list.sort((a, b) => {
      const va = tradeYear === 2023 ? a.usd_2023_b : a.usd_2010_b;
      const vb = tradeYear === 2023 ? b.usd_2023_b : b.usd_2010_b;
      return vb - va;
    });
    return list.slice(0, tradeChainFilter === 'all' ? 48 : 34);
  }, [lens, atlas.comtrade, tradeYear, tradeChainFilter]);

  const aggregatedMigrations = useMemo(() => {
    if (flowAggregation !== 'regional' || visibleArcs.length === 0) return null;
    return aggregateMigrationArcs(visibleArcs, hubMap, eraIndex);
  }, [flowAggregation, visibleArcs, hubMap, eraIndex]);

  const aggregatedTrade = useMemo(() => {
    const tradeModeActive = lens === 'trade' || (lens.startsWith('chain:') && overlayTrade);
    if (flowAggregation !== 'regional' || !tradeModeActive || annualTradeFlows.length === 0 || !atlas.comtrade) {
      return null;
    }
    return aggregateTradeFlows(annualTradeFlows, atlas.comtrade.anchors);
  }, [flowAggregation, lens, overlayTrade, annualTradeFlows, atlas.comtrade]);

  useEffect(() => {
    if (!cameraTarget) return;
    const w = window.innerWidth;
    targetCamRef.current = {
      cx: cameraTarget.x,
      cy: cameraTarget.y,
      zoom: cameraTarget.zoom * Math.max(0.8, w / 1400),
    };
  }, [cameraTarget]);

  useEffect(() => {
    const w = window.innerWidth;
    camRef.current = {
      cx: 0.565,
      cy: 0.225,
      zoom: Math.max(780, w * 0.69),
    };
  }, []);

  const worldToScreen = (wx: number, wy: number, w: number, h: number, cam: CameraState): [number, number] => [
    w * 0.5 + (wx - cam.cx) * cam.zoom,
    h * 0.5 + (wy - cam.cy) * cam.zoom,
  ];

  const screenToWorld = (sx: number, sy: number, w: number, h: number, cam: CameraState): [number, number] => [
    cam.cx + (sx - w * 0.5) / cam.zoom,
    cam.cy + (sy - h * 0.5) / cam.zoom,
  ];

  const getArcGeometry = (arc: MigrationArc) => {
    const fromHub = hubMap.get(arc.from);
    const toHub = hubMap.get(arc.to);
    if (!fromHub || !toHub) return null;
    const { x: x0, y: y0 } = fromHub;
    const { x: x1, y: y1 } = toHub;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const lift = Math.min(0.085, dist * 0.24 + 0.014);
    return { x0, y0, cx: (x0 + x1) * 0.5, cy: (y0 + y1) * 0.5 - lift, x1, y1 };
  };

  // Main high-DPI vector render loop
  useEffect(() => {
    let rafId = 0;
    const activeChainId = lens.startsWith('chain:') ? lens.slice(6) : null;
    const activeChainIdx = activeChainId ? (chainIdxMap.get(activeChainId) ?? -1) : -1;
    const activeChainRgb = activeChainId ? hexToRgb(chainMap.get(activeChainId)?.color ?? '#e2b144') : null;

    const rgbLandBase: [number, number, number] = [23, 33, 45];
    const rgbLandDim: [number, number, number] = [19, 27, 37];
    const rgbWarmSlate: [number, number, number] = [56, 68, 82];
    const rgbBrass: [number, number, number] = [168, 126, 56];
    const rgbRust: [number, number, number] = [138, 66, 44];
    const rgbClean: [number, number, number] = [44, 118, 92];
    const rgbCoal: [number, number, number] = [142, 74, 46];
    const rgbMaritime: [number, number, number] = [34, 72, 88];
    const rgbRdMid: [number, number, number] = [45, 122, 148];
    const rgbRdTop: [number, number, number] = [86, 196, 216];

    const polCommColorMap = new Map<string, string>();
    const polInstMemberSet = new Set<string>();
    let polInstColor = '#e2b144';
    const polFocalValenceMap = new Map<string, number>();

    if ((appMode === 'political' || appMode === 'fusion') && politicalSnapshot) {
      for (const comm of politicalSnapshot.structure.communities) {
        for (const iso of comm.members) {
          polCommColorMap.set(iso, comm.color);
        }
      }
      if (politicalInstitutionId && politicalAtlas) {
        const inst = politicalAtlas.institutions.find((i) => i.id === politicalInstitutionId);
        if (inst) {
          polInstColor = inst.color;
          for (const iso of getInstitutionMembersAtYear(inst, currentYear)) {
            polInstMemberSet.add(iso);
          }
        }
      }
      if (politicalFocalCountries.length === 1) {
        const focal = politicalFocalCountries[0];
        for (const e of politicalSnapshot.edges) {
          if (e.a === focal) polFocalValenceMap.set(e.b, e.relation_valence);
          else if (e.b === focal) polFocalValenceMap.set(e.a, e.relation_valence);
        }
      }
    }

    const countryFill = (vc: VectorCountry): string => {
      if ((appMode === 'political' || appMode === 'fusion') && politicalSnapshot) {
        const iso = vc.iso3;
        if (politicalInstitutionId && polInstMemberSet.size > 0) {
          if (polInstMemberSet.has(iso)) {
            return mixRgb(rgbLandBase, hexToRgb(polInstColor), appMode === 'fusion' ? 0.42 : 0.62);
          }
          return '#131b25';
        }
        if (politicalFocalCountries.length === 1) {
          const focal = politicalFocalCountries[0];
          if (iso === focal) return mixRgb(rgbLandBase, [226, 177, 68], 0.72);
          const v = polFocalValenceMap.get(iso);
          if (v != null) {
            if (v >= 5) return mixRgb(rgbLandBase, [59, 165, 122], 0.22 + (v / 100) * 0.48);
            if (v <= -5) return mixRgb(rgbLandBase, [224, 79, 68], 0.22 + (-v / 100) * 0.52);
            return mixRgb(rgbLandBase, [226, 177, 68], 0.32);
          }
          return '#131b25';
        }
        const commColor = polCommColorMap.get(iso);
        if (commColor) {
          return mixRgb(rgbLandBase, hexToRgb(commColor), appMode === 'fusion' ? 0.34 : 0.48);
        }
        if (appMode === 'political') return '#151e29';
      }

      const p = vc.era_power[eraIndex] / 100;
      if (lens === 'shock' && shockResult) {
        const delta = shockResult.country_net_delta[vc.iso3] ?? 0;
        if (delta < -0.5) {
          const t = Math.min(1, Math.log10(Math.abs(delta) + 1) / 2.2);
          return mixRgb(rgbLandBase, [196, 38, 34], 0.25 + t * 0.65);
        }
        if (delta > 0.3) {
          const t = Math.min(1, Math.log10(delta + 1) / 1.8);
          return mixRgb(rgbLandBase, [44, 152, 110], 0.22 + t * 0.65);
        }
        return '#141c26';
      }
      if (lens === 'trade') {
        const anchor = atlas.comtrade?.anchors[vc.iso3];
        if (!anchor) return '#141c26';
        const expNorm = Math.min(1, Math.log10(anchor.exp_2023_b + 10) / 3.1);
        return mixRgb(rgbLandBase, [68, 86, 108], expNorm * 0.85);
      }
      if (lens === 'energy') {
        if (vc.low_carbon_pct == null) return '#16202c';
        const lc = vc.low_carbon_pct / 100;
        const base = lc >= 0.45 ? mixRgbTuple(rgbLandBase, rgbClean, (lc - 0.3) * 0.55) : mixRgbTuple(rgbLandBase, rgbCoal, (0.5 - lc) * 0.5);
        return `rgb(${base[0]},${base[1]},${base[2]})`;
      }
      if (lens === 'unido') {
        const mht = vc.mht_va_pct;
        if (mht == null) return '#151e29';
        if (mht < 30) return mixRgb(rgbLandDim, rgbWarmSlate, (mht / 30) * 0.7);
        if (mht < 50) return mixRgb(rgbWarmSlate, rgbBrass, 0.25 + ((mht - 30) / 20) * 0.45);
        return mixRgb(rgbBrass, [242, 206, 98], Math.min(1, (mht - 50) / 25));
      }
      if (lens === 'rd') {
        const rd = vc.rd_pct;
        if (rd == null) return '#151e29';
        if (rd < 1.5) return mixRgb(rgbLandDim, rgbRdMid, (rd / 1.5) * 0.45);
        if (rd < 3.0) return mixRgb(rgbLandBase, rgbRdMid, 0.35 + ((rd - 1.5) / 1.5) * 0.65);
        return mixRgb(rgbRdMid, rgbRdTop, Math.min(1, (rd - 3.0) / 2.2));
      }
      if (lens === 'rust') {
        const rust = vc.era_rust[eraIndex] / 100;
        if (rust > 0.5) return mixRgb(rgbLandBase, rgbRust, 0.48);
        if (rust > 0.2) return mixRgb(rgbLandBase, rgbClean, 0.22);
        return '#161f2b';
      }
      if (lens === 'maritime') {
        return mixRgb(rgbLandDim, rgbMaritime, p * 0.55);
      }
      if (activeChainRgb && activeChainIdx >= 0) {
        if (vc.era_chains[eraIndex]?.includes(activeChainIdx)) {
          return mixRgb(rgbLandBase, activeChainRgb, 0.22 + p * 0.28);
        }
        return '#151e29';
      }
      if (p < 0.25) return mixRgb(rgbLandDim, rgbLandBase, p * 4);
      if (p < 0.65) return mixRgb(rgbLandBase, rgbWarmSlate, (p - 0.25) / 0.4);
      return mixRgb(rgbWarmSlate, rgbBrass, ((p - 0.65) / 0.35) * 0.58);
    };

    const draw = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }

      if (targetCamRef.current) {
        const c = camRef.current;
        const t = targetCamRef.current;
        c.cx += (t.cx - c.cx) * 0.12;
        c.cy += (t.cy - c.cy) * 0.12;
        c.zoom += (t.zoom - c.zoom) * 0.12;
        if (Math.abs(t.cx - c.cx) < 0.0004 && Math.abs(t.cy - c.cy) < 0.0004 && Math.abs(t.zoom - c.zoom) < 1.5) {
          targetCamRef.current = null;
        }
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const cam = camRef.current;

      // 1. Subtle cartographic ocean graticules (latitude & meridian hairlines)
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.065)';
      ctx.lineWidth = 1;
      for (const latNorm of [0.06, 0.15, 0.24, 0.33, 0.42]) {
        const [, sy] = worldToScreen(0.5, latNorm, w, h, cam);
        if (sy > 52 && sy < h - 96) {
          ctx.beginPath();
          ctx.moveTo(0, sy);
          ctx.lineTo(w, sy);
          ctx.stroke();
        }
      }
      for (let m = 0.1; m <= 0.9; m += 0.16) {
        const [sx] = worldToScreen(m, 0.25, w, h, cam);
        if (sx > 0 && sx < w) {
          ctx.beginPath();
          ctx.moveTo(sx, 54);
          ctx.lineTo(sx, h - 100);
          ctx.stroke();
        }
      }

      // 2. Render Natural Earth 1:50m Vector Territories in world-transform space
      ctx.save();
      ctx.translate(w * 0.5 - cam.cx * cam.zoom, h * 0.5 - cam.cy * cam.zoom);
      ctx.scale(cam.zoom, cam.zoom);

      // Soft drop glow under continents for maritime depth
      ctx.save();
      ctx.fillStyle = '#0c131c';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 16;
      ctx.fill(combinedLandPath);
      ctx.restore();

      // Fill each sovereign territory (Historical Basemap or Modern Natural Earth)
      if (historicalPaths) {
        // Dark landmass silhouette underneath so unclaimed 1783/1815 frontier zones still show crisp coastlines
        ctx.fillStyle = '#18212b';
        ctx.fill(combinedLandPath);
        for (let i = 0; i < historicalPaths.length; i++) {
          const { polity, path } = historicalPaths[i];
          ctx.fillStyle = polity.color;
          ctx.fill(path);
        }
      } else {
        for (let i = 0; i < countryPaths.length; i++) {
          const { country, path } = countryPaths[i];
          ctx.fillStyle = countryFill(country);
          ctx.fill(path);
        }
      }

      const showLayout = appMode !== 'political' && mapDisplayMode !== 'flows';
      const showFlows = appMode !== 'political' && mapDisplayMode !== 'layout';

      // 3. Clipped Sub-National Industrial Belt Heat Halos (strictly inside real Natural Earth coastlines!)
      if (showLayout && lens !== 'energy' && lens !== 'maritime' && lens !== 'trade' && lens !== 'shock') {
        ctx.save();
        ctx.clip(combinedLandPath);
        for (const hub of atlas.hubs) {
          const hs = getHubStateAtYear(hub, currentYear, eraIndex);
          if (!hs.visible || hs.isFounding || hs.power < 28) continue;
          if (activeChainId && !hs.chains.includes(activeChainId as never)) continue;
          if (lens === 'rust' && hs.state !== 'rust' && hs.state !== 'reborn') continue;

          const rad = 0.02 + (hs.power / 100) * 0.034;
          let colorRgb: [number, number, number] = [226, 177, 68];
          let peakAlpha = 0.22 + (hs.power / 100) * 0.26;

          if (lens === 'rust') {
            colorRgb = hs.state === 'rust' ? [217, 102, 54] : [59, 165, 122];
            peakAlpha = 0.45;
          } else if (activeChainRgb) {
            colorRgb = activeChainRgb;
            peakAlpha = 0.44;
          } else if (hs.state === 'rust') {
            colorRgb = [201, 93, 54];
            peakAlpha = 0.28;
          } else if (hs.power >= 84) {
            colorRgb = [224, 96, 62];
            peakAlpha = 0.36;
          }

          const grad = ctx.createRadialGradient(hub.x, hub.y, 0, hub.x, hub.y, rad);
          grad.addColorStop(0, `rgba(${colorRgb[0]},${colorRgb[1]},${colorRgb[2]},${peakAlpha.toFixed(2)})`);
          grad.addColorStop(0.55, `rgba(${colorRgb[0]},${colorRgb[1]},${colorRgb[2]},${(peakAlpha * 0.32).toFixed(2)})`);
          grad.addColorStop(1, `rgba(${colorRgb[0]},${colorRgb[1]},${colorRgb[2]},0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(hub.x, hub.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Crisp international borders & coastline stroke
      ctx.lineJoin = 'round';
      if (historicalPaths) {
        ctx.lineWidth = 0.82 / cam.zoom;
        ctx.strokeStyle = 'rgba(226, 177, 68, 0.34)';
        for (let i = 0; i < historicalPaths.length; i++) {
          const { polity, path } = historicalPaths[i];
          if (polity.name === hoveredPolityRef.current) continue;
          ctx.stroke(path);
        }
        if (hoveredPolityRef.current) {
          for (let i = 0; i < historicalPaths.length; i++) {
            const { polity, path } = historicalPaths[i];
            if (polity.name === hoveredPolityRef.current) {
              ctx.lineWidth = 1.65 / cam.zoom;
              ctx.strokeStyle = 'rgba(245, 208, 110, 0.92)';
              ctx.stroke(path);
            }
          }
        }
      } else {
        ctx.lineWidth = 0.72 / cam.zoom;
        ctx.strokeStyle = 'rgba(155, 173, 194, 0.26)';
        for (let i = 0; i < countryPaths.length; i++) {
          const { country, path } = countryPaths[i];
          if (country.iso3 === hoveredIsoRef.current) continue;
          ctx.stroke(path);
        }

        // Highlight hovered sovereign territory border
        if (hoveredIsoRef.current) {
          for (let i = 0; i < countryPaths.length; i++) {
            const { country, path } = countryPaths[i];
            if (country.iso3 === hoveredIsoRef.current) {
              ctx.lineWidth = 1.45 / cam.zoom;
              ctx.strokeStyle = 'rgba(226, 177, 68, 0.85)';
              ctx.stroke(path);
            }
          }
        }
      }

      ctx.restore(); // Exit world-transform space

      // 3b. Subtle Archival Imperial Labels in Historical Basemap Mode
      if (historicalBasemap) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const minArea = cam.zoom < 1400 ? 0.0022 : cam.zoom < 2400 ? 0.0007 : 0.00025;
        const placedImperial: [number, number, number, number][] = [];
        for (const pol of historicalBasemap.polities) {
          if (pol.area < minArea) continue;
          const [sx, sy] = worldToScreen(pol.cx, pol.cy, w, h, cam);
          if (sx < 40 || sx > w - 40 || sy < 70 || sy > h - 40) continue;
          const lbl = pickText(lang, pol.name_zh, pol.name);
          const fontSize = pol.area > 0.012 ? 12 : pol.area > 0.004 ? 10.5 : 9.5;
          ctx.font = `italic 600 ${fontSize}px Newsreader, "Noto Serif SC", Georgia, serif`;
          const tw = ctx.measureText(lbl).width;
          const box: [number, number, number, number] = [sx - tw * 0.5 - 4, sy - 8, sx + tw * 0.5 + 4, sy + 8];
          const overlaps = placedImperial.some(
            (b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3])
          );
          if (overlaps) continue;
          placedImperial.push(box);
          ctx.fillStyle = 'rgba(226, 198, 132, 0.58)';
          ctx.fillText(lbl, sx, sy);
        }
        ctx.restore();
      }

      // 4. Energy Lens: Dynamic Annual GEM + WRI Power Plants (auto-unclusters into single plants on zoom or selection)
      renderedSinglePlantsRef.current = [];
      if (showLayout && lens === 'energy') {
        const nodes = vectorMap.power_nodes;
        const timelineYears = vectorMap.meta.power_timeline_years ?? DEFAULT_POWER_TIMELINE_YEARS;
        const shardSize = vectorMap.meta.power_shard_size ?? 0;
        const pulse = 0.65 + 0.35 * Math.sin(nowMs * 0.005);
        const filterColor = POWER_FILTER_META[powerFuelFilter]?.color ?? '#3ba57a';
        const unclusterZoom = cam.zoom >= SINGLE_PLANT_ZOOM_THRESHOLD;
        const singlePlantsOut: Array<{ sx: number; sy: number; r: number; plant: PowerPlantDetail; iso3: string }> = [];

        for (let i = 0; i < nodes.length; i++) {
          const nd = nodes[i];
          const view = getNodeFuelView(nd, powerFuelFilter, currentYear, timelineYears);
          if (!view.visible) continue;

          const [sx, sy] = worldToScreen(nd.x, nd.y, w, h, cam);
          if (sx < -60 || sx > w + 60 || sy < -60 || sy > h + 60) continue;

          const isSelected = selectedPowerNodeId === nd.id;
          const isHovered = hoveredPowerIdRef.current === nd.id;
          const isCountryFocus = selectedPowerCountryIso != null && nd.iso3 === selectedPowerCountryIso;
          const dimmedByCountry = selectedPowerCountryIso != null && !isCountryFocus && !isSelected && !isHovered;

          // Auto-uncluster into individual power plants when zoomed in or when this cluster is selected
          if (unclusterZoom || isSelected) {
            const cachedPlants = getCachedClusterPlants(nd.id);
            if (!cachedPlants && shardSize > 0) {
              const sIdx = getPowerShardIndex(nd.id, shardSize);
              if (sIdx >= 0 && !requestedPowerShardsRef.current.has(sIdx)) {
                requestedPowerShardsRef.current.add(sIdx);
                void loadPowerShard(sIdx);
              }
            }
            const plantsToDraw = cachedPlants ?? nd.plants;
            if (plantsToDraw.length > 0 && (unclusterZoom || (isSelected && cachedPlants))) {
              // Draw subtle cluster halo when selected
              if (isSelected) {
                ctx.beginPath();
                ctx.arc(sx, sy, 10, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(226, 177, 68, 0.35)';
                ctx.lineWidth = 1;
                ctx.setLineDash([3, 3]);
                ctx.stroke();
                ctx.setLineDash([]);
              }

              // Cap per-cluster rendered markers slightly at moderate zoom for 60fps; full at high zoom
              const maxPerCluster = cam.zoom >= 7000 ? 400 : isSelected ? 220 : 90;
              let drawn = 0;
              for (let pi = 0; pi < plantsToDraw.length && drawn < maxPerCluster; pi++) {
                const pl = plantsToDraw[pi];
                if (pl.lat == null || pl.lon == null) continue;
                if (powerFuelFilter !== 'all' && !plantMatchesFuelFilter(pl.fuel, powerFuelFilter)) continue;
                const lc = getPlantLifecycleAtYear(pl, currentYear);
                if (lc.status === 'planned' && currentYear < 2022) continue;

                const [pwx, pwy] = latlonToWorld(pl.lat, pl.lon);
                const [psx, psy] = worldToScreen(pwx, pwy, w, h, cam);
                if (psx < -12 || psx > w + 12 || psy < -12 || psy > h + 12) continue;

                const pr = Math.max(
                  2.2,
                  Math.min(7.5, Math.log10(pl.mw + 4) * (cam.zoom / 3600) * 1.65)
                );
                const fmColor = (FUEL_LABELS[pl.fuel] ?? FUEL_LABELS.other).color;

                ctx.beginPath();
                ctx.arc(psx, psy, pr, 0, Math.PI * 2);
                if (lc.status === 'building') {
                  ctx.strokeStyle = '#e2b144';
                  ctx.lineWidth = 1.4;
                  ctx.globalAlpha = dimmedByCountry ? 0.25 : 0.9 * pulse;
                  ctx.stroke();
                } else {
                  ctx.fillStyle = fmColor;
                  ctx.globalAlpha = dimmedByCountry ? 0.22 : lc.status === 'planned' ? 0.48 : 0.9;
                  ctx.fill();
                  if (pl.origin === 'both' || (pl.unit_count && pl.unit_count > 1)) {
                    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
                    ctx.lineWidth = 0.8;
                    ctx.stroke();
                  }
                }

                if (pl.gem_id && reportProjectGemIds?.has(pl.gem_id)) {
                  ctx.beginPath();
                  ctx.arc(psx, psy, pr + 3.4, 0, Math.PI * 2);
                  ctx.strokeStyle = '#e2b144';
                  ctx.lineWidth = 1.6;
                  ctx.globalAlpha = 0.95;
                  ctx.stroke();
                }

                singlePlantsOut.push({ sx: psx, sy: psy, r: pr, plant: pl, iso3: nd.iso3 });
                drawn += 1;
              }
              if (unclusterZoom) continue;
            }
          }

          if (sx < -12 || sx > w + 12 || sy < -12 || sy > h + 12) continue;

          const r = Math.max(
            1.7,
            Math.min(7.8, Math.log10(view.activeMw + 10) * (cam.zoom / 1150) * 1.45)
          );
          let fill = filterColor;
          if (powerFuelFilter === 'all') {
            fill = '#5b9bd5';
            if (nd.coal_pct >= 45) fill = '#e06c38';
            else if (nd.clean_pct >= 55) fill = '#3ba57a';
          }

          if (view.isBuilding) {
            ctx.beginPath();
            ctx.arc(sx, sy, r + 0.8, 0, Math.PI * 2);
            ctx.strokeStyle = '#e2b144';
            ctx.lineWidth = 1.4;
            ctx.globalAlpha = dimmedByCountry ? 0.2 : 0.85 * pulse;
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(sx, sy, isSelected || isHovered ? r + 1.4 : isCountryFocus ? r + 0.6 : r, 0, Math.PI * 2);
            ctx.fillStyle = fill;
            ctx.globalAlpha = dimmedByCountry ? 0.16 : isSelected || isHovered || isCountryFocus ? 0.96 : 0.8;
            ctx.fill();
          }

          if (isSelected || isHovered) {
            ctx.beginPath();
            ctx.arc(sx, sy, r + 4.2, 0, Math.PI * 2);
            ctx.strokeStyle = isSelected ? '#e2b144' : '#ffffff';
            ctx.lineWidth = isSelected ? 2 : 1.4;
            ctx.globalAlpha = 0.95;
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
        renderedSinglePlantsRef.current = singlePlantsOut;
      }

      // 5. Maritime Trunk Routes
      const maritimeBoost = lens === 'maritime';
      if (showFlows) {
        ctx.save();
        for (const rt of atlas.routes) {
          if (rt.era_open > eraIndex && !maritimeBoost) continue;
          ctx.beginPath();
          rt.xy.forEach(([wx, wy], idx) => {
            const [sx, sy] = worldToScreen(wx, wy, w, h, cam);
            if (idx === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          });
          ctx.setLineDash(maritimeBoost ? [6, 5] : [3, 6]);
          ctx.strokeStyle = maritimeBoost ? 'rgba(56, 163, 184, 0.78)' : 'rgba(91, 155, 213, 0.18)';
          ctx.lineWidth = maritimeBoost ? 2.1 : 1.0;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 6. Maritime Chokepoint Diamonds
      if (showLayout) {
        for (const cp of atlas.chokepoints) {
          if (cp.era_open > eraIndex && !maritimeBoost) continue;
          const [sx, sy] = worldToScreen(cp.x, cp.y, w, h, cam);
          if (sx < 0 || sx > w || sy < 0 || sy > h) continue;
          const sz = maritimeBoost ? 6.5 : 3.6;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = maritimeBoost ? '#38a3b8' : 'rgba(56, 163, 184, 0.5)';
          ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
          ctx.restore();

          if (maritimeBoost) {
            ctx.font = '600 11px Inter, "Noto Sans SC", sans-serif';
            ctx.fillStyle = '#9be0ec';
            ctx.fillText(pickText(lang, cp.name_zh, cp.name_en), sx + 9, sy + 3.5);
          }
        }
      }

      // 7. Animated Bezier Migration Arcs (or FlowmapBlue-style Macro-Regional Trunks)
      const tAnim = (nowMs % 4200) / 4200;
      const shouldAutoExpand = flowAggregation === 'regional' && (cam.zoom >= AUTO_EXPAND_ZOOM_THRESHOLD || tradeFocusCountry != null);
      if (shouldAutoExpand !== zoomAutoExpandedRef.current) {
        zoomAutoExpandedRef.current = shouldAutoExpand;
        setZoomAutoExpanded(shouldAutoExpand);
      }
      const useRegionalAggregation = flowAggregation === 'regional' && !shouldAutoExpand;

      const drawnArcs = showFlows ? visibleArcs : [];
      if (useRegionalAggregation && showFlows && aggregatedMigrations && aggregatedMigrations.trunks.length > 0) {
        for (let tIdx = 0; tIdx < aggregatedMigrations.trunks.length; tIdx++) {
          const trunk = aggregatedMigrations.trunks[tIdx];
          const r0 = MACRO_REGIONS[trunk.from];
          const r1 = MACRO_REGIONS[trunk.to];
          const dx = r1.x - r0.x;
          const dy = r1.y - r0.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.001) continue;
          const lift = Math.min(0.11, dist * 0.24 + 0.02);
          const wcx = (r0.x + r1.x) * 0.5 - (dy / dist) * lift;
          const wcy = (r0.y + r1.y) * 0.5 + (dx / dist) * lift;

          const [sx0, sy0] = worldToScreen(r0.x, r0.y, w, h, cam);
          const [scx, scy] = worldToScreen(wcx, wcy, w, h, cam);
          const [sx1, sy1] = worldToScreen(r1.x, r1.y, w, h, cam);

          const chainColor = chainMap.get(trunk.dominantChain)?.color ?? '#e2b144';
          const isHov = trunk.id === hoveredRegionTrunkIdRef.current;
          const lw = Math.max(2.6, Math.min(9.5, 1.8 + Math.sqrt(trunk.totalWeight) * 1.9));

          ctx.save();
          // Soft outer glow halo
          ctx.beginPath();
          ctx.moveTo(sx0, sy0);
          ctx.quadraticCurveTo(scx, scy, sx1, sy1);
          ctx.strokeStyle = chainColor;
          ctx.globalAlpha = isHov ? 0.34 : 0.16;
          ctx.lineWidth = lw + 5.5;
          ctx.stroke();

          // Core trunk curve
          ctx.strokeStyle = chainColor;
          ctx.globalAlpha = isHov ? 0.98 : trunk.isCurrentEra ? 0.86 : 0.45;
          ctx.lineWidth = isHov ? lw + 1.4 : lw;
          ctx.stroke();

          // Directional arrowhead at t=0.84 (stops cleanly before destination node)
          const at = 0.84;
          const ax = (1 - at) ** 2 * sx0 + 2 * (1 - at) * at * scx + at ** 2 * sx1;
          const ay = (1 - at) ** 2 * sy0 + 2 * (1 - at) * at * scy + at ** 2 * sy1;
          const tx = 2 * (1 - at) * (scx - sx0) + 2 * at * (sx1 - scx);
          const ty = 2 * (1 - at) * (scy - sy0) + 2 * at * (sy1 - scy);
          const ang = Math.atan2(ty, tx);
          const hl = Math.max(8, Math.min(14, 6.5 + lw * 0.75));
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax - hl * Math.cos(ang - 0.44), ay - hl * Math.sin(ang - 0.44));
          ctx.lineTo(ax - hl * Math.cos(ang + 0.44), ay - hl * Math.sin(ang + 0.44));
          ctx.closePath();
          ctx.fillStyle = chainColor;
          ctx.globalAlpha = 0.96;
          ctx.fill();

          // Animated pulse packet
          const pt = (tAnim + tIdx * 0.15) % 1;
          const px = (1 - pt) ** 2 * sx0 + 2 * (1 - pt) * pt * scx + pt ** 2 * sx1;
          const py = (1 - pt) ** 2 * sy0 + 2 * (1 - pt) * pt * scy + pt ** 2 * sy1;
          ctx.beginPath();
          ctx.arc(px, py, isHov ? 4.0 : 2.8, 0, Math.PI * 2);
          ctx.fillStyle = '#f5f2eb';
          ctx.fill();

          // Midpoint count pill badge
          const mx = 0.25 * sx0 + 0.5 * scx + 0.25 * sx1;
          const my = 0.25 * sy0 + 0.5 * scy + 0.25 * sy1;
          const badgeText = `×${trunk.count}`;
          ctx.font = '600 10px Inter, sans-serif';
          const bw = ctx.measureText(badgeText).width + 10;
          ctx.fillStyle = 'rgba(9, 13, 18, 0.88)';
          ctx.fillRect(mx - bw / 2, my - 8, bw, 16);
          ctx.strokeStyle = chainColor;
          ctx.lineWidth = 1;
          ctx.strokeRect(mx - bw / 2, my - 8, bw, 16);
          ctx.fillStyle = '#f5f2eb';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeText, mx, my + 0.5);
          ctx.restore();
        }
      } else {
        for (let aIdx = 0; aIdx < drawnArcs.length; aIdx++) {
          const arc = drawnArcs[aIdx];
          const geom = getArcGeometry(arc);
          if (!geom) continue;
          const [sx0, sy0] = worldToScreen(geom.x0, geom.y0, w, h, cam);
          const [scx, scy] = worldToScreen(geom.cx, geom.cy, w, h, cam);
          const [sx1, sy1] = worldToScreen(geom.x1, geom.y1, w, h, cam);

          const chainColor = chainMap.get(arc.chain)?.color ?? '#e2b144';
          const isSelected = arc.id === selectedArcId;
          const isHovered = arc.id === hoveredArcRef.current;
          const isCurrentEra = arc.era === eraIndex;
          const flowType = arc.flow_type ?? 'cost_offshoring';

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(sx0, sy0);
          ctx.quadraticCurveTo(scx, scy, sx1, sy1);

          // Soft secondary halo for outbound_expansion & reshoring to highlight late-stage multi-directional shifts
          if (isCurrentEra && (flowType === 'outbound_expansion' || flowType === 'reshoring')) {
            ctx.save();
            ctx.strokeStyle = flowType === 'reshoring' ? '#c084fc' : '#34d399';
            ctx.globalAlpha = isSelected || isHovered ? 0.42 : 0.22;
            ctx.lineWidth = (isSelected ? 3.2 : 1.8) + 3.2;
            ctx.stroke();
            ctx.restore();
          }

          ctx.strokeStyle = chainColor;
          ctx.globalAlpha = isSelected || isHovered ? 0.98 : isCurrentEra ? 0.8 : 0.28;
          ctx.lineWidth = isSelected ? 3.2 : isHovered ? 2.6 : isCurrentEra ? 1.55 + arc.weight * 0.85 : 1.1;
          if (!isCurrentEra && !isSelected) {
            ctx.setLineDash([4, 4]);
          } else if (flowType === 'nearshoring') {
            ctx.setLineDash([8, 4, 2, 4]);
          } else if (flowType === 'reshoring') {
            ctx.setLineDash([5, 3]);
          } else if (flowType === 'resource_upstream') {
            ctx.setLineDash([10, 4]);
          }
          ctx.stroke();

          // Directional arrowhead
          const arrowT = 0.92;
          const ax = (1 - arrowT) ** 2 * sx0 + 2 * (1 - arrowT) * arrowT * scx + arrowT ** 2 * sx1;
          const ay = (1 - arrowT) ** 2 * sy0 + 2 * (1 - arrowT) * arrowT * scy + arrowT ** 2 * sy1;
          const tx = 2 * (1 - arrowT) * (scx - sx0) + 2 * arrowT * (sx1 - scx);
          const ty = 2 * (1 - arrowT) * (scy - sy0) + 2 * arrowT * (sy1 - scy);
          const ang = Math.atan2(ty, tx);
          const headLen = isSelected ? 9 : 6.5;

          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax - headLen * Math.cos(ang - 0.42), ay - headLen * Math.sin(ang - 0.42));
          ctx.lineTo(ax - headLen * Math.cos(ang + 0.42), ay - headLen * Math.sin(ang + 0.42));
          ctx.closePath();
          ctx.fillStyle = chainColor;
          ctx.fill();

          // Flowing pulse packet
          if (isCurrentEra || isSelected) {
            const pt = (tAnim + aIdx * 0.17) % 1;
            const px = (1 - pt) ** 2 * sx0 + 2 * (1 - pt) * pt * scx + pt ** 2 * sx1;
            const py = (1 - pt) ** 2 * sy0 + 2 * (1 - pt) * pt * scy + pt ** 2 * sy1;
            ctx.globalAlpha = 0.96;
            ctx.beginPath();
            ctx.arc(px, py, isSelected ? 3.4 : 2.3, 0, Math.PI * 2);
            ctx.fillStyle = '#f5f2eb';
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // 7b. Draw Real UN Comtrade Annual Bilateral Trade Flows (Detailed or Macro-Regional Trunks!)
      const tradeModeActive = lens === 'trade' || (lens.startsWith('chain:') && overlayTrade);
      const activeTradeArcs = tradeModeActive && showFlows ? annualTradeFlows : [];
      if (useRegionalAggregation && showFlows && aggregatedTrade && aggregatedTrade.trunks.length > 0) {
        for (let tIdx = 0; tIdx < aggregatedTrade.trunks.length; tIdx++) {
          const trunk = aggregatedTrade.trunks[tIdx];
          const r0 = MACRO_REGIONS[trunk.from];
          const r1 = MACRO_REGIONS[trunk.to];
          const dx = r1.x - r0.x;
          const dy = r1.y - r0.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.001) continue;
          const lift = Math.min(0.115, dist * 0.25 + 0.022);
          const wcx = (r0.x + r1.x) * 0.5 - (dy / dist) * lift;
          const wcy = (r0.y + r1.y) * 0.5 + (dx / dist) * lift;

          const [sx0, sy0] = worldToScreen(r0.x, r0.y, w, h, cam);
          const [scx, scy] = worldToScreen(wcx, wcy, w, h, cam);
          const [sx1, sy1] = worldToScreen(r1.x, r1.y, w, h, cam);

          const strokeColor = chainMap.get(trunk.dominantChain)?.color ?? '#e04f44';
          const isHov = trunk.id === hoveredRegionTrunkIdRef.current;
          const lw = Math.max(2.2, Math.min(10.5, 1.4 + Math.sqrt(trunk.usd_b) * 0.58));

          ctx.save();
          // Outer soft glow
          ctx.beginPath();
          ctx.moveTo(sx0, sy0);
          ctx.quadraticCurveTo(scx, scy, sx1, sy1);
          ctx.strokeStyle = strokeColor;
          ctx.globalAlpha = isHov ? 0.34 : 0.16;
          ctx.lineWidth = lw + 6;
          ctx.stroke();

          // Core trade trunk
          ctx.strokeStyle = strokeColor;
          ctx.globalAlpha = isHov ? 0.98 : 0.85;
          ctx.lineWidth = isHov ? lw + 1.5 : lw;
          ctx.stroke();

          // Arrowhead at t=0.84
          const at = 0.84;
          const ax = (1 - at) ** 2 * sx0 + 2 * (1 - at) * at * scx + at ** 2 * sx1;
          const ay = (1 - at) ** 2 * sy0 + 2 * (1 - at) * at * scy + at ** 2 * sy1;
          const tx = 2 * (1 - at) * (scx - sx0) + 2 * at * (sx1 - scx);
          const ty = 2 * (1 - at) * (scy - sy0) + 2 * at * (sy1 - scy);
          const ang = Math.atan2(ty, tx);
          const hl = Math.max(8, Math.min(14, 6 + lw * 0.8));

          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax - hl * Math.cos(ang - 0.44), ay - hl * Math.sin(ang - 0.44));
          ctx.lineTo(ax - hl * Math.cos(ang + 0.44), ay - hl * Math.sin(ang + 0.44));
          ctx.closePath();
          ctx.fillStyle = strokeColor;
          ctx.globalAlpha = 0.96;
          ctx.fill();

          // Animated cargo pulse packet
          const pt = (tAnim + tIdx * 0.13) % 1;
          const px = (1 - pt) ** 2 * sx0 + 2 * (1 - pt) * pt * scx + pt ** 2 * sx1;
          const py = (1 - pt) ** 2 * sy0 + 2 * (1 - pt) * pt * scy + pt ** 2 * sy1;
          ctx.beginPath();
          ctx.arc(px, py, isHov ? 4.0 : 2.8, 0, Math.PI * 2);
          ctx.fillStyle = '#f5f2eb';
          ctx.fill();

          // Midpoint $B label pill for top trunks
          if (tIdx < 12 || isHov) {
            const mx = 0.25 * sx0 + 0.5 * scx + 0.25 * sx1;
            const my = 0.25 * sy0 + 0.5 * scy + 0.25 * sy1;
            const label = `$${trunk.usd_b >= 100 ? Math.round(trunk.usd_b) : trunk.usd_b.toFixed(1)}B`;
            ctx.font = '600 10px Inter, sans-serif';
            const bw = ctx.measureText(label).width + 10;
            ctx.fillStyle = 'rgba(9, 13, 18, 0.88)';
            ctx.fillRect(mx - bw / 2, my - 8, bw, 16);
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = 1;
            ctx.strokeRect(mx - bw / 2, my - 8, bw, 16);
            ctx.fillStyle = '#f5f2eb';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, mx, my + 0.5);
          }
          ctx.restore();
        }
      } else if (activeTradeArcs.length > 0 && atlas.comtrade) {
        const anchors = atlas.comtrade.anchors;
        for (let tIdx = 0; tIdx < activeTradeArcs.length; tIdx++) {
          const tr = activeTradeArcs[tIdx];
          const a0 = anchors[tr.from];
          const a1 = anchors[tr.to];
          if (!a0 || !a1) continue;
          const dx = a1.x - a0.x;
          const dy = a1.y - a0.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.001) continue;
          const lift = Math.min(0.11, dist * 0.24) * (tr.role === 'import' ? -1 : 1);
          const cx = (a0.x + a1.x) * 0.5 - (dy / dist) * lift;
          const cy = (a0.y + a1.y) * 0.5 + (dx / dist) * lift;

          const [sx0, sy0] = worldToScreen(a0.x, a0.y, w, h, cam);
          const [scx, scy] = worldToScreen(cx, cy, w, h, cam);
          const [sx1, sy1] = worldToScreen(a1.x, a1.y, w, h, cam);

          const usdB = tr.usd_b;
          let strokeColor = chainMap.get(tr.chain)?.color ?? '#e04f44';
          if (tradeFocusCountry) {
            strokeColor = tr.role === 'export' ? '#f59e0b' : '#38bdf8';
          }
          const isSel = tr.id === selectedTradeId;
          const isHov = tr.id === hoveredTradeRef.current;
          const lw = Math.max(1.3, Math.min(7.2, 0.9 + Math.sqrt(usdB) * 0.62));

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(sx0, sy0);
          ctx.quadraticCurveTo(scx, scy, sx1, sy1);
          ctx.strokeStyle = strokeColor;
          ctx.globalAlpha = isSel || isHov ? 0.98 : selectedTradeId ? 0.24 : 0.78;
          ctx.lineWidth = isSel ? lw + 2.0 : isHov ? lw + 1.2 : lw;
          ctx.stroke();

          // Arrowhead at t=0.90
          const at = 0.9;
          const ax = (1 - at) ** 2 * sx0 + 2 * (1 - at) * at * scx + at ** 2 * sx1;
          const ay = (1 - at) ** 2 * sy0 + 2 * (1 - at) * at * scy + at ** 2 * sy1;
          const tx = 2 * (1 - at) * (scx - sx0) + 2 * at * (sx1 - scx);
          const ty = 2 * (1 - at) * (scy - sy0) + 2 * at * (sy1 - scy);
          const ang = Math.atan2(ty, tx);
          const hl = Math.max(6.5, Math.min(12, 5 + lw * 0.9));

          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax - hl * Math.cos(ang - 0.42), ay - hl * Math.sin(ang - 0.42));
          ctx.lineTo(ax - hl * Math.cos(ang + 0.42), ay - hl * Math.sin(ang + 0.42));
          ctx.closePath();
          ctx.fillStyle = strokeColor;
          ctx.fill();

          // Animated cargo pulse packet
          if (isSel || isHov || tIdx < 24) {
            const pt = (tAnim + tIdx * 0.13) % 1;
            const px = (1 - pt) ** 2 * sx0 + 2 * (1 - pt) * pt * scx + pt ** 2 * sx1;
            const py = (1 - pt) ** 2 * sy0 + 2 * (1 - pt) * pt * scy + pt ** 2 * sy1;
            ctx.globalAlpha = 0.96;
            ctx.beginPath();
            ctx.arc(px, py, isSel ? 3.8 : 2.3, 0, Math.PI * 2);
            ctx.fillStyle = '#f5f2eb';
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // 7d. Macro-Region Hub Nodes (FlowmapBlue-style centroids with internal-flow rings)
      if (useRegionalAggregation && showFlows) {
        const activeRegionNodes: AggregatedRegionNodeStats[] = [];
        const srcNodes =
          aggregatedTrade && aggregatedTrade.trunks.length > 0
            ? aggregatedTrade.nodes
            : aggregatedMigrations
              ? aggregatedMigrations.nodes
              : null;
        if (srcNodes) {
          for (const st of Object.values(srcNodes)) {
            const totalAct = st.outboundCount + st.inboundCount + st.internalCount;
            if (totalAct > 0) activeRegionNodes.push(st);
          }
        }
        const isTradeNodes = Boolean(aggregatedTrade && aggregatedTrade.trunks.length > 0);
        for (const st of activeRegionNodes) {
          const reg = st.region;
          const [sx, sy] = worldToScreen(reg.x, reg.y, w, h, cam);
          if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;
          const isHov = hoveredRegionIdRef.current === reg.id;
          const internalMetric = isTradeNodes ? st.internalUsdB : st.internalCount;
          const outerR =
            internalMetric > 0
              ? Math.max(14, Math.min(28, 12 + Math.sqrt(internalMetric) * (isTradeNodes ? 0.85 : 3.2)))
              : 13;

          ctx.save();
          // Outer internal-flow ring
          if (internalMetric > 0) {
            ctx.beginPath();
            ctx.arc(sx, sy, isHov ? outerR + 3 : outerR, 0, Math.PI * 2);
            ctx.fillStyle = reg.color;
            ctx.globalAlpha = isHov ? 0.28 : 0.16;
            ctx.fill();
            ctx.strokeStyle = reg.color;
            ctx.globalAlpha = isHov ? 0.9 : 0.55;
            ctx.lineWidth = 1.4;
            ctx.setLineDash([3, 3]);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Inner macro-region node core
          ctx.beginPath();
          ctx.arc(sx, sy, isHov ? 11 : 9, 0, Math.PI * 2);
          ctx.fillStyle = '#0c1219';
          ctx.globalAlpha = 0.95;
          ctx.fill();
          ctx.lineWidth = isHov ? 2.6 : 2.0;
          ctx.strokeStyle = isHov ? '#ffffff' : reg.color;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = reg.color;
          ctx.fill();

          // Label pill below node
          const label = pickText(lang, reg.short_zh, reg.short_en);
          const subText = isTradeNodes
            ? st.internalUsdB >= 1
              ? `${pickText(lang, '内循环', 'Intra')} $${Math.round(st.internalUsdB)}B`
              : `${pickText(lang, '出', 'Out')} $${Math.round(st.outboundUsdB)}B`
            : st.internalCount > 0
              ? `${pickText(lang, '区内', 'Intra')} ${st.internalCount}`
              : `${st.outboundCount + st.inboundCount} ${pickText(lang, '条', 'arcs')}`;

          ctx.font = '600 11px Inter, "Noto Sans SC", sans-serif';
          const lw1 = ctx.measureText(label).width;
          ctx.font = '500 9.5px Inter, "Noto Sans SC", sans-serif';
          const lw2 = ctx.measureText(subText).width;
          const bw = Math.max(lw1, lw2) + 12;
          const bx = sx - bw / 2;
          const by = sy + outerR + 3;

          ctx.fillStyle = 'rgba(9, 13, 18, 0.88)';
          ctx.fillRect(bx, by, bw, 27);
          ctx.strokeStyle = isHov ? '#ffffff' : 'rgba(226,232,240,0.22)';
          ctx.lineWidth = 1;
          ctx.strokeRect(bx, by, bw, 27);

          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.font = '600 11px Inter, "Noto Sans SC", sans-serif';
          ctx.fillStyle = '#f5f2eb';
          ctx.fillText(label, sx, by + 3);
          ctx.font = '500 9.5px Inter, "Noto Sans SC", sans-serif';
          ctx.fillStyle = reg.color;
          ctx.fillText(subText, sx, by + 15);
          ctx.restore();
        }
      }

      // 7c. Tariff & Supply-Chain Shock Simulator Overlay (Crimson Disrupted + Emerald Rerouted)
      if (lens === 'shock' && shockResult && atlas.comtrade) {
        const anchors = atlas.comtrade.anchors;
        const drawAnchorArc = (
          fromIso: string,
          toIso: string,
          liftSign: number,
          color: string,
          lw: number,
          dashed: boolean,
          animatePulse: boolean,
          phaseOffset: number
        ) => {
          const a0 = anchors[fromIso];
          const a1 = anchors[toIso];
          if (!a0 || !a1) return;
          const dist = Math.hypot(a1.x - a0.x, a1.y - a0.y);
          const lift = Math.min(0.105, dist * 0.24 + 0.022) * liftSign;
          const [sx0, sy0] = worldToScreen(a0.x, a0.y, w, h, cam);
          const [scx, scy] = worldToScreen((a0.x + a1.x) * 0.5, (a0.y + a1.y) * 0.5 + lift, w, h, cam);
          const [sx1, sy1] = worldToScreen(a1.x, a1.y, w, h, cam);

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(sx0, sy0);
          ctx.quadraticCurveTo(scx, scy, sx1, sy1);
          ctx.strokeStyle = color;
          ctx.globalAlpha = dashed ? 0.85 : 0.9;
          ctx.lineWidth = lw;
          if (dashed) ctx.setLineDash([7, 5]);
          ctx.stroke();
          ctx.setLineDash([]);

          // Directional arrowhead
          const at = 0.9;
          const ax = (1 - at) ** 2 * sx0 + 2 * (1 - at) * at * scx + at ** 2 * sx1;
          const ay = (1 - at) ** 2 * sy0 + 2 * (1 - at) * at * scy + at ** 2 * sy1;
          const tx = 2 * (1 - at) * (scx - sx0) + 2 * at * (sx1 - scx);
          const ty = 2 * (1 - at) * (scy - sy0) + 2 * at * (sy1 - scy);
          const ang = Math.atan2(ty, tx);
          const hl = Math.max(7, Math.min(12, 5 + lw * 0.9));
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax - hl * Math.cos(ang - 0.42), ay - hl * Math.sin(ang - 0.42));
          ctx.lineTo(ax - hl * Math.cos(ang + 0.42), ay - hl * Math.sin(ang + 0.42));
          ctx.closePath();
          ctx.fillStyle = color;
          ctx.fill();

          if (animatePulse) {
            const pt = (tAnim + phaseOffset) % 1;
            const px = (1 - pt) ** 2 * sx0 + 2 * (1 - pt) * pt * scx + pt ** 2 * sx1;
            const py = (1 - pt) ** 2 * sy0 + 2 * (1 - pt) * pt * scy + pt ** 2 * sy1;
            ctx.globalAlpha = 0.98;
            ctx.beginPath();
            ctx.arc(px, py, 3.0, 0, Math.PI * 2);
            ctx.fillStyle = '#e7fff5';
            ctx.fill();
          }
          ctx.restore();
        };

        // Disrupted corridors in crimson dashed arcs (arch north)
        shockResult.disrupted_flows.slice(0, 18).forEach((df, idx) => {
          const lw = Math.max(1.8, Math.min(7.0, 1.2 + Math.sqrt(df.displaced_b) * 0.65));
          drawAnchorArc(df.from, df.to, -1, '#e3120b', lw, true, false, idx * 0.11);
        });

        // Rerouted substitute corridors in emerald solid glowing arcs (arch south)
        shockResult.rerouted_flows.slice(0, 22).forEach((rf, idx) => {
          const lw = Math.max(1.5, Math.min(6.2, 1.0 + Math.sqrt(rf.gain_b) * 0.72));
          drawAnchorArc(rf.from, rf.to, 1, '#3ba57a', lw, false, true, idx * 0.14);
        });
      }

      // 8. Industrial Hub Beacons & Smart Collision-Free Labels (strictly gated by founded_year)
      const activeFlowHubIds =
        !showLayout
          ? new Set<string>(drawnArcs.flatMap((a) => [a.from, a.to]))
          : null;
      const activeTradeIsos =
        lens === 'trade' && activeTradeArcs.length > 0
          ? new Set<string>(activeTradeArcs.flatMap((t) => [t.from, t.to]))
          : null;

      const hubPulse = 0.6 + 0.4 * Math.sin(nowMs * 0.006);
      const sortedHubs = [...atlas.hubs]
        .map((h) => ({ hub: h, hs: getHubStateAtYear(h, currentYear, eraIndex) }))
        .filter(({ hub, hs }) => {
          const isPinned = hub.id === selectedHubId || hub.id === compareHubId;
          if (!hs.visible && !isPinned) return false;
          if (activeTradeIsos && !activeTradeIsos.has(hub.iso3) && !isPinned) {
            return false;
          }
          if (lens === 'trade' && atlas.comtrade && !isPinned) {
            // In pure Trade lens, only show the primary anchor hub of each active trading country to keep map crisp!
            const anchorHubId = atlas.comtrade.anchors[hub.iso3]?.hub_id;
            if (anchorHubId && anchorHubId !== hub.id) return false;
          }
          if (activeFlowHubIds && !activeFlowHubIds.has(hub.id) && !isPinned) {
            return false;
          }
          // Strict Industry <-> Hub linkage: selecting an industry shows ONLY its industrial hubs
          if (activeChainId && !hs.chains.includes(activeChainId as never) && !isPinned) {
            return false;
          }
          if (lens === 'rust' && hs.state !== 'rust' && hs.state !== 'reborn' && !isPinned) {
            return false;
          }
          // Macro-regional aggregation declutter: hide background hub dots while regional trunks are shown
          if (useRegionalAggregation && showFlows && !isPinned && (aggregatedTrade || aggregatedMigrations)) {
            return false;
          }
          // Global overview density discipline: at wide zoom show major hubs; zoom in for full 168-hub detail
          if (lens === 'overview' && !activeFlowHubIds && cam.zoom < 1200 && !hs.isFounding && hs.power < 48 && !isPinned) {
            return false;
          }
          return true;
        })
        .sort((a, b) => {
          if (a.hub.id === selectedHubId) return 1;
          if (b.hub.id === selectedHubId) return -1;
          return a.hs.power - b.hs.power;
        });

      const placedLabels: [number, number, number, number][] = [];

      for (const { hub, hs } of sortedHubs) {
        const [sx, sy] = worldToScreen(hub.x, hub.y, w, h, cam);
        if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;

        const isSelected = hub.id === selectedHubId;
        const isCompared = hub.id === compareHubId;
        const isHovered = hub.id === hoveredHubRef.current;
        const chainMatch = !activeChainId || hs.chains.includes(activeChainId as never);
        const stateColor = hs.isFounding ? '#e2b144' : LIFECYCLE_LABELS[hs.state].color;

        const baseR = hs.isFounding
          ? 3.2
          : hs.state === 'dormant'
            ? 2.2
            : 3.1 + (hs.power / 100) * 4.7;
        const radius = isSelected || isCompared ? baseR + 2.2 : isHovered ? baseR + 1.4 : baseR;

        ctx.save();
        ctx.globalAlpha = chainMatch || isSelected || isCompared ? (hs.isFounding ? 0.85 * hubPulse : hs.state === 'dormant' ? 0.35 : 0.96) : 0.2;

        if (hs.isFounding) {
          // Pulsing hollow gold founding ring during [founded_year - 5, founded_year)
          ctx.beginPath();
          ctx.arc(sx, sy, radius + 1.6, 0, Math.PI * 2);
          ctx.strokeStyle = '#e2b144';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([2.5, 2]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
          ctx.fillStyle = '#e2b144';
          ctx.fill();
        } else {
          if (isSelected || isCompared || (hs.state === 'peak' && hs.power >= 86 && chainMatch)) {
            ctx.beginPath();
            ctx.arc(sx, sy, radius + 4.4, 0, Math.PI * 2);
            ctx.strokeStyle = isSelected ? '#edeae4' : isCompared ? '#38a3b8' : stateColor;
            ctx.lineWidth = isSelected || isCompared ? 2.0 : 1.0;
            ctx.globalAlpha = isSelected || isCompared ? 0.95 : 0.38;
            ctx.stroke();
            ctx.globalAlpha = chainMatch || isSelected || isCompared ? 0.96 : 0.2;
          }

          ctx.beginPath();
          ctx.arc(sx, sy, radius, 0, Math.PI * 2);
          ctx.fillStyle = '#0c1219';
          ctx.fill();
          ctx.lineWidth = hs.state === 'rust' ? 2.0 : 1.75;
          ctx.strokeStyle = isSelected ? '#ffffff' : isCompared ? '#38a3b8' : stateColor;
          if (hs.state === 'rust') ctx.setLineDash([2.5, 2]);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(1.5, radius * 0.45), 0, Math.PI * 2);
          ctx.fillStyle = isSelected ? '#e3120b' : isCompared ? '#38a3b8' : stateColor;
          ctx.fill();
        }

        if (hub.wonder && hub.wonder.era <= eraIndex && !hs.isFounding && chainMatch) {
          const wy = sy - radius - 5.5;
          ctx.fillStyle = '#e2b144';
          ctx.beginPath();
          ctx.moveTo(sx, wy - 3.5);
          ctx.lineTo(sx + 3.2, wy);
          ctx.lineTo(sx, wy + 3.5);
          ctx.lineTo(sx - 3.2, wy);
          ctx.closePath();
          ctx.fill();
        }

        const shouldLabel =
          isSelected ||
          isCompared ||
          isHovered ||
          (!hs.isFounding &&
            chainMatch &&
            ((cam.zoom < 1500 && hs.power >= 80) ||
              (cam.zoom >= 1500 && cam.zoom < 2500 && hs.power >= 58) ||
              (cam.zoom >= 2500 && hs.power >= 32)));

        if (shouldLabel) {
          const label = pickText(lang, hub.name_zh, hub.name_en).split('（')[0].split(' (')[0];
          ctx.font = isSelected
            ? '600 12px Inter, "Noto Sans SC", sans-serif'
            : '500 11px Inter, "Noto Sans SC", sans-serif';
          const tw = ctx.measureText(label).width;
          const lx = sx + radius + 5;
          const ly = sy + 3.5;
          const box: [number, number, number, number] = [lx - 3, ly - 11, lx + tw + 4, ly + 3];

          const overlaps =
            !isSelected &&
            !isHovered &&
            placedLabels.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]));

          if (!overlaps) {
            placedLabels.push(box);
            ctx.fillStyle = 'rgba(9, 13, 18, 0.80)';
            ctx.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
            ctx.fillStyle = isSelected ? '#ffffff' : '#e2e8f0';
            ctx.fillText(label, lx, ly);
          }
        }
        ctx.restore();
      }

      // 9. Political Landscape Evolution Layer (Bilateral GPRA Arcs + Sovereign Structural Nodes)
      if ((appMode === 'political' || appMode === 'fusion') && politicalAtlas && politicalSnapshot) {
        ctx.save();
        const isFusion = appMode === 'fusion';
        const nodeMetricMap = new Map(politicalSnapshot.structure.node_metrics.map((m) => [m.iso3, m]));
        const edgesToRender =
          politicalLens === 'polar_shift'
            ? politicalEdges.filter((e) => e.relation_valence <= -10 || Math.abs(e.relation_valence) >= 75)
            : politicalEdges;

        // 9a. Bilateral Political Arcs
        for (const edge of edgesToRender) {
          const ca = politicalCountryMap.get(edge.a);
          const cb = politicalCountryMap.get(edge.b);
          if (!ca || !cb) continue;
          const [x0, y0] = worldToScreen(ca.x, ca.y, w, h, cam);
          const [x1, y1] = worldToScreen(cb.x, cb.y, w, h, cam);
          const dx = x1 - x0;
          const dy = y1 - y0;
          const dist = Math.hypot(dx, dy);
          if (dist < 4) continue;
          const bend = Math.max(14, Math.min(92, dist * 0.2));
          const cx = (x0 + x1) * 0.5;
          const cy = Math.min(y0, y1) - bend;

          const isSelected = edge.id === selectedPoliticalEdgeId;
          const touchesSelectedCountry =
            selectedPoliticalCountry != null &&
            (edge.a === selectedPoliticalCountry || edge.b === selectedPoliticalCountry);
          const dimmed =
            (selectedPoliticalEdgeId != null && !isSelected) ||
            (selectedPoliticalCountry != null && !touchesSelectedCountry);

          const rawVal = Math.abs(getEdgeMetricValue(edge, politicalMetric));
          const width = isSelected
            ? 3.8
            : Math.max(1.0, Math.min(3.4, 0.8 + (rawVal / 100) * 2.5));
          const strokeColor = getPoliticalEdgeColor(
            edge,
            politicalFocalCountries,
            politicalFocalCountries.length > 0 ? politicalColorMode : 'relation'
          );

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.quadraticCurveTo(cx, cy, x1, y1);
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = isFusion ? width * 0.85 : width;
          ctx.globalAlpha = dimmed ? 0.14 : isSelected ? 0.98 : isFusion ? 0.52 : 0.78;
          if (edge.intra_community && politicalColorMode === 'observer' && politicalFocalCountries.length > 0) {
            ctx.setLineDash([6, 4]);
          } else if (edge.relation_band === 'tension') {
            ctx.setLineDash([7, 3]);
          }
          if (isSelected) {
            ctx.shadowColor = strokeColor;
            ctx.shadowBlur = 10;
          }
          ctx.stroke();

          // Subtle animated pulse dot on selected or high-tension edges
          if (!dimmed && !isFusion && (isSelected || edge.relation_valence <= -55 || edge.cooperation_strength >= 82)) {
            const t = ((nowMs * 0.00028) + (edge.a.charCodeAt(0) * 0.13)) % 1;
            const px = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
            const py = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1;
            ctx.setLineDash([]);
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            ctx.arc(px, py, isSelected ? 3.2 : 2.1, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // 9b. Sovereign Country Political Nodes (sized by weighted_degree, golden bridge halo)
        const polLabels: [number, number, number, number][] = [];
        const maxWDeg = Math.max(1, ...politicalSnapshot.structure.node_metrics.map((m) => m.weighted_degree));
        const activeInstMembers =
          politicalInstitutionId
            ? new Set(
                getInstitutionMembersAtYear(
                  politicalAtlas.institutions.find((i) => i.id === politicalInstitutionId) ??
                    politicalAtlas.institutions[0],
                  currentYear
                )
              )
            : null;

        for (const c of politicalAtlas.countries) {
          const nm = nodeMetricMap.get(c.iso3);
          if (!nm && appMode === 'political') continue;
          const [sx, sy] = worldToScreen(c.x, c.y, w, h, cam);
          if (sx < -30 || sx > w + 30 || sy < 40 || sy > h - 40) continue;

          const focalIdx = politicalFocalCountries.indexOf(c.iso3);
          const isFocal = focalIdx >= 0;
          const isSelected = c.iso3 === selectedPoliticalCountry;
          const isBridge = (nm?.bridge_index ?? 0) >= 0.32;
          const inInst = activeInstMembers ? activeInstMembers.has(c.iso3) : true;
          const commColor = polCommColorMap.get(c.iso3) ?? '#94a3b8';
          const fillColor = isFocal
            ? OBSERVER_PALETTE[focalIdx % OBSERVER_PALETTE.length]
            : commColor;
          const radius = isFocal
            ? 8.5
            : Math.max(4.2, Math.min(9.2, 4.0 + Math.sqrt((nm?.weighted_degree ?? 10) / maxWDeg) * 5.2));

          ctx.save();
          ctx.globalAlpha = inInst ? (isFusion ? 0.85 : 0.96) : 0.25;

          // Bridge Power golden outer ring
          if (isBridge && !isFusion) {
            ctx.beginPath();
            ctx.arc(sx, sy, radius + 3.4, 0, Math.PI * 2);
            ctx.strokeStyle = '#e2b144';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(sx, sy, isFusion ? radius * 0.78 : radius, 0, Math.PI * 2);
          ctx.fillStyle = fillColor;
          ctx.fill();
          ctx.lineWidth = isSelected || isFocal ? 2.2 : 1.1;
          ctx.strokeStyle = isSelected || isFocal ? '#ffffff' : '#0b1118';
          ctx.stroke();

          if (!isFusion || isSelected || isFocal) {
            const label = pickText(lang, c.name_zh.split('/')[0], c.iso3);
            ctx.font = isSelected || isFocal ? '600 11px Inter, "Noto Sans SC", sans-serif' : '500 10.5px Inter, "Noto Sans SC", sans-serif';
            const tw = ctx.measureText(label).width;
            const lx = sx + radius + 4;
            const ly = sy + 3.5;
            const box: [number, number, number, number] = [lx - 2, ly - 10, lx + tw + 3, ly + 3];
            const overlaps =
              !isSelected &&
              !isFocal &&
              polLabels.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]));
            if (!overlaps) {
              polLabels.push(box);
              ctx.fillStyle = 'rgba(9, 13, 18, 0.78)';
              ctx.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
              ctx.fillStyle = isSelected || isFocal ? '#ffffff' : '#e2e8f0';
              ctx.fillText(label, lx, ly);
            }
          }
          ctx.restore();
        }
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [
    countryPaths,
    combinedLandPath,
    vectorMap.power_nodes,
    vectorMap.meta.power_timeline_years,
    atlas,
    eraIndex,
    currentYear,
    lens,
    lang,
    appMode,
    politicalAtlas,
    politicalSnapshot,
    politicalEdges,
    politicalLens,
    politicalMetric,
    politicalColorMode,
    politicalFocalCountries,
    politicalInstitutionId,
    selectedPoliticalCountry,
    selectedPoliticalEdgeId,
    politicalCountryMap,
    visibleArcs,
    visibleTradeFlows,
    tradeYear,
    shockResult,
    selectedHubId,
    compareHubId,
    selectedArcId,
    selectedTradeId,
    selectedPowerNodeId,
    selectedPowerCountryIso,
    powerFuelFilter,
    mapDisplayMode,
    flowAggregation,
    aggregatedMigrations,
    aggregatedTrade,
    overlayTrade,
    annualTradeFlows,
    annualTradeYear,
    tradeFocusCountry,
    historicalPaths,
    historicalBasemap,
    hubMap,
    chainMap,
    chainIdxMap,
  ]);

  const pickAtPoint = (sx: number, sy: number, isTouch = false) => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cam = camRef.current;

    // 00. Political Country Nodes & Bilateral Arcs (when political or fusion mode is active)
    if ((appMode === 'political' || appMode === 'fusion') && politicalAtlas && politicalSnapshot) {
      let bestPolCountry: PoliticalCountry | null = null;
      let bestDist = isTouch ? 24 : 14;
      for (const c of politicalAtlas.countries) {
        const [cx, cy] = worldToScreen(c.x, c.y, w, h, cam);
        const d = Math.hypot(cx - sx, cy - sy);
        if (d < bestDist) {
          bestDist = d;
          bestPolCountry = c;
        }
      }
      if (bestPolCountry) return { type: 'political_country' as const, country: bestPolCountry };

      let bestPolEdge: PoliticalEdge | null = null;
      let bestEdgeDist = isTouch ? 18 : 10;
      const edgesToPick =
        politicalLens === 'polar_shift'
          ? politicalEdges.filter((e) => e.relation_valence <= -10 || Math.abs(e.relation_valence) >= 75)
          : politicalEdges;
      for (const edge of edgesToPick) {
        const ca = politicalCountryMap.get(edge.a);
        const cb = politicalCountryMap.get(edge.b);
        if (!ca || !cb) continue;
        const [x0, y0] = worldToScreen(ca.x, ca.y, w, h, cam);
        const [x1, y1] = worldToScreen(cb.x, cb.y, w, h, cam);
        const dist = Math.hypot(x1 - x0, y1 - y0);
        if (dist < 4) continue;
        const bend = Math.max(14, Math.min(92, dist * 0.2));
        const cx = (x0 + x1) * 0.5;
        const cy = Math.min(y0, y1) - bend;
        for (let s = 1; s <= 15; s++) {
          const t = s / 16;
          const px = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
          const py = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1;
          const d = Math.hypot(px - sx, py - sy);
          if (d < bestEdgeDist) {
            bestEdgeDist = d;
            bestPolEdge = edge;
          }
        }
      }
      if (bestPolEdge) return { type: 'political_edge' as const, edge: bestPolEdge };
      if (appMode === 'political') {
        // In pure political mode, fall through only to country polygon hit-testing below
      }
    }

    // 0. FlowmapBlue-style Macro-Region Nodes & Aggregated Trunks (when regional aggregation is active)
    const useRegionalAggregation =
      flowAggregation === 'regional' && !tradeFocusCountry && cam.zoom < AUTO_EXPAND_ZOOM_THRESHOLD;
    if (useRegionalAggregation && mapDisplayMode !== 'layout') {
      const isTradeNodes = Boolean(aggregatedTrade && aggregatedTrade.trunks.length > 0);
      const srcNodes = isTradeNodes
        ? aggregatedTrade?.nodes
        : aggregatedMigrations?.nodes;
      if (srcNodes) {
        let bestReg: AggregatedRegionNodeStats | null = null;
        let bestRegDist = 24;
        for (const st of Object.values(srcNodes)) {
          if (st.outboundCount + st.inboundCount + st.internalCount === 0) continue;
          const [rx, ry] = worldToScreen(st.region.x, st.region.y, w, h, cam);
          const d = Math.hypot(rx - sx, ry - sy);
          if (d < bestRegDist) {
            bestRegDist = d;
            bestReg = st;
          }
        }
        if (bestReg) return { type: 'region_node' as const, stats: bestReg, isTrade: isTradeNodes };
      }

      if (aggregatedTrade && aggregatedTrade.trunks.length > 0) {
        let bestTr: AggregatedTradeTrunk | null = null;
        let bestTrDist = 14;
        for (const trunk of aggregatedTrade.trunks) {
          const r0 = MACRO_REGIONS[trunk.from];
          const r1 = MACRO_REGIONS[trunk.to];
          const dx = r1.x - r0.x;
          const dy = r1.y - r0.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.001) continue;
          const lift = Math.min(0.115, dist * 0.25 + 0.022);
          const wcx = (r0.x + r1.x) * 0.5 - (dy / dist) * lift;
          const wcy = (r0.y + r1.y) * 0.5 + (dx / dist) * lift;
          const [x0, y0] = worldToScreen(r0.x, r0.y, w, h, cam);
          const [cx, cy] = worldToScreen(wcx, wcy, w, h, cam);
          const [x1, y1] = worldToScreen(r1.x, r1.y, w, h, cam);
          for (let s = 1; s <= 15; s++) {
            const t = s / 16;
            const px = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
            const py = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1;
            const d = Math.hypot(px - sx, py - sy);
            if (d < bestTrDist) {
              bestTrDist = d;
              bestTr = trunk;
            }
          }
        }
        if (bestTr) return { type: 'region_trade' as const, trunk: bestTr };
      }

      if (aggregatedMigrations && aggregatedMigrations.trunks.length > 0) {
        let bestMig: AggregatedMigrationTrunk | null = null;
        let bestMigDist = 14;
        for (const trunk of aggregatedMigrations.trunks) {
          const r0 = MACRO_REGIONS[trunk.from];
          const r1 = MACRO_REGIONS[trunk.to];
          const dx = r1.x - r0.x;
          const dy = r1.y - r0.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 0.001) continue;
          const lift = Math.min(0.11, dist * 0.24 + 0.02);
          const wcx = (r0.x + r1.x) * 0.5 - (dy / dist) * lift;
          const wcy = (r0.y + r1.y) * 0.5 + (dx / dist) * lift;
          const [x0, y0] = worldToScreen(r0.x, r0.y, w, h, cam);
          const [cx, cy] = worldToScreen(wcx, wcy, w, h, cam);
          const [x1, y1] = worldToScreen(r1.x, r1.y, w, h, cam);
          for (let s = 1; s <= 15; s++) {
            const t = s / 16;
            const px = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
            const py = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1;
            const d = Math.hypot(px - sx, py - sy);
            if (d < bestMigDist) {
              bestMigDist = d;
              bestMig = trunk;
            }
          }
        }
        if (bestMig) return { type: 'region_arc' as const, trunk: bestMig };
      }
    }

    // 1. Visible industrial hubs (strictly gated by founded_year, active industry, and zoom density)
    const activeChainId = lens.startsWith('chain:') ? lens.slice(6) : null;
    const activeFlowHubIds =
      mapDisplayMode === 'flows' ? new Set<string>(visibleArcs.flatMap((a) => [a.from, a.to])) : null;
    let bestHub: IndustrialHub | null = null;
    let bestHubDist = 15;
    for (const hub of atlas.hubs) {
      const hs = getHubStateAtYear(hub, currentYear, eraIndex);
      const isPinned = hub.id === selectedHubId || hub.id === compareHubId;
      if (!hs.visible && !isPinned) continue;
      if (activeFlowHubIds && !activeFlowHubIds.has(hub.id) && !isPinned) continue;
      if (activeChainId && !hs.chains.includes(activeChainId as never) && !isPinned) continue;
      if (lens === 'rust' && hs.state !== 'rust' && hs.state !== 'reborn' && !isPinned) continue;
      if (lens === 'overview' && !activeFlowHubIds && cam.zoom < 1200 && !hs.isFounding && hs.power < 48 && !isPinned) continue;
      const [hx, hy] = worldToScreen(hub.x, hub.y, w, h, cam);
      const d = Math.hypot(hx - sx, hy - sy);
      if (d < bestHubDist) {
        bestHubDist = d;
        bestHub = hub;
      }
    }
    if (bestHub) return { type: 'hub' as const, hub: bestHub };

    // 2. Visible migration arcs
    if (mapDisplayMode !== 'layout') {
      let bestArc: MigrationArc | null = null;
      let bestArcDist = 11;
      for (const arc of visibleArcs) {
        const geom = getArcGeometry(arc);
        if (!geom) continue;
        const [x0, y0] = worldToScreen(geom.x0, geom.y0, w, h, cam);
        const [cx, cy] = worldToScreen(geom.cx, geom.cy, w, h, cam);
        const [x1, y1] = worldToScreen(geom.x1, geom.y1, w, h, cam);
        for (let s = 1; s <= 15; s++) {
          const t = s / 16;
          const px = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
          const py = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1;
          const d = Math.hypot(px - sx, py - sy);
          if (d < bestArcDist) {
            bestArcDist = d;
            bestArc = arc;
          }
        }
      }
      if (bestArc) return { type: 'arc' as const, arc: bestArc };
    }

    // 2b. Visible UN Comtrade annual bilateral trade corridors (Trade lens or Industry Overlay)
    const tradeModeActive = lens === 'trade' || (lens.startsWith('chain:') && overlayTrade);
    if (mapDisplayMode !== 'layout' && tradeModeActive && annualTradeFlows.length > 0 && atlas.comtrade) {
      const anchors = atlas.comtrade.anchors;
      let bestTr: AnnualTradeFlow | null = null;
      let bestTrDist = 12;
      for (const tr of annualTradeFlows) {
        const a0 = anchors[tr.from];
        const a1 = anchors[tr.to];
        if (!a0 || !a1) continue;
        const dx = a1.x - a0.x;
        const dy = a1.y - a0.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.001) continue;
        const lift = Math.min(0.11, dist * 0.24) * (tr.role === 'import' ? -1 : 1);
        const wcx = (a0.x + a1.x) * 0.5 - (dy / dist) * lift;
        const wcy = (a0.y + a1.y) * 0.5 + (dx / dist) * lift;
        const [x0, y0] = worldToScreen(a0.x, a0.y, w, h, cam);
        const [cx, cy] = worldToScreen(wcx, wcy, w, h, cam);
        const [x1, y1] = worldToScreen(a1.x, a1.y, w, h, cam);
        for (let s = 1; s <= 15; s++) {
          const t = s / 16;
          const px = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
          const py = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1;
          const d = Math.hypot(px - sx, py - sy);
          if (d < bestTrDist) {
            bestTrDist = d;
            bestTr = tr;
          }
        }
      }
      if (bestTr) return { type: 'annual_trade' as const, trade: bestTr };
    }

    // 2c. Visible Shock Simulator disrupted & rerouted corridors
    if (lens === 'shock' && shockResult && atlas.comtrade) {
      const anchors = atlas.comtrade.anchors;
      const hitAnchorArc = (fromIso: string, toIso: string, liftSign: number): number => {
        const a0 = anchors[fromIso];
        const a1 = anchors[toIso];
        if (!a0 || !a1) return 999;
        const dist = Math.hypot(a1.x - a0.x, a1.y - a0.y);
        const lift = Math.min(0.105, dist * 0.24 + 0.022) * liftSign;
        const [x0, y0] = worldToScreen(a0.x, a0.y, w, h, cam);
        const [cx, cy] = worldToScreen((a0.x + a1.x) * 0.5, (a0.y + a1.y) * 0.5 + lift, w, h, cam);
        const [x1, y1] = worldToScreen(a1.x, a1.y, w, h, cam);
        let minD = 999;
        for (let s = 1; s <= 15; s++) {
          const t = s / 16;
          const px = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
          const py = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1;
          const d = Math.hypot(px - sx, py - sy);
          if (d < minD) minD = d;
        }
        return minD;
      };

      let bestRer: ShockReroutedFlow | null = null;
      let bestRerD = 12;
      for (const rf of shockResult.rerouted_flows.slice(0, 22)) {
        const d = hitAnchorArc(rf.from, rf.to, 1);
        if (d < bestRerD) {
          bestRerD = d;
          bestRer = rf;
        }
      }
      if (bestRer) return { type: 'shock_rerouted' as const, flow: bestRer };

      let bestDis: ShockDisruptedFlow | null = null;
      let bestDisD = 12;
      for (const df of shockResult.disrupted_flows.slice(0, 18)) {
        const d = hitAnchorArc(df.from, df.to, -1);
        if (d < bestDisD) {
          bestDisD = d;
          bestDis = df;
        }
      }
      if (bestDis) return { type: 'shock_disrupted' as const, flow: bestDis };
    }

    // 3. Energy lens: single power plants (when unclustered on zoom / selected cluster) then cluster nodes
    if (mapDisplayMode !== 'flows' && lens === 'energy') {
      const renderedSingles = renderedSinglePlantsRef.current;
      if (renderedSingles.length > 0) {
        let bestSingle: { plant: PowerPlantDetail; iso3: string } | null = null;
        let bestSingleDist = isTouch ? 16 : 9;
        for (let i = renderedSingles.length - 1; i >= 0; i--) {
          const sp = renderedSingles[i];
          const d = Math.hypot(sp.sx - sx, sp.sy - sy);
          if (d < Math.max(bestSingleDist, sp.r + 3)) {
            bestSingleDist = d;
            bestSingle = { plant: sp.plant, iso3: sp.iso3 };
          }
        }
        if (bestSingle) {
          return { type: 'single_plant' as const, plant: bestSingle.plant, iso3: bestSingle.iso3 };
        }
      }

      const timelineYears = vectorMap.meta.power_timeline_years ?? DEFAULT_POWER_TIMELINE_YEARS;
      let bestNode: PowerNode | null = null;
      let bestDist = 10;
      for (const nd of vectorMap.power_nodes) {
        const view = getNodeFuelView(nd, powerFuelFilter, currentYear, timelineYears);
        if (!view.visible) continue;
        const [nx, ny] = worldToScreen(nd.x, nd.y, w, h, cam);
        const d = Math.hypot(nx - sx, ny - sy);
        if (d < bestDist) {
          bestDist = d;
          bestNode = nd;
        }
      }
      if (bestNode) return { type: 'power' as const, node: bestNode };
    }

    // 4. Maritime chokepoints
    if (lens === 'maritime') {
      for (const cp of atlas.chokepoints) {
        const [cx, cy] = worldToScreen(cp.x, cp.y, w, h, cam);
        if (Math.hypot(cx - sx, cy - sy) < 12) {
          return { type: 'chokepoint' as const, cp };
        }
      }
    }

    // 5. Historical Polity hit-test (when Historical Basemap mode is active)
    const [wx, wy] = screenToWorld(sx, sy, w, h, cam);
    if (historicalBasemap) {
      // Iterate in reverse (smallest polities first so enclaves/sub-states win over huge empires)
      for (let i = historicalBasemap.polities.length - 1; i >= 0; i--) {
        const pol = historicalBasemap.polities[i];
        const [minx, miny, maxx, maxy] = pol.bbox;
        if (wx < minx || wx > maxx || wy < miny || wy > maxy) continue;
        for (const ring of pol.rings) {
          if (pointInRing(wx, wy, ring)) {
            return { type: 'historical_polity' as const, polity: pol, year: historicalBasemap.year };
          }
        }
      }
    }

    // 5b. Vector sovereign territory hit-test (bbox fast reject + ray cast)
    for (let i = 0; i < vectorMap.countries.length; i++) {
      const vc = vectorMap.countries[i];
      const [minx, miny, maxx, maxy] = vc.bbox;
      if (wx < minx || wx > maxx || wy < miny || wy > maxy) continue;
      for (const ring of vc.rings) {
        if (pointInRing(wx, wy, ring)) {
          return { type: 'country' as const, country: vc };
        }
      }
    }

    return null;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    targetCamRef.current = null;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      cx: camRef.current.cx,
      cy: camRef.current.cy,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.active) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      camRef.current.cx = Math.max(0.05, Math.min(0.95, drag.cx - dx / camRef.current.zoom));
      camRef.current.cy = Math.max(0.02, Math.min(0.49, drag.cy - dy / camRef.current.zoom));
      setHoverInfo(null);
      return;
    }

    const hit = pickAtPoint(e.clientX, e.clientY);
    hoveredHubRef.current = hit?.type === 'hub' ? hit.hub.id : null;
    hoveredArcRef.current = hit?.type === 'arc' ? hit.arc.id : null;
    hoveredTradeRef.current = hit?.type === 'annual_trade' ? hit.trade.id : null;
    hoveredPowerIdRef.current = hit?.type === 'power' ? hit.node.id : null;
    hoveredIsoRef.current = hit?.type === 'country' ? hit.country.iso3 : null;
    hoveredPolityRef.current = hit?.type === 'historical_polity' ? hit.polity.name : null;
    hoveredRegionIdRef.current = hit?.type === 'region_node' ? hit.stats.region.id : null;
    hoveredRegionTrunkIdRef.current =
      hit?.type === 'region_trade' || hit?.type === 'region_arc' ? hit.trunk.id : null;

    const tradeModeActive = lens === 'trade' || (lens.startsWith('chain:') && overlayTrade);
    const canvas = canvasRef.current;
    if (canvas) {
      const isClickable =
        hit?.type === 'political_country' ||
        hit?.type === 'political_edge' ||
        hit?.type === 'region_node' ||
        hit?.type === 'region_trade' ||
        hit?.type === 'region_arc' ||
        hit?.type === 'hub' ||
        hit?.type === 'arc' ||
        hit?.type === 'annual_trade' ||
        hit?.type === 'power' ||
        ((lens === 'energy' || tradeModeActive || appMode === 'political') && hit?.type === 'country');
      canvas.style.cursor = isClickable ? 'pointer' : 'grab';
    }

    if (!hit) {
      setHoverInfo(null);
      return;
    }

    if (hit.type === 'political_country') {
      const c = hit.country;
      const nm = politicalSnapshot?.structure.node_metrics.find((m) => m.iso3 === c.iso3);
      const comm = politicalSnapshot?.structure.communities.find((cm) => cm.community_id === nm?.community_id);
      const lines: string[] = [];
      if (comm) {
        lines.push(`${pickText(lang, '所属阵营', 'Cluster')}: ${pickText(lang, comm.label_zh, comm.label_en)}`);
      }
      if (nm) {
        lines.push(
          `${pickText(lang, '加权度', 'Weighted Deg')}: ${nm.weighted_degree.toFixed(1)} · ${pickText(lang, '桥梁指数', 'Bridge')}: ${nm.bridge_index.toFixed(3)}`
        );
        lines.push(
          `${pickText(lang, '覆盖伙伴', 'Partners')}: ${nm.degree} · ${pickText(lang, '多向度', 'Multi-Dir')}: ${nm.multi_directional_index.toFixed(3)}`
        );
      }
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: `${pickText(lang, c.name_zh, c.name_en)} (${c.iso3})`,
        lines,
        footer: pickText(lang, '点击节点查看国家政治画像与伙伴清单', 'Click node for political profile & partners'),
      });
    } else if (hit.type === 'political_edge') {
      const ed = hit.edge;
      const ca = politicalCountryMap.get(ed.a);
      const cb = politicalCountryMap.get(ed.b);
      const na = ca ? pickText(lang, ca.name_zh.split('/')[0], ca.name_en) : ed.a;
      const nb = cb ? pickText(lang, cb.name_zh.split('/')[0], cb.name_en) : ed.b;
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: `${na} ↔ ${nb} · ${pickText(lang, ed.relation_label_zh, ed.relation_label_en)}`,
        lines: [
          `${pickText(lang, '关系倾向', 'Valence')}: ${ed.relation_valence > 0 ? `+${ed.relation_valence}` : ed.relation_valence} · ${pickText(lang, '互动强度', 'Intensity')}: ${ed.interaction_intensity}`,
          `${pickText(lang, '合作强度', 'Cooperation')}: ${ed.cooperation_strength} · ${pickText(lang, '冲突压力', 'Conflict')}: ${ed.conflict_pressure}`,
          `${pickText(lang, '结构深度', 'Depth')}: ${ed.structural_depth} · ${pickText(lang, '支撑度', 'Support')}: ${ed.confidence} / 100`,
        ],
        footer: pickText(lang, '点击连线查看 1950–2025 演变曲线与事件证据', 'Click arc for 1950–2025 trajectory & evidence'),
      });
    } else if (hit.type === 'region_node') {
      const st = hit.stats;
      const reg = st.region;
      const lines: string[] = [];
      if (hit.isTrade) {
        lines.push(
          `${pickText(lang, '跨洲输出', 'Inter-Regional Out')}: $${st.outboundUsdB.toFixed(1)}B (${st.outboundCount} ${pickText(lang, '条走廊', 'corridors')})`
        );
        lines.push(
          `${pickText(lang, '跨洲流入', 'Inter-Regional In')}: $${st.inboundUsdB.toFixed(1)}B (${st.inboundCount} ${pickText(lang, '条走廊', 'corridors')})`
        );
        lines.push(
          `${pickText(lang, '区域内循环', 'Intra-Regional')}: $${st.internalUsdB.toFixed(1)}B (${st.internalCount} ${pickText(lang, '条走廊', 'corridors')})`
        );
      } else {
        lines.push(
          `${pickText(lang, '向外迁出', 'Outbound Shifts')}: ${st.outboundCount} · ${pickText(lang, '外部迁入', 'Inbound Shifts')}: ${st.inboundCount}`
        );
        lines.push(
          `${pickText(lang, '区域内部转移', 'Intra-Regional Shifts')}: ${st.internalCount} ${pickText(lang, '条', 'arcs')}`
        );
      }
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: pickText(lang, reg.name_zh, reg.name_en),
        lines,
        footer: pickText(lang, '点击放大该大洲，自动展开国家/工业区明细', 'Click to zoom in & auto-expand detailed flows'),
      });
    } else if (hit.type === 'region_trade') {
      const tr = hit.trunk;
      const r0 = MACRO_REGIONS[tr.from];
      const r1 = MACRO_REGIONS[tr.to];
      const lines = [
        `${annualTradeYear ?? 2023} ${pickText(lang, '大洲聚合贸易额', 'Aggregated Volume')}: $${tr.usd_b}B (${tr.corridorCount} ${pickText(lang, '条国家走廊', 'country corridors')})`,
      ];
      for (const fl of tr.topFlows.slice(0, 3)) {
        const fc = atlas.countries[fl.from];
        const tc = atlas.countries[fl.to];
        lines.push(
          `· ${fc ? pickText(lang, fc.name_zh, fc.name_en) : fl.from} → ${tc ? pickText(lang, tc.name_zh, tc.name_en) : fl.to}: $${fl.usd_b}B`
        );
      }
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: `${pickText(lang, r0.short_zh, r0.short_en)} → ${pickText(lang, r1.short_zh, r1.short_en)}`,
        lines,
        footer: pickText(lang, '点击放大目标大洲，自动展开双边国家明细', 'Click to zoom into destination & expand bilateral flows'),
      });
    } else if (hit.type === 'region_arc') {
      const tr = hit.trunk;
      const r0 = MACRO_REGIONS[tr.from];
      const r1 = MACRO_REGIONS[tr.to];
      const ch = chainMap.get(tr.dominantChain);
      const lines = [
        `${pickText(lang, '合并迁徙波次', 'Aggregated Waves')}: ${tr.count} ${pickText(lang, '条', 'arcs')} · ${pickText(lang, '主导产业', 'Dominant')}: ${ch ? pickText(lang, ch.short_zh, ch.short_en) : tr.dominantChain}`,
      ];
      for (const a of tr.arcs.slice(0, 3)) {
        lines.push(`· ${pickText(lang, a.title_zh, a.title_en)} (${a.year_span})`);
      }
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: `${pickText(lang, r0.short_zh, r0.short_en)} → ${pickText(lang, r1.short_zh, r1.short_en)}`,
        lines,
        footer: pickText(lang, '点击放大承接大洲，自动展开工业区明细', 'Click to zoom in & expand hub-level migrations'),
      });
    } else if (hit.type === 'historical_polity') {
      const pol = hit.polity;
      const title =
        lang === 'zh' && pol.name_zh !== pol.name
          ? `${pol.name_zh} (${pol.name})`
          : pol.name;
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title,
        lines: [
          pickText(lang, `${hit.year} 年历史疆域版图`, `${hit.year} Historical Territory`),
          pickText(lang, '来源：aourednik/historical-basemaps 开源历史地理库', 'Source: aourednik/historical-basemaps'),
        ],
      });
    } else if (hit.type === 'shock_disrupted') {
      const df = hit.flow;
      const fc = atlas.countries[df.from];
      const tc = atlas.countries[df.to];
      const hs = atlas.comtrade?.hs_labels[df.chain];
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: `${pickText(lang, '受冲击走廊', 'Disrupted')}: ${fc ? pickText(lang, fc.name_zh, fc.name_en) : df.from} → ${tc ? pickText(lang, tc.name_zh, tc.name_en) : df.to}`,
        lines: [
          `${hs ? hs.code : df.chain} · ${pickText(lang, '2023基数', '2023 Base')}: $${df.baseline_b}B`,
          `${pickText(lang, '预计收缩', 'Displaced')}: -$${df.displaced_b}B (${pickText(lang, '缺口', 'Gap')} $${df.unmet_b}B)`,
        ],
      });
    } else if (hit.type === 'shock_rerouted') {
      const rf = hit.flow;
      const fc = atlas.countries[rf.from];
      const tc = atlas.countries[rf.to];
      const hs = atlas.comtrade?.hs_labels[rf.chain];
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: `${pickText(lang, '潜在替代承接', 'Rerouted Gain')}: ${fc ? pickText(lang, fc.name_zh, fc.name_en) : rf.from} → ${tc ? pickText(lang, tc.name_zh, tc.name_en) : rf.to}`,
        lines: [
          `${hs ? hs.code : rf.chain} · ${pickText(lang, '预计新增承接', 'Diverted Gain')}: +$${rf.gain_b}B`,
          `${pickText(lang, '原2023基数', '2023 Base')}: $${rf.baseline_b}B`,
        ],
      });
    } else if (hit.type === 'annual_trade') {
      const tr = hit.trade;
      const fromC = atlas.countries[tr.from];
      const toC = atlas.countries[tr.to];
      const ch = chainMap.get(tr.chain);
      const fName = fromC ? pickText(lang, fromC.name_zh, fromC.name_en) : tr.from;
      const tName = toC ? pickText(lang, toC.name_zh, toC.name_en) : tr.to;
      const deltaStr =
        tr.pct_change != null ? ` (${tr.pct_change >= 0 ? '+' : ''}${tr.pct_change}% / 5y)` : '';
      const roleTag =
        tr.role === 'export'
          ? pickText(lang, '出口', 'Export')
          : tr.role === 'import'
            ? pickText(lang, '进口', 'Import')
            : pickText(lang, '双边出口', 'Bilateral');
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: `${fName} → ${tName}`,
        lines: [
          `${ch ? pickText(lang, ch.short_zh, ch.short_en) : tr.chain} · HS ${tr.hs_codes.join('+')} · ${roleTag}`,
          `${annualTradeYear ?? 2023}: $${tr.usd_b}B${deltaStr}`,
        ],
      });
    } else if (hit.type === 'hub') {
      const h = hit.hub;
      const hs = getHubStateAtYear(h, currentYear, eraIndex);
      const st = LIFECYCLE_LABELS[hs.state];
      const foundedLine =
        h.founded_year != null
          ? `${pickText(lang, `始于 ${h.founded_year}年`, `Est. ${h.founded_year}`)}${
              h.founded_event_zh ? ` · ${pickText(lang, h.founded_event_zh, h.founded_event_en ?? '')}` : ''
            }`
          : null;
      const lines = [pickText(lang, h.tagline_zh, h.tagline_en)];
      if (foundedLine) lines.push(foundedLine);
      lines.push(
        hs.isFounding
          ? pickText(lang, `${currentYear} 状态：筹建/破土期`, `${currentYear} Status: Founding / Construction`)
          : `${pickText(lang, st.zh, st.en)} · ${currentYear} ${pickText(lang, '工业指数', 'Power')} ${hs.power}/100`
      );
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: pickText(lang, h.name_zh, h.name_en),
        lines,
      });
    } else if (hit.type === 'arc') {
      const a = hit.arc;
      const ch = chainMap.get(a.chain);
      const fm = FLOW_TYPE_META[a.flow_type ?? 'cost_offshoring'];
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: pickText(lang, a.title_zh, a.title_en),
        lines: [
          `${ch ? pickText(lang, ch.name_zh, ch.name_en) : a.chain} · ${a.year_span}`,
          `${pickText(lang, '流动模式', 'Flow Mode')}: ${pickText(lang, fm.zh, fm.en)}`,
          pickText(lang, '点击查看迁徙四维驱动拆解', 'Click for 4-factor driver analysis'),
        ],
      });
    } else if (hit.type === 'single_plant') {
      const pl = hit.plant;
      const fm = FUEL_LABELS[pl.fuel] ?? FUEL_LABELS.other;
      const countryProf = hit.iso3 ? atlas.countries[hit.iso3] : null;
      const countryTag = countryProf ? pickText(lang, countryProf.name_zh, countryProf.name_en) : hit.iso3 || '';
      const originLabel = pl.origin === 'both' ? 'GEM + WRI' : pl.origin === 'gem' ? 'GEM' : 'WRI v1.3';
      const lines: string[] = [
        `${pickText(lang, fm.zh, fm.en)} · ${formatCapacityMw(pl.mw)}${pl.unit_count && pl.unit_count > 1 ? ` (${pl.unit_count} ${pickText(lang, '台机组', 'units')})` : ''} · ${originLabel}`,
      ];
      if (pl.tech || pl.status) {
        lines.push([pl.status, pl.tech].filter(Boolean).join(' · '));
      }
      if (pl.owner) {
        lines.push(`${pickText(lang, '运营方', 'Owner')}: ${pl.owner.slice(0, 64)}`);
      }
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: `${pl.name}${countryTag ? ` · ${countryTag}` : ''}`,
        lines,
        footer: pickText(lang, '点击打开单一电厂完整档案（机组/发电/权属）', 'Click to open full single-plant dossier'),
      });
    } else if (hit.type === 'power') {
      const nd = hit.node;
      const timelineYears = vectorMap.meta.power_timeline_years ?? DEFAULT_POWER_TIMELINE_YEARS;
      const view = getNodeFuelView(nd, powerFuelFilter, currentYear, timelineYears);
      const filterMeta = POWER_FILTER_META[powerFuelFilter] ?? POWER_FILTER_META.all;
      const countryProf = nd.iso3 ? atlas.countries[nd.iso3] : null;
      const countryTag = countryProf
        ? pickText(lang, countryProf.name_zh, countryProf.name_en)
        : nd.iso3 || '';
      const matchedPreview =
        powerFuelFilter === 'all'
          ? nd.plants.slice(0, 5)
          : nd.plants.filter((p) => plantMatchesFuelFilter(p.fuel, powerFuelFilter)).slice(0, 5);
      const previewPlants = matchedPreview.length > 0 ? matchedPreview : nd.plants.slice(0, 5);
      const extraCount = Math.max(0, nd.count - previewPlants.length);
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: `${pickText(lang, 'GEM + WRI 电厂集群', 'GEM + WRI Power Cluster')} (${nd.count} ${pickText(lang, '座', 'plants')})${countryTag ? ` · ${countryTag}` : ''}`,
        lines: [
          powerFuelFilter !== 'all'
            ? `${pickText(lang, filterMeta.zh, filterMeta.en)}: ${formatCapacityMw(view.totalMw)} (${currentYear} ${view.isBuilding ? pickText(lang, '建设中', 'Building') : `${pickText(lang, '在运', 'Active')} ${formatCapacityMw(view.activeMw)}`})`
            : view.isBuilding
              ? `${currentYear} ${pickText(lang, '状态：首批电厂建设中', 'Status: Under Construction')} · ${pickText(lang, '规划总装机', 'Total')} ${formatCapacityMw(nd.mw)}`
              : `${currentYear} ${pickText(lang, '在运', 'Active')}: ${formatCapacityMw(view.activeMw)} / ${formatCapacityMw(nd.mw)} · ${pickText(lang, '低碳', 'Clean')} ${nd.clean_pct}% · ${pickText(lang, '煤电', 'Coal')} ${nd.coal_pct}%`,
        ],
        plants: previewPlants,
        footer:
          extraCount > 0
            ? pickText(
                lang,
                `另含 ${extraCount} 座电厂 · 点击节点查看全部，放大地图自动拆分为单厂点位`,
                `+${extraCount} more plants · Click node or zoom in for individual plants`
              )
            : pickText(lang, '点击节点在右侧查看单厂明细，或放大地图直接点选单厂', 'Click node for dossier, or zoom in for single plants'),
      });
    } else if (hit.type === 'chokepoint') {
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        title: pickText(lang, hit.cp.name_zh, hit.cp.name_en),
        lines: [pickText(lang, hit.cp.share_zh, hit.cp.share_en)],
      });
    } else if (hit.type === 'country') {
      const vc = hit.country;
      const prof = atlas.countries[vc.iso3];
      const title = prof ? `${pickText(lang, prof.name_zh, prof.name_en)} (${vc.iso3})` : `${vc.name} (${vc.iso3})`;
      const lines: string[] = [];
      let footer: string | undefined;
      if (lens === 'energy') {
        const timelineYears = vectorMap.meta.power_timeline_years ?? DEFAULT_POWER_TIMELINE_YEARS;
        const cNodes = vectorMap.power_nodes.filter((n) => n.iso3 === vc.iso3);
        if (powerFuelFilter === 'all') {
          const cPlants = cNodes.reduce((s, n) => s + n.count, 0);
          const cMw = cNodes.reduce((s, n) => s + n.mw, 0);
          lines.push(
            `${pickText(lang, 'WRI 电力节点', 'WRI Grid Nodes')}: ${cNodes.length} ${pickText(lang, '个节点', 'nodes')} · ${cPlants.toLocaleString()} ${pickText(lang, '座电厂', 'plants')} (${formatCapacityMw(cMw)})`
          );
        } else {
          const fMeta = POWER_FILTER_META[powerFuelFilter] ?? POWER_FILTER_META.all;
          let matchedNodes = 0;
          let matchedMw = 0;
          for (const n of cNodes) {
            const v = getNodeFuelView(n, powerFuelFilter, 2025, timelineYears);
            if (v.totalMw > 0) {
              matchedNodes += 1;
              matchedMw += v.totalMw;
            }
          }
          lines.push(
            `${pickText(lang, fMeta.zh, fMeta.en)}: ${matchedNodes} ${pickText(lang, '个节点', 'nodes')} · ${formatCapacityMw(matchedMw)}`
          );
        }
        footer = pickText(lang, '点击国家在右侧查看全国电力节点总览', 'Click country to inspect all national power nodes');
      }
      if (prof) {
        const snap = prof.eras[eraIndex];
        const popVal = snap?.pop_m ?? prof.latest.pop_m ?? vc.pop_m;
        if (popVal != null) {
          lines.push(
            `${pickText(lang, `${snap?.year ?? 2023} 人口`, `${snap?.year ?? 2023} Population`)}: ${formatPopulation(popVal, lang)}` +
              (eraIndex < 4 && prof.latest.pop_m != null
                ? ` (${pickText(lang, '最新', 'Latest')} ${formatPopulation(prof.latest.pop_m, lang)})`
                : '')
          );
        }
        if (snap?.gdp_pc) {
          lines.push(
            `${pickText(lang, `${snap.year} 人均GDP`, `${snap.year} GDP/cap`)}: $${Math.round(snap.gdp_pc).toLocaleString()}`
          );
        }
        if (prof.latest.manf_usd_b != null) {
          lines.push(
            `${pickText(lang, '最新制造业增加值', 'Latest Mfg')}: $${prof.latest.manf_usd_b.toLocaleString()}B (${prof.latest.manf_pct ?? '—'}% GDP)`
          );
        }
        if (prof.latest.unido_mht_va_pct != null) {
          lines.push(
            `${pickText(lang, 'UNIDO 中高技术制造', 'UNIDO MHT MVA')}: ${prof.latest.unido_mht_va_pct}%` +
              (prof.latest.unido_mht_exp_pct != null
                ? ` · ${pickText(lang, '出口', 'Exp')} ${prof.latest.unido_mht_exp_pct}%`
                : '')
          );
        }
        if (prof.latest.rd_pct != null) {
          lines.push(
            `${pickText(lang, '研发投入 R&D', 'R&D Expenditure')}: ${prof.latest.rd_pct}% GDP`
          );
        }
        if (prof.latest.elec_twh != null) {
          lines.push(
            `${pickText(lang, '发电量', 'Electricity')}: ${Math.round(prof.latest.elec_twh).toLocaleString()} TWh (${prof.latest.low_carbon_pct ?? '—'}% ${pickText(lang, '低碳', 'clean')})`
          );
        }
      } else {
        if (vc.pop_m != null) {
          lines.push(`${pickText(lang, '国家人口 (OWID)', 'Population (OWID)')}: ${formatPopulation(vc.pop_m, lang)}`);
        }
        lines.push(`${pickText(lang, '工业综合指数', 'Industrial Index')}: ${vc.era_power[eraIndex]}/100`);
      }
      if (tradeModeActive && !footer) {
        footer = pickText(
          lang,
          '点击国家查看该国进出口放射网（Mode B）',
          'Click country for national Export/Import fan (Mode B)'
        );
      }
      setHoverInfo({ screenX: e.clientX, screenY: e.clientY, title, lines, footer });
    }
  };

  const handleTapAt = (clientX: number, clientY: number, isTouch = false) => {
    const hit = pickAtPoint(clientX, clientY, isTouch);
    const tradeModeActive = lens === 'trade' || (lens.startsWith('chain:') && overlayTrade);
    if (hit?.type === 'political_country') {
      onSelectPoliticalEdge(null);
      onSelectPoliticalCountry(hit.country.iso3);
    } else if (hit?.type === 'political_edge') {
      onSelectPoliticalCountry(null);
      onSelectPoliticalEdge(hit.edge.id);
    } else if (appMode === 'political' && hit?.type === 'country') {
      if (politicalCountryMap.has(hit.country.iso3)) {
        onSelectPoliticalEdge(null);
        onSelectPoliticalCountry(hit.country.iso3);
      }
    } else if (hit?.type === 'region_node') {
      const reg = hit.stats.region;
      onFlyToRegion(reg.x, reg.y, reg.focusZoom);
    } else if (hit?.type === 'region_trade' || hit?.type === 'region_arc') {
      const dest = MACRO_REGIONS[hit.trunk.to];
      onFlyToRegion(dest.x, dest.y, dest.focusZoom);
    } else if (hit?.type === 'annual_trade') {
      const legacyId = `ct_${hit.trade.chain}_${hit.trade.from}_${hit.trade.to}`;
      const matchLegacy = atlas.comtrade?.corridors.find((c) => c.id === legacyId);
      onSelectHub(null);
      onSelectArc(null);
      onSelectPowerNode(null);
      onSelectPowerCountry(null);
      if (matchLegacy) {
        onSelectTrade(matchLegacy.id);
      } else {
        onSelectTradeFocusCountry(hit.trade.from);
      }
    } else if (hit?.type === 'hub') {
      onSelectArc(null);
      onSelectTrade(null);
      onSelectPowerNode(null);
      onSelectPowerCountry(null);
      onSelectHub(hit.hub.id);
    } else if (hit?.type === 'arc') {
      onSelectHub(null);
      onSelectTrade(null);
      onSelectPowerNode(null);
      onSelectPowerCountry(null);
      onSelectArc(hit.arc.id);
    } else if (hit?.type === 'single_plant') {
      onSelectHub(null);
      onSelectArc(null);
      onSelectTrade(null);
      onSelectPowerPlant?.(hit.plant, hit.iso3);
    } else if (hit?.type === 'power') {
      onSelectHub(null);
      onSelectArc(null);
      onSelectTrade(null);
      onSelectPowerNode(hit.node.id);
    } else if (lens === 'energy' && hit?.type === 'country') {
      onSelectHub(null);
      onSelectArc(null);
      onSelectTrade(null);
      onSelectPowerNode(null);
      onSelectPowerCountry(hit.country.iso3);
    } else if (tradeModeActive && hit?.type === 'country') {
      onSelectHub(null);
      onSelectArc(null);
      onSelectTrade(null);
      onSelectPowerNode(null);
      onSelectTradeFocusCountry(
        tradeFocusCountry === hit.country.iso3 ? null : hit.country.iso3
      );
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved) return;
    handleTapAt(e.clientX, e.clientY, false);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    targetCamRef.current = null;
    setHoverInfo(null);
    const cam = camRef.current;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (e.touches.length === 1) {
      const t = e.touches[0];
      touchRef.current = {
        mode: 'pan',
        startX: t.clientX,
        startY: t.clientY,
        cx: cam.cx,
        cy: cam.cy,
        startDist: 0,
        startZoom: cam.zoom,
        midWorldX: cam.cx,
        midWorldY: cam.cy,
        moved: false,
        wasPinch: false,
      };
    } else if (e.touches.length >= 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const midX = (t0.clientX + t1.clientX) * 0.5;
      const midY = (t0.clientY + t1.clientY) * 0.5;
      const dist = Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
      const [mwx, mwy] = screenToWorld(midX, midY, w, h, cam);
      touchRef.current = {
        mode: 'pinch',
        startX: midX,
        startY: midY,
        cx: cam.cx,
        cy: cam.cy,
        startDist: dist,
        startZoom: cam.zoom,
        midWorldX: mwx,
        midWorldY: mwy,
        moved: true,
        wasPinch: true,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const tr = touchRef.current;
    const cam = camRef.current;
    const w = window.innerWidth;
    const h = window.innerHeight;

    if (e.touches.length >= 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const midX = (t0.clientX + t1.clientX) * 0.5;
      const midY = (t0.clientY + t1.clientY) * 0.5;
      const dist = Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
      if (tr.mode !== 'pinch') {
        const [mwx, mwy] = screenToWorld(midX, midY, w, h, cam);
        tr.mode = 'pinch';
        tr.startDist = dist;
        tr.startZoom = cam.zoom;
        tr.midWorldX = mwx;
        tr.midWorldY = mwy;
        tr.moved = true;
        tr.wasPinch = true;
        return;
      }
      const nextZoom = Math.max(420, Math.min(9500, tr.startZoom * (dist / tr.startDist)));
      cam.zoom = nextZoom;
      cam.cx = Math.max(0.05, Math.min(0.95, tr.midWorldX - (midX - w * 0.5) / nextZoom));
      cam.cy = Math.max(0.02, Math.min(0.49, tr.midWorldY - (midY - h * 0.5) / nextZoom));
      tr.moved = true;
      return;
    }

    if (e.touches.length === 1 && tr.mode === 'pan') {
      const t = e.touches[0];
      const dx = t.clientX - tr.startX;
      const dy = t.clientY - tr.startY;
      if (Math.hypot(dx, dy) > 8) tr.moved = true;
      cam.cx = Math.max(0.05, Math.min(0.95, tr.cx - dx / cam.zoom));
      cam.cy = Math.max(0.02, Math.min(0.49, tr.cy - dy / cam.zoom));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const tr = touchRef.current;
    if (e.touches.length === 0) {
      if (tr.mode === 'pan' && !tr.moved && !tr.wasPinch && e.changedTouches.length === 1) {
        const t = e.changedTouches[0];
        handleTapAt(t.clientX, t.clientY, true);
      }
      tr.mode = 'none';
    } else if (e.touches.length === 1) {
      const t = e.touches[0];
      tr.mode = 'pan';
      tr.startX = t.clientX;
      tr.startY = t.clientY;
      tr.cx = camRef.current.cx;
      tr.cy = camRef.current.cy;
      tr.moved = true;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    targetCamRef.current = null;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cam = camRef.current;
    const [wxBefore, wyBefore] = screenToWorld(e.clientX, e.clientY, w, h, cam);
    const factor = e.deltaY < 0 ? 1.18 : 0.85;
    const nextZoom = Math.max(420, Math.min(9500, cam.zoom * factor));
    cam.zoom = nextZoom;
    cam.cx = Math.max(0.05, Math.min(0.95, wxBefore - (e.clientX - w * 0.5) / nextZoom));
    cam.cy = Math.max(0.02, Math.min(0.49, wyBefore - (e.clientY - h * 0.5) / nextZoom));
  };

  const zoomBy = (factor: number) => {
    targetCamRef.current = {
      cx: camRef.current.cx,
      cy: camRef.current.cy,
      zoom: Math.max(420, Math.min(9500, camRef.current.zoom * factor)),
    };
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        id="indusciv-vector-canvas"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => {
          touchRef.current.mode = 'none';
        }}
        onMouseLeave={() => {
          dragRef.current.active = false;
          hoveredIsoRef.current = null;
          hoveredPowerIdRef.current = null;
          hoveredRegionIdRef.current = null;
          hoveredRegionTrunkIdRef.current = null;
          setHoverInfo(null);
        }}
        onWheel={handleWheel}
        style={{ display: 'block', width: '100%', height: '100%', touchAction: 'none' }}
      />

      {flowAggregation === 'regional' && (
        <div
          style={{
            position: 'fixed',
            bottom: 122,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 20,
            padding: '4px 12px',
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 500,
            pointerEvents: 'none',
            background: 'rgba(12, 18, 25, 0.86)',
            border: `1px solid ${zoomAutoExpanded ? 'rgba(226, 177, 68, 0.45)' : 'rgba(59, 165, 122, 0.5)'}`,
            color: zoomAutoExpanded ? '#f5e6c4' : '#a7f3d0',
            boxShadow: '0 4px 14px rgba(0, 0, 0, 0.4)',
          }}
        >
          {zoomAutoExpanded
            ? pickText(
                lang,
                '已自动展开国家/工业区明细 · 缩小视角返回大洲聚合',
                'Auto-Expanded to Country/Hub Detail · Zoom Out for Regional View'
              )
            : pickText(
                lang,
                '大洲主干聚合视图 · 滚轮放大或点击大洲节点自动展开明细',
                'Macro-Regional Aggregation · Zoom In or Click Region to Expand'
              )}
        </div>
      )}

      <div className="zoom-stack" aria-label="Map Zoom Controls">
        <button className="zoom-btn" onClick={() => zoomBy(1.35)} title="Zoom In">
          +
        </button>
        <button className="zoom-btn" onClick={() => zoomBy(0.74)} title="Zoom Out">
          −
        </button>
        <button
          className="zoom-btn"
          onClick={() => {
            targetCamRef.current = { cx: 0.565, cy: 0.225, zoom: Math.max(780, window.innerWidth * 0.69) };
          }}
          title="Reset Global View"
          style={{ fontSize: 11, width: 34 }}
        >
          1:1
        </button>
      </div>

      {hoverInfo && (
        <div
          className="map-tooltip"
          style={{
            left: Math.min(window.innerWidth - (hoverInfo.plants ? 340 : 280), hoverInfo.screenX + 14),
            top: Math.min(window.innerHeight - (hoverInfo.plants ? 240 : 160), hoverInfo.screenY + 14),
            maxWidth: hoverInfo.plants ? 330 : 290,
          }}
        >
          <div className="tooltip-title">{hoverInfo.title}</div>
          {hoverInfo.lines.map((line, i) => (
            <div key={i} className="tooltip-sub">
              {line}
            </div>
          ))}
          {hoverInfo.plants && hoverInfo.plants.length > 0 && (
            <div
              style={{
                marginTop: 6,
                paddingTop: 6,
                borderTop: '1px solid rgba(226,232,240,0.12)',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {hoverInfo.plants.map((pl, idx) => {
                const fm = FUEL_LABELS[pl.fuel] ?? FUEL_LABELS.other;
                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      fontSize: 11,
                      lineHeight: 1.25,
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        color: '#e5e7eb',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: 185,
                      }}
                    >
                      <span
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: fm.color,
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{pl.name}</span>
                    </span>
                    <span className="tabular" style={{ color: '#9ba8b6', flexShrink: 0 }}>
                      <span style={{ color: fm.color }}>{pickText(lang, fm.zh, fm.en)}</span> · {formatCapacityMw(pl.mw)}
                      {pl.year ? ` · ${pl.year}` : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {hoverInfo.footer && (
            <div style={{ marginTop: 6, fontSize: 10.5, color: '#e2b144' }}>{hoverInfo.footer}</div>
          )}
        </div>
      )}
    </>
  );
};
