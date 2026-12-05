import React, { useMemo } from 'react';
import { ArrowLeft, GitFork, Globe2, Landmark, ShieldAlert, Sparkles } from 'lucide-react';
import { pickText } from '../i18n/translations';
import type { Lang } from '../types/atlas';
import type {
  PoliticalAtlasData,
  PoliticalEdge,
  PoliticalSnapshot,
} from '../types/political';
import {
  getDyadHistory,
  getInstitutionMembersAtYear,
  politicalYearToEraIndex,
} from '../utils/gpraAdapter';

interface PoliticalRightDrawerProps {
  politicalAtlas: PoliticalAtlasData;
  snapshot: PoliticalSnapshot;
  visibleEdges: PoliticalEdge[];
  currentYear: number;
  lang: Lang;
  selectedCountryIso: string | null;
  selectedEdgeId: string | null;
  customSnapshots: Record<string, PoliticalSnapshot>;
  onSelectCountry: (iso3: string | null) => void;
  onSelectEdge: (edgeId: string | null) => void;
  onJumpToYear: (year: number) => void;
}

function MetricBar({ label, value, color, signed }: { label: string; value: number; color: string; signed?: boolean }) {
  const pct = signed ? Math.min(100, Math.abs(value)) : Math.max(0, Math.min(100, value));
  return (
    <div className="pol-metric-row">
      <div className="pol-metric-head">
        <span>{label}</span>
        <strong className="tabular" style={{ color }}>{signed && value > 0 ? `+${value}` : value}</strong>
      </div>
      <div className="pol-metric-track">
        <div className="pol-metric-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

export const PoliticalRightDrawer: React.FC<PoliticalRightDrawerProps> = ({
  politicalAtlas,
  snapshot,
  visibleEdges,
  currentYear,
  lang,
  selectedCountryIso,
  selectedEdgeId,
  customSnapshots,
  onSelectCountry,
  onSelectEdge,
  onJumpToYear,
}) => {
  const countryMap = useMemo(
    () => new Map(politicalAtlas.countries.map((c) => [c.iso3, c])),
    [politicalAtlas.countries]
  );

  const cName = (iso3: string) => {
    const c = countryMap.get(iso3);
    if (!c) return iso3;
    return pickText(lang, c.name_zh.split('/')[0], c.name_en.split('/')[0].trim());
  };

  const selectedEdge = useMemo(
    () => snapshot.edges.find((e) => e.id === selectedEdgeId) ?? null,
    [snapshot.edges, selectedEdgeId]
  );

  const era = politicalAtlas.eras[politicalYearToEraIndex(currentYear)] ?? politicalAtlas.eras[4];

  // 1. Bilateral Edge Detail View
  if (selectedEdge) {
    const history = getDyadHistory(politicalAtlas, selectedEdge.a, selectedEdge.b, customSnapshots);
    const svgW = 286;
    const svgH = 92;
    const minY = 1950;
    const maxY = 2025;
    const toX = (yr: number) => 18 + ((yr - minY) / Math.max(1, maxY - minY)) * (svgW - 28);
    const toY = (val: number) => svgH / 2 - (val / 100) * (svgH / 2 - 12);
    const pathD = history
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.year).toFixed(1)} ${toY(pt.valence).toFixed(1)}`)
      .join(' ');

    const bandColor =
      selectedEdge.relation_band === 'cooperation'
        ? '#3ba57a'
        : selectedEdge.relation_band === 'tension'
          ? '#e04f44'
          : '#e2b144';

    return (
      <aside className="right-drawer" aria-label="Bilateral Political Detail">
        <div className="drawer-header">
          <button className="pol-back-btn" onClick={() => onSelectEdge(null)}>
            <ArrowLeft size={13} />
            <span>{pickText(lang, '返回格局总览', 'Back to Overview')}</span>
          </button>
          <span className="pol-badge" style={{ borderColor: bandColor, color: bandColor }}>
            {pickText(lang, selectedEdge.relation_label_zh, selectedEdge.relation_label_en)}
          </span>
        </div>

        <div className="drawer-body">
          <div className="pol-pair-title">
            <button className="pol-link-btn" onClick={() => { onSelectEdge(null); onSelectCountry(selectedEdge.a); }}>
              {cName(selectedEdge.a)}
            </button>
            <span style={{ color: '#687686' }}>↔</span>
            <button className="pol-link-btn" onClick={() => { onSelectEdge(null); onSelectCountry(selectedEdge.b); }}>
              {cName(selectedEdge.b)}
            </button>
          </div>
          <div style={{ fontSize: 11.5, color: '#9ba8b6', marginBottom: 12 }}>
            {pickText(
              lang,
              `切片 ${snapshot.key} · ${selectedEdge.intra_community ? '同阵营内部连线' : '跨阵营外交连线'} · ${selectedEdge.event_count} 条支撑事件`,
              `Slice ${snapshot.key} · ${selectedEdge.intra_community ? 'Intra-Bloc Tie' : 'Cross-Bloc Tie'} · ${selectedEdge.event_count} events`
            )}
          </div>

          <div className="pol-section-box">
            <div className="pol-box-title">{pickText(lang, 'GPRA 六维量化评估', 'GPRA 6-METRIC PROFILE')}</div>
            <MetricBar
              label={pickText(lang, '关系倾向 (Valence)', 'Relation Valence')}
              value={selectedEdge.relation_valence}
              color={bandColor}
              signed
            />
            <MetricBar
              label={pickText(lang, '合作强度 (Cooperation)', 'Cooperation Strength')}
              value={selectedEdge.cooperation_strength}
              color="#3ba57a"
            />
            <MetricBar
              label={pickText(lang, '冲突压力 (Conflict)', 'Conflict Pressure')}
              value={selectedEdge.conflict_pressure}
              color="#e04f44"
            />
            <MetricBar
              label={pickText(lang, '互动强度 (Intensity)', 'Interaction Intensity')}
              value={selectedEdge.interaction_intensity}
              color="#5b9bd5"
            />
            <MetricBar
              label={pickText(lang, '结构深度 (Structural Depth)', 'Structural Depth')}
              value={selectedEdge.structural_depth}
              color="#e2b144"
            />
            <MetricBar
              label={pickText(lang, '证据支撑度 (Confidence)', 'Evidence Support')}
              value={selectedEdge.confidence}
              color="#38a3b8"
            />
          </div>

          {/* 1950–2025 Longitudinal Valence Trajectory */}
          {history.length > 1 && (
            <div className="pol-section-box" style={{ marginTop: 10 }}>
              <div className="pol-box-title">
                {pickText(lang, '1950–2025 双边关系演变曲线', '1950–2025 VALENCE TRAJECTORY')}
              </div>
              <svg width="100%" viewBox={`0 0 ${svgW} ${svgH}`} style={{ display: 'block', marginTop: 4 }}>
                <line x1={16} y1={svgH / 2} x2={svgW - 8} y2={svgH / 2} stroke="rgba(148,163,184,0.28)" strokeDasharray="3 3" />
                <text x={2} y={14} fill="#3ba57a" fontSize={8}>+100</text>
                <text x={6} y={svgH / 2 + 3} fill="#687686" fontSize={8}>0</text>
                <text x={2} y={svgH - 6} fill="#e04f44" fontSize={8}>-100</text>
                <path d={pathD} fill="none" stroke="#e2b144" strokeWidth={2} />
                {history.map((pt) => {
                  const cx = toX(pt.year);
                  const cy = toY(pt.valence);
                  const isCurr = pt.year === snapshot.year;
                  return (
                    <circle
                      key={pt.year}
                      cx={cx}
                      cy={cy}
                      r={isCurr ? 4.2 : 2.6}
                      fill={pt.valence >= 5 ? '#3ba57a' : pt.valence <= -5 ? '#e04f44' : '#e2b144'}
                      stroke={isCurr ? '#ffffff' : 'none'}
                      strokeWidth={1.2}
                      style={{ cursor: 'pointer' }}
                      onClick={() => onJumpToYear(pt.year)}
                    >
                      <title>{`${pt.year}: ${pt.valence > 0 ? '+' : ''}${pt.valence}`}</title>
                    </circle>
                  );
                })}
              </svg>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#687686' }} className="tabular">
                <span>1950</span>
                <span>1972</span>
                <span>1995</span>
                <span>2012</span>
                <span>2025</span>
              </div>
            </div>
          )}

          {/* Supporting Events Evidence */}
          <div className="pol-section-box" style={{ marginTop: 10 }}>
            <div className="pol-box-title">
              {pickText(lang, '关键支撑事件证据链', 'SUPPORTING EVENT EVIDENCE')}
            </div>
            {selectedEdge.events.length === 0 ? (
              <div style={{ fontSize: 11.5, color: '#687686' }}>
                {pickText(lang, '该切片暂无精选事件记录，可导入 GPRA JSON 查看完整审核证据。', 'No curated events in this slice; import GPRA JSON for full evidence.')}
              </div>
            ) : (
              <div className="pol-event-list">
                {selectedEdge.events.map((ev, idx) => (
                  <div key={idx} className="pol-event-card">
                    <div className="pol-event-meta tabular">
                      <span>{ev.date}</span>
                      <span className="pol-event-code">{ev.event_code}</span>
                      <span style={{ color: ev.impact >= 0 ? '#3ba57a' : '#e04f44' }}>
                        {ev.impact >= 0 ? `+${ev.impact}` : ev.impact}
                      </span>
                    </div>
                    <div className="pol-event-text">{pickText(lang, ev.subject_zh, ev.subject_en)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    );
  }

  // 2. Country Political Profile View
  if (selectedCountryIso) {
    const nm = snapshot.structure.node_metrics.find((m) => m.iso3 === selectedCountryIso);
    const comm = snapshot.structure.communities.find((c) => c.community_id === nm?.community_id);
    const countryEdges = snapshot.edges
      .filter((e) => e.a === selectedCountryIso || e.b === selectedCountryIso)
      .sort((a, b) => Math.abs(b.relation_valence) - Math.abs(a.relation_valence));
    const memberOf = politicalAtlas.institutions.filter((inst) =>
      getInstitutionMembersAtYear(inst, currentYear).includes(selectedCountryIso)
    );

    return (
      <aside className="right-drawer" aria-label="Country Political Profile">
        <div className="drawer-header">
          <button className="pol-back-btn" onClick={() => onSelectCountry(null)}>
            <ArrowLeft size={13} />
            <span>{pickText(lang, '返回格局总览', 'Back to Overview')}</span>
          </button>
          {comm && (
            <span className="pol-badge" style={{ borderColor: comm.color, color: comm.color }}>
              {pickText(lang, comm.label_zh, comm.label_en)}
            </span>
          )}
        </div>
        <div className="drawer-body">
          <h2 style={{ margin: '0 0 4px', fontFamily: 'var(--font-serif)', fontSize: 18 }}>
            {cName(selectedCountryIso)} <span style={{ color: '#687686', fontSize: 12 }}>{selectedCountryIso}</span>
          </h2>
          <div style={{ fontSize: 11.5, color: '#9ba8b6', marginBottom: 10 }}>
            {pickText(lang, `时间切片: ${snapshot.key}`, `Period: ${snapshot.key}`)}
          </div>

          {nm && (
            <div className="pol-kpi-grid">
              <div className="pol-kpi-card">
                <span>{pickText(lang, '加权度', 'Weighted Deg')}</span>
                <strong className="tabular">{nm.weighted_degree.toFixed(1)}</strong>
              </div>
              <div className="pol-kpi-card">
                <span>{pickText(lang, '桥梁指数', 'Bridge Index')}</span>
                <strong className="tabular" style={{ color: '#e2b144' }}>{nm.bridge_index.toFixed(3)}</strong>
              </div>
              <div className="pol-kpi-card">
                <span>{pickText(lang, '多向度', 'Multi-Dir')}</span>
                <strong className="tabular">{nm.multi_directional_index.toFixed(3)}</strong>
              </div>
              <div className="pol-kpi-card">
                <span>{pickText(lang, '覆盖伙伴', 'Partners')}</span>
                <strong className="tabular">{nm.degree}</strong>
              </div>
            </div>
          )}

          {/* Institutional Memberships */}
          <div className="pol-section-box" style={{ marginTop: 10 }}>
            <div className="pol-box-title">
              <Landmark size={12} /> {pickText(lang, `所属同盟与组织 (${currentYear})`, `INSTITUTIONS (${currentYear})`)}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
              {memberOf.length === 0 ? (
                <span style={{ fontSize: 11, color: '#687686' }}>—</span>
              ) : (
                memberOf.map((inst) => (
                  <span key={inst.id} className="pol-tag" style={{ borderColor: inst.color, color: inst.color }}>
                    {inst.id}
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Partner Relations List */}
          <div className="pol-section-box" style={{ marginTop: 10 }}>
            <div className="pol-box-title">
              <GitFork size={12} /> {pickText(lang, `双边伙伴关系 (${countryEdges.length})`, `BILATERAL PARTNERS (${countryEdges.length})`)}
            </div>
            <div className="pol-rank-list">
              {countryEdges.map((edge, idx) => {
                const partner = edge.a === selectedCountryIso ? edge.b : edge.a;
                const valColor = edge.relation_valence >= 5 ? '#3ba57a' : edge.relation_valence <= -5 ? '#e04f44' : '#e2b144';
                return (
                  <button
                    key={edge.id}
                    className="pol-rank-item"
                    onClick={() => onSelectEdge(edge.id)}
                  >
                    <span className="pol-rank-num tabular">{idx + 1}</span>
                    <span className="pol-rank-name">{cName(partner)}</span>
                    <span className="tabular" style={{ color: valColor, fontWeight: 600 }}>
                      {edge.relation_valence > 0 ? `+${edge.relation_valence}` : edge.relation_valence}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>
    );
  }

  // 3. Global Political Structure Overview
  const topCore = [...snapshot.structure.node_metrics]
    .sort((a, b) => b.weighted_degree - a.weighted_degree)
    .slice(0, 5);
  const topBridge = [...snapshot.structure.node_metrics]
    .sort((a, b) => b.bridge_index - a.bridge_index)
    .slice(0, 5);
  const topTension = [...visibleEdges]
    .filter((e) => e.relation_valence < 0)
    .sort((a, b) => a.relation_valence - b.relation_valence)
    .slice(0, 5);

  // Modularity timeline SVG
  const tl = politicalAtlas.timeline;
  const svgW = 286;
  const svgH = 66;
  const toX = (yr: number) => 12 + ((yr - 1950) / 75) * (svgW - 24);
  const toY = (q: number) => svgH - 10 - Math.max(0, Math.min(0.45, q)) / 0.45 * (svgH - 20);
  const qPath = tl.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.year).toFixed(1)} ${toY(p.modularity).toFixed(1)}`).join(' ');

  return (
    <aside className="right-drawer" aria-label="Political Structure Overview">
      <div className="drawer-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Globe2 size={14} color="#e2b144" />
          <strong style={{ fontSize: 12.5, letterSpacing: '0.04em' }}>
            {pickText(lang, `政治格局概览 · ${snapshot.key}`, `POLITICAL ATLAS · ${snapshot.key}`)}
          </strong>
        </div>
        <span className="pol-badge" style={{ borderColor: '#3ba57a', color: '#3ba57a' }}>
          Q = {snapshot.structure.modularity.toFixed(3)}
        </span>
      </div>

      <div className="drawer-body">
        <div className="pol-era-card">
          <div className="pol-era-title">{pickText(lang, era.title_zh, era.title_en)}</div>
          <p className="pol-era-brief">{pickText(lang, era.briefing_zh, era.briefing_en)}</p>
        </div>

        <div className="pol-kpi-grid" style={{ marginTop: 10 }}>
          <div className="pol-kpi-card">
            <span>{pickText(lang, '覆盖国家对', 'Covered Pairs')}</span>
            <strong className="tabular">{snapshot.coverage.covered_pair_count}</strong>
          </div>
          <div className="pol-kpi-card">
            <span>{pickText(lang, '识别阵营数', 'Blocs')}</span>
            <strong className="tabular" style={{ color: '#4f8fd6' }}>{snapshot.structure.community_count}</strong>
          </div>
          <div className="pol-kpi-card">
            <span>{pickText(lang, '极化模块度 Q', 'Modularity Q')}</span>
            <strong className="tabular" style={{ color: '#e2b144' }}>{snapshot.structure.modularity.toFixed(3)}</strong>
          </div>
          <div className="pol-kpi-card">
            <span>{pickText(lang, '证据支撑均值', 'Avg Support')}</span>
            <strong className="tabular" style={{ color: '#3ba57a' }}>{snapshot.coverage.avg_confidence}</strong>
          </div>
        </div>

        {/* Modularity 1950–2025 Evolution */}
        <div className="pol-section-box" style={{ marginTop: 10 }}>
          <div className="pol-box-title">
            {pickText(lang, '1950–2025 全球阵营极化度 (Q) 演变', '1950–2025 POLARIZATION (MODULARITY Q)')}
          </div>
          <svg width="100%" viewBox={`0 0 ${svgW} ${svgH}`} style={{ display: 'block', marginTop: 4 }}>
            <path d={qPath} fill="none" stroke="#e2b144" strokeWidth={1.8} />
            {tl.map((pt) => {
              const isCurr = pt.year === snapshot.year;
              return (
                <circle
                  key={pt.year}
                  cx={toX(pt.year)}
                  cy={toY(pt.modularity)}
                  r={isCurr ? 4 : 2.3}
                  fill={isCurr ? '#ffffff' : '#e2b144'}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onJumpToYear(pt.year)}
                >
                  <title>{`${pt.year}: Q=${pt.modularity} (${pt.community_count} blocs)`}</title>
                </circle>
              );
            })}
          </svg>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#687686' }} className="tabular">
            <span>1950 冷战</span>
            <span>1972 缓和</span>
            <span>2005 全球化</span>
            <span>2025 多极</span>
          </div>
        </div>

        {/* Detected Communities / Blocs */}
        <div className="pol-section-box" style={{ marginTop: 10 }}>
          <div className="pol-box-title">
            {pickText(lang, `社区聚类阵营 (${snapshot.structure.communities.length})`, `DETECTED CLUSTERS (${snapshot.structure.communities.length})`)}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
            {snapshot.structure.communities.map((comm) => (
              <div key={comm.community_id} className="pol-comm-card" style={{ borderLeftColor: comm.color }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 600 }}>
                  <span style={{ color: comm.color }}>{pickText(lang, comm.label_zh, comm.label_en)}</span>
                  <span className="tabular" style={{ color: '#9ba8b6' }}>{comm.member_count}</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                  {comm.members.map((iso) => (
                    <button key={iso} className="pol-mini-iso" onClick={() => onSelectCountry(iso)}>
                      {cName(iso)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Core & Bridge Nations */}
        <div className="pol-section-box" style={{ marginTop: 10 }}>
          <div className="pol-box-title">
            <Sparkles size={12} color="#e2b144" /> {pickText(lang, '核心枢纽国 (加权度)', 'CORE HUBS (WEIGHTED DEGREE)')}
          </div>
          <div className="pol-rank-list">
            {topCore.map((item, idx) => (
              <button key={item.iso3} className="pol-rank-item" onClick={() => onSelectCountry(item.iso3)}>
                <span className="pol-rank-num tabular">{idx + 1}</span>
                <span className="pol-rank-name">{cName(item.iso3)}</span>
                <span className="tabular" style={{ color: '#5b9bd5' }}>{item.weighted_degree.toFixed(0)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="pol-section-box" style={{ marginTop: 10 }}>
          <div className="pol-box-title">
            {pickText(lang, '跨阵营桥梁国 (Bridge Index)', 'BRIDGE POWERS (BRIDGE INDEX)')}
          </div>
          <div className="pol-rank-list">
            {topBridge.map((item, idx) => (
              <button key={item.iso3} className="pol-rank-item" onClick={() => onSelectCountry(item.iso3)}>
                <span className="pol-rank-num tabular">{idx + 1}</span>
                <span className="pol-rank-name">{cName(item.iso3)}</span>
                <span className="tabular" style={{ color: '#e2b144' }}>{item.bridge_index.toFixed(3)}</span>
              </button>
            ))}
          </div>
        </div>

        {topTension.length > 0 && (
          <div className="pol-section-box" style={{ marginTop: 10 }}>
            <div className="pol-box-title">
              <ShieldAlert size={12} color="#e04f44" /> {pickText(lang, '最高紧张关系对', 'HIGHEST TENSION DYADS')}
            </div>
            <div className="pol-rank-list">
              {topTension.map((e, idx) => (
                <button key={e.id} className="pol-rank-item" onClick={() => onSelectEdge(e.id)}>
                  <span className="pol-rank-num tabular">{idx + 1}</span>
                  <span className="pol-rank-name">{cName(e.a)} ↔ {cName(e.b)}</span>
                  <span className="tabular" style={{ color: '#e04f44' }}>{e.relation_valence}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
