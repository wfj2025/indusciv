import React from 'react';
import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import { UI_TEXT, pickText } from '../i18n/translations';
import type { AuditReport, Lang } from '../types/atlas';

interface ProvenanceModalProps {
  audit: AuditReport;
  lang: Lang;
  onClose: () => void;
}

export const ProvenanceModal: React.FC<ProvenanceModalProps> = ({ audit, lang, onClose }) => {
  const wbTotal = Object.values(audit.ingested_counts.worldbank_records).reduce((a, b) => a + b, 0);
  const unidoTotal = Object.values(audit.ingested_counts.unido_records ?? {}).reduce((a, b) => a + b, 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <div className="drawer-kicker" style={{ color: '#3ba57a', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={13} />
              {UI_TEXT.provenance.statusPass[lang]} · ETL {audit.pipeline_duration_sec}s · {audit.generated_at_utc}
            </div>
            <h2 className="drawer-title">{UI_TEXT.provenance.title[lang]}</h2>
            <p className="drawer-subtitle">{UI_TEXT.provenance.subtitle[lang]}</p>
          </div>
          <button className="icon-close-btn" onClick={onClose} aria-label="Close Provenance">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {/* KPI Audit Strip */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 10,
              marginBottom: 18,
            }}
          >
            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, 'Natural Earth 50m 矢量国界', 'Natural Earth 50m Vector')}</div>
              <div className="stat-cell-value tabular">
                {audit.ingested_counts.natural_earth_territories} ({audit.ingested_counts.natural_earth_polygons.toLocaleString()} {pickText(lang, '面', 'polys')})
              </div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, '真实电厂 (GEM + WRI)', 'Power Plants (GEM + WRI)')}</div>
              <div className="stat-cell-value tabular">
                {audit.ingested_counts.wri_power_plants_matched.toLocaleString()} (
                {audit.ingested_counts.wri_power_capacity_gw.toLocaleString()} GW)
              </div>
              {audit.ingested_counts.gem_power_units != null && (
                <div style={{ fontSize: 10, color: '#687686', marginTop: 2 }}>
                  {pickText(
                    lang,
                    `含 GEM ${audit.ingested_counts.gem_power_units.toLocaleString()} 台机组明细`,
                    `incl. ${audit.ingested_counts.gem_power_units.toLocaleString()} GEM units`
                  )}
                </div>
              )}
            </div>
            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, '世界银行指标记录', 'World Bank Data Points')}</div>
              <div className="stat-cell-value tabular">{wbTotal.toLocaleString()}</div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, 'UNIDO 工发组织统计点', 'UNIDO CIP / INDSTAT')}</div>
              <div className="stat-cell-value tabular">{unidoTotal.toLocaleString()}</div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, 'Maddison + OWID 历史点', 'Maddison & OWID Points')}</div>
              <div className="stat-cell-value tabular">
                {(
                  audit.ingested_counts.owid_maddison_gdp_points +
                  audit.ingested_counts.owid_population_points +
                  audit.ingested_counts.owid_energy_country_years
                ).toLocaleString()}
              </div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, 'UN Comtrade 双边贸易流', 'UN Comtrade Trade Flows')}</div>
              <div className="stat-cell-value tabular">
                {(audit.ingested_counts.un_comtrade_records ?? 0).toLocaleString()} ({audit.ingested_counts.un_comtrade_corridors ?? 0} {pickText(lang, '走廊', 'arcs')})
              </div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell-label">{pickText(lang, '工业枢纽 / 迁徙弧线', 'Hubs / Migration Arcs')}</div>
              <div className="stat-cell-value tabular">
                {audit.atlas_coverage.industrial_hubs} / {audit.atlas_coverage.migration_arcs}
              </div>
            </div>
          </div>

          {/* Empirical vs Curated Disclosure */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 18 }}>
            <div className="stat-cell" style={{ borderLeft: '3px solid #3ba57a' }}>
              <div className="drawer-section-label" style={{ color: '#3ba57a' }}>
                {UI_TEXT.provenance.empiricalLayer[lang]}
              </div>
              <p className="story-copy" style={{ fontSize: 12 }}>
                {pickText(
                  lang,
                  audit.integrity_checks.data_layers_disclosure.official_statistics_zh,
                  audit.integrity_checks.data_layers_disclosure.official_statistics_en
                )}
              </p>
            </div>
            <div className="stat-cell" style={{ borderLeft: '3px solid #e2b144' }}>
              <div className="drawer-section-label" style={{ color: '#e2b144' }}>
                {UI_TEXT.provenance.curatedLayer[lang]}
              </div>
              <p className="story-copy" style={{ fontSize: 12 }}>
                {pickText(
                  lang,
                  audit.integrity_checks.data_layers_disclosure.historical_reconstruction_zh,
                  audit.integrity_checks.data_layers_disclosure.historical_reconstruction_en
                )}
              </p>
            </div>
          </div>

          {/* Automated Annual Data Sync Pipeline (owid/etl paradigm) */}
          <div
            className="stat-cell"
            style={{
              marginBottom: 18,
              borderLeft: '3px solid #38a3b8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div className="drawer-section-label" style={{ color: '#38a3b8', marginBottom: 4 }}>
                {pickText(lang, '自动化年度数据同步流水线（GitHub Actions · owid/etl 范式）', 'Automated Annual Data Sync Pipeline (GitHub Actions)')}
              </div>
              <div className="story-copy" style={{ fontSize: 12 }}>
                {pickText(
                  lang,
                  '每年 1 月 15 日与 7 月 15 日定时全量拉取 World Bank / UNIDO / OWID / WRI / UN Comtrade 最新公开统计，经 verify_audit.py 审计通过后自动重新构建并发布至 GitHub Pages。',
                  'Scheduled twice yearly (Jan 15 & Jul 15 UTC) to refresh World Bank, UNIDO, OWID, WRI & UN Comtrade datasets, gated by verify_audit.py before publishing to GitHub Pages.'
                )}
              </div>
            </div>
            <a
              href="https://github.com/wfj2025/indusciv/actions/workflows/annual-data-sync.yml"
              target="_blank"
              rel="noreferrer"
              className="region-pill"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                textDecoration: 'none',
                borderColor: 'rgba(56, 163, 184, 0.55)',
                color: '#a5f3fc',
                background: 'rgba(56, 163, 184, 0.14)',
                fontWeight: 600,
                whiteSpace: 'nowrap',
              }}
            >
              <span>{pickText(lang, '手动一键触发同步', 'Run Manual Sync')}</span>
              <ExternalLink size={12} />
            </a>
          </div>

          {/* Public Sources Registry Table */}
          <div className="drawer-section-label">
            {pickText(lang, '已接入公开数据源清单（ETL 实时抓取）', 'Ingested Public Data Sources (Live Python ETL)')}
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>{pickText(lang, '数据集名称', 'Dataset')}</th>
                <th>{pickText(lang, '发布机构', 'Provider')}</th>
                <th>{pickText(lang, '覆盖范围', 'Coverage')}</th>
                <th>{pickText(lang, '许可', 'License')}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(audit.public_sources).map(([key, src]) => (
                <tr key={key} style={{ cursor: 'default' }}>
                  <td style={{ fontWeight: 600 }}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#edeae4', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      {src.name}
                      <ExternalLink size={11} color="#687686" />
                    </a>
                  </td>
                  <td style={{ color: '#9ba8b6' }}>{src.provider}</td>
                  <td style={{ color: '#9ba8b6', fontSize: 12 }}>{src.coverage}</td>
                  <td className="tabular" style={{ fontSize: 11.5, color: '#3ba57a' }}>
                    {src.license}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Missing data disclosure */}
          <div className="drawer-section">
            <div className="drawer-section-label">{UI_TEXT.provenance.missingNote[lang]}</div>
            <p className="story-copy" style={{ fontSize: 12 }}>
              {pickText(
                lang,
                `在 50 个追踪经济体中，${audit.atlas_coverage.economies_with_worldbank_manf} 个具备世界银行制造业增加值数据；未纳入世界银行 API 统计口径的地区：${audit.atlas_coverage.economies_without_worldbank_manf.join(', ') || '无'}（其历史 GDP 与能源数据仍由 Maddison 与 OWID 正常补齐）。弧线引用错误数：${audit.integrity_checks.arc_reference_errors.length}；空间偏移警告数：${audit.integrity_checks.hub_spatial_warnings.length}。`,
                `Of 50 tracked economies, ${audit.atlas_coverage.economies_with_worldbank_manf} have World Bank manufacturing value added; omitted by World Bank reporting convention: ${audit.atlas_coverage.economies_without_worldbank_manf.join(', ') || 'None'} (covered via Maddison & OWID). Arc reference errors: ${audit.integrity_checks.arc_reference_errors.length}; hub spatial warnings: ${audit.integrity_checks.hub_spatial_warnings.length}.`
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
