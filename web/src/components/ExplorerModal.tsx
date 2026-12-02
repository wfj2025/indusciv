import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  LIFECYCLE_LABELS,
  UI_TEXT,
  UNIDO_SECTOR_META,
  formatPopulation,
  pickText,
} from '../i18n/translations';
import type { AtlasData, ChainId, ComtradeCorridor, IndustrialHub, Lang } from '../types/atlas';

interface ExplorerModalProps {
  atlas: AtlasData;
  eraIndex: number;
  currentYear: number;
  lang: Lang;
  onClose: () => void;
  onJumpToHub: (hub: IndustrialHub) => void;
  onInspectTrade: (corridor: ComtradeCorridor) => void;
}

const POWER_COLORS: Record<string, { color: string; zh: string; en: string }> = {
  CHN: { color: '#e04f44', zh: '中国', en: 'China' },
  USA: { color: '#5b9bd5', zh: '美国', en: 'USA' },
  JPN: { color: '#e2b144', zh: '日本', en: 'Japan' },
  DEU: { color: '#38a3b8', zh: '德国', en: 'Germany' },
  GBR: { color: '#d97742', zh: '英国', en: 'UK' },
  IND: { color: '#3ba57a', zh: '印度', en: 'India' },
  KOR: { color: '#9cc4e4', zh: '韩国', en: 'South Korea' },
  MEX: { color: '#c7a46b', zh: '墨西哥', en: 'Mexico' },
  VNM: { color: '#7cc4a0', zh: '越南', en: 'Vietnam' },
  OTH: { color: '#394654', zh: '其他经济体', en: 'Rest of Tracked' },
};

const POWER_KEYS = ['GBR', 'USA', 'DEU', 'JPN', 'KOR', 'CHN', 'IND', 'MEX', 'VNM', 'OTH'];

export const ExplorerModal: React.FC<ExplorerModalProps> = ({
  atlas,
  eraIndex,
  currentYear,
  lang,
  onClose,
  onJumpToHub,
  onInspectTrade,
}) => {
  const [tab, setTab] = useState<'shares' | 'unido' | 'trade' | 'scatter' | 'energy' | 'hubs'>('shares');
  const [shareMode, setShareMode] = useState<'manf' | 'gdp' | 'pop'>('manf');
  const [tradeFilter, setTradeFilter] = useState<'all' | ChainId>('all');
  const [sortCol, setSortCol] = useState<'power' | 'production' | 'science' | 'gold'>('power');
  const [unidoSort, setUnidoSort] = useState<'mht_va' | 'mht_exp' | 'mva_pc' | 'pop'>('mht_va');

  const energyRows = useMemo(() => {
    return Object.values(atlas.countries)
      .filter((c) => c.latest.elec_twh != null && c.latest.elec_twh > 150)
      .sort((a, b) => (b.latest.elec_twh ?? 0) - (a.latest.elec_twh ?? 0))
      .slice(0, 14);
  }, [atlas.countries]);

  const unidoRows = useMemo(() => {
    const list = Object.values(atlas.countries).filter(
      (c) => c.latest.unido_mht_va_pct != null || c.latest.unido_mht_exp_pct != null || c.latest.pop_m != null
    );
    return list.sort((a, b) => {
      if (unidoSort === 'mht_va') return (b.latest.unido_mht_va_pct ?? -1) - (a.latest.unido_mht_va_pct ?? -1);
      if (unidoSort === 'mht_exp') return (b.latest.unido_mht_exp_pct ?? -1) - (a.latest.unido_mht_exp_pct ?? -1);
      if (unidoSort === 'mva_pc') return (b.latest.mva_pc ?? -1) - (a.latest.mva_pc ?? -1);
      return (b.latest.pop_m ?? -1) - (a.latest.pop_m ?? -1);
    });
  }, [atlas.countries, unidoSort]);

  const countryPrimaryHub = useMemo(() => {
    const map = new Map<string, IndustrialHub>();
    for (const h of atlas.hubs) {
      const prev = map.get(h.iso3);
      if (!prev || h.eras[eraIndex].power > prev.eras[eraIndex].power) {
        map.set(h.iso3, h);
      }
    }
    return map;
  }, [atlas.hubs, eraIndex]);

  // Stacked area chart points
  const sharePoints = useMemo(() => {
    return atlas.global_timeline.filter((pt) => {
      if (shareMode === 'manf') return Object.keys(pt.manf_shares).length > 0;
      if (shareMode === 'pop') return Object.keys(pt.pop_shares ?? {}).length > 0;
      return Object.keys(pt.gdp_shares).length > 0;
    });
  }, [atlas.global_timeline, shareMode]);

  // Scatter points (countries with both Maddison GDP/cap and World Bank Manufacturing %)
  const scatterRows = useMemo(() => {
    return Object.values(atlas.countries)
      .filter((c) => c.latest.gdp_pc && c.latest.manf_pct && c.latest.manf_usd_b)
      .sort((a, b) => (b.latest.manf_usd_b ?? 0) - (a.latest.manf_usd_b ?? 0));
  }, [atlas.countries]);

  const sortedHubs = useMemo(() => {
    return atlas.hubs
      .filter((h) => h.founded_year == null || h.founded_year <= currentYear)
      .sort((a, b) => {
        if (sortCol === 'power') return b.eras[eraIndex].power - a.eras[eraIndex].power;
        return b.yields[eraIndex][sortCol] - a.yields[eraIndex][sortCol];
      });
  }, [atlas.hubs, eraIndex, currentYear, sortCol]);

  // Render stacked area SVG
  const renderSharesChart = () => {
    const W = 920;
    const H = 330;
    const padL = 44;
    const padR = 20;
    const padT = 18;
    const padB = 34;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    if (sharePoints.length < 2) return null;

    const xAt = (i: number) => padL + (i / (sharePoints.length - 1)) * innerW;
    const yAt = (pct: number) => padT + innerH * (1 - pct / 100);

    // Compute cumulative bands
    const cumBottoms: number[][] = Array.from({ length: sharePoints.length }, () => []);
    const cumTops: number[][] = Array.from({ length: sharePoints.length }, () => []);

    sharePoints.forEach((pt, pi) => {
      const dict =
        shareMode === 'manf'
          ? pt.manf_shares
          : shareMode === 'pop'
            ? (pt.pop_shares ?? {})
            : pt.gdp_shares;
      let acc = 0;
      POWER_KEYS.forEach((k) => {
        cumBottoms[pi].push(acc);
        acc = Math.min(100, acc + (dict[k] ?? 0));
        cumTops[pi].push(acc);
      });
    });

    return (
      <div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
          <button
            className={`btn-editorial ${shareMode === 'manf' ? 'active' : ''}`}
            onClick={() => setShareMode('manf')}
          >
            {UI_TEXT.explorer.shareMetricManf[lang]}
          </button>
          <button
            className={`btn-editorial ${shareMode === 'gdp' ? 'active' : ''}`}
            onClick={() => setShareMode('gdp')}
          >
            {UI_TEXT.explorer.shareMetricGdp[lang]}
          </button>
          <button
            id="share-metric-pop"
            className={`btn-editorial ${shareMode === 'pop' ? 'active' : ''}`}
            onClick={() => setShareMode('pop')}
          >
            {UI_TEXT.explorer.shareMetricPop[lang]}
          </button>
        </div>

        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ background: '#0c1219', borderRadius: 6 }}>
          {[0, 25, 50, 75, 100].map((v) => (
            <g key={v}>
              <line x1={padL} x2={W - padR} y1={yAt(v)} y2={yAt(v)} stroke="rgba(226,232,240,0.08)" />
              <text
                x={padL - 8}
                y={yAt(v) + 4}
                textAnchor="end"
                fill="#687686"
                fontSize={10.5}
                fontFamily="JetBrains Mono, monospace"
              >
                {v}%
              </text>
            </g>
          ))}

          {POWER_KEYS.map((key, ki) => {
            const topPts = sharePoints.map((_, pi) => `${xAt(pi).toFixed(1)},${yAt(cumTops[pi][ki]).toFixed(1)}`);
            const botPts = sharePoints
              .map((_, pi) => `${xAt(pi).toFixed(1)},${yAt(cumBottoms[pi][ki]).toFixed(1)}`)
              .reverse();
            const d = `M${topPts.join(' L')} L${botPts.join(' L')} Z`;
            return (
              <path
                key={key}
                d={d}
                fill={POWER_COLORS[key].color}
                fillOpacity={key === 'OTH' ? 0.55 : 0.85}
                stroke="#0c1219"
                strokeWidth={0.8}
              />
            );
          })}

          {sharePoints.map((pt, pi) => (
            <text
              key={pt.year}
              x={xAt(pi)}
              y={H - 10}
              textAnchor="middle"
              fill="#9ba8b6"
              fontSize={10.5}
              fontFamily="JetBrains Mono, monospace"
            >
              {pt.year}
            </text>
          ))}
        </svg>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 12, fontSize: 12 }}>
          {POWER_KEYS.map((k) => {
            const lastPt = sharePoints[sharePoints.length - 1];
            const latestDict =
              shareMode === 'manf'
                ? lastPt.manf_shares
                : shareMode === 'pop'
                  ? (lastPt.pop_shares ?? {})
                  : lastPt.gdp_shares;
            return (
              <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#cdd6df' }}>
                <span className="lens-swatch" style={{ background: POWER_COLORS[k].color }} />
                <span>{pickText(lang, POWER_COLORS[k].zh, POWER_COLORS[k].en)}</span>
                <span className="tabular" style={{ color: '#9ba8b6' }}>
                  {(latestDict[k] ?? 0).toFixed(1)}%
                </span>
              </span>
            );
          })}
        </div>
      </div>
    );
  };

  // Render scatter SVG
  const renderScatter = () => {
    const W = 920;
    const H = 370;
    const padL = 54;
    const padR = 28;
    const padT = 22;
    const padB = 42;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const logMin = Math.log10(2000);
    const logMax = Math.log10(90000);
    const xOf = (gdppc: number) =>
      padL + ((Math.log10(Math.max(2000, Math.min(90000, gdppc))) - logMin) / (logMax - logMin)) * innerW;
    const yOf = (mp: number) => padT + innerH * (1 - Math.min(36, mp) / 36);

    return (
      <div>
        <p style={{ margin: '0 0 12px', fontSize: 12, color: '#9ba8b6' }}>
          {UI_TEXT.explorer.scatterHint[lang]}
        </p>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ background: '#0c1219', borderRadius: 6 }}>
          {[0, 10, 20, 30].map((v) => (
            <g key={v}>
              <line x1={padL} x2={W - padR} y1={yOf(v)} y2={yOf(v)} stroke="rgba(226,232,240,0.08)" />
              <text x={padL - 8} y={yOf(v) + 4} textAnchor="end" fill="#687686" fontSize={10.5} className="tabular">
                {v}%
              </text>
            </g>
          ))}
          {[3000, 10000, 30000, 60000].map((g) => (
            <g key={g}>
              <line x1={xOf(g)} x2={xOf(g)} y1={padT} y2={H - padB} stroke="rgba(226,232,240,0.08)" />
              <text x={xOf(g)} y={H - 18} textAnchor="middle" fill="#687686" fontSize={10.5} className="tabular">
                ${(g / 1000).toFixed(0)}k
              </text>
            </g>
          ))}

          {scatterRows.map((c) => {
            const cx = xOf(c.latest.gdp_pc ?? 5000);
            const cy = yOf(c.latest.manf_pct ?? 10);
            const r = Math.max(4.5, Math.min(26, Math.sqrt((c.latest.manf_usd_b ?? 10) / 14)));
            const hub = countryPrimaryHub.get(c.iso3);
            const col = POWER_COLORS[c.iso3]?.color ?? '#5b9bd5';
            const showLbl = (c.latest.manf_usd_b ?? 0) >= 120 || ['VNM', 'BGD', 'SGP', 'IRL', 'MAR'].includes(c.iso3);
            return (
              <g
                key={c.iso3}
                style={{ cursor: hub ? 'pointer' : 'default' }}
                onClick={() => {
                  if (hub) {
                    onJumpToHub(hub);
                    onClose();
                  }
                }}
              >
                <circle cx={cx} cy={cy} r={r} fill={col} fillOpacity={0.62} stroke={col} strokeWidth={1.3}>
                  <title>
                    {`${pickText(lang, c.name_zh, c.name_en)}: Mfg $${c.latest.manf_usd_b}B (${c.latest.manf_pct}% GDP), GDP/cap $${c.latest.gdp_pc}`}
                  </title>
                </circle>
                {showLbl && (
                  <text
                    x={cx}
                    y={cy - r - 4}
                    textAnchor="middle"
                    fill="#edeae4"
                    fontSize={10.5}
                    fontWeight={600}
                  >
                    {pickText(lang, c.name_zh, c.name_en)}
                  </text>
                )}
              </g>
            );
          })}

          <text x={W / 2} y={H - 4} textAnchor="middle" fill="#9ba8b6" fontSize={11}>
            {UI_TEXT.explorer.scatterX[lang]}
          </text>
          <text
            x={15}
            y={H / 2}
            textAnchor="middle"
            fill="#9ba8b6"
            fontSize={11}
            transform={`rotate(-90 15 ${H / 2})`}
          >
            {UI_TEXT.explorer.scatterY[lang]}
          </text>
        </svg>
      </div>
    );
  };

  const renderEnergyChart = () => {
    const maxElec = Math.max(...energyRows.map((c) => c.latest.elec_twh ?? 1), 1);
    return (
      <div>
        <p style={{ margin: '0 0 14px', fontSize: 12, color: '#9ba8b6' }}>
          {UI_TEXT.explorer.energyHint[lang]}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {energyRows.map((c) => {
            const total = c.latest.elec_twh ?? 0;
            const lc = c.latest.low_carbon_pct ?? 0;
            const widthPct = Math.max(2, (total / maxElec) * 100);
            const hub = countryPrimaryHub.get(c.iso3);
            return (
              <div
                key={c.iso3}
                onClick={() => {
                  if (hub) {
                    onJumpToHub(hub);
                    onClose();
                  }
                }}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '124px 1fr 148px',
                  alignItems: 'center',
                  gap: 12,
                  cursor: hub ? 'pointer' : 'default',
                  padding: '4px 6px',
                  borderRadius: 4,
                  background: 'rgba(255,255,255,0.02)',
                }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {pickText(lang, c.name_zh, c.name_en)}
                </span>
                <div style={{ height: 14, background: '#0c1219', borderRadius: 2, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${widthPct}%`,
                      height: '100%',
                      display: 'flex',
                      background: '#d96b38',
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.min(100, Math.max(0, lc))}%`,
                        height: '100%',
                        background: '#3ba57a',
                      }}
                    />
                  </div>
                </div>
                <span className="tabular" style={{ fontSize: 11.5, textAlign: 'right', color: '#cdd6df' }}>
                  {Math.round(total).toLocaleString()} TWh ·{' '}
                  <span style={{ color: '#3ba57a' }}>{lc.toFixed(0)}%</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderTradeMatrix = () => {
    const corridors = (atlas.comtrade?.corridors ?? [])
      .filter((c) => tradeFilter === 'all' || c.chain === tradeFilter)
      .slice(0, 50);
    const chainMap = new Map(atlas.chains.map((c) => [c.id, c]));

    return (
      <div>
        <p style={{ margin: '0 0 12px', fontSize: 12, color: '#9ba8b6' }}>
          {UI_TEXT.explorer.tradeHint[lang]}
        </p>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          <button
            className={`btn-editorial ${tradeFilter === 'all' ? 'active' : ''}`}
            style={{ height: 28, fontSize: 11.5 }}
            onClick={() => setTradeFilter('all')}
          >
            {UI_TEXT.tradeChainAll[lang]}
          </button>
          {atlas.chains.map((ch) => {
            const hs = atlas.comtrade?.hs_labels[ch.id]?.code ?? '';
            return (
              <button
                key={ch.id}
                className={`btn-editorial ${tradeFilter === ch.id ? 'active' : ''}`}
                style={{ height: 28, fontSize: 11.5 }}
                onClick={() => setTradeFilter(ch.id)}
              >
                <span className="lens-swatch" style={{ background: ch.color }} />
                {pickText(lang, ch.short_zh, ch.short_en)} ({hs})
              </button>
            );
          })}
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>{pickText(lang, '出口方 → 进口方', 'Exporter → Importer')}</th>
              <th>{pickText(lang, '产业链 / HS 编码', 'Chain / HS')}</th>
              <th>2010 ($B)</th>
              <th>2023 ($B)</th>
              <th>{pickText(lang, '13年变化', '2010→2023 Δ')}</th>
              <th>{pickText(lang, '统计口径', 'Source')}</th>
            </tr>
          </thead>
          <tbody>
            {corridors.map((tr) => {
              const fc = atlas.countries[tr.from];
              const tc = atlas.countries[tr.to];
              const ch = chainMap.get(tr.chain);
              const hs = atlas.comtrade?.hs_labels[tr.chain];
              return (
                <tr
                  key={tr.id}
                  onClick={() => {
                    onInspectTrade(tr);
                    onClose();
                  }}
                >
                  <td style={{ fontWeight: 600 }}>
                    {fc ? pickText(lang, fc.name_zh, fc.name_en) : tr.from} →{' '}
                    {tc ? pickText(lang, tc.name_zh, tc.name_en) : tr.to}
                  </td>
                  <td>
                    <span style={{ color: ch?.color, fontWeight: 600 }}>
                      {ch ? pickText(lang, ch.short_zh, ch.short_en) : tr.chain}
                    </span>{' '}
                    <span className="tabular" style={{ fontSize: 11, color: '#687686' }}>
                      {hs?.code}
                    </span>
                  </td>
                  <td className="tabular" style={{ color: '#9ba8b6' }}>
                    ${tr.usd_2010_b.toFixed(1)}B
                  </td>
                  <td className="tabular" style={{ fontWeight: 600 }}>
                    ${tr.usd_2023_b.toFixed(1)}B
                  </td>
                  <td
                    className="tabular"
                    style={{
                      color:
                        tr.pct_change == null
                          ? '#9ba8b6'
                          : tr.pct_change >= 0
                            ? '#3ba57a'
                            : '#e04f44',
                    }}
                  >
                    {tr.pct_change != null ? `${tr.pct_change >= 0 ? '+' : ''}${tr.pct_change}%` : '—'}
                  </td>
                  <td style={{ fontSize: 11, color: '#687686' }}>
                    {tr.mode === 'mirror_import' ? 'Mirror' : 'Direct'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderUnidoTab = () => {
    return (
      <div>
        <p style={{ margin: '0 0 10px', fontSize: 12, color: '#9ba8b6' }}>
          {UI_TEXT.explorer.unidoHint[lang]}
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 12, fontSize: 11.5, color: '#9ba8b6' }}>
          <span style={{ color: '#cdd6df', fontWeight: 600 }}>
            {pickText(lang, 'INDSTAT 行业图例:', 'INDSTAT Sectors:')}
          </span>
          {UNIDO_SECTOR_META.map((sec) => (
            <span key={sec.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span className="lens-swatch" style={{ background: sec.color }} />
              <span>{pickText(lang, sec.zh, sec.en)}</span>
            </span>
          ))}
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>{pickText(lang, '国家 / 经济体', 'Economy')}</th>
              <th onClick={() => setUnidoSort('pop')} style={{ cursor: 'pointer' }}>
                {pickText(lang, '人口 (OWID)', 'Population')} {unidoSort === 'pop' ? '↓' : ''}
              </th>
              <th onClick={() => setUnidoSort('mva_pc')} style={{ cursor: 'pointer' }}>
                {pickText(lang, '人均MVA ($)', 'MVA/cap ($)')} {unidoSort === 'mva_pc' ? '↓' : ''}
              </th>
              <th onClick={() => setUnidoSort('mht_va')} style={{ cursor: 'pointer' }}>
                {pickText(lang, 'UNIDO 中高技术制造 %', 'UNIDO MHT % MVA')} {unidoSort === 'mht_va' ? '↓' : ''}
              </th>
              <th onClick={() => setUnidoSort('mht_exp')} style={{ cursor: 'pointer' }}>
                {pickText(lang, 'UNIDO 中高技术出口 %', 'UNIDO MHT % Exp')} {unidoSort === 'mht_exp' ? '↓' : ''}
              </th>
              <th style={{ minWidth: 160 }}>{pickText(lang, 'UNIDO INDSTAT 行业结构', 'UNIDO INDSTAT Sector Mix')}</th>
            </tr>
          </thead>
          <tbody>
            {unidoRows.map((c) => {
              const hub = countryPrimaryHub.get(c.iso3);
              const mht = c.latest.unido_mht_va_pct;
              const mhtExp = c.latest.unido_mht_exp_pct;
              const sec = c.latest.unido_sectors;
              return (
                <tr
                  key={c.iso3}
                  style={{ cursor: hub ? 'pointer' : 'default' }}
                  onClick={() => {
                    if (hub) {
                      onJumpToHub(hub);
                      onClose();
                    }
                  }}
                >
                  <td style={{ fontWeight: 600 }}>
                    {pickText(lang, c.name_zh, c.name_en)}{' '}
                    <span className="tabular" style={{ fontSize: 10.5, color: '#687686' }}>
                      {c.iso3}
                    </span>
                  </td>
                  <td className="tabular" style={{ color: '#cdd6df' }}>
                    {formatPopulation(c.latest.pop_m, lang)}
                  </td>
                  <td className="tabular" style={{ color: '#9ba8b6' }}>
                    {c.latest.mva_pc != null ? `$${Math.round(c.latest.mva_pc).toLocaleString()}` : '—'}
                  </td>
                  <td className="tabular" style={{ fontWeight: 600, color: mht != null && mht >= 50 ? '#e2b144' : '#edeae4' }}>
                    {mht != null ? `${mht.toFixed(1)}%` : '—'}
                  </td>
                  <td className="tabular" style={{ color: '#38a3b8' }}>
                    {mhtExp != null ? `${mhtExp.toFixed(1)}%` : '—'}
                  </td>
                  <td>
                    {sec ? (
                      <div
                        style={{
                          height: 10,
                          borderRadius: 2,
                          overflow: 'hidden',
                          display: 'flex',
                          background: '#0c1219',
                        }}
                        title={UNIDO_SECTOR_META.map(
                          (s) => `${pickText(lang, s.zh, s.en)}: ${sec[s.key]}%`
                        ).join(' | ')}
                      >
                        {UNIDO_SECTOR_META.map((s) =>
                          sec[s.key] > 0 ? (
                            <div key={s.key} style={{ width: `${sec[s.key]}%`, background: s.color }} />
                          ) : null
                        )}
                      </div>
                    ) : (
                      <span style={{ fontSize: 11, color: '#687686' }}>—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <div className="drawer-kicker">{UI_TEXT.explorerBtn[lang]}</div>
            <h2 className="drawer-title">{UI_TEXT.explorer.title[lang]}</h2>
            <p className="drawer-subtitle">{UI_TEXT.explorer.subtitle[lang]}</p>
          </div>
          <button className="icon-close-btn" onClick={onClose} aria-label="Close Explorer">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="tab-bar">
            <button
              className={`btn-editorial ${tab === 'shares' ? 'active' : ''}`}
              onClick={() => setTab('shares')}
            >
              {UI_TEXT.explorer.tabShares[lang]}
            </button>
            <button
              id="explorer-tab-unido"
              className={`btn-editorial ${tab === 'unido' ? 'active' : ''}`}
              onClick={() => setTab('unido')}
            >
              {UI_TEXT.explorer.tabUnido[lang]}
            </button>
            <button
              id="explorer-tab-trade"
              className={`btn-editorial ${tab === 'trade' ? 'active' : ''}`}
              onClick={() => setTab('trade')}
            >
              {UI_TEXT.explorer.tabTrade[lang]}
            </button>
            <button
              className={`btn-editorial ${tab === 'scatter' ? 'active' : ''}`}
              onClick={() => setTab('scatter')}
            >
              {UI_TEXT.explorer.tabScatter[lang]}
            </button>
            <button
              id="explorer-tab-energy"
              className={`btn-editorial ${tab === 'energy' ? 'active' : ''}`}
              onClick={() => setTab('energy')}
            >
              {UI_TEXT.explorer.tabEnergy[lang]}
            </button>
            <button
              className={`btn-editorial ${tab === 'hubs' ? 'active' : ''}`}
              onClick={() => setTab('hubs')}
            >
              {UI_TEXT.explorer.tabHubs[lang]} ({atlas.hubs.length})
            </button>
          </div>

          {tab === 'shares' && renderSharesChart()}
          {tab === 'unido' && renderUnidoTab()}
          {tab === 'trade' && renderTradeMatrix()}
          {tab === 'scatter' && renderScatter()}
          {tab === 'energy' && renderEnergyChart()}

          {tab === 'hubs' && (
            <table className="data-table">
              <thead>
                <tr>
                  <th>{pickText(lang, '工业枢纽', 'Industrial Hub')}</th>
                  <th>{pickText(lang, '国家/地区', 'Economy')}</th>
                  <th>{pickText(lang, '人口', 'Pop')}</th>
                  <th>{pickText(lang, '当前状态', 'State')}</th>
                  <th onClick={() => setSortCol('power')}>{pickText(lang, '综合指数 ↓', 'Power ↓')}</th>
                  <th onClick={() => setSortCol('production')}>{pickText(lang, '生产力', 'Prod')}</th>
                  <th onClick={() => setSortCol('gold')}>{pickText(lang, '金币', 'Gold')}</th>
                  <th onClick={() => setSortCol('science')}>{pickText(lang, '科技', 'Sci')}</th>
                  <th>{pickText(lang, '所属国制造业 (WB)', 'Natl Mfg (WB)')}</th>
                </tr>
              </thead>
              <tbody>
                {sortedHubs.map((hub) => {
                  const es = hub.eras[eraIndex];
                  const y = hub.yields[eraIndex];
                  const st = LIFECYCLE_LABELS[es.state];
                  const c = atlas.countries[hub.iso3];
                  return (
                    <tr
                      key={hub.id}
                      onClick={() => {
                        onJumpToHub(hub);
                        onClose();
                      }}
                    >
                      <td style={{ fontWeight: 600 }}>{pickText(lang, hub.name_zh, hub.name_en)}</td>
                      <td style={{ color: '#9ba8b6' }}>
                        {c ? pickText(lang, c.name_zh, c.name_en) : hub.iso3}
                      </td>
                      <td className="tabular" style={{ color: '#9ba8b6' }}>
                        {formatPopulation(c?.latest.pop_m, lang)}
                      </td>
                      <td>
                        <span style={{ color: st.color, fontWeight: 600, fontSize: 11.5 }}>
                          {pickText(lang, st.zh, st.en)}
                        </span>
                      </td>
                      <td className="tabular">{es.power}</td>
                      <td className="tabular">{y.production}</td>
                      <td className="tabular">{y.gold}</td>
                      <td className="tabular">{y.science}</td>
                      <td className="tabular" style={{ color: '#9ba8b6' }}>
                        {c?.latest.manf_usd_b != null ? `$${c.latest.manf_usd_b.toLocaleString()}B` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
