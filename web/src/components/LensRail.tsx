import React from 'react';
import { Anchor, Flame, Globe2, Zap } from 'lucide-react';
import { LIFECYCLE_LABELS, UI_TEXT, pickText } from '../i18n/translations';
import type { AtlasData, Lang, LensId } from '../types/atlas';

interface LensRailProps {
  atlas: AtlasData;
  eraIndex: number;
  lens: LensId;
  lang: Lang;
  cumulativeTrails: boolean;
  onSelectLens: (lens: LensId) => void;
}

export const LensRail: React.FC<LensRailProps> = ({
  atlas,
  eraIndex,
  lens,
  lang,
  cumulativeTrails,
  onSelectLens,
}) => {
  const arcCountForChain = (chainId: string) =>
    atlas.arcs.filter(
      (a) => a.chain === chainId && (cumulativeTrails ? a.era <= eraIndex : a.era === eraIndex)
    ).length;

  const strategicLenses: { id: LensId; label: string; icon: React.ReactNode; desc: string }[] = [
    {
      id: 'overview',
      label: UI_TEXT.lensOverview[lang],
      icon: <Globe2 size={14} color="#e2b144" />,
      desc: UI_TEXT.lensOverviewDesc[lang],
    },
    {
      id: 'energy',
      label: UI_TEXT.lensEnergy[lang],
      icon: <Zap size={14} color="#3ba57a" />,
      desc: UI_TEXT.lensEnergyDesc[lang],
    },
    {
      id: 'rust',
      label: UI_TEXT.lensRust[lang],
      icon: <Flame size={14} color="#d97742" />,
      desc: UI_TEXT.lensRustDesc[lang],
    },
    {
      id: 'maritime',
      label: UI_TEXT.lensMaritime[lang],
      icon: <Anchor size={14} color="#38a3b8" />,
      desc: UI_TEXT.lensMaritimeDesc[lang],
    },
  ];

  const activeStrategic = strategicLenses.find((s) => s.id === lens);
  const activeChain = lens.startsWith('chain:')
    ? atlas.chains.find((c) => c.id === lens.slice(6))
    : null;

  return (
    <aside className="lens-rail" aria-label="Strategic Lenses">
      <div className="rail-section-title">{UI_TEXT.lensesHeader[lang]}</div>
      <div className="lens-list">
        {strategicLenses.map((item) => (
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

      <div className="rail-section-title">{UI_TEXT.chainsHeader[lang]}</div>
      <div className="lens-list">
        {atlas.chains.map((chain) => {
          const lid: LensId = `chain:${chain.id}`;
          const cnt = arcCountForChain(chain.id);
          return (
            <button
              key={chain.id}
              id={`lens-btn-${chain.id}`}
              className={`lens-btn ${lens === lid ? 'active' : ''}`}
              onClick={() => onSelectLens(lid)}
            >
              <span className="lens-swatch" style={{ background: chain.color }} />
              <span>{pickText(lang, chain.name_zh, chain.name_en)}</span>
              <span className="lens-count tabular">{cnt}</span>
            </button>
          );
        })}
      </div>

      <div className="rail-legend">
        <div>
          {activeStrategic
            ? activeStrategic.desc
            : activeChain
              ? pickText(lang, activeChain.summary_zh, activeChain.summary_en)
              : ''}
        </div>

        {lens === 'energy' ? (
          <>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#d96636' }} />
              <span>{pickText(lang, '煤电主导地块 (WRI)', 'Coal-heavy hex (WRI)')}</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#5b9bd5' }} />
              <span>{pickText(lang, '气电/混合装机', 'Gas / Mixed grid')}</span>
            </div>
            <div className="legend-row">
              <span className="legend-dot" style={{ background: '#3ba57a' }} />
              <span>{pickText(lang, '水/核/风光低碳主导', 'Hydro / Nuclear / Renewables')}</span>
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
