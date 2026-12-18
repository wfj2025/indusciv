import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Compass,
  Crown,
  FileText,
  GitCompareArrows,
  LayoutDashboard,
  MapPin,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_POWER_TIMELINE_YEARS,
  getNodeFuelView,
  getPlantLifecycleAtYear,
  loadClusterPlants,
  plantMatchesFuelFilter,
  type AnnualTradeQueryResult,
  type PlantLifecycleStatus,
} from '../data/loader';
import type { CountryReportSummary, RegionalBookmark, ReportsIndex } from '../data/reports';
import {
  cleanHubDisplayName,
  getHubIndustryRole,
  getHubIndustryScore,
} from '../data/industryRoles';
import {
  CHAIN_HS_SUBGROUPS,
  FULL_HS_CHAPTERS,
  getChaptersForChain,
} from '../data/hsTaxonomy';
import { TradeTreemap } from './TradeTreemap';
import {
  DISTRICT_LABELS,
  DRIVER_META,
  FLOW_TYPE_META,
  FUEL_LABELS,
  LIFECYCLE_LABELS,
  POWER_FILTER_META,
  UI_TEXT,
  UNIDO_SECTOR_META,
  YIELD_META,
  formatCapacityMw,
  formatPopulation,
  pickText,
} from '../i18n/translations';
import { ShockWorkbench } from './ShockWorkbench';
import type { ShockConfig, ShockResult, TargetImporter } from '../utils/shockEngine';
import type {
  AtlasData,
  ChainId,
  ComtradeCorridor,
  IndustrialHub,
  Lang,
  LensId,
  MigrationArc,
  PowerFuelFilter,
  PowerNode,
  PowerPlantDetail,
} from '../types/atlas';

const PLANT_STATUS_META: Record<PlantLifecycleStatus, { zh: string; en: string; color: string }> = {
  operating: { zh: '运营中', en: 'Operating', color: '#3ba57a' },
  building: { zh: '建设中', en: 'Building', color: '#e2b144' },
  aging: { zh: '超龄/拟退役', en: 'Aging/Retire', color: '#d97742' },
  planned: { zh: '尚未开建', en: 'Pre-Build', color: '#687686' },
};

function formatCoord(lat: number | null | undefined, lon: number | null | undefined): string | null {
  if (lat == null || lon == null) return null;
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(3)}°${ns}, ${Math.abs(lon).toFixed(3)}°${ew}`;
}

interface CountryPowerDossierProps {
  atlas: AtlasData;
  iso3: string;
  countryReport?: CountryReportSummary | null;
  powerNodes: PowerNode[];
  timelineYears: number[];
  powerFuelFilter: PowerFuelFilter;
  currentYear: number;
  lang: Lang;
  onClose: () => void;
  onSelectPowerNode: (nodeId: number) => void;
  onFlyToPoint: (x: number, y: number, zoom: number) => void;
  onOpenCountryReport?: (iso3: string, tab?: 'dashboard' | 'report' | 'projects') => void;
  onFlyToReportBookmark?: (bm: RegionalBookmark) => void;
}

const CountryPowerDossier: React.FC<CountryPowerDossierProps> = ({
  atlas,
  iso3,
  countryReport,
  powerNodes,
  timelineYears,
  powerFuelFilter,
  currentYear,
  lang,
  onClose,
  onSelectPowerNode,
  onFlyToPoint,
  onOpenCountryReport,
  onFlyToReportBookmark,
}) => {
  const [query, setQuery] = useState<string>('');
  const [limit, setLimit] = useState<number>(30);

  useEffect(() => {
    setQuery('');
    setLimit(30);
  }, [iso3, powerFuelFilter]);

  const cProf = atlas.countries[iso3];
  const countryLabel = cProf ? `${pickText(lang, cProf.name_zh, cProf.name_en)} (${iso3})` : iso3;
  const filterMeta = POWER_FILTER_META[powerFuelFilter] ?? POWER_FILTER_META.all;

  const countryNodes = useMemo(() => {
    return powerNodes
      .filter((n) => n.iso3 === iso3)
      .map((n) => ({ node: n, view: getNodeFuelView(n, powerFuelFilter, currentYear, timelineYears) }))
      .filter((item) => item.view.totalMw > 0)
      .sort((a, b) => b.view.totalMw - a.view.totalMw);
  }, [powerNodes, iso3, powerFuelFilter, currentYear, timelineYears]);

  const filteredNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countryNodes;
    return countryNodes.filter(({ node }) =>
      node.plants.some((p) => p.name.toLowerCase().includes(q) || (p.owner && p.owner.toLowerCase().includes(q)))
    );
  }, [countryNodes, query]);

  const totalMw = countryNodes.reduce((s, item) => s + item.view.totalMw, 0);
  const activeMw = countryNodes.reduce((s, item) => s + (item.view.isBuilding ? 0 : item.view.activeMw), 0);
  const totalPlants = countryNodes.reduce((s, item) => s + item.node.count, 0);
  const activeNodesCnt = countryNodes.filter((item) => item.view.visible).length;

  return (
    <aside className="right-drawer" aria-label="National Power Grid Nodes">
      <div className="drawer-header">
        <div>
          <div className="drawer-kicker" style={{ color: filterMeta.color, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Zap size={12} />
            {pickText(lang, '国家电力节点总览', 'National Power Grid Overview')} · {pickText(lang, filterMeta.zh, filterMeta.en)} · {currentYear}
          </div>
          <h2 className="drawer-title">{countryLabel}</h2>
          <p className="drawer-subtitle">
            {pickText(
              lang,
              '点击下方任意电力节点，飞跃至地图并展开该节点全部单座电厂档案',
              'Click any power node below to fly to it and inspect all individual power plants'
            )}
          </p>
        </div>
        <button className="icon-close-btn" onClick={onClose} aria-label="Close">
          <X size={15} />
        </button>
      </div>

      <div className="drawer-section" style={{ borderTop: 'none', paddingTop: 6 }}>
        <div className="stat-grid">
          <div className="stat-cell">
            <div className="stat-cell-label">{pickText(lang, `${currentYear} 在运 / 总装机`, `${currentYear} Active / Total`)}</div>
            <div className="stat-cell-value tabular" style={{ color: '#e2b144' }}>
              {formatCapacityMw(activeMw)}
              <span style={{ fontSize: 10.5, color: '#687686', fontWeight: 400 }}> / {formatCapacityMw(totalMw)}</span>
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-cell-label">{pickText(lang, '电力节点 / 收录电厂', 'Grid Nodes / Plants')}</div>
            <div className="stat-cell-value tabular">
              {activeNodesCnt}/{countryNodes.length} · {totalPlants.toLocaleString()} {pickText(lang, '座', 'pts')}
            </div>
          </div>
          {cProf?.latest.elec_twh != null && (
            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, '全国年发电量 (OWID)', 'National Elec (OWID)')}</div>
              <div className="stat-cell-value tabular">
                {Math.round(cProf.latest.elec_twh).toLocaleString()} TWh
              </div>
            </div>
          )}
          {cProf?.latest.low_carbon_pct != null && (
            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, '全国低碳电力占比', 'National Clean %')}</div>
              <div className="stat-cell-value tabular" style={{ color: '#3ba57a' }}>
                {cProf.latest.low_carbon_pct}%
              </div>
            </div>
          )}
        </div>
      </div>

      {countryReport && onOpenCountryReport && (
        <div className="drawer-section">
          <div
            className="stat-cell"
            style={{
              borderLeft: '3px solid #e2b144',
              background: 'linear-gradient(135deg, rgba(226,177,68,0.10), rgba(18,28,46,0.92))',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#fde68a', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <BookOpen size={12} />
                {pickText(lang, '出海电力行业研报与交互看板', 'Power Sector Market-Entry Report')}
              </span>
              <span style={{ fontSize: 10, color: '#94a3b8' }}>
                {countryReport.chapter_count} {pickText(lang, '章', 'ch')} · {countryReport.project_count} {pickText(lang, '标杆案例', 'cases')}
              </span>
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#edf2f7', lineHeight: 1.35 }}>
              {pickText(lang, countryReport.title_zh, countryReport.title_en)}
            </div>
            <div style={{ fontSize: 11, color: '#9ba8b6', lineHeight: 1.45 }}>
              {pickText(lang, countryReport.subtitle_zh, countryReport.subtitle_en)}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 2 }}>
              <button
                type="button"
                className="btn-editorial active"
                style={{ height: 28, fontSize: 11, justifyContent: 'center' }}
                onClick={() => onOpenCountryReport(iso3, 'dashboard')}
              >
                <LayoutDashboard size={12} />
                {pickText(lang, '全景看板 (HTML)', 'HTML Dashboard')}
              </button>
              <button
                type="button"
                className="btn-editorial"
                style={{ height: 28, fontSize: 11, justifyContent: 'center', borderColor: 'rgba(226,177,68,0.45)', color: '#fde68a' }}
                onClick={() => onOpenCountryReport(iso3, 'report')}
              >
                <FileText size={12} />
                {pickText(lang, '研报全文 (Pro)', 'Full Report (Pro)')}
              </button>
            </div>

            <button
              type="button"
              className="btn-editorial"
              style={{ height: 26, fontSize: 11, justifyContent: 'center' }}
              onClick={() => onOpenCountryReport(iso3, 'projects')}
            >
              <Crown size={11} style={{ color: '#e2b144' }} />
              {pickText(lang, `查看 ${countryReport.project_count} 个标杆电站案例与区域打法`, `View ${countryReport.project_count} Cases & Strategy`)}
            </button>

            {countryReport.regional_bookmarks.length > 0 && onFlyToReportBookmark && (
              <div style={{ marginTop: 4, paddingTop: 6, borderTop: '1px solid rgba(226,232,240,0.08)' }}>
                <div style={{ fontSize: 10, color: '#687686', marginBottom: 4 }}>
                  {pickText(lang, '研报分区域一键飞跃：', 'Report Regional Fly-To:')}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {countryReport.regional_bookmarks.map((bm) => (
                    <button
                      key={bm.id}
                      type="button"
                      className="btn-editorial"
                      style={{ height: 22, fontSize: 10, padding: '0 6px' }}
                      onClick={() => onFlyToReportBookmark(bm)}
                    >
                      <MapPin size={10} style={{ color: '#3ba57a' }} />
                      {pickText(lang, bm.tag_zh, bm.tag_en)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="drawer-section">
        <div className="drawer-section-label">
          {pickText(lang, `本国全部电力节点 (${filteredNodes.length} 个，按装机降序)`, `All National Power Nodes (${filteredNodes.length})`)}
        </div>

        {countryNodes.length === 0 ? (
          <p className="story-copy" style={{ fontSize: 12 }}>
            {pickText(
              lang,
              'WRI Global Power Plant Database v1.3 未单独收录该国家/地区的电厂坐标（部分地区如香港被合并统计或暂缺）。',
              'No georeferenced power plants recorded for this territory in WRI Global Power Plant Database v1.3.'
            )}
          </p>
        ) : (
          <>
            {countryNodes.length > 8 && (
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(30);
                }}
                placeholder={pickText(lang, '按节点内主力电厂名称筛选…', 'Filter nodes by major plant name…')}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  height: 28,
                  padding: '0 9px',
                  marginBottom: 10,
                  borderRadius: 4,
                  border: '1px solid rgba(226,232,240,0.14)',
                  background: '#0c1219',
                  color: '#edeae4',
                  fontSize: 11.5,
                }}
              />
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {filteredNodes.slice(0, limit).map(({ node: nd, view }, idx) => {
                const matchedTop =
                  powerFuelFilter === 'all'
                    ? nd.plants[0]
                    : nd.plants.find((p) => plantMatchesFuelFilter(p.fuel, powerFuelFilter)) ?? nd.plants[0];
                const topName = matchedTop?.name ?? pickText(lang, '电厂集群', 'Power Cluster');
                const isUnbuilt = !view.visible;
                const otherPct = Math.max(0, 100 - nd.clean_pct - nd.coal_pct);
                return (
                  <button
                    key={nd.id}
                    className="flow-link-btn"
                    style={{ opacity: isUnbuilt ? 0.55 : 1 }}
                    onClick={() => {
                      onFlyToPoint(nd.x, nd.y, 3400);
                      onSelectPowerNode(nd.id);
                    }}
                  >
                    <div className="flow-link-top">
                      <span style={{ color: '#edeae4', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 215 }}>
                        {idx + 1}. {topName}
                        {nd.count > 1 ? ` ${pickText(lang, `等 ${nd.count} 座`, `+${nd.count - 1}`)}` : ''}
                      </span>
                      <span className="tabular" style={{ color: filterMeta.color, flexShrink: 0 }}>
                        {formatCapacityMw(view.totalMw)}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#9ba8b6', marginTop: 4 }}>
                      <span className="tabular">
                        {isUnbuilt
                          ? pickText(lang, `${currentYear} 未建 (首批 ${view.firstYear})`, `Pre-${view.firstYear}`)
                          : view.isBuilding
                            ? pickText(lang, `${currentYear} 建设中`, `${currentYear} Building`)
                            : `${currentYear} ${pickText(lang, '在运', 'Active')} ${formatCapacityMw(view.activeMw)}`}
                      </span>
                      <span className="tabular">
                        <span style={{ color: '#3ba57a' }}>{pickText(lang, '低碳', 'Clean')} {nd.clean_pct}%</span>
                        {' · '}
                        <span style={{ color: '#e06c38' }}>{pickText(lang, '煤', 'Coal')} {nd.coal_pct}%</span>
                      </span>
                    </div>
                    <div style={{ height: 4, borderRadius: 2, overflow: 'hidden', display: 'flex', background: '#0c1219', marginTop: 5 }}>
                      {nd.clean_pct > 0 && <div style={{ width: `${nd.clean_pct}%`, background: '#3ba57a' }} />}
                      {otherPct > 0 && <div style={{ width: `${otherPct}%`, background: '#5b9bd5' }} />}
                      {nd.coal_pct > 0 && <div style={{ width: `${nd.coal_pct}%`, background: '#e06c38' }} />}
                    </div>
                  </button>
                );
              })}
            </div>

            {filteredNodes.length > limit && (
              <button
                className="btn-editorial"
                style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}
                onClick={() => setLimit((v) => v + 30)}
              >
                {pickText(
                  lang,
                  `展开更多电力节点（剩余 ${filteredNodes.length - limit} 个）`,
                  `Show more nodes (${filteredNodes.length - limit} remaining)`
                )}
              </button>
            )}
          </>
        )}
      </div>
    </aside>
  );
};

interface PowerClusterDossierProps {
  atlas: AtlasData;
  node: PowerNode;
  timelineYears: number[];
  powerFuelFilter: PowerFuelFilter;
  currentYear: number;
  lang: Lang;
  onClose: () => void;
  onBackToCountry?: (iso3: string) => void;
  onSelectPowerPlant?: (plant: PowerPlantDetail, iso3?: string) => void;
}

const PowerClusterDossier: React.FC<PowerClusterDossierProps> = ({
  atlas,
  node,
  timelineYears,
  powerFuelFilter,
  currentYear,
  lang,
  onClose,
  onBackToCountry,
  onSelectPowerPlant,
}) => {
  const [fullPlants, setFullPlants] = useState<PowerPlantDetail[] | null>(null);
  const [loadingFull, setLoadingFull] = useState<boolean>(false);
  const [fuelFilter, setFuelFilter] = useState<PowerFuelFilter>(powerFuelFilter);
  const [statusFilter, setStatusFilter] = useState<'all' | PlantLifecycleStatus>('all');
  const [query, setQuery] = useState<string>('');
  const [visibleLimit, setVisibleLimit] = useState<number>(30);

  useEffect(() => {
    setFuelFilter(powerFuelFilter);
  }, [powerFuelFilter]);

  useEffect(() => {
    setFuelFilter(powerFuelFilter);
    setStatusFilter('all');
    setQuery('');
    setVisibleLimit(30);
    setFullPlants(null);

    let cancelled = false;
    setLoadingFull(true);
    loadClusterPlants(node.id).then((list) => {
      if (cancelled) return;
      if (list && list.length > 0) {
        setFullPlants(list);
      }
      setLoadingFull(false);
    });
    return () => {
      cancelled = true;
    };
  }, [node, powerFuelFilter]);

  const activePlants = fullPlants ?? node.plants;

  const statusCounts = useMemo(() => {
    const counts: Record<PlantLifecycleStatus, number> = { operating: 0, building: 0, aging: 0, planned: 0 };
    for (const p of activePlants) {
      counts[getPlantLifecycleAtYear(p, currentYear).status] += 1;
    }
    return counts;
  }, [activePlants, currentYear]);

  const fuelCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of activePlants) {
      map.set(p.fuel, (map.get(p.fuel) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [activePlants]);

  const filteredPlants = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activePlants.filter((p) => {
      if (fuelFilter !== 'all' && !plantMatchesFuelFilter(p.fuel, fuelFilter)) return false;
      if (statusFilter !== 'all' && getPlantLifecycleAtYear(p, currentYear).status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.owner && p.owner.toLowerCase().includes(q)) ||
        (p.source && p.source.toLowerCase().includes(q))
      );
    });
  }, [activePlants, fuelFilter, statusFilter, currentYear, query]);

  const cProf = node.iso3 ? atlas.countries[node.iso3] : null;
  const countryShort = cProf ? pickText(lang, cProf.name_zh, cProf.name_en) : node.iso3;
  const countryLabel = cProf
    ? `${pickText(lang, cProf.name_zh, cProf.name_en)} (${node.iso3})`
    : node.iso3 || pickText(lang, '全球电网节点', 'Global Grid Node');
  const otherPct = Math.max(0, 100 - node.clean_pct - node.coal_pct);
  const showingAll = activePlants.length >= node.count;
  const displayed = filteredPlants.slice(0, visibleLimit);
  const nodeView = getNodeFuelView(node, fuelFilter, currentYear, timelineYears);
  const activeMw = nodeView.activeMw;

  return (
    <aside className="right-drawer" aria-label="WRI Power Plant Cluster Dossier">
      <div className="drawer-header">
        <div>
          {node.iso3 && onBackToCountry && (
            <button
              className="btn-editorial"
              style={{ height: 22, fontSize: 10.5, padding: '0 7px', marginBottom: 6 }}
              onClick={() => onBackToCountry(node.iso3)}
            >
              <ArrowLeft size={11} />
              {pickText(lang, `返回 ${countryShort} 全部电力节点`, `All ${countryShort} Power Nodes`)}
            </button>
          )}
          <div className="drawer-kicker" style={{ color: '#3ba57a', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Zap size={12} />
            {UI_TEXT.powerDossier[lang]} · {currentYear}
          </div>
          <h2 className="drawer-title">
            {countryLabel} · {node.count} {pickText(lang, '座电厂', 'Plants')}
          </h2>
          <p className="drawer-subtitle">
            {pickText(
              lang,
              'GEM GIPT + WRI v1.3 全量单厂与机组档案（点击任意电厂卡片查看完整详情）',
              'GEM GIPT + WRI v1.3 full plant & unit records (click any plant card for full dossier)'
            )}
          </p>
        </div>
        <button className="icon-close-btn" onClick={onClose} aria-label="Close">
          <X size={15} />
        </button>
      </div>

      <div className="drawer-section" style={{ borderTop: 'none', paddingTop: 6 }}>
        <div className="stat-grid">
          <div className="stat-cell">
            <div className="stat-cell-label">{pickText(lang, `${currentYear} 在运 / 总装机`, `${currentYear} Active / Total`)}</div>
            <div className="stat-cell-value tabular" style={{ color: '#e2b144' }}>
              {formatCapacityMw(activeMw)}
              <span style={{ fontSize: 10.5, color: '#687686', fontWeight: 400 }}> / {formatCapacityMw(node.mw)}</span>
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-cell-label">{pickText(lang, '收录电厂数量', 'Plants in Cluster')}</div>
            <div className="stat-cell-value tabular">
              {node.count} {pickText(lang, '座', 'units')}
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-cell-label">{pickText(lang, '低碳装机占比', 'Low-Carbon Share')}</div>
            <div className="stat-cell-value tabular" style={{ color: '#3ba57a' }}>
              {node.clean_pct}%
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-cell-label">{pickText(lang, '煤电装机占比', 'Coal Share')}</div>
            <div className="stat-cell-value tabular" style={{ color: '#e06c38' }}>
              {node.coal_pct}%
            </div>
          </div>
        </div>

        {/* Cluster Fuel Mix Bar */}
        <div style={{ marginTop: 10 }}>
          <div style={{ height: 8, borderRadius: 3, overflow: 'hidden', display: 'flex', background: '#0c1219' }}>
            {node.clean_pct > 0 && <div style={{ width: `${node.clean_pct}%`, background: '#3ba57a' }} />}
            {otherPct > 0 && <div style={{ width: `${otherPct}%`, background: '#5b9bd5' }} />}
            {node.coal_pct > 0 && <div style={{ width: `${node.coal_pct}%`, background: '#e06c38' }} />}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#9ba8b6', marginTop: 4 }}>
            <span style={{ color: '#3ba57a' }}>{pickText(lang, '低碳', 'Clean')} {node.clean_pct}%</span>
            <span style={{ color: '#5b9bd5' }}>{pickText(lang, '气/油/混合', 'Gas/Oil')} {otherPct}%</span>
            <span style={{ color: '#e06c38' }}>{pickText(lang, '煤电', 'Coal')} {node.coal_pct}%</span>
          </div>
        </div>

        {/* Lifecycle Status Filter Strip at currentYear */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 10 }}>
          <button
            className={`btn-editorial ${statusFilter === 'all' ? 'active' : ''}`}
            style={{ height: 22, fontSize: 10.5, padding: '0 7px' }}
            onClick={() => setStatusFilter('all')}
          >
            {currentYear} {pickText(lang, '全部状态', 'All')} ({activePlants.length})
          </button>
          {(['operating', 'building', 'aging', 'planned'] as PlantLifecycleStatus[]).map((st) => {
            if (statusCounts[st] === 0) return null;
            const meta = PLANT_STATUS_META[st];
            return (
              <button
                key={st}
                className={`btn-editorial ${statusFilter === st ? 'active' : ''}`}
                style={{ height: 22, fontSize: 10.5, padding: '0 7px' }}
                onClick={() => setStatusFilter(st)}
              >
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: meta.color }} />
                {pickText(lang, meta.zh, meta.en)} ({statusCounts[st]})
              </button>
            );
          })}
        </div>
      </div>

      <div className="drawer-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div className="drawer-section-label" style={{ marginBottom: 0 }}>
            {showingAll
              ? pickText(lang, `全部电厂明细 (${filteredPlants.length}/${node.count} 座)`, `All Plants (${filteredPlants.length}/${node.count})`)
              : pickText(lang, `主要电厂明细 (前 ${activePlants.length}/${node.count} 座)`, `Top Plants (${activePlants.length}/${node.count})`)}
          </div>
          {loadingFull && (
            <span style={{ fontSize: 10.5, color: '#e2b144' }}>
              {pickText(lang, '加载全量明细中…', 'Loading all…')}
            </span>
          )}
        </div>

        {/* Search & Fuel Filter for clusters with >5 plants */}
        {activePlants.length > 5 && (
          <div style={{ marginBottom: 10, display: 'flex', flexDirection: 'column', gap: 7 }}>
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleLimit(30);
              }}
              placeholder={pickText(lang, '筛选电厂名称、运营方或数据源…', 'Filter plant name, owner, or source…')}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                height: 28,
                padding: '0 9px',
                borderRadius: 4,
                border: '1px solid rgba(226,232,240,0.14)',
                background: '#0c1219',
                color: '#edeae4',
                fontSize: 11.5,
              }}
            />
            {fuelCounts.length > 1 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                <button
                  className={`btn-editorial ${fuelFilter === 'all' ? 'active' : ''}`}
                  style={{ height: 22, fontSize: 10.5, padding: '0 7px' }}
                  onClick={() => {
                    setFuelFilter('all');
                    setVisibleLimit(30);
                  }}
                >
                  {pickText(lang, '全燃料', 'All Fuels')} ({activePlants.length})
                </button>
                {fuelCounts.map(([fk, cnt]) => {
                  const fm = FUEL_LABELS[fk] ?? FUEL_LABELS.other;
                  return (
                    <button
                      key={fk}
                      className={`btn-editorial ${fuelFilter === fk ? 'active' : ''}`}
                      style={{ height: 22, fontSize: 10.5, padding: '0 7px' }}
                      onClick={() => {
                        setFuelFilter(fk as PowerFuelFilter);
                        setVisibleLimit(30);
                      }}
                    >
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: fm.color }} />
                      {pickText(lang, fm.zh, fm.en)} ({cnt})
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {displayed.map((pl, idx) => {
            const fm = FUEL_LABELS[pl.fuel] ?? FUEL_LABELS.other;
            const sharePct = node.mw > 0 ? Math.min(100, (pl.mw / node.mw) * 100) : 0;
            const coord = formatCoord(pl.lat, pl.lon);
            const lc = getPlantLifecycleAtYear(pl, currentYear);
            const stMeta = PLANT_STATUS_META[lc.status];
            const originTag =
              pl.origin === 'both'
                ? { label: 'GEM+WRI', color: '#38bdf8' }
                : pl.origin === 'gem'
                ? { label: 'GEM', color: '#3ba57a' }
                : { label: 'WRI', color: '#e2b144' };
            const unitCnt = pl.unit_count ?? pl.units?.length ?? 0;
            return (
              <button
                key={`${pl.gem_id ?? pl.gppd_id ?? pl.name}-${idx}`}
                type="button"
                onClick={() => onSelectPowerPlant?.(pl, node.iso3)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  cursor: 'pointer',
                  padding: '9px 10px',
                  borderRadius: 5,
                  background: '#16202b',
                  border: '1px solid rgba(226,232,240,0.11)',
                  opacity: lc.status === 'planned' ? 0.68 : 1,
                  transition: 'border-color 0.15s ease, background 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: '#edeae4' }}>
                    {idx + 1}. {pl.name}
                  </span>
                  <span
                    className="tabular"
                    style={{ fontSize: 12, fontWeight: 700, color: fm.color, flexShrink: 0 }}
                  >
                    {formatCapacityMw(pl.mw)}
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginTop: 4,
                    fontSize: 11,
                    color: '#9ba8b6',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: fm.color }} />
                    <span style={{ color: '#cdd6df' }}>{pickText(lang, fm.zh, fm.en)}</span>
                    <span
                      style={{
                        fontSize: 10,
                        padding: '1px 5px',
                        borderRadius: 3,
                        background: 'rgba(255,255,255,0.05)',
                        color: stMeta.color,
                        fontWeight: 600,
                      }}
                    >
                      {pickText(lang, stMeta.zh, stMeta.en)}
                    </span>
                    <span
                      style={{
                        fontSize: 9.5,
                        padding: '1px 4px',
                        borderRadius: 3,
                        background: `${originTag.color}1a`,
                        color: originTag.color,
                        fontWeight: 600,
                      }}
                    >
                      {originTag.label}
                    </span>
                    {unitCnt > 1 && (
                      <span
                        style={{
                          fontSize: 9.5,
                          padding: '1px 4px',
                          borderRadius: 3,
                          background: 'rgba(226,232,240,0.08)',
                          color: '#cdd6df',
                        }}
                      >
                        {unitCnt} {pickText(lang, '机组', 'units')}
                      </span>
                    )}
                  </span>
                  <span className="tabular" style={{ color: '#687686', flexShrink: 0 }}>
                    {pl.year ? `${pl.year_est ? '~' : ''}${pl.year}` : '—'}
                    {pl.year_est ? pickText(lang, ' 估', ' est') : ''}
                    {' → '}
                    {pl.retire_year ?? lc.retireYear}
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '3px 10px',
                    marginTop: 4,
                    fontSize: 10.5,
                    color: '#8a99a8',
                  }}
                >
                  <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '3px 10px' }}>
                    {pl.gen_gwh != null && (
                      <span className="tabular">
                        {pickText(lang, '年发电', 'Gen')}:{' '}
                        <strong style={{ color: '#cdd6df', fontWeight: 600 }}>
                          {pl.gen_gwh >= 1000
                            ? `${(pl.gen_gwh / 1000).toFixed(2)} TWh`
                            : `${pl.gen_gwh.toLocaleString()} GWh`}
                        </strong>
                      </span>
                    )}
                    {pl.tech && <span style={{ color: '#9ba8b6' }}>{pl.tech}</span>}
                    {coord && <span className="tabular">{coord}</span>}
                  </span>
                  <span style={{ color: '#e2b144', fontWeight: 600, fontSize: 10.5 }}>
                    {pickText(lang, '详情 →', 'Details →')}
                  </span>
                </div>

                {(pl.owner || pl.source) && (
                  <div
                    style={{
                      marginTop: 3,
                      fontSize: 10.5,
                      color: '#687686',
                      lineHeight: 1.35,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {pl.owner ? `${pickText(lang, '运营方', 'Owner')}: ${pl.owner}` : ''}
                    {pl.owner && pl.source ? ' · ' : ''}
                    {pl.source ? `${pickText(lang, '来源', 'Source')}: ${pl.source}` : ''}
                  </div>
                )}

                <div className="bar-track" style={{ height: 4, marginTop: 6 }}>
                  <div className="bar-fill" style={{ width: `${sharePct}%`, background: fm.color }} />
                </div>
              </button>
            );
          })}
        </div>

        {filteredPlants.length > visibleLimit && (
          <button
            className="btn-editorial"
            style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}
            onClick={() => setVisibleLimit((v) => v + 30)}
          >
            {pickText(
              lang,
              `加载更多电厂（剩余 ${filteredPlants.length - visibleLimit} 座）`,
              `Load more plants (${filteredPlants.length - visibleLimit} remaining)`
            )}
          </button>
        )}

        {!showingAll && !loadingFull && (
          <div style={{ marginTop: 8, fontSize: 11, color: '#687686' }}>
            {pickText(
              lang,
              '注：离线单文件模式仅内嵌每集群前 5 座电厂；通过本地服务访问可查看全部电厂明细。',
              'Note: Offline standalone mode embeds top 5 plants per cluster; run via local server for full archive.'
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

interface RightDrawerProps {
  atlas: AtlasData;
  powerNodes: PowerNode[];
  powerTimelineYears?: number[];
  powerFuelFilter: PowerFuelFilter;
  eraIndex: number;
  currentYear: number;
  lens: LensId;
  lang: Lang;
  cumulativeTrails: boolean;
  tradeYear: 2010 | 2023;
  tradeChainFilter: 'all' | ChainId;
  overlayTrade: boolean;
  tradeHsFilter: string;
  tradeFocusCountry: string | null;
  tradeDirection: 'both' | 'export' | 'import';
  annualTradeResult: AnnualTradeQueryResult;
  countryBasketTotals: Partial<Record<ChainId, number>>;
  checkedTradeIds: Set<string> | null;
  shockConfig: ShockConfig;
  shockResult: ShockResult | null;
  selectedHub: IndustrialHub | null;
  compareHub: IndustrialHub | null;
  selectedArc: MigrationArc | null;
  selectedTrade: ComtradeCorridor | null;
  selectedPowerNode: PowerNode | null;
  selectedPowerCountryIso: string | null;
  onCloseSelection: () => void;
  onSelectEra: (idx: number) => void;
  onSelectHub: (hubId: string) => void;
  onSelectCompareHub: (hubId: string | null) => void;
  onSelectArc: (arcId: string) => void;
  onSelectTrade: (tradeId: string | null) => void;
  onSelectPowerNode: (nodeId: number | null) => void;
  onSelectPowerCountry: (iso3: string | null) => void;
  onSelectPowerPlant?: (plant: PowerPlantDetail, iso3?: string) => void;
  reportsIndex?: ReportsIndex | null;
  onOpenCountryReport?: (iso3: string, tab?: 'dashboard' | 'report' | 'projects') => void;
  onFlyToReportBookmark?: (bm: RegionalBookmark) => void;
  onToggleOverlayTrade: () => void;
  onChangeTradeHsFilter: (hs: string) => void;
  onSelectTradeFocusCountry: (iso3: string | null) => void;
  onChangeTradeDirection: (dir: 'both' | 'export' | 'import') => void;
  onToggleTradeCheck: (flowId: string) => void;
  onBatchTradeCheck: (mode: 'top15' | 'clear' | 'auto') => void;
  onSelectTreemapChain: (chain: ChainId) => void;
  onChangeShockConfig: (cfg: ShockConfig) => void;
  onLaunchCorridorShock: (exporter: string, importer: TargetImporter, chain: ChainId) => void;
  onFlyToHub: (hub: IndustrialHub) => void;
  onFlyToPoint: (x: number, y: number, zoom: number) => void;
}

const ERA_MATCHUPS: Record<number, { a: string; b: string; zh: string; en: string }[]> = {
  0: [
    { a: 'manchester', b: 'london', zh: '曼彻斯特 vs 伦敦', en: 'Manchester vs London' },
    { a: 'birmingham', b: 'lyon_lille', zh: '伯明翰 vs 里昂-里尔', en: 'Birmingham vs Lyon–Lille' },
    { a: 'glasgow', b: 'wallonia', zh: '格拉斯哥 vs 瓦隆', en: 'Glasgow vs Wallonia' },
    { a: 'new_england', b: 'manchester', zh: '新英格兰 vs 曼彻斯特', en: 'New England vs Manchester' },
  ],
  1: [
    { a: 'ruhr', b: 'pittsburgh', zh: '鲁尔区 vs 匹兹堡', en: 'Ruhr vs Pittsburgh' },
    { a: 'detroit', b: 'berlin_brandenburg', zh: '底特律 vs 柏林', en: 'Detroit vs Berlin' },
    { a: 'osaka_kobe', b: 'manchester', zh: '大阪-神户 vs 曼彻斯特', en: 'Osaka vs Manchester' },
    { a: 'chicago', b: 'rotterdam', zh: '芝加哥 vs 鹿特丹', en: 'Chicago vs Rotterdam' },
  ],
  2: [
    { a: 'detroit', b: 'toyota_nagoya', zh: '底特律 vs 丰田市', en: 'Detroit vs Toyota City' },
    { a: 'tokyo_yokohama', b: 'ruhr', zh: '东京湾 vs 鲁尔区', en: 'Tokyo Bay vs Ruhr' },
    { a: 'ulsan_pohang', b: 'osaka_kobe', zh: '蔚山-浦项 vs 大阪', en: 'Ulsan vs Osaka' },
    { a: 'silicon_valley', b: 'new_england', zh: '硅谷 vs 波士顿', en: 'Silicon Valley vs Boston' },
  ],
  3: [
    { a: 'shenzhen_dongguan', b: 'detroit', zh: '深圳 vs 底特律', en: 'Shenzhen vs Detroit' },
    { a: 'shanghai_suzhou', b: 'tokyo_yokohama', zh: '上海-苏州 vs 东京湾', en: 'Shanghai vs Tokyo Bay' },
    { a: 'hsinchu_tainan', b: 'silicon_valley', zh: '新竹 vs 硅谷', en: 'Hsinchu vs Silicon Valley' },
    { a: 'manchester', b: 'dhaka', zh: '曼彻斯特 vs 达卡', en: 'Manchester vs Dhaka' },
  ],
  4: [
    { a: 'hsinchu_tainan', b: 'phoenix', zh: '新竹 vs 凤凰城', en: 'Hsinchu vs Phoenix' },
    { a: 'ningde_changzhou', b: 'stuttgart_munich', zh: '宁德-常州 vs 斯图加特', en: 'Ningde vs Stuttgart' },
    { a: 'shenzhen_dongguan', b: 'detroit', zh: '深圳 vs 底特律', en: 'Shenzhen vs Detroit' },
    { a: 'morowali_sulawesi', b: 'pilbara_perth', zh: '莫罗瓦利 vs 皮尔巴拉', en: 'Morowali vs Pilbara' },
  ],
};

export const RightDrawer: React.FC<RightDrawerProps> = ({
  atlas,
  powerNodes,
  powerTimelineYears,
  powerFuelFilter,
  eraIndex,
  currentYear,
  lens,
  lang,
  cumulativeTrails,
  tradeYear,
  tradeChainFilter,
  overlayTrade,
  tradeHsFilter,
  tradeFocusCountry,
  tradeDirection,
  annualTradeResult,
  countryBasketTotals,
  checkedTradeIds,
  shockConfig,
  shockResult,
  selectedHub,
  compareHub,
  selectedArc,
  selectedTrade,
  selectedPowerNode,
  selectedPowerCountryIso,
  onCloseSelection,
  onSelectEra,
  onSelectHub,
  onSelectCompareHub,
  onSelectArc,
  onSelectTrade,
  onSelectPowerNode,
  onSelectPowerCountry,
  onSelectPowerPlant,
  reportsIndex,
  onOpenCountryReport,
  onFlyToReportBookmark,
  onToggleOverlayTrade,
  onChangeTradeHsFilter,
  onSelectTradeFocusCountry,
  onChangeTradeDirection,
  onToggleTradeCheck,
  onBatchTradeCheck,
  onSelectTreemapChain,
  onChangeShockConfig,
  onLaunchCorridorShock,
  onFlyToHub,
  onFlyToPoint,
}) => {
  const hubMap = new Map(atlas.hubs.map((h) => [h.id, h]));
  const chainMap = new Map(atlas.chains.map((c) => [c.id, c]));
  const currentEra = atlas.eras[eraIndex];
  const timelineYears = powerTimelineYears ?? DEFAULT_POWER_TIMELINE_YEARS;

  const shortName = (h: IndustrialHub) =>
    pickText(lang, h.name_zh, h.name_en).split('（')[0].split(' (')[0];

  // ==================== -1. TARIFF & SUPPLY-CHAIN SHOCK SIMULATOR ====================
  if (lens === 'shock' && shockResult) {
    return (
      <ShockWorkbench
        atlas={atlas}
        lang={lang}
        config={shockConfig}
        result={shockResult}
        onChangeConfig={onChangeShockConfig}
        onFlyToHub={onFlyToHub}
      />
    );
  }

  // ==================== -0.5. WRI + GEM POWER PLANT CLUSTER DOSSIER ====================
  if (selectedPowerNode) {
    return (
      <PowerClusterDossier
        atlas={atlas}
        node={selectedPowerNode}
        timelineYears={timelineYears}
        powerFuelFilter={powerFuelFilter}
        currentYear={currentYear}
        lang={lang}
        onClose={onCloseSelection}
        onBackToCountry={(iso3) => {
          onSelectPowerNode(null);
          onSelectPowerCountry(iso3);
        }}
        onSelectPowerPlant={onSelectPowerPlant}
      />
    );
  }

  // ==================== -0.4. NATIONAL POWER GRID OVERVIEW ====================
  if (selectedPowerCountryIso) {
    return (
      <CountryPowerDossier
        atlas={atlas}
        iso3={selectedPowerCountryIso}
        countryReport={reportsIndex?.countries?.[selectedPowerCountryIso] ?? null}
        powerNodes={powerNodes}
        timelineYears={timelineYears}
        powerFuelFilter={powerFuelFilter}
        currentYear={currentYear}
        lang={lang}
        onClose={onCloseSelection}
        onSelectPowerNode={(id) => onSelectPowerNode(id)}
        onFlyToPoint={onFlyToPoint}
        onOpenCountryReport={onOpenCountryReport}
        onFlyToReportBookmark={onFlyToReportBookmark}
      />
    );
  }

  // ==================== 0. UN COMTRADE TRADE CORRIDOR DOSSIER ====================
  if (selectedTrade && atlas.comtrade) {
    const fromC = atlas.countries[selectedTrade.from];
    const toC = atlas.countries[selectedTrade.to];
    const ch = chainMap.get(selectedTrade.chain);
    const hsMeta = atlas.comtrade.hs_labels[selectedTrade.chain];
    const fName = fromC ? pickText(lang, fromC.name_zh, fromC.name_en) : selectedTrade.from;
    const tName = toC ? pickText(lang, toC.name_zh, toC.name_en) : selectedTrade.to;
    const maxV = Math.max(selectedTrade.usd_2010_b, selectedTrade.usd_2023_b, 1);

    const fromHubId = atlas.comtrade.anchors[selectedTrade.from]?.hub_id;
    const toHubId = atlas.comtrade.anchors[selectedTrade.to]?.hub_id;
    const fromHub = fromHubId ? hubMap.get(fromHubId) : null;
    const toHub = toHubId ? hubMap.get(toHubId) : null;

    const peerCorridors = atlas.comtrade.corridors
      .filter((c) => c.id !== selectedTrade.id && c.chain === selectedTrade.chain && (c.from === selectedTrade.from || c.to === selectedTrade.to))
      .slice(0, 6);

    return (
      <aside className="right-drawer" aria-label="UN Comtrade Trade Corridor">
        <div className="drawer-header">
          <div>
            <div className="drawer-kicker" style={{ color: ch?.color ?? '#e04f44' }}>
              {UI_TEXT.tradeDossier[lang]} · {hsMeta?.code ?? selectedTrade.hs.join('+')}
            </div>
            <h2 className="drawer-title">
              {fName} → {tName}
            </h2>
            <p className="drawer-subtitle">
              {hsMeta ? pickText(lang, hsMeta.zh, hsMeta.en) : selectedTrade.chain}
            </p>
          </div>
          <button className="icon-close-btn" onClick={onCloseSelection} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="drawer-section" style={{ borderTop: 'none', paddingTop: 6 }}>
          <div className="stat-grid">
            <div className="stat-cell">
              <div className="stat-cell-label">{selectedTrade.y2023} {pickText(lang, '双边出口额', 'Export Value')}</div>
              <div className="stat-cell-value tabular" style={{ color: ch?.color ?? '#e2b144' }}>
                ${selectedTrade.usd_2023_b.toLocaleString()}B
              </div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell-label">{selectedTrade.y2010} → {selectedTrade.y2023} {pickText(lang, '增幅', 'Change')}</div>
              <div
                className="stat-cell-value tabular"
                style={{
                  color:
                    selectedTrade.pct_change == null
                      ? '#9ba8b6'
                      : selectedTrade.pct_change >= 0
                        ? '#3ba57a'
                        : '#e04f44',
                }}
              >
                {selectedTrade.pct_change != null
                  ? `${selectedTrade.pct_change >= 0 ? '+' : ''}${selectedTrade.pct_change}%`
                  : 'New'}
              </div>
            </div>
          </div>
        </div>

        {/* 2010 vs 2023 Visual Bar Comparison */}
        <div className="drawer-section">
          <div className="drawer-section-label">
            {pickText(lang, '2010 vs 2023 实证出口规模对比 (UN Comtrade)', '2010 vs 2023 Empirical Scale (UN Comtrade)')}
          </div>
          <div className="yield-row" style={{ gridTemplateColumns: '52px 1fr 64px' }}>
            <span className="yield-name tabular">{selectedTrade.y2010}</span>
            <div className="bar-track" style={{ height: 9 }}>
              <div
                className="bar-fill"
                style={{ width: `${(selectedTrade.usd_2010_b / maxV) * 100}%`, background: '#687686' }}
              />
            </div>
            <span className="yield-val tabular">${selectedTrade.usd_2010_b}B</span>
          </div>
          <div className="yield-row" style={{ gridTemplateColumns: '52px 1fr 64px' }}>
            <span className="yield-name tabular">{selectedTrade.y2023}</span>
            <div className="bar-track" style={{ height: 9 }}>
              <div
                className="bar-fill"
                style={{ width: `${(selectedTrade.usd_2023_b / maxV) * 100}%`, background: ch?.color ?? '#e2b144' }}
              />
            </div>
            <span className="yield-val tabular">${selectedTrade.usd_2023_b}B</span>
          </div>
          <div style={{ marginTop: 8, fontSize: 11, color: '#687686' }}>
            {pickText(lang, 'HS 编码', 'HS Codes')}: <span className="tabular">{selectedTrade.hs.join(', ')}</span> ·{' '}
            {selectedTrade.mode === 'mirror_import'
              ? pickText(lang, '镜像进口数据 (Mirror Import)', 'Mirror Import Record')
              : pickText(lang, '官方直报出口 (Direct Export)', 'Direct Export Filing')}
          </div>
        </div>

        {fromHub && toHub && (
          <div className="drawer-section">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn-editorial"
                onClick={() => {
                  onSelectTrade(null);
                  onSelectHub(fromHub.id);
                  onFlyToHub(fromHub);
                }}
              >
                <Compass size={13} />
                {shortName(fromHub)}
              </button>
              <button
                className="btn-editorial"
                onClick={() => {
                  onSelectTrade(null);
                  onSelectHub(toHub.id);
                  onFlyToHub(toHub);
                }}
              >
                <Compass size={13} />
                {shortName(toHub)}
              </button>
              <button
                className="btn-editorial"
                style={{ borderColor: 'rgba(227,18,11,0.55)', color: '#edeae4' }}
                onClick={() => {
                  const imp: TargetImporter = ['USA', 'CHN', 'JPN', 'GBR'].includes(selectedTrade.to)
                    ? (selectedTrade.to as TargetImporter)
                    : ['DEU', 'FRA', 'NLD', 'ITA', 'POL'].includes(selectedTrade.to)
                      ? 'EU'
                      : 'ALL';
                  onLaunchCorridorShock(selectedTrade.from, imp, selectedTrade.chain);
                }}
              >
                <AlertTriangle size={12} color="#e2b144" />
                {UI_TEXT.shockSimulateBtn[lang]}
              </button>
            </div>
          </div>
        )}

        {peerCorridors.length > 0 && (
          <div className="drawer-section">
            <div className="drawer-section-label">
              {pickText(lang, '同产业链关联走廊', 'Related HS Trade Corridors')}
            </div>
            {peerCorridors.map((pc) => {
              const fc = atlas.countries[pc.from];
              const tc = atlas.countries[pc.to];
              return (
                <button key={pc.id} className="flow-link-btn" onClick={() => onSelectTrade(pc.id)}>
                  <div className="flow-link-top">
                    <span>
                      {fc ? pickText(lang, fc.name_zh, fc.name_en) : pc.from} →{' '}
                      {tc ? pickText(lang, tc.name_zh, tc.name_en) : pc.to}
                    </span>
                    <span className="tabular" style={{ color: '#e2b144' }}>
                      ${pc.usd_2023_b}B
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </aside>
    );
  }

  // ==================== 1. DUAL-HUB COMPARISON VIEW ====================
  if (selectedHub && compareHub) {
    const ya = selectedHub.yields[eraIndex];
    const yb = compareHub.yields[eraIndex];
    const ca = atlas.countries[selectedHub.iso3];
    const cb = atlas.countries[compareHub.iso3];
    const sa = LIFECYCLE_LABELS[selectedHub.eras[eraIndex].state];
    const sb = LIFECYCLE_LABELS[compareHub.eras[eraIndex].state];

    const sparkW = 328;
    const sparkH = 92;
    const padX = 24;
    const padY = 14;
    const ptsFor = (h: IndustrialHub) =>
      h.eras.map((e, i) => ({
        x: padX + (i / 4) * (sparkW - padX * 2),
        y: sparkH - padY - (e.power / 100) * (sparkH - padY * 2 - 6),
        power: e.power,
        idx: i,
      }));
    const ptsA = ptsFor(selectedHub);
    const ptsB = ptsFor(compareHub);
    const pathA = ptsA.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const pathB = ptsB.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    return (
      <aside className="right-drawer" aria-label="Dual Hub Comparison">
        <div className="drawer-header">
          <div>
            <div className="drawer-kicker" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <GitCompareArrows size={12} />
              {UI_TEXT.compareBtn[lang]} · {currentYear}
            </div>
            <h2 className="drawer-title" style={{ fontSize: 17 }}>
              <span style={{ color: '#e2b144' }}>{shortName(selectedHub)}</span>
              <span style={{ color: '#687686', margin: '0 6px' }}>vs</span>
              <span style={{ color: '#38a3b8' }}>{shortName(compareHub)}</span>
            </h2>
            <div style={{ display: 'flex', gap: 10, marginTop: 6, fontSize: 11 }}>
              <span style={{ color: sa.color }}>● {pickText(lang, sa.zh, sa.en)} ({selectedHub.eras[eraIndex].power})</span>
              <span style={{ color: sb.color }}>● {pickText(lang, sb.zh, sb.en)} ({compareHub.eras[eraIndex].power})</span>
            </div>
          </div>
          <button
            className="icon-close-btn"
            onClick={() => onSelectCompareHub(null)}
            title={UI_TEXT.exitCompare[lang]}
          >
            <X size={15} />
          </button>
        </div>

        <div className="drawer-section" style={{ borderTop: 'none', paddingTop: 6 }}>
          <select
            className="compare-select"
            value={compareHub.id}
            onChange={(e) => onSelectCompareHub(e.target.value)}
            aria-label={UI_TEXT.comparePick[lang]}
          >
            {atlas.hubs
              .filter(
                (h) =>
                  h.id !== selectedHub.id &&
                  (h.founded_year == null || h.founded_year <= currentYear || h.id === compareHub.id)
              )
              .map((h) => (
                <option key={h.id} value={h.id}>
                  {pickText(lang, h.name_zh, h.name_en)} ({h.iso3})
                </option>
              ))}
          </select>
        </div>

        {/* Dual 5-Yield Bars */}
        <div className="drawer-section">
          <div className="drawer-section-label">{UI_TEXT.yieldsTitle[lang]}</div>
          {YIELD_META.map((ym) => (
            <div key={ym.key} className="compare-dual-row">
              <span className="yield-name">{pickText(lang, ym.zh, ym.en)}</span>
              <div className="dual-bars">
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${ya[ym.key]}%`, background: '#e2b144' }} />
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${yb[ym.key]}%`, background: '#38a3b8' }} />
                </div>
              </div>
              <span className="tabular" style={{ textAlign: 'right', fontSize: 11 }}>
                <span style={{ color: '#e2b144' }}>{ya[ym.key]}</span>
                <span style={{ color: '#687686' }}>/</span>
                <span style={{ color: '#38a3b8' }}>{yb[ym.key]}</span>
              </span>
            </div>
          ))}
        </div>

        {/* Overlaid 260-Year Dual Trajectory */}
        <div className="drawer-section">
          <div className="drawer-section-label">{UI_TEXT.trajectoryTitle[lang]}</div>
          <svg width="100%" viewBox={`0 0 ${sparkW} ${sparkH + 16}`} style={{ overflow: 'visible' }}>
            <path d={pathA} fill="none" stroke="#e2b144" strokeWidth={2.0} />
            <path d={pathB} fill="none" stroke="#38a3b8" strokeWidth={2.0} strokeDasharray="4 2" />
            {ptsA.map((p, i) => (
              <g key={i} style={{ cursor: 'pointer' }} onClick={() => onSelectEra(i)}>
                <circle cx={p.x} cy={p.y} r={i === eraIndex ? 4.8 : 3.2} fill="#e2b144" stroke="#0f151d" strokeWidth={1.2} />
                <circle cx={ptsB[i].x} cy={ptsB[i].y} r={i === eraIndex ? 4.8 : 3.2} fill="#38a3b8" stroke="#0f151d" strokeWidth={1.2} />
                <text
                  x={p.x}
                  y={sparkH + 11}
                  textAnchor="middle"
                  fill={i === eraIndex ? '#edeae4' : '#687686'}
                  fontSize={10}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {atlas.eras[i].anchor_year}
                </text>
              </g>
            ))}
          </svg>
        </div>

        {/* Side-by-side National Empirical Stats */}
        <div className="drawer-section">
          <div className="drawer-section-label">{UI_TEXT.countryBenchmark[lang]}</div>
          <table className="data-table" style={{ fontSize: 11.5 }}>
            <thead>
              <tr>
                <th>{pickText(lang, '实证指标', 'Metric')}</th>
                <th style={{ color: '#e2b144' }}>{selectedHub.iso3}</th>
                <th style={{ color: '#38a3b8' }}>{compareHub.iso3}</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ cursor: 'default' }}>
                <td style={{ color: '#9ba8b6' }}>{pickText(lang, '国家人口 (OWID)', 'Population (OWID)')}</td>
                <td className="tabular">{formatPopulation(ca?.latest.pop_m, lang)}</td>
                <td className="tabular">{formatPopulation(cb?.latest.pop_m, lang)}</td>
              </tr>
              <tr style={{ cursor: 'default' }}>
                <td style={{ color: '#9ba8b6' }}>{pickText(lang, '制造业增加值', 'Mfg. Value Added')}</td>
                <td className="tabular">{ca?.latest.manf_usd_b != null ? `$${ca.latest.manf_usd_b}B` : '—'}</td>
                <td className="tabular">{cb?.latest.manf_usd_b != null ? `$${cb.latest.manf_usd_b}B` : '—'}</td>
              </tr>
              <tr style={{ cursor: 'default' }}>
                <td style={{ color: '#9ba8b6' }}>{pickText(lang, '人均制造业增加值', 'MVA / Capita')}</td>
                <td className="tabular">{ca?.latest.mva_pc != null ? `$${Math.round(ca.latest.mva_pc).toLocaleString()}` : '—'}</td>
                <td className="tabular">{cb?.latest.mva_pc != null ? `$${Math.round(cb.latest.mva_pc).toLocaleString()}` : '—'}</td>
              </tr>
              <tr style={{ cursor: 'default' }}>
                <td style={{ color: '#9ba8b6' }}>{pickText(lang, '制造业占GDP', 'Mfg. % GDP')}</td>
                <td className="tabular">{ca?.latest.manf_pct != null ? `${ca.latest.manf_pct}%` : '—'}</td>
                <td className="tabular">{cb?.latest.manf_pct != null ? `${cb.latest.manf_pct}%` : '—'}</td>
              </tr>
              <tr style={{ cursor: 'default' }}>
                <td style={{ color: '#9ba8b6' }}>{pickText(lang, 'UNIDO 中高技术制造', 'UNIDO MHT % MVA')}</td>
                <td className="tabular">{ca?.latest.unido_mht_va_pct != null ? `${ca.latest.unido_mht_va_pct}%` : '—'}</td>
                <td className="tabular">{cb?.latest.unido_mht_va_pct != null ? `${cb.latest.unido_mht_va_pct}%` : '—'}</td>
              </tr>
              <tr style={{ cursor: 'default' }}>
                <td style={{ color: '#9ba8b6' }}>{pickText(lang, 'UNIDO 中高技术出口', 'UNIDO MHT % Exp')}</td>
                <td className="tabular">{ca?.latest.unido_mht_exp_pct != null ? `${ca.latest.unido_mht_exp_pct}%` : '—'}</td>
                <td className="tabular">{cb?.latest.unido_mht_exp_pct != null ? `${cb.latest.unido_mht_exp_pct}%` : '—'}</td>
              </tr>
              <tr style={{ cursor: 'default' }}>
                <td style={{ color: '#9ba8b6' }}>{pickText(lang, '研发投入 R&D', 'R&D % GDP')}</td>
                <td className="tabular">{ca?.latest.rd_pct != null ? `${ca.latest.rd_pct}%` : '—'}</td>
                <td className="tabular">{cb?.latest.rd_pct != null ? `${cb.latest.rd_pct}%` : '—'}</td>
              </tr>
              <tr style={{ cursor: 'default' }}>
                <td style={{ color: '#9ba8b6' }}>{pickText(lang, '发电量 (TWh)', 'Electricity')}</td>
                <td className="tabular">{ca?.latest.elec_twh != null ? Math.round(ca.latest.elec_twh).toLocaleString() : '—'}</td>
                <td className="tabular">{cb?.latest.elec_twh != null ? Math.round(cb.latest.elec_twh).toLocaleString() : '—'}</td>
              </tr>
              <tr style={{ cursor: 'default' }}>
                <td style={{ color: '#9ba8b6' }}>{pickText(lang, '低碳电力占比', 'Low-Carbon %')}</td>
                <td className="tabular">{ca?.latest.low_carbon_pct != null ? `${ca.latest.low_carbon_pct}%` : '—'}</td>
                <td className="tabular">{cb?.latest.low_carbon_pct != null ? `${cb.latest.low_carbon_pct}%` : '—'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </aside>
    );
  }

  // ==================== 2. SINGLE CITY / HUB VIEW ====================
  if (selectedHub) {
    const es = selectedHub.eras[eraIndex];
    const yields = selectedHub.yields[eraIndex];
    const st = LIFECYCLE_LABELS[es.state];
    const country = atlas.countries[selectedHub.iso3];
    const cEra = country?.eras[eraIndex];
    const cLatest = country?.latest;

    const connectedArcs = atlas.arcs.filter(
      (a) => a.from === selectedHub.id || a.to === selectedHub.id
    );

    const sparkW = 328;
    const sparkH = 74;
    const padX = 24;
    const padY = 14;
    const pts = selectedHub.eras.map((e, i) => {
      const px = padX + (i / 4) * (sparkW - padX * 2);
      const py = sparkH - padY - (e.power / 100) * (sparkH - padY * 2 - 8);
      return { x: px, y: py, power: e.power, state: e.state, idx: i };
    });
    const polyPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    return (
      <aside className="right-drawer" aria-label="Industrial Hub View">
        <div className="drawer-header">
          <div>
            <div className="drawer-kicker">
              {UI_TEXT.cityViewTitle[lang]} ·{' '}
              {country ? pickText(lang, country.name_zh, country.name_en) : selectedHub.iso3}
            </div>
            <h2 className="drawer-title">{pickText(lang, selectedHub.name_zh, selectedHub.name_en)}</h2>
            <p className="drawer-subtitle">
              {pickText(lang, selectedHub.tagline_zh, selectedHub.tagline_en)}
            </p>
            {selectedHub.founded_year != null && (
              <div
                style={{
                  marginTop: 5,
                  fontSize: 11,
                  color: '#d4b46a',
                  lineHeight: 1.35,
                }}
              >
                <span className="tabular" style={{ fontWeight: 600 }}>
                  {pickText(lang, `始于 ${selectedHub.founded_year} 年`, `Est. ${selectedHub.founded_year}`)}
                </span>
                {selectedHub.founded_event_zh && (
                  <span style={{ color: '#9ba8b6' }}>
                    {' · '}
                    {pickText(lang, selectedHub.founded_event_zh, selectedHub.founded_event_en ?? '')}
                  </span>
                )}
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <div className="state-badge" style={{ color: st.color, marginTop: 0 }}>
                <span className="legend-dot" style={{ background: st.color }} />
                <span>{pickText(lang, st.zh, st.en)}</span>
                <span className="tabular" style={{ color: '#edeae4', marginLeft: 4 }}>
                  {es.power}/100
                </span>
              </div>
              <button
                id="enter-compare-btn"
                className="btn-editorial"
                style={{ height: 24, fontSize: 11, padding: '0 8px' }}
                onClick={() => {
                  const defaultPeer = selectedHub.id === 'shenzhen_dongguan' ? 'detroit' : 'shenzhen_dongguan';
                  onSelectCompareHub(defaultPeer);
                }}
              >
                <GitCompareArrows size={12} />
                <span>{UI_TEXT.compareBtn[lang]}</span>
              </button>
            </div>
          </div>
          <button className="icon-close-btn" onClick={onCloseSelection} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        {/* Civilization Yields */}
        <div className="drawer-section">
          <div className="drawer-section-label">{UI_TEXT.yieldsTitle[lang]}</div>
          {YIELD_META.map((ym) => {
            const val = yields[ym.key];
            return (
              <div key={ym.key} className="yield-row">
                <span className="yield-name">{pickText(lang, ym.zh, ym.en)}</span>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${val}%`, background: ym.color }} />
                </div>
                <span className="yield-val tabular">{val}</span>
              </div>
            );
          })}
        </div>

        <div className="drawer-section">
          <p className="story-copy">{pickText(lang, selectedHub.story_zh, selectedHub.story_en)}</p>
        </div>

        {selectedHub.wonder && (
          <div className="drawer-section">
            <div className="drawer-section-label">{UI_TEXT.wonderTitle[lang]}</div>
            <div className="wonder-box">
              <div className="wonder-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={13} />
                  {pickText(lang, selectedHub.wonder.name_zh, selectedHub.wonder.name_en)}
                </span>
                <span className="tabular" style={{ fontSize: 10 }}>
                  {selectedHub.wonder.era <= eraIndex
                    ? UI_TEXT.wonderUnlocked[lang]
                    : UI_TEXT.wonderFuture[lang]}
                </span>
              </div>
              <p className="wonder-rule">
                {pickText(lang, selectedHub.wonder.rule_zh, selectedHub.wonder.rule_en)}
              </p>
            </div>
          </div>
        )}

        <div className="drawer-section">
          <div className="drawer-section-label">{UI_TEXT.districtsTitle[lang]}</div>
          <div className="tag-wrap">
            {selectedHub.districts.map((d) => {
              const lbl = DISTRICT_LABELS[d];
              return (
                <span key={d} className="district-tag">
                  {lbl ? pickText(lang, lbl.zh, lbl.en) : d}
                </span>
              );
            })}
          </div>
        </div>

        <div className="drawer-section">
          <div className="drawer-section-label">{UI_TEXT.trajectoryTitle[lang]}</div>
          <svg width="100%" viewBox={`0 0 ${sparkW} ${sparkH + 16}`} style={{ overflow: 'visible' }}>
            <path d={polyPath} fill="none" stroke="#9ba8b6" strokeWidth={1.7} />
            {pts.map((p) => {
              const active = p.idx === eraIndex;
              const col = LIFECYCLE_LABELS[p.state].color;
              return (
                <g key={p.idx} style={{ cursor: 'pointer' }} onClick={() => onSelectEra(p.idx)}>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={active ? 5.5 : 3.8}
                    fill={col}
                    stroke={active ? '#ffffff' : '#0f151d'}
                    strokeWidth={1.5}
                  />
                  <text
                    x={p.x}
                    y={sparkH + 10}
                    textAnchor="middle"
                    fill={active ? '#edeae4' : '#687686'}
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {atlas.eras[p.idx].anchor_year}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {connectedArcs.length > 0 && (
          <div className="drawer-section">
            <div className="drawer-section-label">{UI_TEXT.connectedFlows[lang]}</div>
            {connectedArcs.map((arc) => {
              const isOut = arc.from === selectedHub.id;
              const peer = hubMap.get(isOut ? arc.to : arc.from);
              const ch = chainMap.get(arc.chain);
              return (
                <button key={arc.id} className="flow-link-btn" onClick={() => onSelectArc(arc.id)}>
                  <div className="flow-link-top">
                    <span style={{ color: ch?.color, fontWeight: 600 }}>
                      {isOut ? UI_TEXT.outbound[lang] : UI_TEXT.inbound[lang]} ·{' '}
                      {ch ? pickText(lang, ch.short_zh, ch.short_en) : arc.chain}
                    </span>
                    <span className="tabular">{arc.year_span}</span>
                  </div>
                  <div className="flow-link-title">
                    {isOut ? '→ ' : '← '}
                    {peer ? pickText(lang, peer.name_zh, peer.name_en) : ''}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {country && (
          <div className="drawer-section">
            <div className="drawer-section-label">
              {UI_TEXT.countryBenchmark[lang]} ({country.iso3})
            </div>
            <div className="stat-grid">
              <div className="stat-cell">
                <div className="stat-cell-label">
                  {pickText(lang, `国家人口 (${currentEra.anchor_year} / 最新)`, `Population (${currentEra.anchor_year} / Latest)`)}
                </div>
                <div className="stat-cell-value tabular">
                  {formatPopulation(cEra?.pop_m ?? cLatest?.pop_m, lang)}
                  {eraIndex < 4 && cLatest?.pop_m != null ? (
                    <span style={{ fontSize: 10.5, color: '#687686', fontWeight: 400 }}>
                      {' '}
                      / {formatPopulation(cLatest.pop_m, lang)}
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="stat-cell">
                <div className="stat-cell-label">
                  {pickText(lang, `人均GDP (${currentEra.anchor_year})`, `GDP/cap (${currentEra.anchor_year})`)}
                </div>
                <div className="stat-cell-value tabular">
                  {cEra?.gdp_pc ? `$${Math.round(cEra.gdp_pc).toLocaleString()}` : '—'}
                </div>
              </div>
              <div className="stat-cell">
                <div className="stat-cell-label">
                  {pickText(lang, '制造业增加值 / 人均MVA', 'Mfg. Value Added / MVA pc')}
                </div>
                <div className="stat-cell-value tabular">
                  {cLatest?.manf_usd_b != null ? `$${cLatest.manf_usd_b.toLocaleString()}B` : 'N/A'}
                  {cLatest?.mva_pc != null ? (
                    <span style={{ fontSize: 10.5, color: '#9ba8b6', fontWeight: 400 }}>
                      {' '}
                      (${Math.round(cLatest.mva_pc).toLocaleString()})
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="stat-cell">
                <div className="stat-cell-label">
                  {pickText(lang, 'UNIDO 中高技术制造 / 出口', 'UNIDO MHT MVA / Exports')}
                </div>
                <div className="stat-cell-value tabular" style={{ color: '#e2b144' }}>
                  {cLatest?.unido_mht_va_pct != null ? `${cLatest.unido_mht_va_pct}%` : '—'} /{' '}
                  {cLatest?.unido_mht_exp_pct != null ? `${cLatest.unido_mht_exp_pct}%` : '—'}
                </div>
              </div>
              <div className="stat-cell">
                <div className="stat-cell-label">
                  {pickText(lang, '制造业 / 研发占比', 'Mfg. / R&D % GDP')}
                </div>
                <div className="stat-cell-value tabular">
                  {cLatest?.manf_pct != null ? `${cLatest.manf_pct}%` : '—'} /{' '}
                  {cLatest?.rd_pct != null ? `${cLatest.rd_pct}%` : '—'}
                </div>
              </div>
              <div className="stat-cell">
                <div className="stat-cell-label">
                  {pickText(lang, '发电量 / 低碳占比', 'Electricity / Low-Carbon')}
                </div>
                <div className="stat-cell-value tabular">
                  {cLatest?.elec_twh != null ? `${Math.round(cLatest.elec_twh).toLocaleString()} TWh` : '—'}
                  {cLatest?.low_carbon_pct != null ? ` (${cLatest.low_carbon_pct}%)` : ''}
                </div>
              </div>
            </div>

            {cLatest?.unido_sectors && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 10.5, color: '#9ba8b6', marginBottom: 4 }}>
                  {pickText(lang, 'UNIDO INDSTAT 制造业细分结构 (% MVA)', 'UNIDO INDSTAT Sectoral Mix (% MVA)')}
                </div>
                <div style={{ height: 8, borderRadius: 3, overflow: 'hidden', display: 'flex', background: '#0c1219' }}>
                  {UNIDO_SECTOR_META.map((sec) => {
                    const val = cLatest.unido_sectors?.[sec.key] ?? 0;
                    if (val <= 0) return null;
                    return (
                      <div
                        key={sec.key}
                        title={`${pickText(lang, sec.zh, sec.en)}: ${val}%`}
                        style={{ width: `${val}%`, background: sec.color }}
                      />
                    );
                  })}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px', marginTop: 5, fontSize: 10.5, color: '#9ba8b6' }}>
                  {UNIDO_SECTOR_META.slice(0, 4).map((sec) => {
                    const val = cLatest.unido_sectors?.[sec.key] ?? 0;
                    return (
                      <span key={sec.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <span style={{ width: 6, height: 6, borderRadius: 1, background: sec.color }} />
                        <span>{pickText(lang, sec.zh, sec.en)}</span>
                        <span className="tabular" style={{ color: '#cdd6df' }}>{val}%</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ marginTop: 7, fontSize: 10.5, color: '#687686' }}>
              {pickText(
                lang,
                '来源：UNIDO (CIP/INDSTAT) / 世界银行 / Maddison / OWID 人口与能源',
                'Sources: UNIDO (CIP/INDSTAT) / World Bank / Maddison / OWID Pop & Energy'
              )}
            </div>
          </div>
        )}
      </aside>
    );
  }

  // ==================== 3. MIGRATION ADVISOR VIEW ====================
  if (selectedArc) {
    const origin = hubMap.get(selectedArc.from);
    const dest = hubMap.get(selectedArc.to);
    const ch = chainMap.get(selectedArc.chain);

    return (
      <aside className="right-drawer" aria-label="Migration Advisor">
        <div className="drawer-header">
          <div>
            <div className="drawer-kicker" style={{ color: ch?.color }}>
              {UI_TEXT.advisorTitle[lang]} · {ch ? pickText(lang, ch.name_zh, ch.name_en) : selectedArc.chain}
            </div>
            <h2 className="drawer-title">{pickText(lang, selectedArc.title_zh, selectedArc.title_en)}</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
              <span className="drawer-subtitle tabular" style={{ color: '#e2b144', margin: 0 }}>
                {selectedArc.year_span}
              </span>
              {(() => {
                const fm = FLOW_TYPE_META[selectedArc.flow_type ?? 'cost_offshoring'];
                return (
                  <span
                    className="state-badge"
                    style={{ color: fm.color, marginTop: 0, fontSize: 10.5, padding: '1px 7px' }}
                    title={pickText(lang, fm.desc_zh, fm.desc_en)}
                  >
                    <span className="legend-dot" style={{ background: fm.color }} />
                    <span>{pickText(lang, fm.zh, fm.en)}</span>
                  </span>
                );
              })()}
            </div>
          </div>
          <button className="icon-close-btn" onClick={onCloseSelection} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        {origin && dest && (
          <div className="drawer-section" style={{ borderTop: 'none', paddingTop: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn-editorial"
                onClick={() => {
                  onSelectHub(origin.id);
                  onFlyToHub(origin);
                }}
              >
                <Compass size={13} />
                {shortName(origin)}
              </button>
              <ArrowRight size={14} color={ch?.color ?? '#e2b144'} />
              <button
                className="btn-editorial"
                onClick={() => {
                  onSelectHub(dest.id);
                  onFlyToHub(dest);
                }}
              >
                <Compass size={13} />
                {shortName(dest)}
              </button>
              <button
                className="btn-editorial"
                style={{ fontSize: 11 }}
                onClick={() => {
                  onSelectHub(origin.id);
                  onSelectCompareHub(dest.id);
                }}
              >
                <GitCompareArrows size={12} />
                {UI_TEXT.compareBtn[lang]}
              </button>
            </div>
          </div>
        )}

        <div className="drawer-section">
          <p className="story-copy">{pickText(lang, selectedArc.summary_zh, selectedArc.summary_en)}</p>
        </div>

        <div className="drawer-section">
          <div className="drawer-section-label">{UI_TEXT.driverBreakdown[lang]}</div>
          {DRIVER_META.map((dm) => {
            const score = selectedArc.drivers[dm.key];
            return (
              <div key={dm.key} className="yield-row" style={{ gridTemplateColumns: '116px 1fr 30px' }}>
                <span className="yield-name">{pickText(lang, dm.zh, dm.en)}</span>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${score}%`, background: dm.color }} />
                </div>
                <span className="yield-val tabular">{score}</span>
              </div>
            );
          })}
        </div>
      </aside>
    );
  }

  // Reusable Annual UN Comtrade Explorer (Universal 97-Ch HS 2022 + Mode A Checkboxes + Mode B Country Fan & Harvard Treemap)
  const renderAnnualTradeSection = (scopeChain: ChainId | null) => {
    const { effectiveYear, flows, countryStats } = annualTradeResult;
    const anchorIsos = Object.keys(atlas.comtrade?.anchors ?? {}).sort();
    const visibleList = flows.slice(0, 30);
    const subGroups = scopeChain ? CHAIN_HS_SUBGROUPS[scopeChain] ?? [] : [];
    const hsChapters = scopeChain ? getChaptersForChain(scopeChain) : FULL_HS_CHAPTERS;
    const focusCountryName = tradeFocusCountry
      ? (() => {
          const c = atlas.countries[tradeFocusCountry];
          return c ? pickText(lang, c.name_zh, c.name_en) : tradeFocusCountry;
        })()
      : '';

    return (
      <>
        {/* Universal L1 Sub-Sector Chips + L2 Exact HS 2022 Chapter Selector (all 97 chapters mapped to 12 industries!) */}
        <div className="drawer-section" style={{ paddingTop: 8, paddingBottom: 8 }}>
          <div className="drawer-section-label">
            {scopeChain
              ? pickText(
                  lang,
                  `HS 2022 细分赛道 (${hsChapters.length} 个税则章)`,
                  `HS 2022 Sub-Sectors (${hsChapters.length} Chapters)`
                )
              : pickText(
                  lang,
                  `全行业 HS 2022 税则章检索 (01–97章 · ${FULL_HS_CHAPTERS.length}项)`,
                  `All HS 2022 Chapters (Ch. 01–97 · ${FULL_HS_CHAPTERS.length})`
                )}
          </div>
          {subGroups.length > 1 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
              <button
                className={`btn-editorial ${tradeHsFilter === 'all' ? 'active' : ''}`}
                style={{ height: 22, fontSize: 10.5, padding: '0 7px' }}
                onClick={() => onChangeTradeHsFilter('all')}
              >
                {pickText(lang, '全部细分', 'All Sub-Sectors')}
              </button>
              {subGroups.map((g) => (
                <button
                  key={g.id}
                  className={`btn-editorial ${tradeHsFilter === g.id ? 'active' : ''}`}
                  style={{ height: 22, fontSize: 10.5, padding: '0 7px' }}
                  onClick={() => onChangeTradeHsFilter(g.id)}
                >
                  {pickText(lang, g.zh, g.en)}
                </button>
              ))}
            </div>
          )}
          <select
            className="compare-select"
            style={{ height: 27, fontSize: 11 }}
            value={tradeHsFilter.startsWith('grp:') || tradeHsFilter === 'all' ? 'all' : tradeHsFilter}
            onChange={(e) => onChangeTradeHsFilter(e.target.value)}
          >
            <option value="all">
              {scopeChain
                ? pickText(lang, '按精确 HS 2位章筛选…', 'Filter by exact HS chapter…')
                : pickText(lang, '全部 97 个 HS 2022 税则章（按需精选单章）…', 'All 97 HS 2022 Chapters (pick any chapter)…')}
            </option>
            {hsChapters.map((ch) => (
              <option key={ch.code} value={ch.code}>
                {pickText(lang, ch.zh, ch.en)}
              </option>
            ))}
          </select>
        </div>

        {/* Mode A vs Mode B (Single-Country Export/Import Fan + Harvard Treemap) Controls */}
        <div className="drawer-section" style={{ paddingTop: 8, paddingBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <span className="drawer-section-label" style={{ margin: 0 }}>
              {tradeFocusCountry
                ? pickText(lang, '模式 B：单国进出口与结构树图', 'Mode B: National Fan & Treemap')
                : pickText(lang, '模式 A：全球双边贸易走廊', 'Mode A: Global Bilateral Corridors')}
            </span>
            <span className="tabular" style={{ fontSize: 10.5, color: '#e2b144' }}>
              {effectiveYear != null
                ? currentYear > 2023
                  ? pickText(lang, `最新年报 ${effectiveYear}`, `Latest ${effectiveYear}`)
                  : `${effectiveYear} ${pickText(lang, '逐年实证', 'Annual')}`
                : pickText(lang, '2000年起', 'From 2000')}
            </span>
          </div>

          <select
            className="compare-select"
            style={{ height: 28, fontSize: 11.5, marginBottom: 6 }}
            value={tradeFocusCountry ?? ''}
            onChange={(e) => onSelectTradeFocusCountry(e.target.value || null)}
          >
            <option value="">
              {pickText(lang, '🌐 全部国家（点击地图任意国查看单国树图）', '🌐 All Economies (or click any country for Treemap)')}
            </option>
            {anchorIsos.map((iso) => {
              const c = atlas.countries[iso];
              return (
                <option key={iso} value={iso}>
                  {c ? pickText(lang, c.name_zh, c.name_en) : iso} ({iso})
                </option>
              );
            })}
          </select>

          {tradeFocusCountry && countryStats && (
            <>
              <div style={{ display: 'flex', gap: 4, marginBottom: 7 }}>
                {(['both', 'export', 'import'] as const).map((dir) => (
                  <button
                    key={dir}
                    className={`btn-editorial ${tradeDirection === dir ? 'active' : ''}`}
                    style={{ flex: 1, height: 24, fontSize: 10.5, justifyContent: 'center' }}
                    onClick={() => onChangeTradeDirection(dir)}
                  >
                    {dir === 'both'
                      ? pickText(lang, '双向对照', 'Both')
                      : dir === 'export'
                        ? pickText(lang, '仅看出口', 'Exports')
                        : pickText(lang, '仅看进口', 'Imports')}
                  </button>
                ))}
              </div>

              <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 5, marginBottom: 4 }}>
                <div className="kpi-card" style={{ padding: '5px 7px' }}>
                  <div className="kpi-label" style={{ color: '#f59e0b' }}>
                    {pickText(lang, '出口额', 'Exports')}
                  </div>
                  <div className="kpi-val tabular" style={{ fontSize: 13 }}>
                    ${countryStats.totalExportB}B
                  </div>
                </div>
                <div className="kpi-card" style={{ padding: '5px 7px' }}>
                  <div className="kpi-label" style={{ color: '#38bdf8' }}>
                    {pickText(lang, '进口额', 'Imports')}
                  </div>
                  <div className="kpi-val tabular" style={{ fontSize: 13 }}>
                    ${countryStats.totalImportB}B
                  </div>
                </div>
                <div className="kpi-card" style={{ padding: '5px 7px' }}>
                  <div className="kpi-label">
                    {countryStats.tradeBalanceB >= 0
                      ? pickText(lang, '顺差', 'Surplus')
                      : pickText(lang, '逆差', 'Deficit')}
                  </div>
                  <div
                    className="kpi-val tabular"
                    style={{
                      fontSize: 13,
                      color: countryStats.tradeBalanceB >= 0 ? '#34d399' : '#f87171',
                    }}
                  >
                    {countryStats.tradeBalanceB >= 0 ? '+' : ''}${countryStats.tradeBalanceB}B
                  </div>
                </div>
              </div>

              {/* Harvard Growth Lab Style Single-Country 12-Industry Export/Import Treemap */}
              <TradeTreemap
                countryName={focusCountryName}
                year={effectiveYear ?? 2023}
                mode={tradeDirection === 'import' ? 'import' : 'export'}
                totalsByChain={countryBasketTotals}
                chains={atlas.chains}
                activeChain={scopeChain}
                lang={lang}
                onSelectChain={onSelectTreemapChain}
              />
            </>
          )}
        </div>

        {/* Checkbox Toolbar + Interactive Bilateral Corridors */}
        <div className="drawer-section" style={{ paddingTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <span className="drawer-section-label" style={{ margin: 0 }}>
              {pickText(lang, `勾选上屏走廊 (${visibleList.length})`, `Map Corridors (${visibleList.length})`)}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                className="btn-editorial"
                style={{ height: 21, fontSize: 10, padding: '0 6px' }}
                onClick={() => onBatchTradeCheck('top15')}
              >
                {pickText(lang, '前15', 'Top 15')}
              </button>
              <button
                className="btn-editorial"
                style={{ height: 21, fontSize: 10, padding: '0 6px' }}
                onClick={() => onBatchTradeCheck('clear')}
              >
                {pickText(lang, '清空', 'Clear')}
              </button>
              {checkedTradeIds != null && (
                <button
                  className="btn-editorial"
                  style={{ height: 21, fontSize: 10, padding: '0 6px' }}
                  onClick={() => onBatchTradeCheck('auto')}
                >
                  {pickText(lang, '默认', 'Auto')}
                </button>
              )}
            </div>
          </div>

          {effectiveYear == null ? (
            <p className="story-copy" style={{ color: '#9ba8b6' }}>
              {pickText(
                lang,
                'UN Comtrade 数字化 HS 双边贸易统计始于 2000 年。请拖动底部时间标尺至 2000–2025 年查看逐年贸易流。',
                'UN Comtrade digital HS bilateral series begins in 2000. Scrub timeline to 2000–2025.'
              )}
            </p>
          ) : visibleList.length === 0 ? (
            <p className="story-copy" style={{ color: '#9ba8b6' }}>
              {pickText(
                lang,
                '正在按需加载该产业逐年分片数据，或当前筛选条件下暂无达标双边走廊。',
                'Loading sharded annual trade data, or no corridors match the active filter.'
              )}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {visibleList.map((tr, idx) => {
                const ch = chainMap.get(tr.chain);
                const fc = atlas.countries[tr.from];
                const tc = atlas.countries[tr.to];
                const isChecked =
                  checkedTradeIds != null ? checkedTradeIds.has(tr.id) : idx < (tradeFocusCountry ? 24 : 18);
                const accent = tradeFocusCountry
                  ? tr.role === 'export'
                    ? '#f59e0b'
                    : '#38bdf8'
                  : ch?.color ?? '#e04f44';
                return (
                  <div
                    key={tr.id}
                    className="flow-link-btn"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 8px',
                      opacity: isChecked ? 1 : 0.48,
                      cursor: 'pointer',
                    }}
                    onClick={() => onToggleTradeCheck(tr.id)}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => {}}
                      style={{ accentColor: accent, cursor: 'pointer', flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="flow-link-top">
                        <span style={{ color: accent, fontWeight: 600, fontSize: 11 }}>
                          {fc ? pickText(lang, fc.name_zh, fc.name_en) : tr.from} →{' '}
                          {tc ? pickText(lang, tc.name_zh, tc.name_en) : tr.to}
                        </span>
                        <span className="tabular" style={{ color: '#edeae4', fontWeight: 600, fontSize: 11.5 }}>
                          ${tr.usd_b}B
                        </span>
                      </div>
                      <div style={{ fontSize: 10.5, color: '#9ba8b6', display: 'flex', justifyContent: 'space-between' }}>
                        <span>
                          {ch ? pickText(lang, ch.short_zh, ch.short_en) : tr.chain} · HS {tr.hs_codes.slice(0, 3).join('+')}
                          {tr.hs_codes.length > 3 ? '…' : ''}
                        </span>
                        {tr.pct_change != null && (
                          <span
                            className="tabular"
                            style={{ color: tr.pct_change >= 0 ? '#34d399' : '#f87171' }}
                          >
                            {tr.pct_change >= 0 ? '+' : ''}
                            {tr.pct_change}%
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <p style={{ marginTop: 8, fontSize: 10.5, color: '#687686', lineHeight: 1.45 }}>
            {UI_TEXT.tradeMirrorNote[lang]}
          </p>
        </div>
      </>
    );
  };

  // ==================== 4. UN COMTRADE TRADE LENS FEED ====================
  if (lens === 'trade' && atlas.comtrade) {
    return (
      <aside className="right-drawer" aria-label="UN Comtrade Trade Feed">
        <div className="drawer-header">
          <div>
            <div className="drawer-kicker" style={{ color: '#e04f44' }}>
              UN COMTRADE PUBLIC API · {annualTradeResult.effectiveYear ?? tradeYear}
            </div>
            <h2 className="drawer-title">{UI_TEXT.lensTrade[lang]}</h2>
            <p className="drawer-subtitle">
              {pickText(
                lang,
                '2000–2023 逐年分片实证数据 · 支持全 97 章 HS 检索、复选框勾选与哈佛式单国出口树图',
                '2000–2023 sharded annual data · Full 97-ch HS filter, checkboxes & Harvard Treemap'
              )}
            </p>
          </div>
        </div>
        {renderAnnualTradeSection(tradeChainFilter === 'all' ? null : tradeChainFilter)}
      </aside>
    );
  }

  // ==================== 5. INDUSTRY DOSSIER OR EPOCH BRIEFING ====================
  const activeChainId = lens.startsWith('chain:') ? (lens.slice(6) as ChainId) : null;
  const activeChainDef = activeChainId ? chainMap.get(activeChainId) : null;
  const eraMatchups = ERA_MATCHUPS[eraIndex] ?? ERA_MATCHUPS[4];

  const industryHubs = activeChainId
    ? atlas.hubs
        .filter((h) => {
          if (h.founded_year != null && h.founded_year > currentYear) return false;
          const es = h.eras[eraIndex];
          return es && es.chains.includes(activeChainId);
        })
        .sort(
          (a, b) =>
            getHubIndustryScore(b, activeChainId, eraIndex) -
            getHubIndustryScore(a, activeChainId, eraIndex)
        )
    : [];

  const feedArcs = atlas.arcs.filter((arc) => {
    if (activeChainId && arc.chain !== activeChainId) return false;
    const ys = arc.year_start ?? atlas.eras[arc.era].year_start;
    if (cumulativeTrails) return ys <= currentYear;
    return arc.era === eraIndex && ys <= currentYear + 8;
  });

  return (
    <aside className="right-drawer" aria-label={activeChainDef ? 'Industry Dossier' : 'Epoch Briefing'}>
      <div className="drawer-header">
        <div>
          <div className="drawer-kicker" style={activeChainDef ? { color: activeChainDef.color } : undefined}>
            {activeChainDef
              ? `${pickText(lang, '实体产业专报', 'Industry Dossier')} · ${currentYear}`
              : `${UI_TEXT.eraBriefing[lang]} · ${currentYear}`}
          </div>
          <h2 className="drawer-title">
            {activeChainDef
              ? pickText(lang, activeChainDef.name_zh, activeChainDef.name_en)
              : pickText(lang, currentEra.title_zh, currentEra.title_en)}
          </h2>
          <p className="drawer-subtitle">
            {activeChainDef
              ? `${pickText(lang, currentEra.title_zh, currentEra.title_en)} · ${industryHubs.length} ${pickText(lang, '个活跃工业区', 'Active Hubs')}`
              : pickText(lang, currentEra.subtitle_zh, currentEra.subtitle_en)}
          </p>
        </div>
      </div>

      <div className="drawer-section" style={{ borderTop: 'none', paddingTop: 4 }}>
        <p className="story-copy">
          {activeChainDef
            ? pickText(lang, activeChainDef.summary_zh, activeChainDef.summary_en)
            : pickText(lang, currentEra.briefing_zh, currentEra.briefing_en)}
        </p>

        {/* Direct Industry <-> UN Comtrade Trade Overlay Toggle */}
        {activeChainDef && (
          <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              id="toggle-industry-trade-overlay"
              className={`btn-editorial ${overlayTrade ? 'active' : ''}`}
              style={{
                height: 27,
                fontSize: 11.5,
                padding: '0 10px',
                borderColor: overlayTrade ? '#e2b144' : undefined,
              }}
              onClick={onToggleOverlayTrade}
            >
              <span>
                {overlayTrade
                  ? pickText(lang, '✓ 已叠加 UN Comtrade 真实贸易流', '✓ UN Comtrade Trade Overlaid')
                  : pickText(lang, '+ 叠加 UN Comtrade 真实贸易流', '+ Overlay UN Comtrade Flows')}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* When Trade Overlay is ON inside a specific industry, show the interactive Mode A/B Trade Explorer */}
      {activeChainDef && overlayTrade && renderAnnualTradeSection(activeChainId)}

      {/* When a specific physical industry is selected: show its denoised, industry-ranked hubs */}
      {activeChainDef ? (
        <div className="drawer-section">
          <div className="drawer-section-label">
            {pickText(
              lang,
              `${currentYear} 年核心${activeChainDef.short_zh}工业区 (${industryHubs.length})`,
              `${currentYear} Top ${activeChainDef.short_en} Hubs (${industryHubs.length})`
            )}
          </div>
          {industryHubs.length === 0 ? (
            <p className="story-copy" style={{ color: '#9ba8b6' }}>
              {pickText(
                lang,
                `${currentYear} 年该产业尚未形成规模化工业集群，可拖动底部时间标尺至更晚年代查看。`,
                `No major ${activeChainDef.short_en} hubs active in ${currentYear}. Scrub timeline forward to inspect.`
              )}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {industryHubs.slice(0, 14).map((hub) => {
                const es = hub.eras[eraIndex];
                const st = LIFECYCLE_LABELS[es.state];
                const c = atlas.countries[hub.iso3];
                const cleanName = cleanHubDisplayName(pickText(lang, hub.name_zh, hub.name_en));
                const roleDesc = getHubIndustryRole(hub, activeChainDef.id, lang);
                return (
                  <button
                    key={hub.id}
                    className="flow-link-btn"
                    style={{ padding: '6px 9px' }}
                    onClick={() => {
                      onSelectHub(hub.id);
                      onFlyToHub(hub);
                    }}
                  >
                    <div className="flow-link-top">
                      <span style={{ color: '#edeae4', fontWeight: 600 }}>{cleanName}</span>
                      <span className="tabular" style={{ color: st.color, fontSize: 11 }}>
                        {pickText(lang, st.zh, st.en)} · {es.power}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 10.5,
                        color: '#cbd5e1',
                        marginTop: 2,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title={roleDesc}
                    >
                      {roleDesc}
                    </div>
                    <div style={{ fontSize: 10, color: '#7b8a99', marginTop: 1 }}>
                      {c ? pickText(lang, c.name_zh, c.name_en) : hub.iso3}
                      {hub.founded_year ? ` · ${pickText(lang, `始于 ${hub.founded_year}`, `Est. ${hub.founded_year}`)}` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Era-Accurate 1-Click Classic Industrial Matchups */
        <div className="drawer-section">
          <div className="drawer-section-label">{UI_TEXT.classicMatchups[lang]}</div>
          <div className="tag-wrap">
            {eraMatchups.map((m) => (
              <button
                key={`${m.a}-${m.b}`}
                className="matchup-chip"
                onClick={() => {
                  onSelectHub(m.a);
                  onSelectCompareHub(m.b);
                }}
              >
                {pickText(lang, m.zh, m.en)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="drawer-section">
        <div className="drawer-section-label">
          {UI_TEXT.activeMigrations[lang]} ({feedArcs.length})
        </div>
        <p style={{ margin: '0 0 10px', fontSize: 11.5, color: '#687686' }}>
          {UI_TEXT.clickArcHint[lang]}
        </p>

        {feedArcs.length === 0 ? (
          <p className="story-copy" style={{ color: '#9ba8b6' }}>
            {UI_TEXT.noFlowsInEra[lang]}
          </p>
        ) : (
          feedArcs.map((arc) => {
            const ch = chainMap.get(arc.chain);
            const fm = FLOW_TYPE_META[arc.flow_type ?? 'cost_offshoring'];
            const fromHub = hubMap.get(arc.from);
            const toHub = hubMap.get(arc.to);
            return (
              <button key={arc.id} className="flow-link-btn" onClick={() => onSelectArc(arc.id)}>
                <div className="flow-link-top">
                  <span style={{ color: ch?.color, fontWeight: 600 }}>
                    {ch ? pickText(lang, ch.short_zh, ch.short_en) : arc.chain}
                  </span>
                  <span style={{ fontSize: 10, color: fm.color }}>
                    {pickText(lang, fm.zh, fm.en)}
                  </span>
                </div>
                <div className="flow-link-title">{pickText(lang, arc.title_zh, arc.title_en)}</div>
                <div style={{ fontSize: 11, color: '#9ba8b6', display: 'flex', justifyContent: 'space-between' }}>
                  <span>
                    {fromHub ? shortName(fromHub) : ''} → {toHub ? shortName(toHub) : ''}
                  </span>
                  <span className="tabular">{arc.year_span}</span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
