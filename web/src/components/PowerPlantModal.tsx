import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Building2,
  Cpu,
  Crosshair,
  Crown,
  ExternalLink,
  Factory,
  Flame,
  Layers,
  Lock,
  MapPin,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getPlantLifecycleAtYear } from '../data/loader';
import {
  loadCountryReportPro,
  type LinkedProjectProDetail,
  type ReportsIndex,
} from '../data/reports';
import { pickText } from '../i18n/translations';
import type { AtlasData, GemPlantStatus, Lang, PowerPlantDetail } from '../types/atlas';

const FUEL_META: Record<string, { zh: string; en: string; color: string; co2Factor: number }> = {
  coal: { zh: '煤电', en: 'Coal', color: '#e06c38', co2Factor: 0.95 },
  gas: { zh: '气电', en: 'Natural Gas', color: '#5b9bd5', co2Factor: 0.42 },
  oil: { zh: '油电', en: 'Oil', color: '#d4874b', co2Factor: 0.72 },
  nuclear: { zh: '核电', en: 'Nuclear', color: '#a78bfa', co2Factor: 0 },
  hydro: { zh: '水电', en: 'Hydropower', color: '#38bdf8', co2Factor: 0 },
  wind: { zh: '风电', en: 'Wind', color: '#34d399', co2Factor: 0 },
  solar: { zh: '光伏', en: 'Solar', color: '#facc15', co2Factor: 0 },
  biomass: { zh: '生物质', en: 'Bioenergy', color: '#84cc16', co2Factor: 0.12 },
  waste: { zh: '垃圾发电', en: 'Waste', color: '#a3a3a3', co2Factor: 0.35 },
  geo_storage: { zh: '地热/储能', en: 'Geothermal/Storage', color: '#2dd4bf', co2Factor: 0.03 },
  other: { zh: '其他', en: 'Other', color: '#94a3b8', co2Factor: 0.45 },
};

export const GEM_STATUS_META: Record<GemPlantStatus, { zh: string; en: string; color: string; bg: string }> = {
  operating: { zh: '在运', en: 'Operating', color: '#3ba57a', bg: 'rgba(59,165,122,0.14)' },
  construction: { zh: '在建', en: 'Construction', color: '#e2b144', bg: 'rgba(226,177,68,0.16)' },
  'pre-construction': { zh: '筹建中', en: 'Pre-construction', color: '#38bdf8', bg: 'rgba(56,189,248,0.14)' },
  announced: { zh: '已宣布', en: 'Announced', color: '#a78bfa', bg: 'rgba(167,139,250,0.14)' },
  retired: { zh: '已退役', en: 'Retired', color: '#94a3b8', bg: 'rgba(148,163,184,0.14)' },
  mothballed: { zh: '已封存', en: 'Mothballed', color: '#d4874b', bg: 'rgba(212,135,75,0.14)' },
  shelved: { zh: '已搁置', en: 'Shelved', color: '#7c8a99', bg: 'rgba(124,138,153,0.14)' },
  cancelled: { zh: '已取消', en: 'Cancelled', color: '#e06c38', bg: 'rgba(224,108,56,0.14)' },
};

function formatMw(mw: number): string {
  if (mw >= 1000) return `${(mw / 1000).toFixed(2)} GW`;
  return `${mw % 1 === 0 ? mw.toLocaleString() : mw.toFixed(1)} MW`;
}

function formatCoord(lat?: number | null, lon?: number | null): string | null {
  if (lat == null || lon == null) return null;
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${ns}, ${Math.abs(lon).toFixed(4)}°${ew}`;
}

interface PowerPlantModalProps {
  plant: PowerPlantDetail;
  iso3?: string;
  atlas: AtlasData;
  reportsIndex?: ReportsIndex | null;
  currentYear: number;
  lang: Lang;
  onClose: () => void;
  onLocateOnMap?: (lat: number, lon: number) => void;
  onOpenCountryReport?: (iso3: string, tab?: 'dashboard' | 'report' | 'projects') => void;
  onOpenAuth?: (reason?: string) => void;
}

export const PowerPlantModal: React.FC<PowerPlantModalProps> = ({
  plant,
  iso3,
  atlas,
  reportsIndex,
  currentYear,
  lang,
  onClose,
  onLocateOnMap,
  onOpenCountryReport,
  onOpenAuth,
}) => {
  const { isPro, user } = useAuth();
  const [proDetail, setProDetail] = useState<LinkedProjectProDetail | null>(null);

  const linkedProject = plant.gem_id
    ? reportsIndex?.linked_projects_by_gem_id?.[plant.gem_id] ?? null
    : null;
  const linkedIso3 = linkedProject?.iso3 || iso3 || '';
  const hasCountryReport = Boolean(linkedIso3 && reportsIndex?.countries?.[linkedIso3]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!isPro || !linkedProject || !linkedIso3) {
      setProDetail(null);
      return;
    }
    let cancelled = false;
    loadCountryReportPro(linkedIso3, user?.token).then((pro) => {
      if (!cancelled) {
        setProDetail(pro?.linked_projects_pro?.[linkedProject.gem_id] ?? null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isPro, linkedProject, linkedIso3, user?.token]);

  const fm = FUEL_META[plant.fuel] ?? FUEL_META.other;
  const stKey: GemPlantStatus = plant.status ?? 'operating';
  const stMeta = GEM_STATUS_META[stKey] ?? GEM_STATUS_META.operating;
  const lc = getPlantLifecycleAtYear(plant, currentYear);
  const coord = formatCoord(plant.lat, plant.lon);

  const countryProfile = iso3 ? atlas.countries[iso3] : null;
  const countryLabel = countryProfile
    ? `${pickText(lang, countryProfile.name_zh, countryProfile.name_en)} (${iso3})`
    : iso3 || '';

  const originBadge =
    plant.origin === 'both'
      ? { zh: 'GEM + WRI 双源融合', en: 'GEM + WRI Fused', color: '#38bdf8', bg: 'rgba(56,189,248,0.14)' }
      : plant.origin === 'gem'
      ? { zh: 'GEM 全球电力追踪库', en: 'GEM Power Tracker', color: '#3ba57a', bg: 'rgba(59,165,122,0.14)' }
      : { zh: 'WRI GPPD v1.3', en: 'WRI GPPD v1.3', color: '#e2b144', bg: 'rgba(226,177,68,0.14)' };

  // Capacity factor & estimated CO2 emissions
  const capFactor =
    plant.gen_gwh && plant.mw > 0
      ? Math.min(100, (plant.gen_gwh / (plant.mw * 8.76)) * 100)
      : null;

  const estCo2Mt =
    plant.gen_gwh && fm.co2Factor > 0
      ? (plant.gen_gwh * fm.co2Factor) / 1000 // Mt CO2/yr (GWh * t/MWh = kt -> /1000 = Mt)
      : null;

  // Build unified 2013-2019 generation series
  const genYears = ['2013', '2014', '2015', '2016', '2017', '2018', '2019'];
  const chartBars = genYears
    .map((yr) => {
      const actual = plant.gen_series?.[yr] ?? null;
      const est = plant.est_gen_series?.[yr] ?? null;
      return { yr, val: actual ?? est, isActual: actual != null };
    })
    .filter((b) => b.val != null);
  const maxBarVal = Math.max(1, ...chartBars.map((b) => b.val ?? 0));

  const units = plant.units ?? [];
  const totalUnitCount = plant.unit_count ?? units.length;

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 120 }}>
      <div
        className="modal-sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={plant.name}
        style={{ maxWidth: 780, width: '94vw', maxHeight: '88vh' }}
      >
        {/* Header */}
        <div className="modal-header" style={{ alignItems: 'flex-start', gap: 12 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 10.5,
                  fontWeight: 600,
                  padding: '2px 7px',
                  borderRadius: 4,
                  color: originBadge.color,
                  background: originBadge.bg,
                  border: `1px solid ${originBadge.color}44`,
                }}
              >
                <ShieldCheck size={11} />
                {pickText(lang, originBadge.zh, originBadge.en)}
              </span>

              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 10.5,
                  fontWeight: 600,
                  padding: '2px 7px',
                  borderRadius: 4,
                  color: stMeta.color,
                  background: stMeta.bg,
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: stMeta.color }} />
                {pickText(lang, stMeta.zh, stMeta.en)}
              </span>

              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 10.5,
                  fontWeight: 600,
                  padding: '2px 7px',
                  borderRadius: 4,
                  color: fm.color,
                  background: `${fm.color}1f`,
                }}
              >
                <Zap size={11} />
                {pickText(lang, fm.zh, fm.en)}
              </span>

              {plant.flags &&
                plant.flags.split(',').map((fl) => (
                  <span
                    key={fl}
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: 4,
                      color: '#facc15',
                      background: 'rgba(250,204,21,0.14)',
                    }}
                  >
                    {fl}
                  </span>
                ))}
            </div>

            <h2 className="drawer-title" style={{ fontSize: 19, lineHeight: 1.25 }}>
              {plant.name}
            </h2>
            {plant.local_name && plant.local_name !== plant.name && (
              <div style={{ fontSize: 12.5, color: '#9ba8b6', marginTop: 2 }}>{plant.local_name}</div>
            )}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '4px 12px',
                marginTop: 6,
                fontSize: 11.5,
                color: '#8a99a8',
              }}
            >
              {(countryLabel || plant.subloc) && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <MapPin size={12} style={{ color: '#e2b144' }} />
                  {[countryLabel, plant.subloc].filter(Boolean).join(' · ')}
                </span>
              )}
              {coord && (
                <span className="tabular">
                  {coord}
                  {plant.loc_acc ? ` (${plant.loc_acc})` : ''}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {plant.lat != null && plant.lon != null && onLocateOnMap && (
              <button
                className="btn-editorial"
                style={{ height: 28, fontSize: 11, padding: '0 9px', gap: 5 }}
                onClick={() => {
                  onLocateOnMap(plant.lat!, plant.lon!);
                  onClose();
                }}
              >
                <Crosshair size={12} />
                {pickText(lang, '地图定位', 'Locate')}
              </button>
            )}
            <button className="icon-close-btn" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Linked Industry Report Benchmark Case Intelligence */}
          {linkedProject ? (
            <div
              className="stat-cell"
              style={{
                borderLeft: '3px solid #e2b144',
                background: 'linear-gradient(135deg, rgba(226,177,68,0.10), rgba(18,28,46,0.94))',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: '#fde68a' }}>
                  <Crown size={13} />
                  {pickText(lang, '出海电力研报 · 重点标杆案例情报', 'Market-Entry Report · Benchmark Case Intelligence')}
                </div>
                {onOpenCountryReport && linkedIso3 && (
                  <button
                    className="btn-editorial"
                    style={{ height: 24, fontSize: 11, borderColor: 'rgba(226,177,68,0.45)', color: '#fde68a' }}
                    onClick={() => {
                      onClose();
                      onOpenCountryReport(linkedIso3, 'projects');
                    }}
                  >
                    <BookOpen size={11} />
                    {pickText(lang, '打开国别深度研报 →', 'Open Country Report →')}
                  </button>
                )}
              </div>

              <div style={{ fontSize: 13, fontWeight: 700, color: '#edf2f7' }}>
                {pickText(lang, linkedProject.case_title_zh, linkedProject.case_title_en)}
                <span style={{ fontWeight: 400, color: '#e2b144', marginLeft: 8, fontSize: 11.5 }}>
                  {pickText(lang, linkedProject.role_zh, linkedProject.role_en)}
                </span>
              </div>

              {isPro && proDetail ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8, fontSize: 12, color: '#cbd5e1', lineHeight: 1.6 }}>
                  <div><strong style={{ color: '#94a3b8' }}>规模与技术：</strong>{proDetail.scale_tech}</div>
                  <div><strong style={{ color: '#94a3b8' }}>股权结构：</strong>{proDetail.equity}</div>
                  <div><strong style={{ color: '#94a3b8' }}>投融资结构：</strong>{proDetail.financing}</div>
                  <div><strong style={{ color: '#94a3b8' }}>PPA 与保障：</strong>{proDetail.ppa_structure}</div>
                  <div style={{ gridColumn: '1 / -1', padding: '7px 10px', borderRadius: 5, background: 'rgba(226,177,68,0.09)', color: '#fde68a' }}>
                    <strong>核心启示与避坑：</strong>{proDetail.lessons}
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 5,
                    background: 'rgba(11,18,32,0.65)',
                    border: '1px dashed rgba(226,177,68,0.35)',
                    fontSize: 11.5,
                    color: '#9ba8b6',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Lock size={12} style={{ color: '#e2b144' }} />
                    {pickText(
                      lang,
                      '升级 Pro 会员即可查看本项目股权结构、银团融资细节、PPA 条款与中资实操避坑复盘',
                      'Upgrade to Pro to unlock equity structure, financing, PPA terms & strategic lessons'
                    )}
                  </span>
                  {onOpenAuth && (
                    <button
                      onClick={() =>
                        onOpenAuth(
                          pickText(lang, '升级 Pro 解锁单厂标杆案例深度商业情报', 'Upgrade to Pro to unlock plant case intelligence')
                        )
                      }
                      style={{
                        height: 25,
                        padding: '0 10px',
                        borderRadius: 4,
                        border: 'none',
                        background: 'linear-gradient(135deg, #e2b144, #c98a1e)',
                        color: '#0b1220',
                        fontWeight: 700,
                        fontSize: 11,
                        cursor: 'pointer',
                      }}
                    >
                      {pickText(lang, '升级 Pro 解锁', 'Unlock Pro')}
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : hasCountryReport && onOpenCountryReport ? (
            <div
              className="stat-cell"
              style={{
                padding: '9px 12px',
                borderLeft: '3px solid #38bdf8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <span style={{ fontSize: 12, color: '#cbd5e1', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <BookOpen size={13} style={{ color: '#38bdf8' }} />
                {pickText(
                  lang,
                  `该电厂所在国（${countryLabel}）已接入电力行业全景看板与出海深度研报`,
                  `${countryLabel} Power Sector Dashboard & Market-Entry Report available`
                )}
              </span>
              <button
                className="btn-editorial"
                style={{ height: 24, fontSize: 11, color: '#7dd3fc', borderColor: 'rgba(56,189,248,0.45)' }}
                onClick={() => {
                  onClose();
                  onOpenCountryReport(linkedIso3, 'dashboard');
                }}
              >
                {pickText(lang, '查看国别电力研报 →', 'View Country Report →')}
              </button>
            </div>
          ) : null}

          {/* KPI Strip */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 9,
            }}
          >
            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, '总装机容量', 'Installed Capacity')}</div>
              <div className="stat-cell-value tabular" style={{ color: fm.color, fontSize: 17 }}>
                {formatMw(plant.mw)}
              </div>
              {totalUnitCount > 0 && (
                <div style={{ fontSize: 10.5, color: '#687686', marginTop: 2 }}>
                  {pickText(lang, `共 ${totalUnitCount} 台机组/分期`, `${totalUnitCount} units / phases`)}
                </div>
              )}
            </div>

            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, '投运 → 退役周期', 'Commission → Retire')}</div>
              <div className="stat-cell-value tabular" style={{ fontSize: 15 }}>
                {plant.year ? `${plant.year_est ? '~' : ''}${plant.year}` : '—'}
                <span style={{ color: '#687686', margin: '0 4px' }}>→</span>
                {plant.retire_year ? plant.retire_year : `~${lc.retireYear}`}
              </div>
              <div style={{ fontSize: 10.5, color: '#687686', marginTop: 2 }}>
                {plant.retire_year
                  ? pickText(lang, 'GEM 实录退役年份', 'GEM recorded retirement')
                  : plant.year_est
                  ? pickText(lang, '投运与寿命为估算值', 'Estimated lifecycle')
                  : pickText(lang, '按燃料类型推算寿命', 'Standard fuel lifespan')}
              </div>
            </div>

            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, '年发电量 / 容量因子', 'Annual Gen / Cap. Factor')}</div>
              <div className="stat-cell-value tabular" style={{ fontSize: 15, color: '#e2b144' }}>
                {plant.gen_gwh
                  ? plant.gen_gwh >= 1000
                    ? `${(plant.gen_gwh / 1000).toFixed(2)} TWh`
                    : `${plant.gen_gwh.toLocaleString()} GWh`
                  : '—'}
              </div>
              <div style={{ fontSize: 10.5, color: '#687686', marginTop: 2 }}>
                {capFactor != null
                  ? `${pickText(lang, '容量因子', 'Capacity factor')}: ${capFactor.toFixed(1)}%`
                  : pickText(lang, '暂无实测年发电量', 'No WRI annual gen data')}
              </div>
            </div>

            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, '估算年碳排 (IPCC 系数)', 'Est. CO₂ Emissions')}</div>
              <div
                className="stat-cell-value tabular"
                style={{ fontSize: 15, color: fm.co2Factor === 0 ? '#3ba57a' : '#e06c38' }}
              >
                {fm.co2Factor === 0
                  ? pickText(lang, '零直排 (低碳)', 'Zero direct CO₂')
                  : estCo2Mt != null
                  ? estCo2Mt >= 1
                    ? `${estCo2Mt.toFixed(2)} Mt/yr`
                    : `${(estCo2Mt * 1000).toFixed(0)} kt/yr`
                  : '—'}
              </div>
              <div style={{ fontSize: 10.5, color: '#687686', marginTop: 2 }}>
                {fm.co2Factor === 0
                  ? pickText(lang, '核能/可再生能源', 'Clean / Zero-carbon')
                  : `${pickText(lang, '排放因子', 'Factor')}: ${fm.co2Factor} t/MWh`}
              </div>
            </div>
          </div>

          {/* Technical & Ownership Details */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10 }}>
            <div className="stat-cell" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="drawer-section-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginBottom: 2 }}>
                <Cpu size={12} style={{ color: '#38bdf8' }} />
                {pickText(lang, '技术路线与燃料构成', 'Technology & Fuel Profile')}
              </div>
              <div style={{ fontSize: 12, color: '#cdd6df', lineHeight: 1.55 }}>
                <div>
                  <span style={{ color: '#687686' }}>{pickText(lang, '主燃料：', 'Primary Fuel: ')}</span>
                  <strong>{pickText(lang, fm.zh, fm.en)}</strong>
                  {plant.fuel_detail && ` (${plant.fuel_detail})`}
                </div>
                {plant.other_fuels && (
                  <div>
                    <span style={{ color: '#687686' }}>{pickText(lang, '辅助/混烧燃料：', 'Other Fuels: ')}</span>
                    {plant.other_fuels}
                  </div>
                )}
                {plant.tech && (
                  <div>
                    <span style={{ color: '#687686' }}>{pickText(lang, '发电技术：', 'Technology: ')}</span>
                    {plant.tech}
                  </div>
                )}
                {!plant.tech && !plant.other_fuels && !plant.fuel_detail && (
                  <div style={{ color: '#687686' }}>
                    {pickText(lang, '标准并网发电设施（无额外细分技术标注）', 'Standard grid-scale facility')}
                  </div>
                )}
              </div>
            </div>

            <div className="stat-cell" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="drawer-section-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginBottom: 2 }}>
                <Building2 size={12} style={{ color: '#e2b144' }} />
                {pickText(lang, '权属与运营主体', 'Ownership & Governance')}
              </div>
              <div style={{ fontSize: 12, color: '#cdd6df', lineHeight: 1.55 }}>
                <div>
                  <span style={{ color: '#687686' }}>{pickText(lang, '运营方 / 业主：', 'Owner: ')}</span>
                  {plant.owner || pickText(lang, '未公开', 'Undisclosed')}
                </div>
                {plant.parent && (
                  <div>
                    <span style={{ color: '#687686' }}>{pickText(lang, '母公司 / 持股：', 'Parent: ')}</span>
                    {plant.parent}
                  </div>
                )}
                {plant.source && (
                  <div style={{ fontSize: 11, color: '#8a99a8', marginTop: 2 }}>
                    <span style={{ color: '#687686' }}>{pickText(lang, '数据来源：', 'Source: ')}</span>
                    {plant.source}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* GEM Unit-Level Breakdown Table */}
          {units.length > 0 && (
            <div className="stat-cell" style={{ padding: '12px 14px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                }}
              >
                <div className="drawer-section-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginBottom: 0 }}>
                  <Layers size={12} style={{ color: '#3ba57a' }} />
                  {pickText(
                    lang,
                    `GEM 机组 / 分期明细 (${units.length}${totalUnitCount > units.length ? ` / ${totalUnitCount}` : ''} 台)`,
                    `GEM Unit / Phase Breakdown (${units.length}${totalUnitCount > units.length ? ` of ${totalUnitCount}` : ''})`
                  )}
                </div>
                <span style={{ fontSize: 10.5, color: '#687686' }}>
                  {pickText(lang, '按单机装机降序', 'Sorted by capacity')}
                </span>
              </div>

              <div style={{ overflowX: 'auto', maxHeight: 240, overflowY: 'auto' }}>
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    fontSize: 11.5,
                    textAlign: 'left',
                  }}
                >
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(226,232,240,0.12)', color: '#687686', fontSize: 10.5 }}>
                      <th style={{ padding: '5px 6px' }}>{pickText(lang, '机组/分期', 'Unit / Phase')}</th>
                      <th style={{ padding: '5px 6px', textAlign: 'right' }}>{pickText(lang, '装机', 'MW')}</th>
                      <th style={{ padding: '5px 6px' }}>{pickText(lang, '状态', 'Status')}</th>
                      <th style={{ padding: '5px 6px' }}>{pickText(lang, '投运 / 退役', 'Start → Retire')}</th>
                      <th style={{ padding: '5px 6px' }}>{pickText(lang, '技术 / 燃料', 'Tech / Fuel')}</th>
                      <th style={{ padding: '5px 6px' }}>GEM ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {units.map((u, i) => {
                      const ust = GEM_STATUS_META[u.status] ?? GEM_STATUS_META.operating;
                      return (
                        <tr
                          key={`${u.unit_id ?? u.name}-${i}`}
                          style={{ borderBottom: '1px solid rgba(226,232,240,0.06)' }}
                        >
                          <td style={{ padding: '6px 6px', color: '#edeae4', fontWeight: 500 }}>{u.name}</td>
                          <td className="tabular" style={{ padding: '6px 6px', textAlign: 'right', color: fm.color, fontWeight: 600 }}>
                            {formatMw(u.mw)}
                          </td>
                          <td style={{ padding: '6px 6px' }}>
                            <span
                              style={{
                                fontSize: 10,
                                padding: '1px 6px',
                                borderRadius: 3,
                                color: ust.color,
                                background: ust.bg,
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {pickText(lang, ust.zh, ust.en)}
                            </span>
                          </td>
                          <td className="tabular" style={{ padding: '6px 6px', color: '#9ba8b6', whiteSpace: 'nowrap' }}>
                            {u.start_year ?? '—'}
                            {u.retire_year ? ` → ${u.retire_year}` : ''}
                          </td>
                          <td style={{ padding: '6px 6px', color: '#8a99a8' }}>
                            {[u.tech, u.fuel_detail].filter(Boolean).join(' · ') || '—'}
                          </td>
                          <td className="tabular" style={{ padding: '6px 6px', color: '#687686', fontSize: 10.5 }}>
                            {u.unit_id || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* WRI 2013-2019 Annual Generation Series */}
          {chartBars.length > 0 && (
            <div className="stat-cell" style={{ padding: '12px 14px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 10,
                }}
              >
                <div className="drawer-section-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginBottom: 0 }}>
                  <Flame size={12} style={{ color: '#e2b144' }} />
                  {pickText(lang, 'WRI 2013–2019 历年发电量 (GWh)', 'WRI 2013–2019 Annual Generation (GWh)')}
                </div>
                <div style={{ display: 'flex', gap: 10, fontSize: 10.5, color: '#8a99a8' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: '#3ba57a' }} />
                    {pickText(lang, '实测', 'Reported')}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: '#5b9bd5' }} />
                    {pickText(lang, '模型估算', 'Estimated')}
                  </span>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${chartBars.length}, 1fr)`,
                  gap: 8,
                  alignItems: 'end',
                  height: 92,
                  paddingTop: 14,
                }}
              >
                {chartBars.map((b) => {
                  const pct = Math.max(8, Math.round(((b.val ?? 0) / maxBarVal) * 100));
                  return (
                    <div
                      key={b.yr}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        height: '100%',
                        justifyContent: 'flex-end',
                        gap: 4,
                      }}
                    >
                      <span className="tabular" style={{ fontSize: 10, color: '#cdd6df' }}>
                        {(b.val ?? 0) >= 1000 ? `${((b.val ?? 0) / 1000).toFixed(1)}k` : b.val}
                      </span>
                      <div
                        style={{
                          width: '100%',
                          maxWidth: 44,
                          height: `${pct * 0.62}%`,
                          minHeight: 6,
                          borderRadius: '3px 3px 1px 1px',
                          background: b.isActual ? '#3ba57a' : '#5b9bd5',
                          opacity: b.isActual ? 0.92 : 0.72,
                        }}
                      />
                      <span className="tabular" style={{ fontSize: 10.5, color: '#687686' }}>
                        {b.yr}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Provenance, IDs & External Links */}
          <div
            className="stat-cell"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              background: '#0d141d',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', fontSize: 11, color: '#687686' }}>
              {plant.gem_id && (
                <span className="tabular">
                  <Factory size={11} style={{ display: 'inline', marginRight: 3, verticalAlign: '-1px' }} />
                  GEM ID: <strong style={{ color: '#9ba8b6' }}>{plant.gem_id}</strong>
                </span>
              )}
              {plant.gppd_id && (
                <span className="tabular">
                  WRI GPPD: <strong style={{ color: '#9ba8b6' }}>{plant.gppd_id}</strong>
                </span>
              )}
              {plant.wepp_id && (
                <span className="tabular">
                  WEPP: <strong style={{ color: '#9ba8b6' }}>{plant.wepp_id}</strong>
                </span>
              )}
              <span>CC BY 4.0 · GEM GIPT &amp; WRI GPPD v1.3</span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {plant.wiki_url && (
                <a
                  href={plant.wiki_url}
                  target="_blank"
                  rel="noreferrer"
                  className="region-pill"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    textDecoration: 'none',
                    borderColor: 'rgba(59,165,122,0.5)',
                    color: '#6ee7b7',
                    background: 'rgba(59,165,122,0.14)',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                >
                  <span>{pickText(lang, 'GEM.wiki 完整百科档案', 'GEM.wiki Fact Sheet')}</span>
                  <ExternalLink size={11} />
                </a>
              )}
              {plant.url && (
                <a
                  href={plant.url}
                  target="_blank"
                  rel="noreferrer"
                  className="region-pill"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    textDecoration: 'none',
                    borderColor: 'rgba(226,177,68,0.45)',
                    color: '#fde68a',
                    background: 'rgba(226,177,68,0.12)',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                >
                  <span>{pickText(lang, 'WRI 原始来源链接', 'WRI Source URL')}</span>
                  <ExternalLink size={11} />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
