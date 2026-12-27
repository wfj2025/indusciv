import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, PanelBottomOpen, SlidersHorizontal, X } from 'lucide-react';
import {
  HISTORICAL_MAP_YEARS,
  getHistoricalMapYear,
  latlonToWorld,
  loadAtlasBundle,
  loadHistoricalBasemap,
  loadPoliticalAtlas,
  loadTradeShard,
  queryAnnualTradeFlows,
  type HistoricalBasemapData,
  type LoadedBundle,
  type TradeShardData,
} from './data/loader';
import { FLOW_TYPE_META, UI_TEXT, pickText } from './i18n/translations';
import { TopBar } from './components/TopBar';
import { LensRail } from './components/LensRail';
import { PoliticalLensRail } from './components/PoliticalLensRail';
import { VectorMapCanvas, type CameraTarget } from './components/VectorMapCanvas';
import { EraTimeline } from './components/EraTimeline';
import { RightDrawer } from './components/RightDrawer';
import { PoliticalRightDrawer } from './components/PoliticalRightDrawer';
import { ExplorerModal } from './components/ExplorerModal';
import { ProvenanceModal } from './components/ProvenanceModal';
import { PowerPlantModal } from './components/PowerPlantModal';
import { AuthModal } from './components/AuthModal';
import { CountryReportModal } from './components/CountryReportModal';
import {
  loadReportsIndex,
  type LinkedReportProject,
  type RegionalBookmark,
  type ReportsIndex,
} from './data/reports';
import {
  SHOCK_PRESETS,
  runShockSimulation,
  type ShockConfig,
  type TargetImporter,
} from './utils/shockEngine';
import {
  filterPoliticalEdges,
  getAvailableMonthsForYear,
  parseGpraGlobalJson,
  politicalYearToEraIndex,
  resolvePoliticalSnapshot,
} from './utils/gpraAdapter';
import type {
  ChainId,
  ComtradeCorridor,
  FlowType,
  IndustrialHub,
  Lang,
  LensId,
  MapDisplayMode,
  PowerFuelFilter,
  PowerPlantDetail,
} from './types/atlas';
import type {
  AppMode,
  PoliticalAtlasData,
  PoliticalColorMode,
  PoliticalLensId,
  PoliticalMetric,
  PoliticalRelationFilter,
  PoliticalSnapshot,
} from './types/political';

const REGION_PRESETS: { id: keyof typeof UI_TEXT.regions; x: number; y: number; zoom: number }[] = [
  { id: 'global', x: 0.565, y: 0.225, zoom: 965 },
  { id: 'europe', x: 0.545, y: 0.118, zoom: 3400 },
  { id: 'americas', x: 0.295, y: 0.165, zoom: 2650 },
  { id: 'eastAsia', x: 0.825, y: 0.172, zoom: 3250 },
  { id: 'southSeAsia', x: 0.765, y: 0.245, zoom: 3000 },
];

const ERA_END_YEARS = [1848, 1938, 1988, 2014, 2025];

function yearToEraIndex(year: number): number {
  if (year < 1850) return 0;
  if (year < 1945) return 1;
  if (year < 1990) return 2;
  if (year < 2015) return 3;
  return 4;
}

export const App: React.FC = () => {
  const [bundle, setBundle] = useState<LoadedBundle | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [lang, setLang] = useState<Lang>('zh');
  const [currentYear, setCurrentYear] = useState<number>(2025);
  const [lens, setLens] = useState<LensId>('overview');
  const [cumulativeTrails, setCumulativeTrails] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playSpeed, setPlaySpeed] = useState<1 | 2>(1);
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [showTimeline, setShowTimeline] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth > 820 : true
  );
  const [basemapMode, setBasemapMode] = useState<'modern' | 'historical'>('modern');
  const [historicalBasemap, setHistoricalBasemap] = useState<HistoricalBasemapData | null>(null);

  const [tradeYear, setTradeYear] = useState<2010 | 2023>(2023);
  const [tradeChainFilter, setTradeChainFilter] = useState<'all' | ChainId>('all');
  const [overlayTrade, setOverlayTrade] = useState<boolean>(false);
  const [tradeHsFilter, setTradeHsFilter] = useState<string>('all');
  const [tradeFocusCountry, setTradeFocusCountry] = useState<string | null>(null);
  const [tradeDirection, setTradeDirection] = useState<'both' | 'export' | 'import'>('both');
  const [checkedTradeIds, setCheckedTradeIds] = useState<Set<string> | null>(null);
  const [tradeShards, setTradeShards] = useState<Partial<Record<ChainId, TradeShardData>>>({});

  const [powerFuelFilter, setPowerFuelFilter] = useState<PowerFuelFilter>('all');
  const [mapDisplayMode, setMapDisplayMode] = useState<MapDisplayMode>('both');
  const [flowAggregation, setFlowAggregation] = useState<'detailed' | 'regional'>('detailed');
  const [flowTypeFilter, setFlowTypeFilter] = useState<'all' | FlowType>('all');
  const [shockConfig, setShockConfig] = useState<ShockConfig>({
    presetId: SHOCK_PRESETS[0].id,
    ...SHOCK_PRESETS[0].config,
  });

  const [selectedHubId, setSelectedHubId] = useState<string | null>(null);
  const [compareHubId, setCompareHubId] = useState<string | null>(null);
  const [selectedArcId, setSelectedArcId] = useState<string | null>(null);
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);
  const [selectedPowerNodeId, setSelectedPowerNodeId] = useState<number | null>(null);
  const [selectedPowerCountryIso, setSelectedPowerCountryIso] = useState<string | null>(null);
  const [selectedPowerPlant, setSelectedPowerPlant] = useState<{
    plant: PowerPlantDetail;
    iso3?: string;
  } | null>(null);
  const [cameraTarget, setCameraTarget] = useState<CameraTarget | null>(null);

  const [showExplorer, setShowExplorer] = useState<boolean>(false);
  const [showProvenance, setShowProvenance] = useState<boolean>(false);
  const [reportsIndex, setReportsIndex] = useState<ReportsIndex | null>(null);
  const [activeReportModal, setActiveReportModal] = useState<{
    iso3: string;
    tab?: 'dashboard' | 'report' | 'projects';
  } | null>(null);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);

  // Political Landscape Evolution Atlas state
  const [appMode, setAppMode] = useState<AppMode>('industrial');
  const [politicalAtlas, setPoliticalAtlas] = useState<PoliticalAtlasData | null>(null);
  const [politicalLens, setPoliticalLens] = useState<PoliticalLensId>('blocs');
  const [politicalMetric, setPoliticalMetric] = useState<PoliticalMetric>('relation_valence');
  const [politicalColorMode, setPoliticalColorMode] = useState<PoliticalColorMode>('relation');
  const [politicalRelationFilter, setPoliticalRelationFilter] = useState<PoliticalRelationFilter>('all');
  const [politicalBackboneLimit, setPoliticalBackboneLimit] = useState<0 | 3 | 5>(5);
  const [politicalFocalCountries, setPoliticalFocalCountries] = useState<string[]>([]);
  const [politicalInstitutionId, setPoliticalInstitutionId] = useState<string | null>(null);
  const [selectedPoliticalCountry, setSelectedPoliticalCountry] = useState<string | null>(null);
  const [selectedPoliticalEdgeId, setSelectedPoliticalEdgeId] = useState<string | null>(null);
  const [politicalMonth, setPoliticalMonth] = useState<number | null>(null);
  const [customGpraSnapshots, setCustomGpraSnapshots] = useState<Record<string, PoliticalSnapshot>>({});
  const [gpraImportError, setGpraImportError] = useState<string | null>(null);

  // Mobile responsive viewport & bottom sheet state
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 820 : false
  );
  const [mobileSheet, setMobileSheet] = useState<'none' | 'lens' | 'drawer'>('none');

  useEffect(() => {
    const onResize = () => {
      const m = window.innerWidth <= 820;
      setIsMobile(m);
      if (!m) setMobileSheet('none');
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const eraIndex = yearToEraIndex(currentYear);
  const politicalEraIndex = politicalYearToEraIndex(currentYear);
  const activeHistYear = getHistoricalMapYear(currentYear);

  useEffect(() => {
    loadPoliticalAtlas().then((data) => {
      if (data) setPoliticalAtlas(data);
    });
    loadReportsIndex().then((idx) => {
      if (idx) setReportsIndex(idx);
    });
  }, []);

  const reportProjectGemIds = useMemo(() => {
    const set = new Set<string>();
    if (reportsIndex?.linked_projects_by_gem_id) {
      for (const k of Object.keys(reportsIndex.linked_projects_by_gem_id)) {
        set.add(k);
      }
    }
    return set;
  }, [reportsIndex]);

  const politicalSnapshot = useMemo(() => {
    if (!politicalAtlas) return null;
    return resolvePoliticalSnapshot(politicalAtlas, currentYear, politicalMonth, customGpraSnapshots);
  }, [politicalAtlas, currentYear, politicalMonth, customGpraSnapshots]);

  const availablePoliticalMonths = useMemo(() => {
    if (!politicalAtlas) return [];
    return getAvailableMonthsForYear(politicalAtlas, currentYear, customGpraSnapshots);
  }, [politicalAtlas, currentYear, customGpraSnapshots]);

  const visiblePoliticalEdges = useMemo(() => {
    if (!politicalSnapshot) return [];
    return filterPoliticalEdges(politicalSnapshot, {
      focalCountries: politicalFocalCountries,
      relationFilter: politicalRelationFilter,
      metric: politicalMetric,
      backboneLimit: politicalBackboneLimit,
    });
  }, [
    politicalSnapshot,
    politicalFocalCountries,
    politicalRelationFilter,
    politicalMetric,
    politicalBackboneLimit,
  ]);

  const handleImportGpraFile = useCallback(
    async (file: File) => {
      if (!politicalAtlas) return;
      try {
        setGpraImportError(null);
        const text = await file.text();
        const parsed = parseGpraGlobalJson(JSON.parse(text), politicalAtlas);
        setCustomGpraSnapshots((prev) => ({ ...prev, [parsed.key]: parsed }));
        setCurrentYear(parsed.year);
        setPoliticalMonth(parsed.month);
        setSelectedPoliticalCountry(null);
        setSelectedPoliticalEdgeId(null);
      } catch (err) {
        setGpraImportError(err instanceof Error ? err.message : String(err));
      }
    },
    [politicalAtlas]
  );

  const handleChangeAppMode = useCallback((nextMode: AppMode) => {
    setAppMode(nextMode);
    setIsPlaying(false);
    if (nextMode === 'political') {
      setCurrentYear((y) => (y < 1945 ? 2025 : y));
    }
  }, []);

  useEffect(() => {
    if (basemapMode !== 'historical') {
      setHistoricalBasemap(null);
      return;
    }
    let cancelled = false;
    loadHistoricalBasemap(activeHistYear).then((data) => {
      if (!cancelled) setHistoricalBasemap(data);
    });
    return () => {
      cancelled = true;
    };
  }, [basemapMode, activeHistYear]);

  const shockResult = useMemo(() => {
    if (!bundle) return null;
    return runShockSimulation(bundle.atlas, shockConfig);
  }, [bundle, shockConfig]);

  useEffect(() => {
    loadAtlasBundle()
      .then((data) => setBundle(data))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  // Lazy-load sharded annual UN Comtrade JSON files on demand
  const activeTradeChains: ChainId[] = useMemo(() => {
    if (!bundle) return [];
    if (lens.startsWith('chain:')) {
      return overlayTrade ? [lens.slice(6) as ChainId] : [];
    }
    if (lens === 'trade') {
      return tradeChainFilter === 'all'
        ? bundle.atlas.chains.map((c) => c.id)
        : [tradeChainFilter];
    }
    return [];
  }, [bundle, lens, overlayTrade, tradeChainFilter]);

  // When Mode B (Single-Country Focus) is active, ensure all 12 shards are loaded for the full 12-industry Treemap
  const chainsToLoad: ChainId[] = useMemo(() => {
    if (!bundle || activeTradeChains.length === 0) return [];
    if (tradeFocusCountry) return bundle.atlas.chains.map((c) => c.id);
    return activeTradeChains;
  }, [bundle, activeTradeChains, tradeFocusCountry]);

  useEffect(() => {
    if (chainsToLoad.length === 0) return;
    let cancelled = false;
    const missing = chainsToLoad.filter((c) => !tradeShards[c]);
    if (missing.length === 0) return;
    Promise.all(missing.map((c) => loadTradeShard(c).then((d) => [c, d] as const))).then((entries) => {
      if (cancelled) return;
      setTradeShards((prev) => {
        const next = { ...prev };
        for (const [c, d] of entries) {
          if (d) next[c] = d;
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [chainsToLoad, tradeShards]);

  const annualTradeResult = useMemo(() => {
    const shards = activeTradeChains
      .map((c) => tradeShards[c])
      .filter((s): s is TradeShardData => s != null);
    return queryAnnualTradeFlows(
      shards,
      currentYear,
      tradeHsFilter,
      tradeFocusCountry,
      tradeDirection,
      bundle?.atlas
    );
  }, [activeTradeChains, tradeShards, currentYear, tradeHsFilter, tradeFocusCountry, tradeDirection, bundle]);

  // Compute full 12-industry Export or Import Basket totals for the focused country's Harvard Treemap
  const countryBasketTotals = useMemo(() => {
    const totals: Partial<Record<ChainId, number>> = {};
    if (!tradeFocusCountry || !bundle) return totals;
    const allShards = bundle.atlas.chains
      .map((c) => tradeShards[c.id])
      .filter((s): s is TradeShardData => s != null);
    const basketMode: 'export' | 'import' = tradeDirection === 'import' ? 'import' : 'export';
    const res = queryAnnualTradeFlows(
      allShards,
      currentYear,
      'all',
      tradeFocusCountry,
      basketMode,
      bundle.atlas
    );
    for (const f of res.flows) {
      totals[f.chain] = (totals[f.chain] ?? 0) + f.usd_b;
    }
    return totals;
  }, [tradeFocusCountry, tradeDirection, currentYear, tradeShards, bundle]);

  const mapVisibleAnnualFlows = useMemo(() => {
    if (checkedTradeIds != null) {
      return annualTradeResult.flows.filter((f) => checkedTradeIds.has(f.id));
    }
    const limit = tradeFocusCountry ? 24 : flowAggregation === 'regional' ? 80 : 18;
    return annualTradeResult.flows.slice(0, limit);
  }, [annualTradeResult.flows, checkedTradeIds, tradeFocusCountry, flowAggregation]);

  useEffect(() => {
    if (!isPlaying) return;
    const stepMs = playSpeed === 2 ? 75 : 150;
    const timer = window.setInterval(() => {
      setCurrentYear((prev) => {
        if (prev >= 2025) return 1760;
        return Math.min(2025, prev + 2);
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, playSpeed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'Escape') {
        if (showExplorer) setShowExplorer(false);
        else if (showProvenance) setShowProvenance(false);
        else if (compareHubId) setCompareHubId(null);
        else {
          setSelectedHubId(null);
          setSelectedArcId(null);
          setSelectedTradeId(null);
          setSelectedPowerNodeId(null);
          setSelectedPowerCountryIso(null);
        }
      } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
        setIsPlaying(false);
        setCurrentYear(ERA_END_YEARS[Number(e.key) - 1]);
      } else if (e.key.toLowerCase() === 'f') {
        setFocusMode((m) => !m);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showExplorer, showProvenance, compareHubId]);

  const flyTo = useCallback((x: number, y: number, zoom: number) => {
    setCameraTarget({ x, y, zoom, nonce: Date.now() });
  }, []);

  const handleSelectEra = useCallback((idx: number) => {
    setIsPlaying(false);
    setCurrentYear(ERA_END_YEARS[idx] ?? 2025);
  }, []);

  const handleJumpToHub = useCallback(
    (hub: IndustrialHub) => {
      if (hub.founded_year != null && hub.founded_year > currentYear) {
        setIsPlaying(false);
        setCurrentYear(Math.min(2025, hub.founded_year + 5));
      }
      setSelectedArcId(null);
      setSelectedTradeId(null);
      setSelectedPowerNodeId(null);
      setSelectedPowerCountryIso(null);
      setCompareHubId(null);
      setSelectedHubId(hub.id);
      setFocusMode(false);
      flyTo(hub.x, hub.y, 3300);
    },
    [flyTo, currentYear]
  );

  const handleSelectArc = useCallback(
    (arcId: string | null) => {
      setSelectedArcId(arcId);
      setSelectedTradeId(null);
      setSelectedPowerNodeId(null);
      setSelectedPowerCountryIso(null);
      setCompareHubId(null);
      if (!arcId || !bundle) return;
      setFocusMode(false);
      const arc = bundle.atlas.arcs.find((a) => a.id === arcId);
      if (arc && !cumulativeTrails) {
        const targetYear = arc.year_end ?? ERA_END_YEARS[arc.era];
        if (yearToEraIndex(currentYear) !== arc.era) {
          setCurrentYear(Math.min(2025, targetYear));
        }
      }
    },
    [bundle, cumulativeTrails, currentYear]
  );

  const handleInspectTrade = useCallback(
    (corridor: ComtradeCorridor) => {
      setLens('trade');
      setTradeChainFilter(corridor.chain);
      setTradeYear(2023);
      setSelectedHubId(null);
      setCompareHubId(null);
      setSelectedArcId(null);
      setSelectedPowerNodeId(null);
      setSelectedPowerCountryIso(null);
      setSelectedTradeId(corridor.id);
      setFocusMode(false);
      flyTo(0.565, 0.225, 965);
    },
    [flyTo]
  );

  if (error) {
    return (
      <div className="loading-screen">
        <div className="loading-rule" />
        <h2 className="drawer-title">Data Load Error</h2>
        <p className="drawer-subtitle">{error}</p>
      </div>
    );
  }

  if (!bundle) {
    return (
      <div className="loading-screen">
        <div className="loading-rule" />
        <h2 className="drawer-title">{UI_TEXT.loadingTitle[lang]}</h2>
        <p className="drawer-subtitle">{UI_TEXT.loadingSub[lang]}</p>
      </div>
    );
  }

  const { vectorMap, atlas, audit } = bundle;
  const selectedHub = selectedHubId ? atlas.hubs.find((h) => h.id === selectedHubId) ?? null : null;
  const compareHub = compareHubId ? atlas.hubs.find((h) => h.id === compareHubId) ?? null : null;
  const selectedArc = selectedArcId ? atlas.arcs.find((a) => a.id === selectedArcId) ?? null : null;
  const selectedTrade =
    selectedTradeId && atlas.comtrade
      ? atlas.comtrade.corridors.find((c) => c.id === selectedTradeId) ?? null
      : null;
  const selectedPowerNode =
    selectedPowerNodeId != null ? vectorMap.power_nodes[selectedPowerNodeId] ?? null : null;

  const handleToggleTimeline = (nextShow: boolean) => {
    setShowTimeline(nextShow);
    flyTo(0.565, nextShow ? 0.225 : 0.242, nextShow ? 965 : 1060);
  };

  const handleToggleTradeCheck = (flowId: string) => {
    setCheckedTradeIds((prev) => {
      const base =
        prev != null
          ? new Set(prev)
          : new Set(annualTradeResult.flows.slice(0, tradeFocusCountry ? 24 : 18).map((f) => f.id));
      if (base.has(flowId)) base.delete(flowId);
      else base.add(flowId);
      return base;
    });
  };

  const handleBatchTradeCheck = (mode: 'top15' | 'clear' | 'auto') => {
    if (mode === 'auto') {
      setCheckedTradeIds(null);
    } else if (mode === 'clear') {
      setCheckedTradeIds(new Set());
    } else {
      setCheckedTradeIds(new Set(annualTradeResult.flows.slice(0, 15).map((f) => f.id)));
    }
  };

  return (
    <div className={`atlas-shell ${showTimeline ? '' : 'timeline-hidden'}`}>
      <TopBar
        atlas={atlas}
        audit={audit}
        currentYear={currentYear}
        lang={lang}
        appMode={appMode}
        focusMode={focusMode}
        onChangeAppMode={handleChangeAppMode}
        onChangeLang={setLang}
        onToggleFocusMode={() => setFocusMode((m) => !m)}
        onOpenExplorer={() => setShowExplorer(true)}
        onOpenProvenance={() => setShowProvenance(true)}
        onOpenAuth={() => {
          setAuthModalReason(null);
          setShowAuthModal(true);
        }}
        onJumpToHub={handleJumpToHub}
      />

      {isMobile && mobileSheet !== 'none' && (
        <div
          className="mobile-sheet-backdrop"
          onClick={() => setMobileSheet('none')}
          aria-hidden="true"
        />
      )}

      {!focusMode && (!isMobile || mobileSheet === 'lens') && (
        <div className={isMobile ? 'mobile-sheet-wrap' : undefined}>
          {isMobile && (
            <div className="mobile-sheet-bar">
              <span className="mobile-sheet-handle" />
              <span className="mobile-sheet-title">
                {pickText(lang, '透镜与筛选', 'Lenses & Filters')}
              </span>
              <button
                className="mobile-sheet-close"
                onClick={() => setMobileSheet('none')}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
          )}
          {appMode === 'political' && politicalAtlas && politicalSnapshot ? (
            <PoliticalLensRail
              politicalAtlas={politicalAtlas}
              snapshot={politicalSnapshot}
              currentYear={currentYear}
              lang={lang}
              politicalLens={politicalLens}
              metric={politicalMetric}
              colorMode={politicalColorMode}
              relationFilter={politicalRelationFilter}
              backboneLimit={politicalBackboneLimit}
              focalCountries={politicalFocalCountries}
              selectedInstitutionId={politicalInstitutionId}
              importedKeys={Object.keys(customGpraSnapshots)}
              importError={gpraImportError}
              onSelectPoliticalLens={(nextL) => {
                setPoliticalLens(nextL);
                if (nextL !== 'institutions') setPoliticalInstitutionId(null);
                if (isMobile) setMobileSheet('none');
              }}
              onChangeMetric={setPoliticalMetric}
              onChangeColorMode={setPoliticalColorMode}
              onChangeRelationFilter={setPoliticalRelationFilter}
              onChangeBackboneLimit={setPoliticalBackboneLimit}
              onToggleFocalCountry={(iso) => {
                setPoliticalFocalCountries((prev) =>
                  prev.includes(iso) ? prev.filter((c) => c !== iso) : [...prev, iso]
                );
              }}
              onClearFocals={() => setPoliticalFocalCountries([])}
              onSelectInstitution={(id) => {
                setPoliticalInstitutionId(id);
                if (id) setPoliticalLens('institutions');
                if (isMobile) setMobileSheet('none');
              }}
              onImportGpraFile={(file) => void handleImportGpraFile(file)}
            />
          ) : (
            <LensRail
              atlas={atlas}
              reportsIndex={reportsIndex}
              eraIndex={eraIndex}
              currentYear={currentYear}
              lens={lens}
              lang={lang}
              cumulativeTrails={cumulativeTrails}
              tradeYear={tradeYear}
              tradeChainFilter={tradeChainFilter}
              powerFuelFilter={powerFuelFilter}
              onOpenCountryReport={(iso3, tab) => {
                setSelectedPowerCountryIso(iso3);
                setActiveReportModal({ iso3, tab });
              }}
              onSelectLens={(nextLens) => {
                setLens(nextLens);
                setCheckedTradeIds(null);
                setTradeHsFilter('all');
                if (nextLens !== 'energy') {
                  setSelectedPowerNodeId(null);
                  setSelectedPowerCountryIso(null);
                }
                if (nextLens === 'trade') {
                  setSelectedHubId(null);
                  setCompareHubId(null);
                  setSelectedArcId(null);
                } else {
                  setSelectedTradeId(null);
                }
                if (isMobile) setMobileSheet('none');
              }}
              onChangeTradeYear={(yr) => {
                setTradeYear(yr);
                setIsPlaying(false);
                setCurrentYear(yr);
              }}
              onChangeTradeChain={(ch) => {
                setTradeChainFilter(ch);
                setTradeHsFilter('all');
                setCheckedTradeIds(null);
              }}
              onChangePowerFuelFilter={setPowerFuelFilter}
            />
          )}
        </div>
      )}

      <nav className={`map-controls-bar ${focusMode ? 'rail-collapsed' : ''}`} aria-label="Region Quick Jump & Layer Mode">
        {REGION_PRESETS.map((reg) => (
          <button
            key={reg.id}
            id={`region-btn-${reg.id}`}
            className="region-pill"
            onClick={() => flyTo(reg.x, reg.y, reg.zoom)}
          >
            {UI_TEXT.regions[reg.id][lang]}
          </button>
        ))}
        <span style={{ width: 1, height: 16, background: 'rgba(226,232,240,0.16)', margin: '0 2px', alignSelf: 'center' }} />
        {(['both', 'layout', 'flows'] as MapDisplayMode[]).map((mode) => (
          <button
            key={mode}
            id={`display-mode-${mode}`}
            className="region-pill"
            style={
              mapDisplayMode === mode
                ? {
                    background: 'rgba(226, 177, 68, 0.22)',
                    borderColor: '#e2b144',
                    color: '#f5f2eb',
                    fontWeight: 600,
                  }
                : undefined
            }
            onClick={() => setMapDisplayMode(mode)}
          >
            {UI_TEXT.displayMode[mode][lang]}
          </button>
        ))}
        <button
          id="toggle-aggregation-btn"
          className="region-pill"
          style={
            flowAggregation === 'regional'
              ? {
                  background: 'rgba(59, 165, 122, 0.24)',
                  borderColor: '#3ba57a',
                  color: '#d9f7ea',
                  fontWeight: 600,
                }
              : undefined
          }
          title={pickText(
            lang,
            '大洲聚合去杂：全球视角自动合并大洲主干流向，放大局部自动展开国家/工业区明细',
            'Macro-regional flow aggregation: collapses global clutter into continental trunks & auto-expands on zoom-in'
          )}
          onClick={() =>
            setFlowAggregation((m) => (m === 'detailed' ? 'regional' : 'detailed'))
          }
        >
          {flowAggregation === 'regional'
            ? pickText(lang, '大洲聚合 ✓', 'Regional ✓')
            : pickText(lang, '大洲聚合', 'Regional')}
        </button>
        <span style={{ width: 1, height: 16, background: 'rgba(226,232,240,0.16)', margin: '0 2px', alignSelf: 'center' }} />
        <button
          id="toggle-basemap-btn"
          className="region-pill"
          style={
            basemapMode === 'historical'
              ? {
                  background: 'rgba(226, 177, 68, 0.24)',
                  borderColor: '#e2b144',
                  color: '#f5e6c4',
                  fontWeight: 600,
                }
              : undefined
          }
          onClick={() => {
            if (basemapMode === 'modern') {
              setBasemapMode('historical');
              if (currentYear >= 2000) {
                setIsPlaying(false);
                setCurrentYear(1914);
              }
            } else {
              setBasemapMode('modern');
            }
          }}
        >
          {basemapMode === 'historical'
            ? pickText(lang, `历史版图 (${activeHistYear})`, `Historical (${activeHistYear})`)
            : pickText(lang, '历史版图', 'Historical Map')}
        </button>
        <button
          id="toggle-timeline-btn"
          className="region-pill"
          style={
            !showTimeline
              ? {
                  background: 'rgba(56, 163, 184, 0.2)',
                  borderColor: '#38a3b8',
                  color: '#e5f5f8',
                  fontWeight: 600,
                }
              : undefined
          }
          onClick={() => handleToggleTimeline(!showTimeline)}
        >
          {showTimeline
            ? pickText(lang, '隐藏标尺', 'Hide Timeline')
            : pickText(lang, '显示标尺', 'Show Timeline')}
        </button>
      </nav>

      {/* 1-Click Historical Basemap Snapshot Bar when Historical Basemap mode is active */}
      {basemapMode === 'historical' && (
        <div
          className={`map-controls-bar ${focusMode ? 'rail-collapsed' : ''}`}
          style={{ top: 100, gap: 4 }}
          aria-label="Historical Basemap Years"
        >
          <span style={{ fontSize: 10.5, color: '#d4b46a', alignSelf: 'center', marginRight: 2, fontWeight: 600 }}>
            {pickText(lang, '历史疆域快照：', 'Historical Borders:')}
          </span>
          {HISTORICAL_MAP_YEARS.map((yr) => {
            const act = activeHistYear === yr;
            return (
              <button
                key={yr}
                className="region-pill tabular"
                style={{
                  fontSize: 10.5,
                  ...(act
                    ? { background: 'rgba(226,177,68,0.24)', borderColor: '#e2b144', color: '#f5e6c4', fontWeight: 600 }
                    : {}),
                }}
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentYear(yr);
                }}
              >
                {yr}
              </button>
            );
          })}
          <button
            className="region-pill"
            style={{ fontSize: 10.5, color: '#9ba8b6' }}
            onClick={() => setBasemapMode('modern')}
          >
            {pickText(lang, '返回现代国界', 'Modern Borders')}
          </button>
        </div>
      )}

      {/* Compact 5-Flow-Mode filter bar when migration flows are active */}
      {mapDisplayMode !== 'layout' && (lens === 'overview' || lens.startsWith('chain:')) && (
        <div
          className={`map-controls-bar map-controls-bar--sub ${focusMode ? 'rail-collapsed' : ''}`}
          style={{ top: basemapMode === 'historical' ? 134 : 100, gap: 4 }}
          aria-label="Migration Flow Mode Filter"
        >
          <button
            className="region-pill"
            style={
              flowTypeFilter === 'all'
                ? { background: 'rgba(226,177,68,0.2)', borderColor: '#e2b144', color: '#f5f2eb', fontSize: 10.5 }
                : { fontSize: 10.5 }
            }
            onClick={() => setFlowTypeFilter('all')}
          >
            {pickText(lang, '全部流向', 'All Flows')}
          </button>
          {(['cost_offshoring', 'outbound_expansion', 'nearshoring', 'reshoring', 'resource_upstream'] as FlowType[]).map(
            (ft) => {
              const fm = FLOW_TYPE_META[ft];
              const act = flowTypeFilter === ft;
              return (
                <button
                  key={ft}
                  className="region-pill"
                  style={{
                    fontSize: 10.5,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    ...(act
                      ? { background: 'rgba(22,32,43,0.92)', borderColor: fm.color, color: fm.color, fontWeight: 600 }
                      : {}),
                  }}
                  title={pickText(lang, fm.desc_zh, fm.desc_en)}
                  onClick={() => setFlowTypeFilter(act ? 'all' : ft)}
                >
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: fm.color }} />
                  <span>{pickText(lang, fm.zh, fm.en)}</span>
                </button>
              );
            }
          )}
        </div>
      )}

      <VectorMapCanvas
        vectorMap={vectorMap}
        atlas={atlas}
        eraIndex={eraIndex}
        currentYear={currentYear}
        lens={lens}
        lang={lang}
        appMode={appMode}
        politicalAtlas={politicalAtlas}
        politicalSnapshot={politicalSnapshot}
        politicalEdges={visiblePoliticalEdges}
        politicalLens={politicalLens}
        politicalMetric={politicalMetric}
        politicalColorMode={politicalColorMode}
        politicalFocalCountries={politicalFocalCountries}
        politicalInstitutionId={politicalInstitutionId}
        selectedPoliticalCountry={selectedPoliticalCountry}
        selectedPoliticalEdgeId={selectedPoliticalEdgeId}
        cumulativeTrails={cumulativeTrails}
        tradeYear={tradeYear}
        tradeChainFilter={tradeChainFilter}
        powerFuelFilter={powerFuelFilter}
        mapDisplayMode={mapDisplayMode}
        flowAggregation={flowAggregation}
        flowTypeFilter={flowTypeFilter}
        overlayTrade={overlayTrade}
        annualTradeFlows={mapVisibleAnnualFlows}
        annualTradeYear={annualTradeResult.effectiveYear}
        tradeFocusCountry={tradeFocusCountry}
        historicalBasemap={basemapMode === 'historical' ? historicalBasemap : null}
        shockResult={shockResult}
        selectedHubId={selectedHubId}
        compareHubId={compareHubId}
        selectedArcId={selectedArcId}
        selectedTradeId={selectedTradeId}
        selectedPowerNodeId={selectedPowerNodeId}
        selectedPowerCountryIso={selectedPowerCountryIso}
        reportProjectGemIds={reportProjectGemIds}
        cameraTarget={cameraTarget}
        onFlyToRegion={flyTo}
        onSelectHub={(id) => {
          setCompareHubId(null);
          setSelectedTradeId(null);
          setSelectedPowerNodeId(null);
          setSelectedPowerCountryIso(null);
          setSelectedPoliticalCountry(null);
          setSelectedPoliticalEdgeId(null);
          setSelectedHubId(id);
          if (id) {
            setFocusMode(false);
            if (isMobile) setMobileSheet('drawer');
          }
        }}
        onSelectArc={(id) => {
          handleSelectArc(id);
          if (id && isMobile) setMobileSheet('drawer');
        }}
        onSelectTrade={(id) => {
          setSelectedHubId(null);
          setCompareHubId(null);
          setSelectedArcId(null);
          setSelectedPowerNodeId(null);
          setSelectedPowerCountryIso(null);
          setSelectedPoliticalCountry(null);
          setSelectedPoliticalEdgeId(null);
          setSelectedTradeId(id);
          if (id) {
            setFocusMode(false);
            if (isMobile) setMobileSheet('drawer');
          }
        }}
        onSelectPowerNode={(id) => {
          setSelectedHubId(null);
          setCompareHubId(null);
          setSelectedArcId(null);
          setSelectedTradeId(null);
          setSelectedPowerNodeId(id);
          if (id != null) {
            setFocusMode(false);
            if (isMobile) setMobileSheet('drawer');
          }
        }}
        onSelectPowerCountry={(iso3) => {
          setSelectedHubId(null);
          setCompareHubId(null);
          setSelectedArcId(null);
          setSelectedTradeId(null);
          setSelectedPowerNodeId(null);
          setSelectedPowerCountryIso(iso3);
          if (iso3) {
            setFocusMode(false);
            if (isMobile) setMobileSheet('drawer');
          }
        }}
        onSelectPowerPlant={(plant, iso3) => {
          setSelectedPowerPlant({ plant, iso3 });
        }}
        onSelectTradeFocusCountry={(iso3) => {
          setTradeFocusCountry(iso3);
          setCheckedTradeIds(null);
          if (iso3) {
            setFocusMode(false);
            if (isMobile) setMobileSheet('drawer');
          }
        }}
        onSelectPoliticalCountry={(iso3) => {
          setSelectedPoliticalEdgeId(null);
          setSelectedPoliticalCountry(iso3);
          if (iso3) {
            setFocusMode(false);
            if (isMobile) setMobileSheet('drawer');
          }
        }}
        onSelectPoliticalEdge={(edgeId) => {
          setSelectedPoliticalCountry(null);
          setSelectedPoliticalEdgeId(edgeId);
          if (edgeId) {
            setFocusMode(false);
            if (isMobile) setMobileSheet('drawer');
          }
        }}
      />

      {!focusMode && (!isMobile || mobileSheet === 'drawer') && (
        <div className={isMobile ? 'mobile-sheet-wrap' : undefined}>
          {isMobile && (
            <div className="mobile-sheet-bar">
              <span className="mobile-sheet-handle" />
              <span className="mobile-sheet-title">
                {pickText(lang, '格局总览与详情', 'Overview & Details')}
              </span>
              <button
                className="mobile-sheet-close"
                onClick={() => setMobileSheet('none')}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
          )}
          {politicalAtlas &&
          politicalSnapshot &&
          (appMode === 'political' ||
            (appMode === 'fusion' && (selectedPoliticalCountry != null || selectedPoliticalEdgeId != null))) ? (
            <PoliticalRightDrawer
              politicalAtlas={politicalAtlas}
              snapshot={politicalSnapshot}
              visibleEdges={visiblePoliticalEdges}
              currentYear={currentYear}
              lang={lang}
              selectedCountryIso={selectedPoliticalCountry}
              selectedEdgeId={selectedPoliticalEdgeId}
              customSnapshots={customGpraSnapshots}
              onSelectCountry={(iso) => {
                setSelectedPoliticalEdgeId(null);
                setSelectedPoliticalCountry(iso);
              }}
              onSelectEdge={(edgeId) => {
                setSelectedPoliticalCountry(null);
                setSelectedPoliticalEdgeId(edgeId);
              }}
              onJumpToYear={(yr) => {
                setIsPlaying(false);
                setPoliticalMonth(null);
                setCurrentYear(yr);
              }}
            />
          ) : (
            <RightDrawer
          atlas={atlas}
          powerNodes={vectorMap.power_nodes}
          powerTimelineYears={vectorMap.meta.power_timeline_years}
          powerFuelFilter={powerFuelFilter}
          eraIndex={eraIndex}
          currentYear={currentYear}
          lens={lens}
          lang={lang}
          cumulativeTrails={cumulativeTrails}
          tradeYear={tradeYear}
          tradeChainFilter={tradeChainFilter}
          overlayTrade={overlayTrade}
          tradeHsFilter={tradeHsFilter}
          tradeFocusCountry={tradeFocusCountry}
          tradeDirection={tradeDirection}
          annualTradeResult={annualTradeResult}
          countryBasketTotals={countryBasketTotals}
          checkedTradeIds={checkedTradeIds}
          shockConfig={shockConfig}
          shockResult={shockResult}
          selectedHub={selectedHub}
          compareHub={compareHub}
          selectedArc={selectedArc}
          selectedTrade={selectedTrade}
          selectedPowerNode={selectedPowerNode}
          selectedPowerCountryIso={selectedPowerCountryIso}
          onCloseSelection={() => {
            setSelectedHubId(null);
            setCompareHubId(null);
            setSelectedArcId(null);
            setSelectedTradeId(null);
            setSelectedPowerNodeId(null);
            setSelectedPowerCountryIso(null);
          }}
          onSelectEra={handleSelectEra}
          onSelectHub={(id) => {
            setSelectedArcId(null);
            setSelectedTradeId(null);
            setSelectedPowerNodeId(null);
            setSelectedPowerCountryIso(null);
            setSelectedHubId(id);
          }}
          onSelectCompareHub={setCompareHubId}
          onSelectArc={(id) => {
            setSelectedHubId(null);
            setSelectedTradeId(null);
            setSelectedPowerNodeId(null);
            setSelectedPowerCountryIso(null);
            handleSelectArc(id);
          }}
          onSelectTrade={(id) => {
            setSelectedHubId(null);
            setCompareHubId(null);
            setSelectedArcId(null);
            setSelectedPowerNodeId(null);
            setSelectedPowerCountryIso(null);
            setSelectedTradeId(id);
          }}
          onSelectPowerNode={(id) => {
            setSelectedPowerNodeId(id);
          }}
          onSelectPowerCountry={(iso3) => {
            setSelectedPowerCountryIso(iso3);
          }}
          onSelectPowerPlant={(plant, iso3) => {
            setSelectedPowerPlant({ plant, iso3 });
          }}
          reportsIndex={reportsIndex}
          onOpenCountryReport={(iso3, tab) => {
            setActiveReportModal({ iso3, tab });
          }}
          onFlyToReportBookmark={(bm: RegionalBookmark) => {
            setLens('energy');
            setPowerFuelFilter(bm.fuel_filter);
            const [wx, wy] = latlonToWorld(bm.lat, bm.lon);
            flyTo(wx, wy, bm.zoom);
          }}
          onToggleOverlayTrade={() => {
            setOverlayTrade((v) => !v);
            setCheckedTradeIds(null);
          }}
          onChangeTradeHsFilter={(hs) => {
            setTradeHsFilter(hs);
            setCheckedTradeIds(null);
          }}
          onSelectTradeFocusCountry={(iso3) => {
            setTradeFocusCountry(iso3);
            setCheckedTradeIds(null);
          }}
          onChangeTradeDirection={(dir) => {
            setTradeDirection(dir);
            setCheckedTradeIds(null);
          }}
          onToggleTradeCheck={handleToggleTradeCheck}
          onBatchTradeCheck={handleBatchTradeCheck}
          onSelectTreemapChain={(ch) => {
            setTradeHsFilter('all');
            setCheckedTradeIds(null);
            if (lens === 'trade') {
              setTradeChainFilter(tradeChainFilter === ch ? 'all' : ch);
            } else {
              setLens(`chain:${ch}`);
              setOverlayTrade(true);
            }
          }}
          onChangeShockConfig={setShockConfig}
          onLaunchCorridorShock={(exporter: string, importer: TargetImporter, chain: ChainId) => {
            setShockConfig({
              presetId: null,
              mode: 'tariff',
              exporter,
              importer,
              chain,
              intensity: 45,
            });
            setSelectedHubId(null);
            setCompareHubId(null);
            setSelectedArcId(null);
            setSelectedTradeId(null);
            setSelectedPowerNodeId(null);
            setSelectedPowerCountryIso(null);
            setLens('shock');
          }}
          onFlyToHub={(hub) => flyTo(hub.x, hub.y, 3300)}
          onFlyToPoint={flyTo}
        />
          )}
        </div>
      )}

      {isMobile && !focusMode && mobileSheet === 'none' && (
        <div
          className={`mobile-fab-bar ${showTimeline ? '' : 'timeline-hidden'}`}
          role="toolbar"
          aria-label="Mobile Atlas Controls"
        >
          <button
            id="mobile-open-lens-btn"
            className="mobile-fab-btn"
            onClick={() => setMobileSheet('lens')}
          >
            <SlidersHorizontal size={14} />
            <span>{pickText(lang, '透镜 / 筛选', 'Lenses')}</span>
          </button>
          <button
            id="mobile-open-drawer-btn"
            className="mobile-fab-btn primary"
            onClick={() => setMobileSheet('drawer')}
          >
            <PanelBottomOpen size={14} />
            <span>{pickText(lang, '总览 / 详情', 'Details')}</span>
          </button>
          {reportsIndex && Object.keys(reportsIndex.countries).length > 0 && (
            <button
              id="mobile-open-report-btn"
              className="mobile-fab-btn"
              style={{ borderColor: 'rgba(56,189,248,0.55)', color: '#7dd3fc' }}
              onClick={() => {
                const targetIso =
                  selectedPowerCountryIso && reportsIndex.countries[selectedPowerCountryIso]
                    ? selectedPowerCountryIso
                    : 'VNM';
                setLens('energy');
                setSelectedPowerCountryIso(targetIso);
                setActiveReportModal({ iso3: targetIso, tab: 'dashboard' });
              }}
            >
              <BookOpen size={14} />
              <span>{pickText(lang, '研报', 'Reports')}</span>
            </button>
          )}
        </div>
      )}

      {showTimeline ? (
        <EraTimeline
          eras={appMode === 'political' && politicalAtlas ? politicalAtlas.eras : atlas.eras}
          eraIndex={appMode === 'political' ? politicalEraIndex : eraIndex}
          currentYear={currentYear}
          minYear={appMode === 'political' ? 1945 : 1760}
          availableMonths={appMode === 'political' || appMode === 'fusion' ? availablePoliticalMonths : []}
          activeMonth={politicalMonth}
          lang={lang}
          isPlaying={isPlaying}
          playSpeed={playSpeed}
          cumulativeTrails={cumulativeTrails}
          onSelectEra={(idx) => {
            if (appMode === 'political' && politicalAtlas) {
              setIsPlaying(false);
              setPoliticalMonth(null);
              const target = politicalAtlas.eras[idx];
              if (target) setCurrentYear(target.anchor_year);
            } else {
              handleSelectEra(idx);
            }
          }}
          onScrubYear={(yr) => {
            setIsPlaying(false);
            setPoliticalMonth(null);
            setCurrentYear(yr);
          }}
          onSelectMonth={setPoliticalMonth}
          onTogglePlay={() => {
            if (!isPlaying && currentYear >= 2025) {
              setCurrentYear(appMode === 'political' ? 1945 : 1760);
            }
            setIsPlaying((p) => !p);
          }}
          onToggleSpeed={() => setPlaySpeed((s) => (s === 1 ? 2 : 1))}
          onToggleCumulative={() => setCumulativeTrails((c) => !c)}
          onCollapse={() => handleToggleTimeline(false)}
        />
      ) : (
        <button
          id="expand-timeline-pill"
          className="region-pill tabular"
          style={{
            position: 'fixed',
            bottom: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 25,
            padding: '5px 14px',
            background: 'rgba(12, 18, 25, 0.9)',
            borderColor: 'rgba(226, 177, 68, 0.5)',
            color: '#e2b144',
            fontWeight: 600,
            boxShadow: '0 4px 16px rgba(0,0,0,0.45)',
          }}
          onClick={() => handleToggleTimeline(true)}
        >
          {currentYear} · {pickText(lang, '展开时间标尺 ▲', 'Show Timeline ▲')}
        </button>
      )}

      {showExplorer && (
        <ExplorerModal
          atlas={atlas}
          eraIndex={eraIndex}
          currentYear={currentYear}
          lang={lang}
          onClose={() => setShowExplorer(false)}
          onJumpToHub={handleJumpToHub}
          onInspectTrade={handleInspectTrade}
        />
      )}

      {showProvenance && (
        <ProvenanceModal audit={audit} lang={lang} onClose={() => setShowProvenance(false)} />
      )}

      {selectedPowerPlant && (
        <PowerPlantModal
          plant={selectedPowerPlant.plant}
          iso3={selectedPowerPlant.iso3}
          atlas={atlas}
          reportsIndex={reportsIndex}
          currentYear={currentYear}
          lang={lang}
          onClose={() => setSelectedPowerPlant(null)}
          onLocateOnMap={(lat, lon) => {
            const [wx, wy] = latlonToWorld(lat, lon);
            flyTo(wx, wy, 7200);
          }}
          onOpenCountryReport={(iso3, tab) => {
            setActiveReportModal({ iso3, tab });
          }}
          onOpenAuth={(reason) => {
            setAuthModalReason(reason ?? null);
            setShowAuthModal(true);
          }}
        />
      )}

      {activeReportModal && (
        <CountryReportModal
          iso3={activeReportModal.iso3}
          initialTab={activeReportModal.tab ?? 'dashboard'}
          lang={lang}
          onClose={() => setActiveReportModal(null)}
          onOpenAuth={(reason) => {
            setAuthModalReason(reason ?? null);
            setShowAuthModal(true);
          }}
          onFlyToBookmark={(bm: RegionalBookmark) => {
            setLens('energy');
            setPowerFuelFilter(bm.fuel_filter);
            const [wx, wy] = latlonToWorld(bm.lat, bm.lon);
            flyTo(wx, wy, bm.zoom);
          }}
          onLocateProject={(proj: LinkedReportProject) => {
            setLens('energy');
            const [wx, wy] = latlonToWorld(proj.lat, proj.lon);
            flyTo(wx, wy, 7400);
          }}
        />
      )}

      {showAuthModal && (
        <AuthModal
          lang={lang}
          reason={authModalReason}
          onClose={() => setShowAuthModal(false)}
        />
      )}
    </div>
  );
};

export default App;
