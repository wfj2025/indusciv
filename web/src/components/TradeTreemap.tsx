import React, { useMemo, useState } from 'react';
import { pickText } from '../i18n/translations';
import type { ChainDef, ChainId, Lang } from '../types/atlas';

export interface TreemapItem {
  chain: ChainId;
  value: number; // USD Billions
  sharePct: number;
  label: string;
  color: string;
}

interface RectTile extends TreemapItem {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Clean binary/squarified treemap layout (inspired by Harvard Atlas of Economic Complexity).
 * Partitions sorted items recursively along the longer axis for balanced, readable aspect ratios.
 */
function layoutTreemap(
  items: TreemapItem[],
  x: number,
  y: number,
  w: number,
  h: number
): RectTile[] {
  if (items.length === 0 || w <= 0 || h <= 0) return [];
  if (items.length === 1) {
    return [{ ...items[0], x, y, w, h }];
  }

  const total = items.reduce((s, it) => s + it.value, 0);
  if (total <= 0) return [];

  // Split into two balanced subsets so aspect ratios stay close to square
  let acc = 0;
  let splitIdx = 1;
  const half = total * 0.5;
  for (let i = 0; i < items.length - 1; i++) {
    acc += items[i].value;
    splitIdx = i + 1;
    if (acc >= half) break;
  }

  const left = items.slice(0, splitIdx);
  const right = items.slice(splitIdx);
  const leftSum = left.reduce((s, it) => s + it.value, 0);
  const frac = leftSum / total;

  if (w >= h) {
    const lw = w * frac;
    return [
      ...layoutTreemap(left, x, y, lw, h),
      ...layoutTreemap(right, x + lw, y, w - lw, h),
    ];
  } else {
    const lh = h * frac;
    return [
      ...layoutTreemap(left, x, y, w, lh),
      ...layoutTreemap(right, x, y + lh, w, h - lh),
    ];
  }
}

interface TradeTreemapProps {
  countryName: string;
  year: number;
  mode: 'export' | 'import';
  totalsByChain: Partial<Record<ChainId, number>>;
  chains: ChainDef[];
  activeChain?: ChainId | null;
  lang: Lang;
  onSelectChain?: (chain: ChainId) => void;
}

export const TradeTreemap: React.FC<TradeTreemapProps> = ({
  countryName,
  year,
  mode,
  totalsByChain,
  chains,
  activeChain,
  lang,
  onSelectChain,
}) => {
  const [hovered, setHovered] = useState<RectTile | null>(null);

  const { tiles, totalUsdB, cr3Pct } = useMemo(() => {
    const chainMap = new Map(chains.map((c) => [c.id, c]));
    const raw: { chain: ChainId; value: number }[] = [];
    let total = 0;
    for (const [k, v] of Object.entries(totalsByChain)) {
      if (v != null && v > 0.01) {
        raw.push({ chain: k as ChainId, value: v });
        total += v;
      }
    }
    raw.sort((a, b) => b.value - a.value);
    const items: TreemapItem[] = raw.map((r) => {
      const def = chainMap.get(r.chain);
      return {
        chain: r.chain,
        value: Number(r.value.toFixed(2)),
        sharePct: total > 0 ? Number(((r.value / total) * 100).toFixed(1)) : 0,
        label: def ? pickText(lang, def.short_zh, def.short_en) : r.chain,
        color: def?.color ?? '#64748b',
      };
    });
    const top3 = items.slice(0, 3).reduce((s, it) => s + it.sharePct, 0);
    return {
      tiles: layoutTreemap(items, 0, 0, 100, 100),
      totalUsdB: Number(total.toFixed(1)),
      cr3Pct: Number(top3.toFixed(1)),
    };
  }, [totalsByChain, chains, lang]);

  if (tiles.length === 0) return null;

  return (
    <div style={{ marginTop: 8 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 5,
          fontSize: 10.5,
        }}
      >
        <span style={{ color: '#cbd5e1', fontWeight: 600 }}>
          {countryName} · {year}{' '}
          {mode === 'import'
            ? pickText(lang, '进口结构树图 (Treemap)', 'Import Basket Treemap')
            : pickText(lang, '出口结构树图 (Treemap)', 'Export Basket Treemap')}
        </span>
        <span className="tabular" style={{ color: '#9ba8b6', fontSize: 10 }}>
          {pickText(lang, '前3大集中度', 'CR3')} {cr3Pct}% · ${totalUsdB}B
        </span>
      </div>

      <div
        style={{
          position: 'relative',
          width: '100%',
          height: 158,
          borderRadius: 5,
          overflow: 'hidden',
          background: '#0b1117',
          border: '1px solid rgba(226, 232, 240, 0.14)',
        }}
      >
        {tiles.map((tile) => {
          const isAct = activeChain === tile.chain;
          const isHov = hovered?.chain === tile.chain;
          const showFull = tile.w >= 20 && tile.h >= 24;
          const showCompact = !showFull && tile.w >= 13 && tile.h >= 16;
          return (
            <button
              key={tile.chain}
              type="button"
              onMouseEnter={() => setHovered(tile)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelectChain?.(tile.chain)}
              title={`${tile.label}: $${tile.value}B (${tile.sharePct}%)`}
              style={{
                position: 'absolute',
                left: `${tile.x}%`,
                top: `${tile.y}%`,
                width: `${tile.w}%`,
                height: `${tile.h}%`,
                boxSizing: 'border-box',
                border: isAct ? '1.8px solid #ffffff' : '1.2px solid #0b1117',
                background: tile.color,
                opacity: isHov || isAct ? 1 : 0.86,
                padding: '3px 4px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                textAlign: 'left',
                overflow: 'hidden',
                cursor: onSelectChain ? 'pointer' : 'default',
                transition: 'opacity 0.14s ease',
              }}
            >
              {showFull && (
                <>
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      color: '#0a0f14',
                      lineHeight: 1.15,
                      textShadow: '0 1px 0 rgba(255,255,255,0.22)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      maxWidth: '100%',
                    }}
                  >
                    {tile.label}
                  </span>
                  <span
                    className="tabular"
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      color: 'rgba(10,15,20,0.85)',
                      lineHeight: 1.1,
                    }}
                  >
                    {tile.sharePct}% · ${tile.value}B
                  </span>
                </>
              )}
              {showCompact && (
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 700,
                    color: '#0a0f14',
                    lineHeight: 1.1,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    maxWidth: '100%',
                  }}
                >
                  {tile.label}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Live readout bar for hovered tile or click hint */}
      <div
        style={{
          marginTop: 4,
          fontSize: 10.5,
          color: hovered ? '#e2e8f0' : '#7b8a99',
          display: 'flex',
          justifyContent: 'space-between',
          minHeight: 15,
        }}
      >
        {hovered ? (
          <>
            <span>
              <span
                style={{
                  display: 'inline-block',
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: hovered.color,
                  marginRight: 5,
                }}
              />
              <strong>{hovered.label}</strong>
            </span>
            <span className="tabular">
              ${hovered.value}B ({hovered.sharePct}%)
            </span>
          </>
        ) : (
          <span>
            {pickText(
              lang,
              '悬停查看各行业占比 · 点击色块直达该行业贸易走廊',
              'Hover for sector share · Click any tile to filter industry'
            )}
          </span>
        )}
      </div>
    </div>
  );
};
