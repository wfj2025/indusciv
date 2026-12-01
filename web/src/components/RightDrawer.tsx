import React from 'react';
import { AlertTriangle, ArrowRight, Compass, GitCompareArrows, Sparkles, X } from 'lucide-react';
import {
  DISTRICT_LABELS,
  DRIVER_META,
  LIFECYCLE_LABELS,
  UI_TEXT,
  YIELD_META,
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
} from '../types/atlas';

interface RightDrawerProps {
  atlas: AtlasData;
  eraIndex: number;
  currentYear: number;
  lens: LensId;
  lang: Lang;
  cumulativeTrails: boolean;
  tradeYear: 2010 | 2023;
  tradeChainFilter: 'all' | ChainId;
  shockConfig: ShockConfig;
  shockResult: ShockResult | null;
  selectedHub: IndustrialHub | null;
  compareHub: IndustrialHub | null;
  selectedArc: MigrationArc | null;
  selectedTrade: ComtradeCorridor | null;
  onCloseSelection: () => void;
  onSelectEra: (idx: number) => void;
  onSelectHub: (hubId: string) => void;
  onSelectCompareHub: (hubId: string | null) => void;
  onSelectArc: (arcId: string) => void;
  onSelectTrade: (tradeId: string | null) => void;
  onChangeShockConfig: (cfg: ShockConfig) => void;
  onLaunchCorridorShock: (exporter: string, importer: TargetImporter, chain: ChainId) => void;
  onFlyToHub: (hub: IndustrialHub) => void;
}

const CLASSIC_MATCHUPS: { a: string; b: string; zh: string; en: string }[] = [
  { a: 'detroit', b: 'shenzhen_dongguan', zh: '底特律 vs 深圳', en: 'Detroit vs Shenzhen' },
  { a: 'manchester', b: 'dhaka', zh: '曼彻斯特 vs 达卡', en: 'Manchester vs Dhaka' },
  { a: 'hsinchu_tainan', b: 'phoenix', zh: '新竹 vs 凤凰城', en: 'Hsinchu vs Phoenix' },
  { a: 'ruhr', b: 'ningde_changzhou', zh: '鲁尔区 vs 宁德', en: 'Ruhr vs Ningde' },
];

export const RightDrawer: React.FC<RightDrawerProps> = ({
  atlas,
  eraIndex,
  currentYear,
  lens,
  lang,
  cumulativeTrails,
  tradeYear,
  tradeChainFilter,
  shockConfig,
  shockResult,
  selectedHub,
  compareHub,
  selectedArc,
  selectedTrade,
  onCloseSelection,
  onSelectEra,
  onSelectHub,
  onSelectCompareHub,
  onSelectArc,
  onSelectTrade,
  onChangeShockConfig,
  onLaunchCorridorShock,
  onFlyToHub,
}) => {
  const hubMap = new Map(atlas.hubs.map((h) => [h.id, h]));
  const chainMap = new Map(atlas.chains.map((c) => [c.id, c]));
  const currentEra = atlas.eras[eraIndex];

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
              .filter((h) => h.id !== selectedHub.id)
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
                <td style={{ color: '#9ba8b6' }}>{pickText(lang, '制造业增加值', 'Mfg. Value Added')}</td>
                <td className="tabular">{ca?.latest.manf_usd_b != null ? `$${ca.latest.manf_usd_b}B` : '—'}</td>
                <td className="tabular">{cb?.latest.manf_usd_b != null ? `$${cb.latest.manf_usd_b}B` : '—'}</td>
              </tr>
              <tr style={{ cursor: 'default' }}>
                <td style={{ color: '#9ba8b6' }}>{pickText(lang, '制造业占GDP', 'Mfg. % GDP')}</td>
                <td className="tabular">{ca?.latest.manf_pct != null ? `${ca.latest.manf_pct}%` : '—'}</td>
                <td className="tabular">{cb?.latest.manf_pct != null ? `${cb.latest.manf_pct}%` : '—'}</td>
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
                  {pickText(lang, `人均GDP (${currentEra.anchor_year})`, `GDP/cap (${currentEra.anchor_year})`)}
                </div>
                <div className="stat-cell-value tabular">
                  {cEra?.gdp_pc ? `$${Math.round(cEra.gdp_pc).toLocaleString()}` : '—'}
                </div>
              </div>
              <div className="stat-cell">
                <div className="stat-cell-label">
                  {pickText(lang, '最新制造业增加值', 'Latest Mfg. Value Added')}
                </div>
                <div className="stat-cell-value tabular">
                  {cLatest?.manf_usd_b != null ? `$${cLatest.manf_usd_b.toLocaleString()}B` : 'N/A'}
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
            <div style={{ marginTop: 7, fontSize: 10.5, color: '#687686' }}>
              {UI_TEXT.empiricalSourceNote[lang]}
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
            <p className="drawer-subtitle tabular" style={{ color: '#e2b144' }}>
              {selectedArc.year_span}
            </p>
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

  // ==================== 4. UN COMTRADE TRADE LENS FEED ====================
  if (lens === 'trade' && atlas.comtrade) {
    const ranked = atlas.comtrade.corridors
      .filter((c) => tradeChainFilter === 'all' || c.chain === tradeChainFilter)
      .sort((a, b) =>
        tradeYear === 2023 ? b.usd_2023_b - a.usd_2023_b : b.usd_2010_b - a.usd_2010_b
      )
      .slice(0, 18);

    return (
      <aside className="right-drawer" aria-label="UN Comtrade Trade Feed">
        <div className="drawer-header">
          <div>
            <div className="drawer-kicker" style={{ color: '#e04f44' }}>
              UN COMTRADE PUBLIC API · {tradeYear}
            </div>
            <h2 className="drawer-title">{UI_TEXT.lensTrade[lang]}</h2>
            <p className="drawer-subtitle">{UI_TEXT.lensTradeDesc[lang]}</p>
          </div>
        </div>

        <div className="drawer-section" style={{ borderTop: 'none', paddingTop: 6 }}>
          <div className="drawer-section-label">
            {pickText(lang, `TOP ${ranked.length} 真实双边贸易走廊 (${tradeYear})`, `Top ${ranked.length} Bilateral Corridors (${tradeYear})`)}
          </div>
          {ranked.map((tr) => {
            const ch = chainMap.get(tr.chain);
            const hs = atlas.comtrade?.hs_labels[tr.chain];
            const fc = atlas.countries[tr.from];
            const tc = atlas.countries[tr.to];
            const val = tradeYear === 2023 ? tr.usd_2023_b : tr.usd_2010_b;
            return (
              <button key={tr.id} className="flow-link-btn" onClick={() => onSelectTrade(tr.id)}>
                <div className="flow-link-top">
                  <span style={{ color: ch?.color, fontWeight: 600 }}>
                    {ch ? pickText(lang, ch.short_zh, ch.short_en) : tr.chain} · {hs?.code}
                  </span>
                  <span className="tabular" style={{ color: '#edeae4', fontWeight: 600 }}>
                    ${val}B
                  </span>
                </div>
                <div className="flow-link-title">
                  {fc ? pickText(lang, fc.name_zh, fc.name_en) : tr.from} →{' '}
                  {tc ? pickText(lang, tc.name_zh, tc.name_en) : tr.to}
                </div>
                <div style={{ fontSize: 11, color: '#9ba8b6' }} className="tabular">
                  {tr.y2010}: ${tr.usd_2010_b}B → {tr.y2023}: ${tr.usd_2023_b}B
                  {tr.pct_change != null ? ` (${tr.pct_change >= 0 ? '+' : ''}${tr.pct_change}%)` : ''}
                </div>
              </button>
            );
          })}
          <p style={{ marginTop: 8, fontSize: 10.5, color: '#687686', lineHeight: 1.45 }}>
            {UI_TEXT.tradeMirrorNote[lang]}
          </p>
        </div>
      </aside>
    );
  }

  // ==================== 5. DEFAULT EPOCH BRIEFING + CLASSIC MATCHUPS ====================
  const activeChainId = lens.startsWith('chain:') ? lens.slice(6) : null;
  const feedArcs = atlas.arcs.filter((arc) => {
    if (activeChainId && arc.chain !== activeChainId) return false;
    const ys = arc.year_start ?? atlas.eras[arc.era].year_start;
    if (cumulativeTrails) return ys <= currentYear;
    return arc.era === eraIndex && ys <= currentYear + 8;
  });

  return (
    <aside className="right-drawer" aria-label="Epoch Briefing">
      <div className="drawer-header">
        <div>
          <div className="drawer-kicker">
            {UI_TEXT.eraBriefing[lang]} · {currentYear}
          </div>
          <h2 className="drawer-title">{pickText(lang, currentEra.title_zh, currentEra.title_en)}</h2>
          <p className="drawer-subtitle">{pickText(lang, currentEra.subtitle_zh, currentEra.subtitle_en)}</p>
        </div>
      </div>

      <div className="drawer-section" style={{ borderTop: 'none', paddingTop: 4 }}>
        <p className="story-copy">{pickText(lang, currentEra.briefing_zh, currentEra.briefing_en)}</p>
      </div>

      {/* 1-Click Classic Industrial Matchups */}
      <div className="drawer-section">
        <div className="drawer-section-label">{UI_TEXT.classicMatchups[lang]}</div>
        <div className="tag-wrap">
          {CLASSIC_MATCHUPS.map((m) => (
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
            const fromHub = hubMap.get(arc.from);
            const toHub = hubMap.get(arc.to);
            return (
              <button key={arc.id} className="flow-link-btn" onClick={() => onSelectArc(arc.id)}>
                <div className="flow-link-top">
                  <span style={{ color: ch?.color, fontWeight: 600 }}>
                    {ch ? pickText(lang, ch.short_zh, ch.short_en) : arc.chain}
                  </span>
                  <span className="tabular">{arc.year_span}</span>
                </div>
                <div className="flow-link-title">{pickText(lang, arc.title_zh, arc.title_en)}</div>
                <div style={{ fontSize: 11, color: '#9ba8b6' }}>
                  {fromHub ? shortName(fromHub) : ''} → {toHub ? shortName(toHub) : ''}
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
