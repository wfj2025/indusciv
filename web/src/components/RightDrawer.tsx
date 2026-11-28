import React from 'react';
import { ArrowRight, Compass, Sparkles, X } from 'lucide-react';
import {
  DISTRICT_LABELS,
  DRIVER_META,
  LIFECYCLE_LABELS,
  UI_TEXT,
  YIELD_META,
  pickText,
} from '../i18n/translations';
import type {
  AtlasData,
  IndustrialHub,
  Lang,
  LensId,
  MigrationArc,
} from '../types/atlas';

interface RightDrawerProps {
  atlas: AtlasData;
  eraIndex: number;
  lens: LensId;
  lang: Lang;
  cumulativeTrails: boolean;
  selectedHub: IndustrialHub | null;
  selectedArc: MigrationArc | null;
  onCloseSelection: () => void;
  onSelectEra: (idx: number) => void;
  onSelectHub: (hubId: string) => void;
  onSelectArc: (arcId: string) => void;
  onFlyToHub: (hub: IndustrialHub) => void;
}

export const RightDrawer: React.FC<RightDrawerProps> = ({
  atlas,
  eraIndex,
  lens,
  lang,
  cumulativeTrails,
  selectedHub,
  selectedArc,
  onCloseSelection,
  onSelectEra,
  onSelectHub,
  onSelectArc,
  onFlyToHub,
}) => {
  const hubMap = new Map(atlas.hubs.map((h) => [h.id, h]));
  const chainMap = new Map(atlas.chains.map((c) => [c.id, c]));
  const currentEra = atlas.eras[eraIndex];

  // ==================== 1. CITY / HUB VIEW ====================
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

    // SVG 5-epoch sparkline points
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
            <div className="state-badge" style={{ color: st.color }}>
              <span className="legend-dot" style={{ background: st.color }} />
              <span>{pickText(lang, st.zh, st.en)}</span>
              <span className="tabular" style={{ color: '#edeae4', marginLeft: 4 }}>
                {es.power}/100
              </span>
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

        {/* Historical Narrative */}
        <div className="drawer-section">
          <p className="story-copy">{pickText(lang, selectedHub.story_zh, selectedHub.story_en)}</p>
        </div>

        {/* Wonder */}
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

        {/* Districts */}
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

        {/* 260-Year Trajectory Sparkline */}
        <div className="drawer-section">
          <div className="drawer-section-label">{UI_TEXT.trajectoryTitle[lang]}</div>
          <svg width="100%" viewBox={`0 0 ${sparkW} ${sparkH + 16}`} style={{ overflow: 'visible' }}>
            <path d={polyPath} fill="none" stroke="#9ba8b6" strokeWidth={1.7} />
            {pts.map((p) => {
              const active = p.idx === eraIndex;
              const col = LIFECYCLE_LABELS[p.state].color;
              return (
                <g
                  key={p.idx}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onSelectEra(p.idx)}
                >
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

        {/* Connected Migrations */}
        {connectedArcs.length > 0 && (
          <div className="drawer-section">
            <div className="drawer-section-label">{UI_TEXT.connectedFlows[lang]}</div>
            {connectedArcs.map((arc) => {
              const isOut = arc.from === selectedHub.id;
              const peer = hubMap.get(isOut ? arc.to : arc.from);
              const ch = chainMap.get(arc.chain);
              return (
                <button
                  key={arc.id}
                  className="flow-link-btn"
                  onClick={() => onSelectArc(arc.id)}
                >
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

        {/* Real Empirical National Benchmark */}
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
                  {pickText(lang, '制造业占GDP比重', 'Manufacturing % GDP')}
                </div>
                <div className="stat-cell-value tabular">
                  {cLatest?.manf_pct != null ? `${cLatest.manf_pct}%` : 'N/A'}
                </div>
              </div>
              <div className="stat-cell">
                <div className="stat-cell-label">
                  {pickText(lang, '发电量 / 低碳占比', 'Electricity / Low-Carbon')}
                </div>
                <div className="stat-cell-value tabular">
                  {cLatest?.elec_twh != null
                    ? `${Math.round(cLatest.elec_twh).toLocaleString()} TWh`
                    : '—'}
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

  // ==================== 2. MIGRATION ADVISOR VIEW ====================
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

        {/* Origin -> Destination route chips */}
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
                {pickText(lang, origin.name_zh, origin.name_en).split('（')[0].split(' (')[0]}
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
                {pickText(lang, dest.name_zh, dest.name_en).split('（')[0].split(' (')[0]}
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

  // ==================== 3. DEFAULT EPOCH BRIEFING & MIGRATION FEED ====================
  const activeChainId = lens.startsWith('chain:') ? lens.slice(6) : null;
  const feedArcs = atlas.arcs.filter((arc) => {
    const eraOk = cumulativeTrails ? arc.era <= eraIndex : arc.era === eraIndex;
    if (!eraOk) return false;
    if (activeChainId && arc.chain !== activeChainId) return false;
    return true;
  });

  return (
    <aside className="right-drawer" aria-label="Epoch Briefing">
      <div className="drawer-header">
        <div>
          <div className="drawer-kicker">
            {UI_TEXT.eraBriefing[lang]} · {currentEra.year_start}–{currentEra.index === 4 ? '2025+' : currentEra.year_end}
          </div>
          <h2 className="drawer-title">{pickText(lang, currentEra.title_zh, currentEra.title_en)}</h2>
          <p className="drawer-subtitle">{pickText(lang, currentEra.subtitle_zh, currentEra.subtitle_en)}</p>
        </div>
      </div>

      <div className="drawer-section" style={{ borderTop: 'none', paddingTop: 4 }}>
        <p className="story-copy">{pickText(lang, currentEra.briefing_zh, currentEra.briefing_en)}</p>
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
              <button
                key={arc.id}
                className="flow-link-btn"
                onClick={() => onSelectArc(arc.id)}
              >
                <div className="flow-link-top">
                  <span style={{ color: ch?.color, fontWeight: 600 }}>
                    {ch ? pickText(lang, ch.short_zh, ch.short_en) : arc.chain}
                  </span>
                  <span className="tabular">{arc.year_span}</span>
                </div>
                <div className="flow-link-title">{pickText(lang, arc.title_zh, arc.title_en)}</div>
                <div style={{ fontSize: 11, color: '#9ba8b6' }}>
                  {fromHub ? pickText(lang, fromHub.name_zh, fromHub.name_en).split('（')[0].split(' (')[0] : ''}{' '}
                  →{' '}
                  {toHub ? pickText(lang, toHub.name_zh, toHub.name_en).split('（')[0].split(' (')[0] : ''}
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
