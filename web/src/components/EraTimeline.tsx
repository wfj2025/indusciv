import React from 'react';
import { History, Pause, Play } from 'lucide-react';
import { UI_TEXT, pickText } from '../i18n/translations';
import type { EraDef, Lang } from '../types/atlas';

interface EraTimelineProps {
  eras: EraDef[];
  eraIndex: number;
  lang: Lang;
  isPlaying: boolean;
  cumulativeTrails: boolean;
  onSelectEra: (index: number) => void;
  onTogglePlay: () => void;
  onToggleCumulative: () => void;
}

export const EraTimeline: React.FC<EraTimelineProps> = ({
  eras,
  eraIndex,
  lang,
  isPlaying,
  cumulativeTrails,
  onSelectEra,
  onTogglePlay,
  onToggleCumulative,
}) => {
  const current = eras[eraIndex];

  return (
    <section className="timeline-dock" aria-label="Industrial Epochs Timeline">
      <div className="timeline-top-row">
        <div className="timeline-controls">
          <button id="play-epochs-btn" className="play-btn" onClick={onTogglePlay}>
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            <span>{isPlaying ? UI_TEXT.pauseDocumentary[lang] : UI_TEXT.playDocumentary[lang]}</span>
          </button>

          <button
            id="toggle-cumulative-btn"
            className={`btn-editorial ${cumulativeTrails ? 'active' : ''}`}
            style={{ height: 30 }}
            onClick={onToggleCumulative}
          >
            <History size={13} />
            <span>{UI_TEXT.cumulativeTrails[lang]}</span>
          </button>
        </div>

        <div className="timeline-headline" title={pickText(lang, current.headline_stat_zh, current.headline_stat_en)}>
          <strong style={{ color: '#e2b144', marginRight: 8 }}>
            {pickText(lang, current.paradigm_zh, current.paradigm_en)}
          </strong>
          <span>— {pickText(lang, current.headline_stat_zh, current.headline_stat_en)}</span>
        </div>
      </div>

      <div className="era-strip" role="tablist">
        {eras.map((era) => {
          const active = era.index === eraIndex;
          return (
            <button
              key={era.id}
              id={`era-tab-${era.index}`}
              role="tab"
              aria-selected={active}
              className={`era-tab ${active ? 'active' : ''}`}
              onClick={() => onSelectEra(era.index)}
            >
              <div className="era-tab-years tabular">
                {era.year_start}–{era.index === 4 ? '2025+' : era.year_end}
              </div>
              <div className="era-tab-name">{pickText(lang, era.title_zh, era.title_en)}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
