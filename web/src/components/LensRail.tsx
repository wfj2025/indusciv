import React from 'react';
import { AlertTriangle, Anchor, ArrowLeftRight, BookOpen, Cpu, Factory, Flame, Globe2, Zap } from 'lucide-react';
import type { ReportsIndex } from '../data/reports';
import { LIFECYCLE_LABELS, POWER_FILTER_META, UI_TEXT, pickText } from '../i18n/translations';
import type { AtlasData, ChainId, Lang, LensId, PowerFuelFilter } from '../types/atlas';

interface LensRailProps {
  atlas: AtlasData;
  reportsIndex?: ReportsIndex | null;
  eraIndex: number;
  currentYear: number;
  lens: LensId;
  lang: Lang;
  cumulativeTrails: boolean;
  tradeYear: 2010 | 2023;
  tradeChainFilter: 'all' | ChainId;
  powerFuelFilter: PowerFuelFilter;
  onSelectLens: (lens: LensId) => void;
  onChangeTradeYear: (year: 2010 | 2023) => void;
  onChangeTradeChain: (chain: 'all' | ChainId) => void;
  onChangePowerFuelFilter: (filter: PowerFuelFilter) => void;
  onOpenCountryReport?: (iso3: string, tab?: 'dashboard' | 'report' | 'projects') => void;
}

const PRIMARY_POWER_FILTERS: PowerFuelFilter[] = ['all', 'thermal', 'hydro', 'nuclear', 'non_hydro'];
const THERMAL_SUB_FILTERS: PowerFuelFilter[] = ['thermal', 'coal', 'gas', 'oil'];
const NON_HYDRO_SUB_FILTERS: PowerFuelFilter[] = ['non_hydro', 'wind', 'solar', 'biomass', 'waste', 'geo_storage'];

export const LensRail: React.FC<LensRailProps> = ({
  atlas,
  reportsIndex,
  eraIndex,
  currentYear,
  lens,
  lang,
  cumulativeTrails,
  tradeYear,
  tradeChainFilter,
  powerFuelFilter,
  onSelectLens,
  onChangeTradeYear,
  onChangeTradeChain,
  onChangePowerFuelFilter,
  onOpenCountryReport,
}) => {
  const arcCountForChain = (chainId: string) =>
    atlas.arcs.filter((a) => {
      if (a.chain !== chainId) return false;
      const ys = a.year_start ?? atlas.eras[a.era].year_start;
      if (cumulativeTrails) return ys <= currentYear;
      return a.era === eraIndex && ys <= currentYear + 8;
    }).length;

  const overviewLens = {
    id: 'overview' as LensId,
    label: UI_TEXT.lensOverview[lang],
    icon: <Globe2 size={14} color="#e2b144" />,
    desc: UI_TEXT.lensOverviewDesc[lang],
  };

  const backboneLenses: { id: LensId; label: string; icon: React.ReactNode; desc: string }[] = [
    {
      id: 'energy',
      label: UI_TEXT.lensEnergy[lang],
      icon: <Zap size={14} color="#3ba57a" />,
      desc: UI_TEXT.lensEnergyDesc[lang],
    },
    {
      id: 'maritime',
      label: UI_TEXT.lensMaritime[lang],
      icon: <Anchor size={14} color="#38a3b8" />,
      desc: UI_TEXT.lensMaritimeDesc[lang],
    },
  ];

  const macroSandboxLenses: { id: LensId; label: string; icon: React.ReactNode; desc: string }[] = [
    {
      id: 'unido',
      label: UI_TEXT.lensUnido[lang],
      icon: <Factory size={14} color="#e2b144" />,
      desc: UI_TEXT.lensUnidoDesc[lang],
    },
    {
      id: 'rd',
      label: UI_TEXT.lensRd[lang],
      icon: <Cpu size={14} color="#56c4d8" />,
      desc: UI_TEXT.lensRdDesc[lang],
    },
    {
      id: 'rust',
      label: UI_TEXT.lensRust[lang],
      icon: <Flame size={14} color="#d97742" />,
      desc: UI_TEXT.lensRustDesc[lang],
    },
    {
      id: 'trade',
      label: UI_TEXT.lensTrade[lang],
      icon: <ArrowLeftRight size={14} color="#e04f44" />,
      desc: UI_TEXT.lensTradeDesc[lang],
    },
    {
      id: 'shock',
      label: UI_TEXT.lensShock[lang],
      icon: <AlertTriangle size={14} color="#e2b144" />,
      desc: UI_TEXT.lensShockDesc[lang],
    },
  ];

  const allNonChainLenses = [overviewLens, ...backboneLenses, ...macroSandboxLenses];
  const activeStrategic = allNonChainLenses.find((s) => s.id === lens);
  const activeChain = lens.startsWith('chain:')
    ? atlas.chains.find((c) => c.id === lens.slice(6))
    : null;

  const activePrimaryPower: PowerFuelFilter =
    THERMAL_SUB_FILTERS.includes(powerFuelFilter)
      ? 'thermal'
      : NON_HYDRO_SUB_FILTERS.includes(powerFuelFilter)
        ? 'non_hydro'
        : powerFuelFilter;

  const activePowerMeta = POWER_FILTER_META[powerFuelFilter] ?? POWER_FILTER_META.all;

  return (
    <aside className="lens-rail" aria-label="Atlas Navigation">
      {/* 1. Civilization Overview */}
      <div className="rail-section-title">{UI_TEXT.lensesHeader[lang]}</div>
      <div className="lens-list" style={{ marginBottom: 8 }}>
        <button
          id="lens-btn-overview"
          className={`lens-btn ${lens === 'overview' ? 'active' : ''}`}
          onClick={() => onSelectLens('overview')}
        >
          {overviewLens.icon}
          <span>{overviewLens.label}</span>
        </button>
      </div>

      {/* 2. Energy & Logistics Backbone */}
      <div className="rail-section-title">{UI_TEXT.sectionBackbone[lang]}</div>
      <div className="lens-list" style={{ marginBottom: 8 }}>
        {backboneLenses.map((item) => (
          <button
            key={item.id}
            id={`lens-btn-${item.id}`}
            className={`lens-btn ${lens === item.id ? 'active' : ''}`}
            onClick={() => onSelectLens(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* Inline Power Source Filter when Energy lens is active */}
      {lens === 'energy' && (
        <div
          style={{
            marginBottom: 10,
            padding: '8px 9px',
            borderRadius: 5,
            background: '#16202b',
            border: '1px solid rgba(226,232,240,0.12)',
          }}
        >
          <div style={{ fontSize: 10.5, color: '#9ba8b6', fontWeight: 600, marginBottom: 6 }}>
            {pickText(lang, '电源类型筛选 (GEM + WRI 125,376 座)', 'Power Source Filter (GEM + WRI 125k)')}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {PRIMARY_POWER_FILTERS.map((fid) => {
              const meta = POWER_FILTER_META[fid];
              const isAct = activePrimaryPower === fid;
              return (
                <button
                  key={fid}
                  id={`power-filter-${fid}`}
                  className={`btn-editorial ${isAct ? 'active' : ''}`}
                  style={{ height: 23, fontSize: 10.5, padding: '0 7px' }}
                  onClick={() => onChangePowerFuelFilter(fid)}
                >
                  {fid !== 'all' && (
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: meta.color }} />
                  )}
                  <span>{pickText(lang, meta.zh, meta.en)}</span>
                </button>
              );
            })}
          </div>

          {activePrimaryPower === 'thermal' && (
            <div style={{ marginTop: 7, paddingTop: 6, borderTop: '1px solid rgba(226,232,240,0.08)' }}>
              <div style={{ fontSize: 10, color: '#687686', marginBottom: 4 }}>
                {pickText(lang, '火电细分：', 'Thermal subtypes:')}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {THERMAL_SUB_FILTERS.map((sf) => {
                  const meta = POWER_FILTER_META[sf];
                  const label = sf === 'thermal' ? pickText(lang, '全部火电', 'All Thermal') : pickText(lang, meta.zh, meta.en);
                  return (
                    <button
                      key={sf}
                      className={`btn-editorial ${powerFuelFilter === sf ? 'active' : ''}`}
                      style={{ height: 21, fontSize: 10, padding: '0 6px' }}
                      onClick={() => onChangePowerFuelFilter(sf)}
                    >
                      <span style={{ width: 5, height: 5, borderRadius: '50%', background: meta.color }} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activePrimaryPower === 'non_hydro' && (
            <div style={{ marginTop: 7, paddingTop: 6, borderTop: '1px solid rgba(226,232,240,0.08)' }}>
              <div style={{ fontSize: 10, color: '#687686', marginBottom: 4 }}>
                {pickText(lang, '非水新能源细分：', 'Non-hydro subtypes:')}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {NON_HYDRO_SUB_FILTERS.map((sf) => {
                  const meta = POWER_FILTER_META[sf];
                  const label = sf === 'non_hydro' ? pickText(lang, '全部非水', 'All Non-Hydro') : pickText(lang, meta.zh, meta.en);
                  return (
                    <button
                      key={sf}
                      className={`btn-editorial ${powerFuelFilter === sf ? 'active' : ''}`}
                      style={{ height: 21, fontSize: 10, padding: '0 6px' }}
                      onClick={() => onChangePowerFuelFilter(sf)}
                    >
                      <span style={{ width: 5, height: 5, borderRadius: '50%', background: meta.color }} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {reportsIndex && Object.keys(reportsIndex.countries).length > 0 && onOpenCountryReport && (
            <div style={{ marginTop: 8, paddingTop: 7, borderTop: '1px solid rgba(226,232,240,0.09)' }}>
              <div
                style={{
                  fontSize: 10,
                  color: '#e2b144',
                  fontWeight: 700,
                  marginBottom: 5,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <BookOpen size={11} />
                {pickText(lang, '出海国别深度研报 (HTML+MD)', 'Country Power Reports')}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {Object.values(reportsIndex.countries).map((rep) => (
                  <button
                    key={rep.iso3}
                    type="button"
                    className="btn-editorial"
                    style={{
                      height: 23,
                      fontSize: 10.5,
                      padding: '0 8px',
                      borderColor: 'rgba(226,177,68,0.45)',
                      color: '#fde68a',
                      background: 'rgba(226,177,68,0.09)',
                    }}
                    onClick={() => onOpenCountryReport(rep.iso3, 'dashboard')}
                  >
                    <span>{pickText(lang, `${rep.country_zh} (${rep.iso3})`, `${rep.country_en} (${rep.iso3})`)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. 12 Physical Core Industries (Strict Hub + Flow Filter) */}
      <div className="rail-section-title">{UI_TEXT.chainsHeader[lang]}</div>
      <div
        className="lens-list"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 4,
          marginBottom: 8,
        }}
      >
        {atlas.chains.map((chain) => {
          const lid: LensId = `chain:${chain.id}`;
          const cnt = arcCountForChain(chain.id);
          return (
            <button
              key={chain.id}
              id={`lens-btn-${chain.id}`}
              className={`lens-btn ${lens === lid ? 'active' : ''}`}
              style={{ padding: '5px 7px', fontSize: 11.5, gap: 5 }}
              title={pickText(lang, chain.name_zh, chain.name_en)}
              onClick={() => onSelectLens(lid)}
            >
              <span className="lens-swatch" style={{ background: chain.color, flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {pickText(lang, chain.short_zh, chain.short_en)}
              </span>
              <span className="lens-count tabular" style={{ marginLeft: 'auto', fontSize: 10 }}>
                {cnt}
              </span>
            </button>
          );
        })}
      </div>

      {/* 4. Macro Diagnostics & Trade Sandbox */}
      <div className="rail-section-title">{UI_TEXT.sectionMacroSandbox[lang]}</div>
      <div className="lens-list">
        {macroSandboxLenses.map((item) => (
          <button
            key={item.id}
            id={`lens-btn-${item.id}`}
            className={`lens-btn ${lens === item.id ? 'active' : ''}`}
            onClick={() => onSelectLens(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* Inline UN Comtrade Year & HS Filter when Trade lens is active */}
      {lens === 'trade' && (
        <div
          style={{
            marginTop: 8,
            marginBottom: 8,
            padding: '8px 9px',
            borderRadius: 5,
            background: '#16202b',
            border: '1px solid rgba(226,232,240,0.12)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
            <span style={{ fontSize: 10.5, color: '#9ba8b6', fontWeight: 600 }}>
              {UI_TEXT.tradeYearLabel[lang]}
            </span>
            <div className="lang-toggle" style={{ height: 24 }}>
              <button
                id="trade-year-2010"
                className={tradeYear === 2010 ? 'active' : ''}
                style={{ fontSize: 11, padding: '0 7px' }}
                onClick={() => onChangeTradeYear(2010)}
              >
                2010
              </button>
              <button
                id="trade-year-2023"
                className={tradeYear === 2023 ? 'active' : ''}
                style={{ fontSize: 11, padding: '0 7px' }}
                onClick={() => onChangeTradeYear(2023)}
              >
                2023
              </button>
            </div>
          </div>

          <select
            id="trade-chain-select"
            className="compare-select"
            style={{ height: 28, fontSize: 11.5 }}
            value={tradeChainFilter}
            onChange={(e) => onChangeTradeChain(e.target.value as 'all' | ChainId)}
          >
            <option value="all">{UI_TEXT.tradeChainAll[lang]}</option>
            {atlas.chains.map((ch) => {
              const hs = atlas.comtrade?.hs_labels[ch.id]?.code ?? '';
              return (
                <option key={ch.id} value={ch.id}>
                  {pickText(lang, ch.short_zh, ch.short_en)} ({hs})
                </option>
              );
            })}
          </select>
        </div>
      )}

      <div className="rail-legend">
        <div>
          {activeStrategic
            ? activeStrategic.desc
            : activeChain
              ? pickText(lang, activeChain.summary_zh, activeChain.summary_en)
              : ''}
        </div>

        {lens === 'shock' ? (
          <>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#e3120b' }} />
              <span>{pickText(lang, '红色虚线：受加税/断链冲击走廊', 'Red dashed: Disrupted / taxed flow')}</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#3ba57a' }} />
              <span>{pickText(lang, '绿色实线：潜在替代迁徙承接地', 'Emerald solid: Rerouted gain')}</span>
            </div>
          </>
        ) : lens === 'trade' ? (
          <>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#e04f44' }} />
              <span>{pickText(lang, '弧线粗细 = 实际出口额 ($B)', 'Arc thickness = Export USD B')}</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#e2b144' }} />
              <span>{pickText(lang, '点击弧线查看 2010→2023 变化', 'Click arc for 2010→2023 delta')}</span>
            </div>
          </>
        ) : lens === 'energy' ? (
          powerFuelFilter === 'all' ? (
            <>
              <div className="legend-row">
                <span className="legend-dot" style={{ background: '#e06c38' }} />
                <span>{pickText(lang, '煤电主导节点 (火电)', 'Coal-dominant node')}</span>
              </div>
              <div className="legend-row">
                <span className="legend-dot" style={{ background: '#5b9bd5' }} />
                <span>{pickText(lang, '气电/油电/混合装机', 'Gas / Oil / Mixed grid')}</span>
              </div>
              <div className="legend-row">
                <span className="legend-dot" style={{ background: '#38a3b8' }} />
                <span>{pickText(lang, '水电/核电/非水新能源主导', 'Hydro / Nuclear / Renewables')}</span>
              </div>
              <div className="legend-row">
                <span className="legend-dot" style={{ background: 'transparent', border: '1.5px solid #e2b144' }} />
                <span>{pickText(lang, '金色空心环：当年建设中', 'Gold ring: Under construction')}</span>
              </div>
            </>
          ) : (
            <>
              <div className="legend-row">
                <span className="legend-dot" style={{ background: activePowerMeta.color }} />
                <span>
                  {pickText(lang, '当前筛选：', 'Filtered: ')}
                  {pickText(lang, activePowerMeta.zh, activePowerMeta.en)}
                </span>
              </div>
              <div className="legend-row">
                <span className="legend-dot" style={{ background: 'transparent', border: '1.5px solid #e2b144' }} />
                <span>{pickText(lang, '圆点大小 = 该电源装机 (MW)', 'Dot size = Source MW')}</span>
              </div>
            </>
          )
        ) : lens === 'unido' ? (
          <>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#e2b144' }} />
              <span>{pickText(lang, '中高技术制造 > 50% MVA', 'MHT > 50% MVA (UNIDO)')}</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#9c7d35' }} />
              <span>{pickText(lang, '中高技术制造 30%–50%', 'MHT 30%–50% MVA')}</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#303b48' }} />
              <span>{pickText(lang, '中高技术制造 < 30%', 'MHT < 30% MVA')}</span>
            </div>
          </>
        ) : lens === 'rd' ? (
          <>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#56c4d8' }} />
              <span>{pickText(lang, 'R&D > 3.0% GDP', 'R&D > 3.0% GDP')}</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#2d7a94' }} />
              <span>{pickText(lang, 'R&D 1.5%–3.0% GDP', 'R&D 1.5%–3.0% GDP')}</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#1e3244' }} />
              <span>{pickText(lang, 'R&D < 1.5% GDP', 'R&D < 1.5% GDP')}</span>
            </div>
          </>
        ) : (
          <>
            {(['peak', 'emerging', 'rust', 'reborn'] as const).map((st) => (
              <div key={st} className="legend-row">
                <span className="legend-dot" style={{ background: LIFECYCLE_LABELS[st].color }} />
                <span>{pickText(lang, LIFECYCLE_LABELS[st].zh, LIFECYCLE_LABELS[st].en)}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </aside>
  );
};
