import React, { useRef } from 'react';
import {
  Activity,
  GitFork,
  Globe2,
  Landmark,
  Shield,
  Upload,
  X,
} from 'lucide-react';
import { pickText } from '../i18n/translations';
import type { Lang } from '../types/atlas';
import type {
  PoliticalAtlasData,
  PoliticalColorMode,
  PoliticalLensId,
  PoliticalMetric,
  PoliticalRelationFilter,
  PoliticalSnapshot,
} from '../types/political';
import { getInstitutionMembersAtYear, OBSERVER_PALETTE } from '../utils/gpraAdapter';

interface PoliticalLensRailProps {
  politicalAtlas: PoliticalAtlasData;
  snapshot: PoliticalSnapshot;
  currentYear: number;
  lang: Lang;
  politicalLens: PoliticalLensId;
  metric: PoliticalMetric;
  colorMode: PoliticalColorMode;
  relationFilter: PoliticalRelationFilter;
  backboneLimit: 0 | 3 | 5;
  focalCountries: string[];
  selectedInstitutionId: string | null;
  importedKeys: string[];
  importError: string | null;
  onSelectPoliticalLens: (lens: PoliticalLensId) => void;
  onChangeMetric: (m: PoliticalMetric) => void;
  onChangeColorMode: (mode: PoliticalColorMode) => void;
  onChangeRelationFilter: (f: PoliticalRelationFilter) => void;
  onChangeBackboneLimit: (k: 0 | 3 | 5) => void;
  onToggleFocalCountry: (iso3: string) => void;
  onClearFocals: () => void;
  onSelectInstitution: (id: string | null) => void;
  onImportGpraFile: (file: File) => void;
}

const METRIC_OPTIONS: { id: PoliticalMetric; zh: string; en: string }[] = [
  { id: 'relation_valence', zh: '关系倾向 (-100~100)', en: 'Relation Valence' },
  { id: 'cooperation_strength', zh: '合作强度 (0~100)', en: 'Cooperation Strength' },
  { id: 'conflict_pressure', zh: '冲突压力 (0~100)', en: 'Conflict Pressure' },
  { id: 'interaction_intensity', zh: '互动强度 (0~100)', en: 'Interaction Intensity' },
  { id: 'structural_depth', zh: '结构深度 (0~100)', en: 'Structural Depth' },
  { id: 'confidence', zh: '证据支撑度 (0~100)', en: 'Evidence Support' },
];

const QUICK_OBSERVERS = ['USA', 'CHN', 'RUS', 'DEU', 'FRA', 'GBR', 'JPN', 'IND', 'SAU', 'BRA', 'TUR', 'IDN'];

export const PoliticalLensRail: React.FC<PoliticalLensRailProps> = ({
  politicalAtlas,
  snapshot,
  currentYear,
  lang,
  politicalLens,
  metric,
  colorMode,
  relationFilter,
  backboneLimit,
  focalCountries,
  selectedInstitutionId,
  importedKeys,
  importError,
  onSelectPoliticalLens,
  onChangeMetric,
  onChangeColorMode,
  onChangeRelationFilter,
  onChangeBackboneLimit,
  onToggleFocalCountry,
  onClearFocals,
  onSelectInstitution,
  onImportGpraFile,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const countryMap = new Map(politicalAtlas.countries.map((c) => [c.iso3, c]));

  const lenses: { id: PoliticalLensId; zh: string; en: string; icon: React.ReactNode }[] = [
    { id: 'blocs', zh: '阵营与社区聚类', en: 'Blocs & Communities', icon: <Globe2 size={14} color="#4f8fd6" /> },
    { id: 'bilateral', zh: '双边关系网络', en: 'Bilateral Relations', icon: <GitFork size={14} color="#3ba57a" /> },
    { id: 'institutions', zh: '同盟与国际组织', en: 'Alliances & Institutions', icon: <Landmark size={14} color="#e2b144" /> },
    { id: 'polar_shift', zh: '冲突热点与极化', en: 'Flashpoints & Polarization', icon: <Activity size={14} color="#e04f44" /> },
  ];

  const activeInstitutions = politicalAtlas.institutions.filter(
    (inst) => getInstitutionMembersAtYear(inst, currentYear).length > 0
  );

  return (
    <aside className="lens-rail" aria-label="Political Atlas Controls">
      <div className="rail-section-title">
        {pickText(lang, '政治格局透镜', 'GEOPOLITICAL LENSES')}
      </div>
      <div className="lens-list" style={{ marginBottom: 10 }}>
        {lenses.map((l) => (
          <button
            key={l.id}
            id={`pol-lens-${l.id}`}
            className={`lens-btn ${politicalLens === l.id ? 'active' : ''}`}
            onClick={() => onSelectPoliticalLens(l.id)}
          >
            {l.icon}
            <span>{pickText(lang, l.zh, l.en)}</span>
          </button>
        ))}
      </div>

      {/* GPRA Metric & Polarity Controls */}
      <div className="rail-section-title">
        {pickText(lang, 'GPRA 指标与筛选', 'GPRA METRICS & FILTERS')}
      </div>
      <div className="pol-control-group">
        <label className="pol-label">{pickText(lang, '边宽指标', 'Edge Metric')}</label>
        <select
          className="pol-select"
          value={metric}
          onChange={(e) => onChangeMetric(e.target.value as PoliticalMetric)}
        >
          {METRIC_OPTIONS.map((m) => (
            <option key={m.id} value={m.id}>
              {pickText(lang, m.zh, m.en)}
            </option>
          ))}
        </select>

        <label className="pol-label" style={{ marginTop: 8 }}>
          {pickText(lang, '关系极性筛选', 'Relation Polarity')}
        </label>
        <div className="pol-pill-row">
          {(
            [
              ['all', '全部', 'All'],
              ['cooperation', '合作', 'Coop'],
              ['mixed', '混合', 'Mixed'],
              ['tension', '紧张', 'Tension'],
            ] as const
          ).map(([val, zh, en]) => (
            <button
              key={val}
              className={`pol-pill ${relationFilter === val ? 'active' : ''}`}
              onClick={() => onChangeRelationFilter(val)}
            >
              {pickText(lang, zh, en)}
            </button>
          ))}
        </div>

        <label className="pol-label" style={{ marginTop: 8 }}>
          {pickText(lang, '主干投影密度', 'Backbone Density')}
        </label>
        <div className="pol-pill-row">
          {(
            [
              [3, 'Top 3', 'Top 3'],
              [5, 'Top 5', 'Top 5'],
              [0, '全部边', 'All'],
            ] as const
          ).map(([val, zh, en]) => (
            <button
              key={val}
              className={`pol-pill ${backboneLimit === val ? 'active' : ''}`}
              onClick={() => onChangeBackboneLimit(val)}
            >
              {pickText(lang, zh, en)}
            </button>
          ))}
        </div>

        {focalCountries.length > 0 && (
          <>
            <label className="pol-label" style={{ marginTop: 8 }}>
              {pickText(lang, '连线配色模式', 'Edge Color Mode')}
            </label>
            <div className="pol-pill-row">
              <button
                className={`pol-pill ${colorMode === 'relation' ? 'active' : ''}`}
                onClick={() => onChangeColorMode('relation')}
              >
                {pickText(lang, '关系极性', 'Valence')}
              </button>
              <button
                className={`pol-pill ${colorMode === 'observer' ? 'active' : ''}`}
                onClick={() => onChangeColorMode('observer')}
              >
                {pickText(lang, '观察者配色', 'Observer')}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Focal Observer Multi-Select */}
      <div className="rail-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>{pickText(lang, '观察国聚焦/对比', 'OBSERVER FOCUS')}</span>
        {focalCountries.length > 0 && (
          <button className="pol-clear-btn" onClick={onClearFocals}>
            <X size={11} />
            {pickText(lang, '重置', 'Clear')}
          </button>
        )}
      </div>
      <div className="pol-chip-grid">
        {QUICK_OBSERVERS.map((iso) => {
          const c = countryMap.get(iso);
          if (!c) return null;
          const idx = focalCountries.indexOf(iso);
          const active = idx >= 0;
          const accent = active ? OBSERVER_PALETTE[idx % OBSERVER_PALETTE.length] : undefined;
          return (
            <button
              key={iso}
              className={`pol-country-chip ${active ? 'active' : ''}`}
              style={active ? { borderColor: accent, color: accent } : undefined}
              onClick={() => onToggleFocalCountry(iso)}
            >
              {pickText(lang, c.name_zh.split('/')[0], iso)}
            </button>
          );
        })}
      </div>

      {/* Institutions / Alliances */}
      <div className="rail-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
        <span>{pickText(lang, `活跃同盟与组织 (${currentYear})`, `INSTITUTIONS (${currentYear})`)}</span>
        {selectedInstitutionId && (
          <button className="pol-clear-btn" onClick={() => onSelectInstitution(null)}>
            <X size={11} />
          </button>
        )}
      </div>
      <div className="pol-inst-list">
        {activeInstitutions.map((inst) => {
          const members = getInstitutionMembersAtYear(inst, currentYear);
          const active = selectedInstitutionId === inst.id;
          return (
            <button
              key={inst.id}
              className={`pol-inst-btn ${active ? 'active' : ''}`}
              style={active ? { borderColor: inst.color } : undefined}
              onClick={() => onSelectInstitution(active ? null : inst.id)}
            >
              <span className="pol-inst-dot" style={{ background: inst.color }} />
              <span className="pol-inst-name">{pickText(lang, inst.name_zh, inst.name_en)}</span>
              <span className="pol-inst-cnt tabular">{members.length}</span>
            </button>
          );
        })}
      </div>

      {/* GPRA Live JSON Snapshot Importer */}
      <div className="rail-section-title" style={{ marginTop: 12 }}>
        {pickText(lang, 'GPRA 快照对接', 'GPRA SNAPSHOT SYNC')}
      </div>
      <div className="pol-gpra-box">
        <div className="pol-gpra-meta">
          <Shield size={12} color="#3ba57a" />
          <span>
            {snapshot.source_mode === 'gpra_snapshot'
              ? pickText(lang, `已加载 GPRA 快照 (${snapshot.key})`, `Live GPRA (${snapshot.key})`)
              : pickText(lang, `基线切片: ${snapshot.key}`, `Baseline: ${snapshot.key}`)}
          </span>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportGpraFile(f);
            e.target.value = '';
          }}
        />
        <button
          id="import-gpra-json-btn"
          className="btn-editorial"
          style={{ width: '100%', justifyContent: 'center', marginTop: 6, height: 28, fontSize: 11.5 }}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={12} />
          <span>{pickText(lang, '导入 GPRA /global JSON', 'Import GPRA JSON')}</span>
        </button>
        {importedKeys.length > 0 && (
          <div style={{ fontSize: 10.5, color: '#3ba57a', marginTop: 5 }}>
            {pickText(lang, `已挂载: ${importedKeys.join(', ')}`, `Loaded: ${importedKeys.join(', ')}`)}
          </div>
        )}
        {importError && (
          <div style={{ fontSize: 10.5, color: '#e04f44', marginTop: 5 }}>{importError}</div>
        )}
      </div>
    </aside>
  );
};
