import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LIFECYCLE_LABELS, pickText } from '../i18n/translations';
import type {
  AtlasData,
  ChainDef,
  HexGridData,
  HexTile,
  IndustrialHub,
  Lang,
  LensId,
  MigrationArc,
} from '../types/atlas';

export interface CameraTarget {
  x: number;
  y: number;
  zoom: number;
  nonce: number;
}

interface HexMapCanvasProps {
  hexGrid: HexGridData;
  atlas: AtlasData;
  eraIndex: number;
  lens: LensId;
  lang: Lang;
  cumulativeTrails: boolean;
  selectedHubId: string | null;
  selectedArcId: string | null;
  cameraTarget: CameraTarget | null;
  onSelectHub: (hubId: string | null) => void;
  onSelectArc: (arcId: string | null) => void;
}

interface CameraState {
  cx: number; // world x at center of screen
  cy: number; // world y at center of screen
  zoom: number; // pixels per world-width unit
}

interface HoverInfo {
  screenX: number;
  screenY: number;
  kind: 'hub' | 'arc' | 'hex' | 'chokepoint';
  title: string;
  lines: string[];
}

const BIOME_COLORS = [
  '#19232e', // temperate
  '#22252a', // arid
  '#162129', // boreal
  '#162626', // tropical
  '#1d242d', // highland
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixRgbTuple(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  const cl = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * cl),
    Math.round(a[1] + (b[1] - a[1]) * cl),
    Math.round(a[2] + (b[2] - a[2]) * cl),
  ];
}

function rgbStr(rgb: [number, number, number]): string {
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): string {
  return rgbStr(mixRgbTuple(a, b, t));
}

// Precompute pointy-top unit hexagon vertices
const HEX_UNIT_VERTS: [number, number][] = Array.from({ length: 6 }, (_, i) => {
  const angle = (Math.PI / 180) * (60 * i - 30);
  return [Math.cos(angle), Math.sin(angle)];
});

export const HexMapCanvas: React.FC<HexMapCanvasProps> = ({
  hexGrid,
  atlas,
  eraIndex,
  lens,
  lang,
  cumulativeTrails,
  selectedHubId,
  selectedArcId,
  cameraTarget,
  onSelectHub,
  onSelectArc,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  const camRef = useRef<CameraState>({ cx: 0.51, cy: 0.22, zoom: 1380 });
  const targetCamRef = useRef<CameraState | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; cx: number; cy: number; moved: boolean }>({
    active: false,
    startX: 0,
    startY: 0,
    cx: 0.51,
    cy: 0.22,
    moved: false,
  });
  const hoveredHubRef = useRef<string | null>(null);
  const hoveredArcRef = useRef<string | null>(null);

  const hubMap = useMemo(() => {
    const m = new Map<string, IndustrialHub>();
    for (const h of atlas.hubs) m.set(h.id, h);
    return m;
  }, [atlas.hubs]);

  const chainMap = useMemo(() => {
    const m = new Map<string, ChainDef>();
    for (const c of atlas.chains) m.set(c.id, c);
    return m;
  }, [atlas.chains]);

  const chainIdxMap = useMemo(() => {
    const m = new Map<string, number>();
    atlas.chains.forEach((c, idx) => m.set(c.id, idx));
    return m;
  }, [atlas.chains]);

  // Filter migration arcs visible in current era & lens
  const visibleArcs = useMemo(() => {
    const activeChain = lens.startsWith('chain:') ? lens.slice(6) : null;
    return atlas.arcs.filter((arc) => {
      const eraMatch = cumulativeTrails ? arc.era <= eraIndex : arc.era === eraIndex;
      if (!eraMatch) return false;
      if (activeChain && arc.chain !== activeChain) return false;
      return true;
    });
  }, [atlas.arcs, eraIndex, lens, cumulativeTrails]);

  // Handle programmatic flyTo camera targets
  useEffect(() => {
    if (!cameraTarget) return;
    const w = window.innerWidth;
    targetCamRef.current = {
      cx: cameraTarget.x,
      cy: cameraTarget.y,
      zoom: cameraTarget.zoom * Math.max(0.8, w / 1400),
    };
  }, [cameraTarget]);

  // Initial responsive fit — centered cleanly inside the open stage between LensRail & RightDrawer
  useEffect(() => {
    const fitInitial = () => {
      const w = window.innerWidth;
      camRef.current = {
        cx: 0.565,
        cy: 0.225,
        zoom: Math.max(780, w * 0.69),
      };
    };
    fitInitial();
  }, []);

  // Helper: project world (wx, wy) -> screen (sx, sy)
  const worldToScreen = (wx: number, wy: number, w: number, h: number, cam: CameraState): [number, number] => {
    return [w * 0.5 + (wx - cam.cx) * cam.zoom, h * 0.5 + (wy - cam.cy) * cam.zoom];
  };

  const screenToWorld = (sx: number, sy: number, w: number, h: number, cam: CameraState): [number, number] => {
    return [cam.cx + (sx - w * 0.5) / cam.zoom, cam.cy + (sy - h * 0.5) / cam.zoom];
  };

  // Compute quadratic Bezier control point for a migration arc in world coordinates
  const getArcGeometry = (arc: MigrationArc): { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number } | null => {
    const fromHub = hubMap.get(arc.from);
    const toHub = hubMap.get(arc.to);
    if (!fromHub || !toHub) return null;
    const x0 = fromHub.x;
    const y0 = fromHub.y;
    const x1 = toHub.x;
    const y1 = toHub.y;
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    // Gentle northward arc lift for visual clarity
    const lift = Math.min(0.085, dist * 0.24 + 0.014);
    return { x0, y0, cx: mx, cy: my - lift, x1, y1 };
  };

  // Main render loop (smooth 60fps animation for arc particles & camera easing)
  useEffect(() => {
    let rafId = 0;
    const activeChainId = lens.startsWith('chain:') ? lens.slice(6) : null;
    const activeChainIndex = activeChainId ? (chainIdxMap.get(activeChainId) ?? -1) : -1;
    const activeChainRgb = activeChainId ? hexToRgb(chainMap.get(activeChainId)?.color ?? '#e2b144') : null;

    const rgbSlate: [number, number, number] = [24, 34, 46];
    const rgbBrass: [number, number, number] = [226, 177, 68];
    const rgbCrimson: [number, number, number] = [217, 94, 58];
    const rgbCoal: [number, number, number] = [217, 102, 54];
    const rgbSteel: [number, number, number] = [91, 155, 213];
    const rgbClean: [number, number, number] = [59, 165, 122];
    const rgbRust: [number, number, number] = [201, 93, 54];

    const tileColor = (tile: HexTile): string => {
      if (lens === 'energy') {
        if (tile.pw_mw <= 0) return '#151e28';
        const capNorm = Math.min(1, Math.log10(tile.pw_mw + 10) / 4.2);
        const cleanFrac = tile.pw_clean_pct / 100;
        const hue =
          cleanFrac >= 0.5
            ? mixRgb(rgbSteel, rgbClean, (cleanFrac - 0.5) * 2)
            : mixRgb(rgbCoal, rgbSteel, cleanFrac * 2);
        const [hr, hg, hb] = hue.match(/\d+/g)!.map(Number) as [number, number, number];
        return mixRgb(rgbSlate, [hr, hg, hb], 0.25 + capNorm * 0.72);
      }

      if (lens === 'rust') {
        const rustVal = tile.era_rust[eraIndex] / 100;
        const pVal = tile.era_power[eraIndex] / 100;
        if (rustVal > 0.14) {
          return mixRgb(rgbSlate, rgbRust, 0.25 + rustVal * 0.72);
        }
        return mixRgb(rgbSlate, [46, 72, 92], pVal * 0.5);
      }

      if (lens === 'maritime') {
        if (tile.coastal) {
          const p = tile.era_power[eraIndex] / 100;
          return mixRgb([26, 44, 58], [56, 163, 184], 0.2 + p * 0.65);
        }
        return '#141c25';
      }

      if (activeChainRgb && activeChainIndex >= 0) {
        const p = tile.era_power[eraIndex] / 100;
        if (tile.era_dom_chain[eraIndex] === activeChainIndex) {
          return mixRgb(rgbSlate, activeChainRgb, 0.3 + p * 0.68);
        }
        return mixRgb(hexToRgb(BIOME_COLORS[tile.biome] ?? '#19232e'), [35, 48, 64], p * 0.35);
      }

      // Default Overview lens: biome base blended with era industrial power heat
      const baseRgb = hexToRgb(BIOME_COLORS[tile.biome] ?? '#19232e');
      const p = tile.era_power[eraIndex] / 100;
      if (p < 0.14) return BIOME_COLORS[tile.biome] ?? '#19232e';
      if (p < 0.58) {
        return mixRgb(baseRgb, rgbBrass, ((p - 0.14) / 0.44) * 0.58);
      }
      const midRgb = mixRgbTuple(baseRgb, rgbBrass, 0.58);
      return mixRgb(midRgb, rgbCrimson, ((p - 0.58) / 0.42) * 0.72);
    };

    const draw = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }

      // Smooth camera interpolation if flyTo target is active
      if (targetCamRef.current) {
        const c = camRef.current;
        const t = targetCamRef.current;
        c.cx += (t.cx - c.cx) * 0.12;
        c.cy += (t.cy - c.cy) * 0.12;
        c.zoom += (t.zoom - c.zoom) * 0.12;
        if (Math.abs(t.cx - c.cx) < 0.0004 && Math.abs(t.cy - c.cy) < 0.0004 && Math.abs(t.zoom - c.zoom) < 1.5) {
          targetCamRef.current = null;
        }
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Clear ocean canvas
      ctx.clearRect(0, 0, w, h);
      const cam = camRef.current;

      // Subtle latitude / meridian graticules (refined editorial cartography)
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
      ctx.lineWidth = 1;
      for (const latNorm of [0.09, 0.21, 0.30, 0.39]) {
        const [, sy] = worldToScreen(0.5, latNorm, w, h, cam);
        if (sy > 50 && sy < h - 90) {
          ctx.beginPath();
          ctx.moveTo(0, sy);
          ctx.lineTo(w, sy);
          ctx.stroke();
        }
      }

      // 1. Draw all 5,133 Natural Earth pointy-top hexes
      const hexR = hexGrid.meta.hex_r * cam.zoom * 0.96;
      const strokeHex = cam.zoom > 1050;
      ctx.lineWidth = 0.65;

      for (let i = 0; i < hexGrid.tiles.length; i++) {
        const tile = hexGrid.tiles[i];
        const [sx, sy] = worldToScreen(tile.x, tile.y, w, h, cam);
        if (sx < -hexR * 2 || sx > w + hexR * 2 || sy < -hexR * 2 || sy > h + hexR * 2) continue;

        ctx.beginPath();
        for (let v = 0; v < 6; v++) {
          const vx = sx + HEX_UNIT_VERTS[v][0] * hexR;
          const vy = sy + HEX_UNIT_VERTS[v][1] * hexR;
          if (v === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.fillStyle = tileColor(tile);
        ctx.fill();
        if (strokeHex) {
          ctx.strokeStyle = 'rgba(8, 13, 18, 0.45)';
          ctx.stroke();
        }
      }

      // 2. Draw Maritime Trunk Routes (subtle in overview, prominent in maritime lens)
      const maritimeBoost = lens === 'maritime';
      ctx.save();
      for (const rt of atlas.routes) {
        if (rt.era_open > eraIndex && !maritimeBoost) continue;
        ctx.beginPath();
        rt.xy.forEach(([wx, wy], idx) => {
          const [sx, sy] = worldToScreen(wx, wy, w, h, cam);
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.setLineDash(maritimeBoost ? [6, 5] : [3, 6]);
        ctx.strokeStyle = maritimeBoost ? 'rgba(56, 163, 184, 0.68)' : 'rgba(91, 155, 213, 0.16)';
        ctx.lineWidth = maritimeBoost ? 2.0 : 1.0;
        ctx.stroke();
      }
      ctx.restore();

      // 3. Draw Chokepoint Diamonds (in maritime lens or when open & zoomed)
      for (const cp of atlas.chokepoints) {
        if (cp.era_open > eraIndex && !maritimeBoost) continue;
        const [sx, sy] = worldToScreen(cp.x, cp.y, w, h, cam);
        if (sx < 0 || sx > w || sy < 0 || sy > h) continue;
        const sz = maritimeBoost ? 6 : 3.5;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = maritimeBoost ? '#38a3b8' : 'rgba(56, 163, 184, 0.45)';
        ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
        ctx.restore();

        if (maritimeBoost) {
          ctx.font = '600 10.5px Inter, "Noto Sans SC", sans-serif';
          ctx.fillStyle = '#8ad6e4';
          ctx.fillText(pickText(lang, cp.name_zh, cp.name_en), sx + 9, sy + 3);
        }
      }

      // 4. Draw Animated Industrial Migration Arcs
      const tAnim = (nowMs % 4200) / 4200;
      for (let aIdx = 0; aIdx < visibleArcs.length; aIdx++) {
        const arc = visibleArcs[aIdx];
        const geom = getArcGeometry(arc);
        if (!geom) continue;
        const [sx0, sy0] = worldToScreen(geom.x0, geom.y0, w, h, cam);
        const [scx, scy] = worldToScreen(geom.cx, geom.cy, w, h, cam);
        const [sx1, sy1] = worldToScreen(geom.x1, geom.y1, w, h, cam);

        const chainColor = chainMap.get(arc.chain)?.color ?? '#e2b144';
        const isSelected = arc.id === selectedArcId;
        const isHovered = arc.id === hoveredArcRef.current;
        const isCurrentEra = arc.era === eraIndex;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.quadraticCurveTo(scx, scy, sx1, sy1);

        const alpha = isSelected || isHovered ? 0.96 : isCurrentEra ? 0.72 : 0.28;
        ctx.strokeStyle = chainColor;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = isSelected ? 3.2 : isHovered ? 2.6 : isCurrentEra ? 1.5 + arc.weight * 0.9 : 1.1;
        if (!isCurrentEra && !isSelected) ctx.setLineDash([4, 4]);
        ctx.stroke();

        // Directional arrowhead near destination (t = 0.93)
        const arrowT = 0.92;
        const ax = (1 - arrowT) ** 2 * sx0 + 2 * (1 - arrowT) * arrowT * scx + arrowT ** 2 * sx1;
        const ay = (1 - arrowT) ** 2 * sy0 + 2 * (1 - arrowT) * arrowT * scy + arrowT ** 2 * sy1;
        const tx = 2 * (1 - arrowT) * (scx - sx0) + 2 * arrowT * (sx1 - scx);
        const ty = 2 * (1 - arrowT) * (scy - sy0) + 2 * arrowT * (sy1 - scy);
        const ang = Math.atan2(ty, tx);
        const headLen = isSelected ? 9 : 6.5;

        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax - headLen * Math.cos(ang - 0.42), ay - headLen * Math.sin(ang - 0.42));
        ctx.lineTo(ax - headLen * Math.cos(ang + 0.42), ay - headLen * Math.sin(ang + 0.42));
        ctx.closePath();
        ctx.fillStyle = chainColor;
        ctx.fill();

        // Animated flowing pulse dot along active era arcs
        if (isCurrentEra || isSelected) {
          const pt = (tAnim + aIdx * 0.17) % 1;
          const px = (1 - pt) ** 2 * sx0 + 2 * (1 - pt) * pt * scx + pt ** 2 * sx1;
          const py = (1 - pt) ** 2 * sy0 + 2 * (1 - pt) * pt * scy + pt ** 2 * sy1;
          ctx.globalAlpha = 0.95;
          ctx.beginPath();
          ctx.arc(px, py, isSelected ? 3.4 : 2.3, 0, Math.PI * 2);
          ctx.fillStyle = '#f5f2eb';
          ctx.fill();
        }
        ctx.restore();
      }

      // 5. Draw Industrial Hubs (Civilization-inspired clean geometric beacons)
      // Sort so dormant are behind, high-power & selected on top
      const sortedHubs = [...atlas.hubs].sort((a, b) => {
        if (a.id === selectedHubId) return 1;
        if (b.id === selectedHubId) return -1;
        return a.eras[eraIndex].power - b.eras[eraIndex].power;
      });

      const placedLabels: [number, number, number, number][] = [];

      for (const hub of sortedHubs) {
        const es = hub.eras[eraIndex];
        const [sx, sy] = worldToScreen(hub.x, hub.y, w, h, cam);
        if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;

        const isSelected = hub.id === selectedHubId;
        const isHovered = hub.id === hoveredHubRef.current;
        const chainMatch = !activeChainId || es.chains.includes(activeChainId as never);
        const stateColor = LIFECYCLE_LABELS[es.state].color;

        const baseR = es.state === 'dormant' ? 2.4 : 3.4 + (es.power / 100) * 5.2;
        const radius = isSelected ? baseR + 2.2 : isHovered ? baseR + 1.4 : baseR;

        ctx.save();
        ctx.globalAlpha = chainMatch ? (es.state === 'dormant' ? 0.32 : 0.96) : 0.24;

        // Outer halo for peak/selected hubs
        if (isSelected || (es.state === 'peak' && es.power >= 84 && chainMatch)) {
          ctx.beginPath();
          ctx.arc(sx, sy, radius + 4.5, 0, Math.PI * 2);
          ctx.strokeStyle = isSelected ? '#edeae4' : stateColor;
          ctx.lineWidth = isSelected ? 1.8 : 1.0;
          ctx.globalAlpha = isSelected ? 0.9 : 0.4;
          ctx.stroke();
          ctx.globalAlpha = chainMatch ? 0.96 : 0.24;
        }

        // Hub core
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#0d131a';
        ctx.fill();
        ctx.lineWidth = es.state === 'rust' ? 2.0 : 1.8;
        ctx.strokeStyle = isSelected ? '#ffffff' : stateColor;
        if (es.state === 'rust') ctx.setLineDash([2.5, 2]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Inner dot
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.5, radius * 0.45), 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? '#e3120b' : stateColor;
        ctx.fill();

        // Wonder indicator (crisp brass 4-point diamond above unlocked wonders)
        if (hub.wonder && hub.wonder.era <= eraIndex && chainMatch) {
          const wy = sy - radius - 5.5;
          ctx.fillStyle = '#e2b144';
          ctx.beginPath();
          ctx.moveTo(sx, wy - 3.5);
          ctx.lineTo(sx + 3.2, wy);
          ctx.lineTo(sx, wy + 3.5);
          ctx.lineTo(sx - 3.2, wy);
          ctx.closePath();
          ctx.fill();
        }

        // Smart collision-free city label
        const shouldLabel =
          isSelected ||
          isHovered ||
          (chainMatch &&
            ((cam.zoom < 1700 && es.power >= 76) ||
              (cam.zoom >= 1700 && cam.zoom < 2600 && es.power >= 52) ||
              (cam.zoom >= 2600 && es.power >= 28)));

        if (shouldLabel) {
          const label = pickText(lang, hub.name_zh, hub.name_en).split('（')[0].split(' (')[0];
          ctx.font = isSelected
            ? '600 12px Inter, "Noto Sans SC", sans-serif'
            : '500 11px Inter, "Noto Sans SC", sans-serif';
          const tw = ctx.measureText(label).width;
          const lx = sx + radius + 5;
          const ly = sy + 3.5;
          const box: [number, number, number, number] = [lx - 2, ly - 11, lx + tw + 3, ly + 3];

          const overlaps =
            !isSelected &&
            !isHovered &&
            placedLabels.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]));

          if (!overlaps) {
            placedLabels.push(box);
            ctx.fillStyle = 'rgba(9, 13, 18, 0.78)';
            ctx.fillRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
            ctx.fillStyle = isSelected ? '#ffffff' : '#dce3eb';
            ctx.fillText(label, lx, ly);
          }
        }
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [hexGrid, atlas, eraIndex, lens, lang, visibleArcs, selectedHubId, selectedArcId, hubMap, chainMap, chainIdxMap]);

  // Hit-testing helper for pointer events
  const pickAtPoint = (sx: number, sy: number) => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cam = camRef.current;

    // 1. Check hubs first (nearest within 14px)
    let bestHub: IndustrialHub | null = null;
    let bestHubDist = 15;
    for (const hub of atlas.hubs) {
      const [hx, hy] = worldToScreen(hub.x, hub.y, w, h, cam);
      const d = Math.hypot(hx - sx, hy - sy);
      if (d < bestHubDist) {
        bestHubDist = d;
        bestHub = hub;
      }
    }
    if (bestHub) return { type: 'hub' as const, hub: bestHub };

    // 2. Check visible migration arcs (sample 16 points along Bezier)
    let bestArc: MigrationArc | null = null;
    let bestArcDist = 11;
    for (const arc of visibleArcs) {
      const geom = getArcGeometry(arc);
      if (!geom) continue;
      const [x0, y0] = worldToScreen(geom.x0, geom.y0, w, h, cam);
      const [cx, cy] = worldToScreen(geom.cx, geom.cy, w, h, cam);
      const [x1, y1] = worldToScreen(geom.x1, geom.y1, w, h, cam);
      for (let s = 1; s <= 15; s++) {
        const t = s / 16;
        const px = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
        const py = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1;
        const d = Math.hypot(px - sx, py - sy);
        if (d < bestArcDist) {
          bestArcDist = d;
          bestArc = arc;
        }
      }
    }
    if (bestArc) return { type: 'arc' as const, arc: bestArc };

    // 3. Check chokepoints
    if (lens === 'maritime') {
      for (const cp of atlas.chokepoints) {
        const [cx, cy] = worldToScreen(cp.x, cp.y, w, h, cam);
        if (Math.hypot(cx - sx, cy - sy) < 12) {
          return { type: 'chokepoint' as const, cp };
        }
      }
    }

    // 4. Nearest land hex tile
    const [wx, wy] = screenToWorld(sx, sy, w, h, cam);
    const maxR2 = (hexGrid.meta.hex_r * 1.15) ** 2;
    let bestHex: HexTile | null = null;
    let bestHexD2 = maxR2;
    for (let i = 0; i < hexGrid.tiles.length; i++) {
      const t = hexGrid.tiles[i];
      const dx = t.x - wx;
      if (Math.abs(dx) > hexGrid.meta.hex_r * 1.2) continue;
      const dy = t.y - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestHexD2) {
        bestHexD2 = d2;
        bestHex = t;
      }
    }
    if (bestHex) return { type: 'hex' as const, hex: bestHex };

    return null;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    targetCamRef.current = null;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      cx: camRef.current.cx,
      cy: camRef.current.cy,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.active) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      camRef.current.cx = Math.max(0.05, Math.min(0.95, drag.cx - dx / camRef.current.zoom));
      camRef.current.cy = Math.max(0.02, Math.min(0.49, drag.cy - dy / camRef.current.zoom));
      setHoverInfo(null);
      return;
    }

    const hit = pickAtPoint(e.clientX, e.clientY);
    hoveredHubRef.current = hit?.type === 'hub' ? hit.hub.id : null;
    hoveredArcRef.current = hit?.type === 'arc' ? hit.arc.id : null;

    const canvas = canvasRef.current;
    if (canvas) {
      canvas.style.cursor = hit?.type === 'hub' || hit?.type === 'arc' ? 'pointer' : 'grab';
    }

    if (!hit) {
      setHoverInfo(null);
      return;
    }

    if (hit.type === 'hub') {
      const h = hit.hub;
      const es = h.eras[eraIndex];
      const st = LIFECYCLE_LABELS[es.state];
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        kind: 'hub',
        title: pickText(lang, h.name_zh, h.name_en),
        lines: [
          pickText(lang, h.tagline_zh, h.tagline_en),
          `${pickText(lang, st.zh, st.en)} · ${pickText(lang, '工业指数', 'Power')} ${es.power}/100`,
        ],
      });
    } else if (hit.type === 'arc') {
      const a = hit.arc;
      const ch = chainMap.get(a.chain);
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        kind: 'arc',
        title: pickText(lang, a.title_zh, a.title_en),
        lines: [
          `${ch ? pickText(lang, ch.name_zh, ch.name_en) : a.chain} · ${a.year_span}`,
          pickText(lang, '点击查看迁徙四维驱动拆解', 'Click for 4-factor driver analysis'),
        ],
      });
    } else if (hit.type === 'chokepoint') {
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        kind: 'chokepoint',
        title: pickText(lang, hit.cp.name_zh, hit.cp.name_en),
        lines: [pickText(lang, hit.cp.share_zh, hit.cp.share_en)],
      });
    } else if (hit.type === 'hex') {
      const hx = hit.hex;
      const country = atlas.countries[hx.iso3];
      const cName = country ? pickText(lang, country.name_zh, country.name_en) : hx.iso3;
      const lines = [
        `${pickText(lang, '地块工业密度', 'Hex Industrial Index')}: ${hx.era_power[eraIndex]}/100`,
      ];
      if (hx.pw_mw > 0) {
        lines.push(
          `${pickText(lang, '真实电厂装机', 'WRI Power Grid')}: ${hx.pw_mw >= 1000 ? `${(hx.pw_mw / 1000).toFixed(1)} GW` : `${Math.round(hx.pw_mw)} MW`} (${hx.pw_clean_pct}% ${pickText(lang, '低碳', 'clean')})`
        );
      }
      setHoverInfo({
        screenX: e.clientX,
        screenY: e.clientY,
        kind: 'hex',
        title: `${cName} (${hx.iso3})`,
        lines,
      });
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved) return;

    const hit = pickAtPoint(e.clientX, e.clientY);
    if (hit?.type === 'hub') {
      onSelectArc(null);
      onSelectHub(hit.hub.id);
    } else if (hit?.type === 'arc') {
      onSelectHub(null);
      onSelectArc(hit.arc.id);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    targetCamRef.current = null;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cam = camRef.current;
    const [wxBefore, wyBefore] = screenToWorld(e.clientX, e.clientY, w, h, cam);
    const factor = e.deltaY < 0 ? 1.18 : 0.85;
    const nextZoom = Math.max(820, Math.min(8200, cam.zoom * factor));
    cam.zoom = nextZoom;
    cam.cx = Math.max(0.05, Math.min(0.95, wxBefore - (e.clientX - w * 0.5) / nextZoom));
    cam.cy = Math.max(0.02, Math.min(0.49, wyBefore - (e.clientY - h * 0.5) / nextZoom));
  };

  const zoomBy = (factor: number) => {
    targetCamRef.current = {
      cx: camRef.current.cx,
      cy: camRef.current.cy,
      zoom: Math.max(820, Math.min(8200, camRef.current.zoom * factor)),
    };
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        id="indusciv-hex-canvas"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          dragRef.current.active = false;
          setHoverInfo(null);
        }}
        onWheel={handleWheel}
        style={{ display: 'block', width: '100%', height: '100%' }}
      />

      <div className="zoom-stack" aria-label="Map Zoom Controls">
        <button className="zoom-btn" onClick={() => zoomBy(1.35)} title="Zoom In">
          +
        </button>
        <button className="zoom-btn" onClick={() => zoomBy(0.74)} title="Zoom Out">
          −
        </button>
        <button
          className="zoom-btn"
          onClick={() => {
            targetCamRef.current = { cx: 0.565, cy: 0.225, zoom: Math.max(780, window.innerWidth * 0.69) };
          }}
          title="Reset Global View"
          style={{ fontSize: 11, width: 34 }}
        >
          1:1
        </button>
      </div>

      {hoverInfo && (
        <div
          className="map-tooltip"
          style={{
            left: Math.min(window.innerWidth - 280, hoverInfo.screenX + 14),
            top: Math.min(window.innerHeight - 130, hoverInfo.screenY + 14),
          }}
        >
          <div className="tooltip-title">{hoverInfo.title}</div>
          {hoverInfo.lines.map((line, i) => (
            <div key={i} className="tooltip-sub">
              {line}
            </div>
          ))}
        </div>
      )}
    </>
  );
};
