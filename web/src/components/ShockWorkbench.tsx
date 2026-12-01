import React from 'react';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import { UI_TEXT, pickText } from '../i18n/translations';
import {
  CHAIN_ELASTICITY,
  SHOCK_PRESETS,
  type ShockConfig,
  type ShockResult,
  type TargetImporter,
} from '../utils/shockEngine';
import type { AtlasData, ChainId, IndustrialHub, Lang } from '../types/atlas';

interface ShockWorkbenchProps {
  atlas: AtlasData;
  lang: Lang;
  config: ShockConfig;
  result: ShockResult;
  onChangeConfig: (next: ShockConfig) => void;
  onFlyToHub: (hub: IndustrialHub) => void;
}

const EXPORTER_OPTIONS = ['CHN', 'MEX', 'TWN', 'DEU', 'KOR', 'JPN', 'VNM', 'USA', 'IND', 'MYS', 'THA', 'BGD'];
const IMPORTER_OPTIONS: { id: TargetImporter; zh: string; en: string }[] = [
  { id: 'USA', zh: '美国 (USA)', en: 'United States (USA)' },
  { id: 'EU', zh: '欧盟核心五国 (EU-5)', en: 'Core EU-5 (DEU/FRA/NLD/ITA/POL)' },
  { id: 'ALL', zh: '全球主要伙伴 (ALL)', en: 'All Tracked Partners (ALL)' },
  { id: 'CHN', zh: '中国 (CHN)', en: 'China (CHN)' },
  { id: 'JPN', zh: '日本 (JPN)', en: 'Japan (JPN)' },
  { id: 'GBR', zh: '英国 (GBR)', en: 'United Kingdom (GBR)' },
];

export const ShockWorkbench: React.FC<ShockWorkbenchProps> = ({
  atlas,
  lang,
  config,
  result,
  onChangeConfig,
  onFlyToHub,
}) => {
  const hubMap = new Map(atlas.hubs.map((h) => [h.id, h]));
  const chainMap = new Map(atlas.chains.map((c) => [c.id, c]));
  const maxBen = Math.max(...result.beneficiaries.map((b) => b.gain_b), 1);

  const countryLabel = (iso3: string) => {
    const c = atlas.countries[iso3];
    return c ? `${pickText(lang, c.name_zh, c.name_en)} (${iso3})` : iso3;
  };

  return (
    <aside className="right-drawer" aria-label="Tariff & Supply-Chain Shock Simulator">
      <div className="drawer-header">
        <div>
          <div className="drawer-kicker" style={{ color: '#e3120b', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <AlertTriangle size={12} />
            {pickText(lang, 'UN COMTRADE 压力测试沙盘', 'UN COMTRADE STRESS-TEST')}
          </div>
          <h2 className="drawer-title">{UI_TEXT.lensShock[lang]}</h2>
          <p className="drawer-subtitle">{UI_TEXT.lensShockDesc[lang]}</p>
        </div>
      </div>

      {/* 1-Click Geopolitical Presets */}
      <div className="drawer-section" style={{ borderTop: 'none', paddingTop: 6 }}>
        <div className="drawer-section-label">
          {pickText(lang, '经典地缘冲击情景（一键加载）', 'Geopolitical Stress-Test Presets')}
        </div>
        <div className="tag-wrap">
          {SHOCK_PRESETS.map((pr) => (
            <button
              key={pr.id}
              id={`shock-preset-${pr.id}`}
              className="matchup-chip"
              style={
                config.presetId === pr.id
                  ? { borderColor: '#e3120b', color: '#edeae4', background: 'rgba(227,18,11,0.16)' }
                  : undefined
              }
              onClick={() => onChangeConfig({ presetId: pr.id, ...pr.config })}
            >
              {pickText(lang, pr.title_zh, pr.title_en)}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Controls */}
      <div className="drawer-section">
        <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
          <button
            id="shock-mode-tariff"
            className={`btn-editorial ${config.mode === 'tariff' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center', height: 28, fontSize: 11.5 }}
            onClick={() => onChangeConfig({ ...config, presetId: null, mode: 'tariff' })}
          >
            {UI_TEXT.shockModeTariff[lang]}
          </button>
          <button
            id="shock-mode-disruption"
            className={`btn-editorial ${config.mode === 'disruption' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center', height: 28, fontSize: 11.5 }}
            onClick={() => onChangeConfig({ ...config, presetId: null, mode: 'disruption' })}
          >
            {UI_TEXT.shockModeDisrupt[lang]}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
          <div>
            <div style={{ fontSize: 10.5, color: '#687686', marginBottom: 3 }}>
              {pickText(lang, '受冲击出口方', 'Target Exporter')}
            </div>
            <select
              id="shock-exporter-select"
              className="compare-select"
              style={{ height: 28, fontSize: 11.5 }}
              value={config.exporter}
              onChange={(e) => onChangeConfig({ ...config, presetId: null, exporter: e.target.value })}
            >
              {EXPORTER_OPTIONS.map((iso) => (
                <option key={iso} value={iso}>
                  {countryLabel(iso)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <div style={{ fontSize: 10.5, color: '#687686', marginBottom: 3 }}>
              {pickText(lang, '加税/受影响进口方', 'Imposing Importer')}
            </div>
            <select
              id="shock-importer-select"
              className="compare-select"
              style={{ height: 28, fontSize: 11.5 }}
              value={config.importer}
              onChange={(e) =>
                onChangeConfig({ ...config, presetId: null, importer: e.target.value as TargetImporter })
              }
            >
              {IMPORTER_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {pickText(lang, opt.zh, opt.en)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 10.5, color: '#687686', marginBottom: 3 }}>
            {pickText(lang, '冲击 HS 产业链范围', 'Affected HS Industrial Chain')}
          </div>
          <select
            id="shock-chain-select"
            className="compare-select"
            style={{ height: 28, fontSize: 11.5 }}
            value={config.chain}
            onChange={(e) => onChangeConfig({ ...config, presetId: null, chain: e.target.value as 'all' | ChainId })}
          >
            <option value="all">{UI_TEXT.tradeChainAll[lang]}</option>
            {atlas.chains.map((ch) => {
              const hs = atlas.comtrade?.hs_labels[ch.id]?.code ?? '';
              return (
                <option key={ch.id} value={ch.id}>
                  {pickText(lang, ch.name_zh, ch.name_en)} ({hs})
                </option>
              );
            })}
          </select>
        </div>

        {/* Intensity Slider */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
            <span style={{ color: '#9ba8b6' }}>
              {config.mode === 'tariff'
                ? pickText(lang, '额外加征关税税率', 'Additional Tariff Rate')
                : pickText(lang, '供应链中断/封锁程度', 'Disruption Severity')}
            </span>
            <span className="tabular" style={{ color: '#e3120b', fontWeight: 700 }}>
              {config.mode === 'tariff' ? `+${config.intensity}%` : `${config.intensity}%`}
            </span>
          </div>
          <input
            id="shock-intensity-slider"
            className="year-slider"
            type="range"
            min={config.mode === 'tariff' ? 5 : 10}
            max={config.mode === 'tariff' ? 100 : 95}
            step={5}
            value={config.intensity}
            onChange={(e) => onChangeConfig({ ...config, presetId: null, intensity: Number(e.target.value) })}
          />
        </div>
      </div>

      {/* Live 4-KPI Quantitative Impact Output */}
      <div className="drawer-section">
        <div className="stat-grid">
          <div className="stat-cell">
            <div className="stat-cell-label">{pickText(lang, '受波及 2023 贸易额', 'Exposed 2023 Trade')}</div>
            <div className="stat-cell-value tabular">${result.exposed_b.toLocaleString()}B</div>
          </div>
          <div className="stat-cell">
            <div className="stat-cell-label">{pickText(lang, '预计双边收缩规模', 'Displaced Volume')}</div>
            <div className="stat-cell-value tabular" style={{ color: '#e04f44' }}>
              -${result.displaced_b.toLocaleString()}B
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-cell-label">{pickText(lang, '可转移至替代承接地', 'Rerouted Diversion')}</div>
            <div className="stat-cell-value tabular" style={{ color: '#3ba57a' }}>
              +${result.rerouted_b.toLocaleString()}B
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-cell-label">{pickText(lang, '短期硬缺口 / 涨价传导', 'Unmet Gap / Price Shock')}</div>
            <div className="stat-cell-value tabular" style={{ color: '#e2b144' }}>
              ${result.unmet_gap_b}B · +{result.avg_price_shock_pct}%
            </div>
          </div>
        </div>
      </div>

      {/* Top Beneficiary Substitute Economies */}
      <div className="drawer-section">
        <div className="drawer-section-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#3ba57a' }}>
          <TrendingUp size={12} />
          {pickText(lang, '潜在替代迁徙承接地（绿色实线）', 'Top Rerouting Beneficiaries (Emerald)')}
        </div>
        {result.beneficiaries.length === 0 ? (
          <p className="story-copy" style={{ color: '#687686', fontSize: 12 }}>
            {pickText(lang, '当前筛选组合无显著双边暴露贸易额，请切换出口方或放宽进口方为 ALL。', 'No significant bilateral exposure under this filter. Switch exporter or set importer to ALL.')}
          </p>
        ) : (
          result.beneficiaries.map((ben) => {
            const c = atlas.countries[ben.iso3];
            const ch = chainMap.get(ben.top_chain);
            const anchorHubId = atlas.comtrade?.anchors[ben.iso3]?.hub_id;
            const anchorHub = anchorHubId ? hubMap.get(anchorHubId) : null;
            return (
              <div
                key={ben.iso3}
                onClick={() => anchorHub && onFlyToHub(anchorHub)}
                style={{ cursor: anchorHub ? 'pointer' : 'default', marginBottom: 8 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 }}>
                  <span style={{ fontWeight: 600 }}>
                    {c ? pickText(lang, c.name_zh, c.name_en) : ben.iso3}{' '}
                    <span style={{ fontSize: 10.5, color: ch?.color, fontWeight: 500 }}>
                      ({ch ? pickText(lang, ch.short_zh, ch.short_en) : ben.top_chain})
                    </span>
                  </span>
                  <span className="tabular" style={{ color: '#3ba57a', fontWeight: 600 }}>
                    +${ben.gain_b}B
                  </span>
                </div>
                <div className="bar-track" style={{ height: 6 }}>
                  <div
                    className="bar-fill"
                    style={{ width: `${(ben.gain_b / maxBen) * 100}%`, background: '#3ba57a' }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Sector Elasticity Callout + Methodology Disclosure */}
      <div className="drawer-section">
        {config.chain !== 'all' && (
          <div style={{ fontSize: 11.5, color: '#cdd6df', marginBottom: 8 }}>
            <strong style={{ color: '#e2b144' }}>
              σ = {CHAIN_ELASTICITY[config.chain].sigma} ·{' '}
              {pickText(lang, '短期可替代率', 'Replaceability')}{' '}
              {Math.round(CHAIN_ELASTICITY[config.chain].replaceability * 100)}%:
            </strong>{' '}
            {pickText(lang, CHAIN_ELASTICITY[config.chain].note_zh, CHAIN_ELASTICITY[config.chain].note_en)}
          </div>
        )}
        <p style={{ margin: 0, fontSize: 10.5, color: '#687686', lineHeight: 1.48 }}>
          {UI_TEXT.shockMethodologyNote[lang]}
        </p>
      </div>
    </aside>
  );
};
