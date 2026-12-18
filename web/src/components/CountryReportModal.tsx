import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Compass,
  Crown,
  Download,
  FileText,
  LayoutDashboard,
  Lock,
  MapPin,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getReportDashboardUrl,
  loadCountryReportPro,
  loadCountryReportPublic,
  type CountryReportPro,
  type CountryReportPublic,
  type LinkedReportProject,
  type RegionalBookmark,
} from '../data/reports';
import { pickText } from '../i18n/translations';
import type { Lang } from '../types/atlas';

interface CountryReportModalProps {
  iso3: string;
  initialTab?: 'dashboard' | 'report' | 'projects';
  lang: Lang;
  onClose: () => void;
  onOpenAuth: (reason?: string) => void;
  onFlyToBookmark?: (bm: RegionalBookmark) => void;
  onLocateProject?: (proj: LinkedReportProject) => void;
}

/** Lightweight editorial Markdown renderer for headings, tables, lists, blockquotes & bold spans. */
const MarkdownBlock: React.FC<{ content: string }> = ({ content }) => {
  const blocks = useMemo(() => {
    const lines = content.split('\n');
    const out: React.ReactNode[] = [];
    let i = 0;

    const renderInline = (text: string, keyPrefix: string) => {
      const parts = text.split(/(\*\*[^*]+\*\*)/g);
      return parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={`${keyPrefix}-${idx}`} style={{ color: '#edf2f7', fontWeight: 600 }}>
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <React.Fragment key={`${keyPrefix}-${idx}`}>{part}</React.Fragment>;
      });
    };

    while (i < lines.length) {
      const line = lines[i].trimEnd();
      const trimmed = line.trim();

      if (!trimmed) {
        i += 1;
        continue;
      }

      if (trimmed === '---') {
        out.push(<hr key={`hr-${i}`} style={{ border: 'none', borderTop: '1px solid rgba(226,232,240,0.1)', margin: '14px 0' }} />);
        i += 1;
        continue;
      }

      if (trimmed.startsWith('#### ')) {
        out.push(
          <h4 key={`h4-${i}`} style={{ fontSize: 13.5, fontWeight: 700, color: '#e2b144', margin: '14px 0 6px' }}>
            {trimmed.slice(5)}
          </h4>
        );
        i += 1;
        continue;
      }

      if (trimmed.startsWith('### ')) {
        out.push(
          <h3 key={`h3-${i}`} style={{ fontSize: 15, fontWeight: 700, color: '#38bdf8', margin: '18px 0 8px' }}>
            {trimmed.slice(4)}
          </h3>
        );
        i += 1;
        continue;
      }

      // Markdown table
      if (trimmed.startsWith('|') && i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) {
        const tableLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          tableLines.push(lines[i].trim());
          i += 1;
        }
        const parseRow = (r: string) =>
          r
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => c.trim());
        const headers = parseRow(tableLines[0]);
        const bodyRows = tableLines.slice(2).map(parseRow);
        out.push(
          <div key={`tbl-${i}`} style={{ overflowX: 'auto', margin: '10px 0 14px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, textAlign: 'left' }}>
              <thead>
                <tr style={{ background: '#0e1726', borderBottom: '1px solid rgba(226,232,240,0.18)' }}>
                  {headers.map((h, hi) => (
                    <th key={hi} style={{ padding: '7px 9px', color: '#94a3b8', fontWeight: 600 }}>
                      {renderInline(h, `th-${i}-${hi}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bodyRows.map((row, ri) => (
                  <tr key={ri} style={{ borderBottom: '1px solid rgba(226,232,240,0.08)' }}>
                    {row.map((cell, ci) => (
                      <td key={ci} style={{ padding: '7px 9px', color: '#cbd5e1', lineHeight: 1.55 }}>
                        {renderInline(cell, `td-${i}-${ri}-${ci}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('> ')) {
        const qLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('> ')) {
          qLines.push(lines[i].trim().slice(2));
          i += 1;
        }
        out.push(
          <blockquote
            key={`bq-${i}`}
            style={{
              margin: '10px 0',
              padding: '9px 12px',
              borderLeft: '3px solid #e2b144',
              background: 'rgba(226,177,68,0.07)',
              borderRadius: '0 6px 6px 0',
              fontSize: 12.5,
              color: '#cbd5e1',
              lineHeight: 1.65,
            }}
          >
            {renderInline(qLines.join(' '), `bq-${i}`)}
          </blockquote>
        );
        continue;
      }

      // Bullet list
      if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
        const items: string[] = [];
        while (i < lines.length && (lines[i].trim().startsWith('* ') || lines[i].trim().startsWith('- '))) {
          items.push(lines[i].trim().slice(2));
          i += 1;
        }
        out.push(
          <ul key={`ul-${i}`} style={{ margin: '6px 0 10px', paddingLeft: 18, color: '#cbd5e1', fontSize: 12.8, lineHeight: 1.7 }}>
            {items.map((it, ii) => (
              <li key={ii} style={{ marginBottom: 4 }}>
                {renderInline(it, `li-${i}-${ii}`)}
              </li>
            ))}
          </ul>
        );
        continue;
      }

      out.push(
        <p key={`p-${i}`} style={{ margin: '6px 0 10px', fontSize: 13, color: '#cbd5e1', lineHeight: 1.75 }}>
          {renderInline(trimmed, `p-${i}`)}
        </p>
      );
      i += 1;
    }

    return out;
  }, [content]);

  return <div>{blocks}</div>;
};

export const CountryReportModal: React.FC<CountryReportModalProps> = ({
  iso3,
  initialTab = 'dashboard',
  lang,
  onClose,
  onOpenAuth,
  onFlyToBookmark,
  onLocateProject,
}) => {
  const { isPro, user } = useAuth();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'report' | 'projects'>(initialTab);
  const [pubData, setPubData] = useState<CountryReportPublic | null>(null);
  const [proData, setProData] = useState<CountryReportPro | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string>('ch_01');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Listen for upgrade CTA clicks inside the sandboxed public HTML iframe
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data && e.data.type === 'INDUSCIV_OPEN_UPGRADE') {
        onOpenAuth(
          pickText(
            lang,
            '升级 Pro 会员即可解锁全部 7 大交互看板、完整版研究报告与单厂案例情报',
            'Upgrade to Pro to unlock all 7 interactive dashboard tabs, full report & plant intelligence'
          )
        );
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [lang, onOpenAuth]);

  useEffect(() => {
    let cancelled = false;
    loadCountryReportPublic(iso3).then((d) => {
      if (!cancelled && d) {
        setPubData(d);
        if (d.toc.length > 0) setSelectedChapterId(d.toc[0].id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [iso3]);

  useEffect(() => {
    if (!isPro) {
      setProData(null);
      return;
    }
    let cancelled = false;
    loadCountryReportPro(iso3, user?.token).then((d) => {
      if (!cancelled) setProData(d);
    });
    return () => {
      cancelled = true;
    };
  }, [iso3, isPro, user?.token]);

  const dashboardUrl = getReportDashboardUrl(iso3, isPro);

  const handleExportMd = () => {
    if (!proData || !pubData) return;
    const mdText =
      `# ${pubData.title_zh}\n\n` +
      proData.chapters.map((c) => `## ${c.title}\n\n${c.content}`).join('\n\n---\n\n');
    const blob = new Blob([mdText], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pubData.country_zh}电力行业分析报告_Pro.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeChapter = proData?.chapters.find((c) => c.id === selectedChapterId);

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 130 }}>
      <div
        className="modal-sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        style={{
          maxWidth: 1220,
          width: '96vw',
          height: '90vh',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
        }}
      >
        {/* Top Header */}
        <div
          className="modal-header"
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid rgba(226,232,240,0.12)',
            flexShrink: 0,
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ minWidth: 0, flex: '1 1 320px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 10.5,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 4,
                  background: isPro ? 'rgba(226,177,68,0.18)' : 'rgba(56,189,248,0.15)',
                  color: isPro ? '#fde68a' : '#7dd3fc',
                  border: isPro ? '1px solid rgba(226,177,68,0.45)' : '1px solid rgba(56,189,248,0.35)',
                }}
              >
                {isPro ? <Crown size={11} /> : <BookOpen size={11} />}
                {isPro
                  ? pickText(lang, 'PRO 完整版已解锁', 'PRO Full Access')
                  : pickText(lang, '免费体验版（开放前 2 板块 + 执行摘要）', 'Free Preview (Tabs 1–2 + Exec Summary)')}
              </span>
              {pubData?.updated_at && (
                <span style={{ fontSize: 11, color: '#687686' }}>
                  {pickText(lang, `更新：${pubData.updated_at}`, `Updated: ${pubData.updated_at}`)}
                </span>
              )}
            </div>
            <h2 className="drawer-title" style={{ fontSize: 17.5 }}>
              {pubData ? pickText(lang, pubData.title_zh, pubData.title_en) : `${iso3} Power Report`}
            </h2>
          </div>

          {/* Mode Tabs */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              className={`btn-editorial ${activeTab === 'dashboard' ? 'active' : ''}`}
              style={{ height: 30, fontSize: 12, padding: '0 10px' }}
              onClick={() => setActiveTab('dashboard')}
            >
              <LayoutDashboard size={13} />
              {pickText(lang, '交互式全景看板 (HTML)', 'Interactive Dashboard')}
            </button>
            <button
              className={`btn-editorial ${activeTab === 'report' ? 'active' : ''}`}
              style={{ height: 30, fontSize: 12, padding: '0 10px' }}
              onClick={() => setActiveTab('report')}
            >
              <FileText size={13} />
              {pickText(lang, '深度研究报告全文', 'Full Report')}
              {!isPro && <Lock size={11} style={{ color: '#e2b144' }} />}
            </button>
            <button
              className={`btn-editorial ${activeTab === 'projects' ? 'active' : ''}`}
              style={{ height: 30, fontSize: 12, padding: '0 10px' }}
              onClick={() => setActiveTab('projects')}
            >
              <Compass size={13} />
              {pickText(lang, '标杆电站与区域策略', 'Cases & Regions')}
            </button>

            {!isPro && (
              <button
                onClick={() =>
                  onOpenAuth(
                    pickText(
                      lang,
                      '升级 Pro 会员即可解锁全部 7 大交互看板、完整研究报告与单厂商业情报',
                      'Upgrade to Pro for full 7-tab dashboard, full report & plant intelligence'
                    )
                  )
                }
                style={{
                  height: 30,
                  padding: '0 11px',
                  borderRadius: 5,
                  border: 'none',
                  background: 'linear-gradient(135deg, #e2b144, #c98a1e)',
                  color: '#0b1220',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Crown size={12} />
                {pickText(lang, '升级 Pro', 'Upgrade Pro')}
              </button>
            )}

            <button className="icon-close-btn" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {activeTab === 'dashboard' && (
            <iframe
              key={`${iso3}-${isPro ? 'pro' : 'pub'}`}
              src={dashboardUrl}
              title={pubData?.title_zh || `${iso3} Dashboard`}
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                background: '#0b1220',
              }}
            />
          )}

          {activeTab === 'report' && pubData && (
            <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '260px 1fr', overflow: 'hidden' }}>
              {/* Left TOC Sidebar */}
              <div
                style={{
                  borderRight: '1px solid rgba(226,232,240,0.1)',
                  padding: '14px 12px',
                  overflowY: 'auto',
                  background: '#0d141d',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>
                    {pickText(lang, '报告目录', 'Chapters')} ({pubData.toc.length})
                  </span>
                  {isPro && proData && (
                    <button
                      className="btn-editorial"
                      style={{ height: 22, fontSize: 10.5, padding: '0 7px' }}
                      onClick={handleExportMd}
                    >
                      <Download size={10} />
                      {pickText(lang, '导出 MD', 'Export')}
                    </button>
                  )}
                </div>

                {pubData.toc.map((item) => {
                  const locked = !isPro && !item.is_free;
                  const active = selectedChapterId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedChapterId(item.id)}
                      style={{
                        textAlign: 'left',
                        padding: '8px 10px',
                        borderRadius: 6,
                        border: active ? '1px solid rgba(56,189,248,0.55)' : '1px solid transparent',
                        background: active ? 'rgba(56,189,248,0.12)' : 'transparent',
                        color: active ? '#edf2f7' : locked ? '#687686' : '#cbd5e1',
                        fontSize: 12,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                      }}
                    >
                      <span style={{ lineHeight: 1.35 }}>{item.title}</span>
                      {locked && <Lock size={11} style={{ flexShrink: 0, color: '#e2b144' }} />}
                    </button>
                  );
                })}
              </div>

              {/* Right Chapter Content */}
              <div style={{ padding: '20px 26px', overflowY: 'auto', background: '#0b121c' }}>
                {isPro && activeChapter ? (
                  <>
                    <h2 style={{ fontSize: 18, fontWeight: 700, color: '#edf2f7', marginBottom: 14 }}>
                      {activeChapter.title}
                    </h2>
                    <MarkdownBlock content={activeChapter.content} />
                  </>
                ) : selectedChapterId === pubData.toc[0]?.id ? (
                  <>
                    <h2 style={{ fontSize: 18, fontWeight: 700, color: '#edf2f7', marginBottom: 14 }}>
                      {pubData.toc[0]?.title}
                    </h2>
                    <MarkdownBlock content={pubData.exec_summary_md} />
                    {!isPro && (
                      <div
                        className="stat-cell"
                        style={{
                          marginTop: 22,
                          padding: 20,
                          textAlign: 'center',
                          border: '1px solid rgba(226,177,68,0.4)',
                          background: 'rgba(226,177,68,0.06)',
                        }}
                      >
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#fde68a', marginBottom: 6 }}>
                          {pickText(
                            lang,
                            `解锁其余 ${pubData.toc.length - 1} 章完整深度研究报告与量化台账`,
                            `Unlock remaining ${pubData.toc.length - 1} full report chapters & datasets`
                          )}
                        </div>
                        <p style={{ fontSize: 12, color: '#9ba8b6', marginBottom: 12 }}>
                          {pickText(
                            lang,
                            '含电价上限框架测算、买方财务穿透、中资竞争格局、三大标杆项目交易结构与五类风险应对路径。',
                            'Includes tariff ceiling analysis, utility financials, competitive landscape, case structures & risk playbook.'
                          )}
                        </p>
                        <button
                          onClick={() => onOpenAuth()}
                          style={{
                            height: 34,
                            padding: '0 18px',
                            borderRadius: 6,
                            border: 'none',
                            background: 'linear-gradient(135deg, #e2b144, #c98a1e)',
                            color: '#0b1220',
                            fontWeight: 700,
                            fontSize: 12.5,
                            cursor: 'pointer',
                          }}
                        >
                          {pickText(lang, '升级 Pro 会员 · 阅读全文', 'Upgrade to Pro')}
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div
                    className="stat-cell"
                    style={{
                      maxWidth: 540,
                      margin: '48px auto',
                      padding: 28,
                      textAlign: 'center',
                      border: '1px solid rgba(226,177,68,0.45)',
                    }}
                  >
                    <Lock size={26} style={{ color: '#e2b144', marginBottom: 10 }} />
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: '#edf2f7', marginBottom: 8 }}>
                      {pubData.toc.find((t) => t.id === selectedChapterId)?.title}
                    </h3>
                    <p style={{ fontSize: 12.5, color: '#9ba8b6', lineHeight: 1.65, marginBottom: 16 }}>
                      {pickText(
                        lang,
                        '该章节为 Pro 付费会员专属深度研究内容。升级后即可在线阅读全部章节、一键导出 Markdown 并解锁地图单厂案例情报。',
                        'This chapter is exclusive to Pro members. Upgrade to read all chapters, export Markdown & unlock plant-level case intelligence.'
                      )}
                    </p>
                    <button
                      onClick={() => onOpenAuth()}
                      style={{
                        height: 34,
                        padding: '0 18px',
                        borderRadius: 6,
                        border: 'none',
                        background: 'linear-gradient(135deg, #e2b144, #c98a1e)',
                        color: '#0b1220',
                        fontWeight: 700,
                        fontSize: 12.5,
                        cursor: 'pointer',
                      }}
                    >
                      {pickText(lang, '升级 Pro 立即解锁', 'Upgrade to Pro')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'projects' && pubData && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Regional Strategy Bookmarks */}
              <div>
                <div className="drawer-section-label" style={{ marginBottom: 8 }}>
                  {pickText(lang, '分区域出海策略 · 地图一键飞跃书签', 'Regional Market-Entry Strategy · Map Bookmarks')}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10 }}>
                  {pubData.regional_bookmarks.map((bm) => (
                    <div key={bm.id} className="stat-cell" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <strong style={{ fontSize: 13, color: '#edf2f7' }}>{pickText(lang, bm.title_zh, bm.title_en)}</strong>
                        <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'rgba(59,165,122,0.15)', color: '#6ee7b7', fontWeight: 600 }}>
                          {pickText(lang, bm.tag_zh, bm.tag_en)}
                        </span>
                      </div>
                      <p style={{ fontSize: 12, color: '#9ba8b6', lineHeight: 1.55, margin: 0 }}>
                        {pickText(lang, bm.summary_zh, bm.summary_en)}
                      </p>
                      {onFlyToBookmark && (
                        <button
                          className="btn-editorial"
                          style={{ alignSelf: 'flex-start', height: 25, fontSize: 11, marginTop: 4 }}
                          onClick={() => {
                            onFlyToBookmark(bm);
                            onClose();
                          }}
                        >
                          <MapPin size={11} />
                          {pickText(lang, '飞跃至该区域查看电站', 'Fly to Region')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Linked Benchmark Projects */}
              <div>
                <div className="drawer-section-label" style={{ marginBottom: 8 }}>
                  {pickText(lang, '报告追踪标杆电站项目（已绑定 GEM/WRI 唯一 ID）', 'Linked Benchmark Power Projects (GEM/WRI Matched)')}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 12 }}>
                  {pubData.linked_projects.map((proj) => {
                    const proInfo = proData?.linked_projects_pro?.[proj.gem_id];
                    return (
                      <div
                        key={proj.gem_id}
                        className="stat-cell"
                        style={{
                          borderLeft: '3px solid #e2b144',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                          <div>
                            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#edf2f7' }}>
                              {pickText(lang, proj.case_title_zh, proj.case_title_en)}
                            </div>
                            <div style={{ fontSize: 11.5, color: '#e2b144', marginTop: 2 }}>
                              {pickText(lang, proj.role_zh, proj.role_en)}
                            </div>
                          </div>
                          <span className="tabular" style={{ fontSize: 11.5, fontWeight: 700, color: '#38bdf8', flexShrink: 0 }}>
                            {proj.mw.toLocaleString()} MW
                          </span>
                        </div>

                        {isPro && proInfo ? (
                          <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <div><strong style={{ color: '#94a3b8' }}>股权：</strong>{proInfo.equity}</div>
                            <div><strong style={{ color: '#94a3b8' }}>融资：</strong>{proInfo.financing}</div>
                            <div><strong style={{ color: '#94a3b8' }}>PPA：</strong>{proInfo.ppa_structure}</div>
                            <div style={{ color: '#fde68a' }}><strong>启示：</strong>{proInfo.lessons}</div>
                          </div>
                        ) : (
                          <div
                            style={{
                              padding: '8px 10px',
                              borderRadius: 5,
                              background: 'rgba(226,177,68,0.07)',
                              border: '1px dashed rgba(226,177,68,0.35)',
                              fontSize: 11.5,
                              color: '#9ba8b6',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                            }}
                          >
                            <span>🔒 {pickText(lang, '升级 Pro 查看股权结构、银团融资、PPA 与避坑复盘', 'Upgrade to Pro for equity, financing, PPA & lessons')}</span>
                            <button
                              className="btn-editorial"
                              style={{ height: 22, fontSize: 10.5, padding: '0 7px', color: '#fde68a' }}
                              onClick={() => onOpenAuth()}
                            >
                              Pro
                            </button>
                          </div>
                        )}

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
                          <span className="tabular" style={{ fontSize: 10.5, color: '#687686' }}>
                            GEM ID: {proj.gem_id} · {proj.lat.toFixed(3)}°, {proj.lon.toFixed(3)}°
                          </span>
                          {onLocateProject && (
                            <button
                              className="btn-editorial"
                              style={{ height: 24, fontSize: 11 }}
                              onClick={() => {
                                onLocateProject(proj);
                                onClose();
                              }}
                            >
                              <MapPin size={11} />
                              {pickText(lang, '定位到地图', 'Locate')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
