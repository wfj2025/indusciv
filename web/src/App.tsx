import React, { useCallback, useEffect, useState } from 'react';
import { loadAtlasBundle, type LoadedBundle } from './data/loader';
import { UI_TEXT } from './i18n/translations';
import { TopBar } from './components/TopBar';
import { LensRail } from './components/LensRail';
import { HexMapCanvas, type CameraTarget } from './components/HexMapCanvas';
import { EraTimeline } from './components/EraTimeline';
import { RightDrawer } from './components/RightDrawer';
import { ExplorerModal } from './components/ExplorerModal';
import { ProvenanceModal } from './components/ProvenanceModal';
import type { IndustrialHub, Lang, LensId } from './types/atlas';

const REGION_PRESETS: { id: keyof typeof UI_TEXT.regions; x: number; y: number; zoom: number }[] = [
  { id: 'global', x: 0.565, y: 0.225, zoom: 965 },
  { id: 'europe', x: 0.545, y: 0.118, zoom: 3400 },
  { id: 'americas', x: 0.295, y: 0.165, zoom: 2650 },
  { id: 'eastAsia', x: 0.825, y: 0.172, zoom: 3250 },
  { id: 'southSeAsia', x: 0.765, y: 0.245, zoom: 3000 },
];

export const App: React.FC = () => {
  const [bundle, setBundle] = useState<LoadedBundle | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [lang, setLang] = useState<Lang>('zh');
  const [eraIndex, setEraIndex] = useState<number>(4); // Start on Era V (2015-2025+) or let user play from Era I
  const [lens, setLens] = useState<LensId>('overview');
  const [cumulativeTrails, setCumulativeTrails] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [selectedHubId, setSelectedHubId] = useState<string | null>(null);
  const [selectedArcId, setSelectedArcId] = useState<string | null>(null);
  const [cameraTarget, setCameraTarget] = useState<CameraTarget | null>(null);

  const [showExplorer, setShowExplorer] = useState<boolean>(false);
  const [showProvenance, setShowProvenance] = useState<boolean>(false);

  useEffect(() => {
    loadAtlasBundle()
      .then((data) => setBundle(data))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  // Documentary auto-advance timer
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setEraIndex((prev) => (prev + 1) % 5);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  // Keyboard shortcuts (1-5 epochs, Esc closes modals/drawer)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (showExplorer) setShowExplorer(false);
        else if (showProvenance) setShowProvenance(false);
        else {
          setSelectedHubId(null);
          setSelectedArcId(null);
        }
      } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
        setIsPlaying(false);
        setEraIndex(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showExplorer, showProvenance]);

  const flyTo = useCallback((x: number, y: number, zoom: number) => {
    setCameraTarget({ x, y, zoom, nonce: Date.now() });
  }, []);

  const handleJumpToHub = useCallback(
    (hub: IndustrialHub) => {
      setSelectedArcId(null);
      setSelectedHubId(hub.id);
      flyTo(hub.x, hub.y, 3300);
    },
    [flyTo]
  );

  const handleSelectArc = useCallback(
    (arcId: string | null) => {
      setSelectedArcId(arcId);
      if (!arcId || !bundle) return;
      const arc = bundle.atlas.arcs.find((a) => a.id === arcId);
      if (arc && !cumulativeTrails && arc.era !== eraIndex) {
        setEraIndex(arc.era);
      }
    },
    [bundle, cumulativeTrails, eraIndex]
  );

  if (error) {
    return (
      <div className="loading-screen">
        <div className="loading-rule" />
        <h2 className="drawer-title">Data Load Error</h2>
        <p className="drawer-subtitle">{error}</p>
      </div>
    );
  }

  if (!bundle) {
    return (
      <div className="loading-screen">
        <div className="loading-rule" />
        <h2 className="drawer-title">{UI_TEXT.loadingTitle[lang]}</h2>
        <p className="drawer-subtitle">{UI_TEXT.loadingSub[lang]}</p>
      </div>
    );
  }

  const { hexGrid, atlas, audit } = bundle;
  const selectedHub = selectedHubId ? atlas.hubs.find((h) => h.id === selectedHubId) ?? null : null;
  const selectedArc = selectedArcId ? atlas.arcs.find((a) => a.id === selectedArcId) ?? null : null;

  return (
    <div className="atlas-shell">
      <TopBar
        atlas={atlas}
        audit={audit}
        lang={lang}
        onChangeLang={setLang}
        onOpenExplorer={() => setShowExplorer(true)}
        onOpenProvenance={() => setShowProvenance(true)}
        onJumpToHub={handleJumpToHub}
      />

      <LensRail
        atlas={atlas}
        eraIndex={eraIndex}
        lens={lens}
        lang={lang}
        cumulativeTrails={cumulativeTrails}
        onSelectLens={setLens}
      />

      <nav className="map-controls-bar" aria-label="Region Quick Jump">
        {REGION_PRESETS.map((reg) => (
          <button
            key={reg.id}
            id={`region-btn-${reg.id}`}
            className="region-pill"
            onClick={() => flyTo(reg.x, reg.y, reg.zoom)}
          >
            {UI_TEXT.regions[reg.id][lang]}
          </button>
        ))}
      </nav>

      <HexMapCanvas
        hexGrid={hexGrid}
        atlas={atlas}
        eraIndex={eraIndex}
        lens={lens}
        lang={lang}
        cumulativeTrails={cumulativeTrails}
        selectedHubId={selectedHubId}
        selectedArcId={selectedArcId}
        cameraTarget={cameraTarget}
        onSelectHub={setSelectedHubId}
        onSelectArc={handleSelectArc}
      />

      <RightDrawer
        atlas={atlas}
        eraIndex={eraIndex}
        lens={lens}
        lang={lang}
        cumulativeTrails={cumulativeTrails}
        selectedHub={selectedHub}
        selectedArc={selectedArc}
        onCloseSelection={() => {
          setSelectedHubId(null);
          setSelectedArcId(null);
        }}
        onSelectEra={(idx) => {
          setIsPlaying(false);
          setEraIndex(idx);
        }}
        onSelectHub={(id) => {
          setSelectedArcId(null);
          setSelectedHubId(id);
        }}
        onSelectArc={(id) => {
          setSelectedHubId(null);
          handleSelectArc(id);
        }}
        onFlyToHub={(hub) => flyTo(hub.x, hub.y, 3300)}
      />

      <EraTimeline
        eras={atlas.eras}
        eraIndex={eraIndex}
        lang={lang}
        isPlaying={isPlaying}
        cumulativeTrails={cumulativeTrails}
        onSelectEra={(idx) => {
          setIsPlaying(false);
          setEraIndex(idx);
        }}
        onTogglePlay={() => {
          if (!isPlaying && eraIndex === 4) {
            setEraIndex(0);
          }
          setIsPlaying((p) => !p);
        }}
        onToggleCumulative={() => setCumulativeTrails((c) => !c)}
      />

      {showExplorer && (
        <ExplorerModal
          atlas={atlas}
          eraIndex={eraIndex}
          lang={lang}
          onClose={() => setShowExplorer(false)}
          onJumpToHub={handleJumpToHub}
        />
      )}

      {showProvenance && (
        <ProvenanceModal audit={audit} lang={lang} onClose={() => setShowProvenance(false)} />
      )}
    </div>
  );
};

export default App;
