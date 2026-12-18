import React, { useMemo, useState } from 'react';
import { BarChart3, Crown, Factory, Globe2, Layers, Maximize2, Minimize2, Search, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { UI_TEXT, pickText } from '../i18n/translations';
import type { AtlasData, AuditReport, IndustrialHub, Lang } from '../types/atlas';
import type { AppMode } from '../types/political';

interface TopBarProps {
  atlas: AtlasData;
  audit: AuditReport;
  currentYear: number;
  lang: Lang;
  appMode: AppMode;
  focusMode: boolean;
  onChangeAppMode: (mode: AppMode) => void;
  onChangeLang: (lang: Lang) => void;
  onToggleFocusMode: () => void;
  onOpenExplorer: () => void;
  onOpenProvenance: () => void;
  onOpenAuth?: () => void;
  onJumpToHub: (hub: IndustrialHub) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  atlas,
  audit,
  currentYear,
  lang,
  appMode,
  focusMode,
  onChangeAppMode,
  onChangeLang,
  onToggleFocusMode,
  onOpenExplorer,
  onOpenProvenance,
  onOpenAuth,
  onJumpToHub,
}) => {
  const { user, isLoggedIn, isPro } = useAuth();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return atlas.hubs
      .filter((h) => {
        const country = atlas.countries[h.iso3];
        return (
          h.name_en.toLowerCase().includes(q) ||
          h.name_zh.toLowerCase().includes(q) ||
          h.iso3.toLowerCase().includes(q) ||
          h.tagline_en.toLowerCase().includes(q) ||
          h.tagline_zh.toLowerCase().includes(q) ||
          (h.wonder &&
            (h.wonder.name_en.toLowerCase().includes(q) || h.wonder.name_zh.toLowerCase().includes(q))) ||
          (country &&
            (country.name_en.toLowerCase().includes(q) || country.name_zh.toLowerCase().includes(q)))
        );
      })
      .slice(0, 8);
  }, [query, atlas.hubs, atlas.countries]);

  return (
    <header className="topbar">
      <div className="brand-group">
        <h1 className="brand-title">{UI_TEXT.brandTitle[lang]}</h1>
        <span className="brand-divider" />
        <div className="mode-switcher" role="tablist" aria-label="Atlas Mode">
          <button
            id="mode-btn-industrial"
            role="tab"
            aria-selected={appMode === 'industrial'}
            className={`mode-tab ${appMode === 'industrial' ? 'active' : ''}`}
            onClick={() => onChangeAppMode('industrial')}
          >
            <Factory size={13} />
            <span>{pickText(lang, '工业文明', 'Industrial')}</span>
          </button>
          <button
            id="mode-btn-political"
            role="tab"
            aria-selected={appMode === 'political'}
            className={`mode-tab ${appMode === 'political' ? 'active' : ''}`}
            onClick={() => onChangeAppMode('political')}
          >
            <Globe2 size={13} />
            <span>{pickText(lang, '政治格局', 'Political')}</span>
          </button>
          <button
            id="mode-btn-fusion"
            role="tab"
            aria-selected={appMode === 'fusion'}
            className={`mode-tab ${appMode === 'fusion' ? 'active' : ''}`}
            onClick={() => onChangeAppMode('fusion')}
          >
            <Layers size={13} />
            <span>{pickText(lang, '政经融合', 'Fusion')}</span>
          </button>
        </div>
      </div>

      <div className="topbar-search-wrap">
        <Search size={14} className="topbar-search-icon" />
        <input
          id="hub-search-input"
          className="topbar-search-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 160)}
          placeholder={UI_TEXT.searchPlaceholder[lang]}
          aria-label={UI_TEXT.searchPlaceholder[lang]}
        />
        {focused && matches.length > 0 && (
          <div className="search-dropdown">
            {matches.map((hub) => {
              const country = atlas.countries[hub.iso3];
              const notYetFounded = hub.founded_year != null && hub.founded_year > currentYear;
              return (
                <button
                  key={hub.id}
                  className="search-item"
                  style={notYetFounded ? { opacity: 0.72 } : undefined}
                  onMouseDown={() => {
                    onJumpToHub(hub);
                    setQuery('');
                    setFocused(false);
                  }}
                >
                  <span>{pickText(lang, hub.name_zh, hub.name_en)}</span>
                  <span className="search-item-meta">
                    {country ? pickText(lang, country.name_zh, country.name_en) : hub.iso3}
                    {notYetFounded
                      ? ` · ${pickText(lang, `始于 ${hub.founded_year}（点击跳转）`, `Est. ${hub.founded_year}`)}`
                      : ''}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="topbar-actions">
        <button
          id="toggle-focus-btn"
          className={`btn-editorial ${focusMode ? 'active' : ''}`}
          onClick={onToggleFocusMode}
          title="Shortcut: F"
        >
          {focusMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          <span>{focusMode ? UI_TEXT.showPanels[lang] : UI_TEXT.focusMode[lang]}</span>
        </button>

        <button id="open-explorer-btn" className="btn-editorial" onClick={onOpenExplorer}>
          <BarChart3 size={14} />
          <span>{UI_TEXT.explorerBtn[lang]}</span>
        </button>

        <button id="open-provenance-btn" className="btn-editorial" onClick={onOpenProvenance}>
          <span
            className="audit-dot"
            style={{ background: audit.status === 'PASS' ? '#3ba57a' : '#e2b144' }}
          />
          <ShieldCheck size={14} />
          <span>{UI_TEXT.auditBtn[lang]}</span>
        </button>

        {onOpenAuth && (
          <button
            id="open-auth-btn"
            className="btn-editorial"
            onClick={onOpenAuth}
            style={
              isPro
                ? {
                    borderColor: 'rgba(226,177,68,0.65)',
                    background: 'rgba(226,177,68,0.14)',
                    color: '#fde68a',
                    fontWeight: 700,
                  }
                : isLoggedIn
                ? {
                    borderColor: 'rgba(56,189,248,0.5)',
                    color: '#7dd3fc',
                  }
                : undefined
            }
          >
            {isPro ? <Crown size={13} /> : <User size={13} />}
            <span>
              {isPro
                ? `PRO · ${user?.name ?? ''}`
                : isLoggedIn
                ? `${user?.name ?? ''} (${pickText(lang, '免费', 'Free')})`
                : pickText(lang, '登录 / Pro', 'Sign In')}
            </span>
          </button>
        )}

        <div className="lang-toggle" role="group" aria-label="Language Switcher">
          <button
            id="lang-zh-btn"
            className={lang === 'zh' ? 'active' : ''}
            onClick={() => onChangeLang('zh')}
          >
            中文
          </button>
          <button
            id="lang-en-btn"
            className={lang === 'en' ? 'active' : ''}
            onClick={() => onChangeLang('en')}
          >
            EN
          </button>
        </div>
      </div>
    </header>
  );
};
