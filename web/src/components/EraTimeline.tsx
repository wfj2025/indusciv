import React from 'react';
import { ChevronDown, History, Pause, Play } from 'lucide-react';
import { UI_TEXT, pickText } from '../i18n/translations';
import type { EraDef, Lang } from '../types/atlas';
import type { PoliticalEraDef } from '../types/political';

interface EraTimelineProps {
  eras: (EraDef | PoliticalEraDef)[];
  eraIndex: number;
  currentYear: number;
  minYear?: number;
  availableMonths?: number[];
  activeMonth?: number | null;
  lang: Lang;
  isPlaying: boolean;
  playSpeed: 1 | 2;
  cumulativeTrails: boolean;
  onSelectEra: (index: number) => void;
  onScrubYear: (year: number) => void;
  onSelectMonth?: (month: number | null) => void;
  onTogglePlay: () => void;
  onToggleSpeed: () => void;
  onToggleCumulative: () => void;
  onCollapse: () => void;
}

export const EraTimeline: React.FC<EraTimelineProps> = ({
  eras,
  eraIndex,
  currentYear,
  minYear = 1760,
  availableMonths = [],
  activeMonth = null,
  lang,
  isPlaying,
  playSpeed,
  cumulativeTrails,
  onSelectEra,
  onScrubYear,
  onSelectMonth,
  onTogglePlay,
  onToggleSpeed,
  onToggleCumulative,
  onCollapse,
}) => {
  const current = eras[eraIndex] ?? eras[eras.length - 1];

  return (
    <section className="timeline-dock" aria-label="Historical Epochs Timeline">
      <div className="timeline-top-row">
        <div className="timeline-controls">
          <button id="play-epochs-btn" className="play-btn" onClick={onTogglePlay}>
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            <span>{isPlaying ? UI_TEXT.pauseDocumentary[lang] : UI_TEXT.playDocumentary[lang]}</span>
          </button>

          <button
            id="speed-toggle-btn"
            className="btn-editorial tabular"
            style={{ height: 30, padding: '0 8px' }}
            onClick={onToggleSpeed}
            title="Playback Speed"
          >
            {playSpeed}x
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

          {availableMonths.length > 0 && onSelectMonth && (
            <div className="pol-month-pills" role="group" aria-label="GPRA Monthly Snapshot">
              <button
                className={`pol-pill ${activeMonth == null ? 'active' : ''}`}
                onClick={() => onSelectMonth(null)}
              >
                {pickText(lang, '年度', 'Annual')}
              </button>
              {availableMonths.map((m) => (
                <button
                  key={m}
                  className={`pol-pill tabular ${activeMonth === m ? 'active' : ''}`}
                  onClick={() => onSelectMonth(m)}
                >
                  {pickText(lang, `1–${m}月`, `M${m}`)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <div className="timeline-headline" title={pickText(lang, current.headline_stat_zh, current.headline_stat_en)}>
            <strong style={{ color: '#e2b144', marginRight: 8 }}>
              {pickText(lang, current.paradigm_zh, current.paradigm_en)}
            </strong>
            <span>— {pickText(lang, current.headline_stat_zh, current.headline_stat_en)}</span>
          </div>
          <button
            id="collapse-timeline-btn"
            className="btn-editorial"
            style={{ height: 26, padding: '0 7px', flexShrink: 0 }}
            onClick={onCollapse}
            title={pickText(lang, '隐藏时间标尺', 'Hide Timeline')}
          >
            <ChevronDown size={14} />
          </button>
        </div>
      </div>

      {/* Continuous Year Scrubber */}
      <div className="year-scrubber-row">
        <span className="year-badge tabular">
          {currentYear}
          {activeMonth != null ? `·M${activeMonth}` : ''}
        </span>
        <input
          id="year-scrubber-input"
          className="year-slider"
          type="range"
          min={minYear}
          max={2025}
          step={1}
          value={Math.max(minYear, currentYear)}
          onChange={(e) => onScrubYear(Number(e.target.value))}
          aria-label={`Historical Year Scrubber (${minYear}–2025)`}
        />
        <span className="tabular" style={{ fontSize: 11, color: '#687686', whiteSpace: 'nowrap' }}>
          {minYear} → 2025
        </span>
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
                {era.year_start}–{era.index === eras.length - 1 ? '2025+' : era.year_end}
              </div>
              <div className="era-tab-name">{pickText(lang, era.title_zh, era.title_en)}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
};

