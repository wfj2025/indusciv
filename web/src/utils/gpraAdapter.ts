import type {
  PoliticalAtlasData,
  PoliticalCommunity,
  PoliticalCountry,
  PoliticalEdge,
  PoliticalInstitution,
  PoliticalMetric,
  PoliticalNodeMetric,
  PoliticalRelationFilter,
  PoliticalSnapshot,
  PoliticalStructure,
} from '../types/political';

export const OBSERVER_PALETTE = ['#38a3b8', '#e2b144', '#e04f44', '#3ba57a', '#5b9bd5', '#d97742'];
const BLOC_COLORS = ['#4f8fd6', '#d95f4c', '#3ba57a', '#e2b144', '#38a3b8', '#c27ba0', '#8b9bb4'];

export function politicalYearToEraIndex(year: number): number {
  if (year < 1962) return 0;
  if (year < 1991) return 1;
  if (year < 2008) return 2;
  if (year < 2018) return 3;
  return 4;
}

export function getInstitutionMembersAtYear(inst: PoliticalInstitution, year: number): string[] {
  if (year < inst.founded) return [];
  if (inst.dissolved != null && year > inst.dissolved) return [];
  const years = Object.keys(inst.members_by_year)
    .map(Number)
    .filter((y) => y <= year)
    .sort((a, b) => a - b);
  if (years.length === 0) return [];
  return inst.members_by_year[String(years[years.length - 1])] ?? [];
}

/** Resolve the closest available PoliticalSnapshot for (year, month), preferring imported GPRA snapshots. */
export function resolvePoliticalSnapshot(
  atlas: PoliticalAtlasData,
  year: number,
  month: number | null,
  customSnapshots: Record<string, PoliticalSnapshot> = {}
): PoliticalSnapshot {
  const allSnapshots: Record<string, PoliticalSnapshot> = {
    ...atlas.snapshots,
    ...customSnapshots,
  };
  if (month != null) {
    const mKey = `${year}-${String(month).padStart(2, '0')}`;
    if (allSnapshots[mKey]) return allSnapshots[mKey];
  }
  const exactKey = String(year);
  if (allSnapshots[exactKey]) return allSnapshots[exactKey];

  // Nearest annual snapshot <= year (or earliest available)
  const annuals = Object.values(allSnapshots)
    .filter((s) => s.month == null)
    .sort((a, b) => a.year - b.year);
  let best = annuals[0];
  for (const snap of annuals) {
    if (snap.year <= year) best = snap;
  }
  return best;
}

export function getAvailableMonthsForYear(
  atlas: PoliticalAtlasData,
  year: number,
  customSnapshots: Record<string, PoliticalSnapshot> = {}
): number[] {
  const all = { ...atlas.snapshots, ...customSnapshots };
  return Object.values(all)
    .filter((s) => s.year === year && s.month != null)
    .map((s) => s.month as number)
    .sort((a, b) => a - b);
}

export function getEdgeMetricValue(edge: PoliticalEdge, metric: PoliticalMetric): number {
  switch (metric) {
    case 'relation_valence':
      return edge.relation_valence;
    case 'cooperation_strength':
      return edge.cooperation_strength;
    case 'conflict_pressure':
      return edge.conflict_pressure;
    case 'interaction_intensity':
      return edge.interaction_intensity;
    case 'structural_depth':
      return edge.structural_depth;
    case 'confidence':
      return edge.confidence;
  }
}

export function getPoliticalEdgeColor(
  edge: PoliticalEdge,
  focalCountries: string[],
  colorMode: 'relation' | 'observer'
): string {
  if (colorMode === 'observer' && focalCountries.length > 0) {
    const idx = focalCountries.findIndex((c) => c === edge.a || c === edge.b);
    if (idx >= 0) return OBSERVER_PALETTE[idx % OBSERVER_PALETTE.length];
  }
  if (edge.relation_valence >= 25) return '#3ba57a';
  if (edge.relation_valence > 5) return '#56c4d8';
  if (edge.relation_valence <= -25) return '#e04f44';
  if (edge.relation_valence < -5) return '#d97742';
  return '#e2b144';
}

/** Filter edges by focal observers, relation band, and Top-K backbone projection (matching GPRA). */
export function filterPoliticalEdges(
  snapshot: PoliticalSnapshot,
  options: {
    focalCountries: string[];
    relationFilter: PoliticalRelationFilter;
    metric: PoliticalMetric;
    backboneLimit: 0 | 3 | 5;
  }
): PoliticalEdge[] {
  const { focalCountries, relationFilter, metric, backboneLimit } = options;
  let edges = snapshot.edges;

  if (focalCountries.length > 0) {
    const focalSet = new Set(focalCountries);
    edges = edges.filter((e) => focalSet.has(e.a) || focalSet.has(e.b));
  }
  if (relationFilter !== 'all') {
    edges = edges.filter((e) => e.relation_band === relationFilter);
  }

  // Backbone Top-K per node when in macro view (no focal countries selected)
  if (focalCountries.length === 0 && backboneLimit > 0) {
    const keepIds = new Set<string>();
    const byNode = new Map<string, PoliticalEdge[]>();
    for (const e of edges) {
      if (!byNode.has(e.a)) byNode.set(e.a, []);
      if (!byNode.has(e.b)) byNode.set(e.b, []);
      byNode.get(e.a)!.push(e);
      byNode.get(e.b)!.push(e);
    }
    const score = (e: PoliticalEdge) =>
      metric === 'relation_valence' ? Math.abs(e.relation_valence) : getEdgeMetricValue(e, metric);
    for (const list of byNode.values()) {
      const top = [...list].sort((a, b) => score(b) - score(a)).slice(0, backboneLimit);
      for (const e of top) keepIds.add(e.id);
    }
    edges = edges.filter((e) => keepIds.has(e.id));
  }

  return edges;
}

/** Extract longitudinal valence & intensity series for a bilateral dyad (a, b) across all annual snapshots. */
export function getDyadHistory(
  atlas: PoliticalAtlasData,
  isoA: string,
  isoB: string,
  customSnapshots: Record<string, PoliticalSnapshot> = {}
): { year: number; valence: number; cooperation: number; conflict: number; intensity: number }[] {
  const [left, right] = [isoA, isoB].sort();
  const all = { ...atlas.snapshots, ...customSnapshots };
  const annuals = Object.values(all)
    .filter((s) => s.month == null)
    .sort((a, b) => a.year - b.year);
  const out: { year: number; valence: number; cooperation: number; conflict: number; intensity: number }[] = [];
  for (const snap of annuals) {
    const edge = snap.edges.find((e) => e.a === left && e.b === right);
    if (edge) {
      out.push({
        year: snap.year,
        valence: edge.relation_valence,
        cooperation: edge.cooperation_strength,
        conflict: edge.conflict_pressure,
        intensity: edge.interaction_intensity,
      });
    }
  }
  return out;
}

/** Compute deterministic network structure in browser for live-imported GPRA JSON snapshots. */
function computeStructureInBrowser(
  nodes: string[],
  edges: PoliticalEdge[],
  countryMap: Map<string, PoliticalCountry>
): PoliticalStructure {
  const coopGraph = new Map<string, Map<string, number>>();
  const allGraph = new Map<string, Map<string, number>>();
  for (const n of nodes) {
    coopGraph.set(n, new Map());
    allGraph.set(n, new Map());
  }

  let posEdges = 0;
  let negEdges = 0;
  let highConf = 0;
  for (const e of edges) {
    const wInt = Math.max(0.1, e.interaction_intensity);
    allGraph.get(e.a)?.set(e.b, wInt);
    allGraph.get(e.b)?.set(e.a, wInt);
    if (e.relation_valence > 5) {
      posEdges++;
      const wPos = Math.max(0.5, e.cooperation_strength * (0.5 + 0.5 * (e.relation_valence / 100)));
      coopGraph.get(e.a)?.set(e.b, wPos);
      coopGraph.get(e.b)?.set(e.a, wPos);
    } else if (e.relation_valence < -5) {
      negEdges++;
    }
    if (e.confidence >= 75) highConf++;
  }

  const sortedNodes = [...nodes].sort();
  const labels = new Map<string, number>();
  sortedNodes.forEach((n, idx) => labels.set(n, idx));

  for (let iter = 0; iter < 40; iter++) {
    let changed = false;
    for (const node of sortedNodes) {
      const scores = new Map<number, number>();
      for (const [nb, w] of coopGraph.get(node) ?? []) {
        const lbl = labels.get(nb)!;
        scores.set(lbl, (scores.get(lbl) ?? 0) + w);
      }
      if (scores.size === 0) continue;
      let bestLbl = labels.get(node)!;
      let bestScore = scores.get(bestLbl) ?? 0;
      for (const [lbl, sc] of scores) {
        if (sc > bestScore + 1e-12 || (Math.abs(sc - bestScore) <= 1e-12 && lbl < bestLbl)) {
          bestScore = sc;
          bestLbl = lbl;
        }
      }
      if (bestLbl !== labels.get(node)) {
        labels.set(node, bestLbl);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const groups = new Map<number, string[]>();
  for (const [n, lbl] of labels) {
    if (!groups.has(lbl)) groups.set(lbl, []);
    groups.get(lbl)!.push(n);
  }
  const sortedGroups = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  const remap = new Map<number, number>();
  sortedGroups.forEach(([oldId], idx) => remap.set(oldId, idx));
  const finalLabels = new Map<string, number>();
  for (const [n, lbl] of labels) finalLabels.set(n, remap.get(lbl)!);

  // Modularity Q
  let m2 = 0;
  const degPos = new Map<string, number>();
  for (const [n, nbs] of coopGraph) {
    let s = 0;
    for (const w of nbs.values()) s += w;
    degPos.set(n, s);
    m2 += s;
  }
  let modularity = 0;
  if (m2 > 0) {
    const internal = new Map<number, number>();
    const mass = new Map<number, number>();
    for (const [n, nbs] of coopGraph) {
      const c = finalLabels.get(n)!;
      mass.set(c, (mass.get(c) ?? 0) + (degPos.get(n) ?? 0));
      for (const [nb, w] of nbs) {
        if (finalLabels.get(nb) === c) {
          internal.set(c, (internal.get(c) ?? 0) + w);
        }
      }
    }
    for (const [c, m] of mass) {
      modularity += (internal.get(c) ?? 0) / m2 - (m / m2) ** 2;
    }
  }

  const nodeMetrics: PoliticalNodeMetric[] = sortedNodes.map((n) => {
    const nbsAll = allGraph.get(n)!;
    const nbsPos = coopGraph.get(n)!;
    const myComm = finalLabels.get(n)!;
    let wDeg = 0;
    for (const w of nbsAll.values()) wDeg += w;
    let totalPos = 0;
    let extPos = 0;
    const commSet = new Set<number>();
    const commWeights = new Map<number, number>();
    for (const [nb, w] of nbsPos) {
      totalPos += w;
      const nc = finalLabels.get(nb)!;
      commSet.add(nc);
      commWeights.set(nc, (commWeights.get(nc) ?? 0) + w);
      if (nc !== myComm) extPos += w;
    }
    const crossRatio = totalPos > 0 ? extPos / totalPos : 0;
    const bridgeIdx = Math.min(1, crossRatio * 0.72 + Math.max(0, commSet.size - 1) * 0.14);
    let entropy = 0;
    if (totalPos > 0 && commWeights.size > 1) {
      for (const cw of commWeights.values()) {
        const p = cw / totalPos;
        entropy -= p * Math.log(p);
      }
      entropy /= Math.log(commWeights.size);
    }
    return {
      iso3: n,
      community_id: myComm,
      degree: nbsAll.size,
      weighted_degree: Math.round(wDeg * 10) / 10,
      betweenness: 0,
      bridge_index: Math.round(bridgeIdx * 1000) / 1000,
      multi_directional_index: Math.round(entropy * 1000) / 1000,
    };
  });

  const communities: PoliticalCommunity[] = [];
  sortedGroups.forEach(([, members], idx) => {
    if (members.length < 2) return;
    const mset = new Set(members);
    const anchors = [...members]
      .sort((a, b) => (nodeMetrics.find((m) => m.iso3 === b)?.weighted_degree ?? 0) - (nodeMetrics.find((m) => m.iso3 === a)?.weighted_degree ?? 0))
      .slice(0, 2);
    const anchorZh = anchors.map((a) => countryMap.get(a)?.name_zh.split('/')[0] ?? a).join('·');
    const anchorEn = anchors.map((a) => countryMap.get(a)?.name_en.split('/')[0].trim() ?? a).join('–');
    const possibleIn = (members.length * (members.length - 1)) / 2;
    const inEdges = edges.filter((e) => mset.has(e.a) && mset.has(e.b) && e.relation_valence > 5).length;
    const extEdges = edges.filter((e) => (mset.has(e.a) !== mset.has(e.b)) && e.relation_valence > 5).length;
    communities.push({
      community_id: idx,
      label_zh: `${anchorZh} 协作群`,
      label_en: `${anchorEn} Cluster`,
      color: BLOC_COLORS[idx % BLOC_COLORS.length],
      member_count: members.length,
      members: [...members].sort(),
      internal_density: Math.round((inEdges / Math.max(1, possibleIn)) * 1000) / 1000,
      external_edge_count: extEdges,
    });
  });

  const possible = (nodes.length * (nodes.length - 1)) / 2;
  return {
    algorithm_version: 'GPRA_WEIGHTED_LOCAL_MOVING_1.0 (Browser)',
    density_total: Math.round((edges.length / Math.max(1, possible)) * 10000) / 10000,
    density_positive: Math.round((posEdges / Math.max(1, possible)) * 10000) / 10000,
    density_negative: Math.round((negEdges / Math.max(1, possible)) * 10000) / 10000,
    density_high_confidence: Math.round((highConf / Math.max(1, possible)) * 10000) / 10000,
    community_count: communities.length,
    modularity: Math.round(modularity * 1000) / 1000,
    communities,
    node_metrics: nodeMetrics.sort((a, b) => b.weighted_degree - a.weighted_degree),
  };
}

/** Parse an exported overseas-analysis GPRA `/api/v1/political-relations/global` JSON payload. */
export function parseGpraGlobalJson(
  rawJson: unknown,
  atlas: PoliticalAtlasData
): PoliticalSnapshot {
  const root = rawJson as Record<string, unknown>;
  const payload = ((root?.data as Record<string, unknown>) ?? root) as Record<string, unknown>;
  if (!payload || !Array.isArray(payload.edges)) {
    throw new Error('Invalid GPRA JSON: missing `edges` array (expected /api/v1/political-relations/global format).');
  }

  const iso2ToIso3 = new Map<string, string>();
  const countryMap = new Map<string, PoliticalCountry>();
  for (const c of atlas.countries) {
    iso2ToIso3.set(c.iso2.toUpperCase(), c.iso3);
    iso2ToIso3.set(c.iso3.toUpperCase(), c.iso3);
    countryMap.set(c.iso3, c);
  }

  const year = Number(payload.year ?? 2025);
  const month = payload.as_of_month != null ? Number(payload.as_of_month) : null;
  const key = month != null ? `${year}-${String(month).padStart(2, '0')}` : String(year);

  const edges: PoliticalEdge[] = [];
  const nodeSet = new Set<string>();

  for (const rawEdge of payload.edges as Record<string, unknown>[]) {
    const aRaw = String(rawEdge.country_a_id ?? rawEdge.a ?? '').toUpperCase();
    const bRaw = String(rawEdge.country_b_id ?? rawEdge.b ?? '').toUpperCase();
    const a = iso2ToIso3.get(aRaw);
    const b = iso2ToIso3.get(bRaw);
    if (!a || !b || a === b) continue;
    const [left, right] = [a, b].sort();
    const snap = (rawEdge.result_snapshot as Record<string, unknown>) ?? rawEdge;
    const valence = Number(snap.relation_valence ?? 0);
    const coop = Number(snap.cooperation_strength ?? 0);
    const conflict = Number(snap.conflict_pressure ?? 0);
    const intensity = Number(snap.interaction_intensity ?? 0);
    const depth = Number(snap.structural_depth ?? 0);
    const confidence = Number(snap.confidence ?? 0);
    const band: 'cooperation' | 'mixed' | 'tension' =
      valence > 5 ? 'cooperation' : valence < -5 ? 'tension' : 'mixed';
    const contribs = Array.isArray(snap.contributions) ? (snap.contributions as Record<string, unknown>[]) : [];

    edges.push({
      id: `gpra:${key}:${left}-${right}`,
      a: left,
      b: right,
      relation_valence: Math.round(valence * 10) / 10,
      cooperation_strength: Math.round(coop * 10) / 10,
      conflict_pressure: Math.round(conflict * 10) / 10,
      interaction_intensity: Math.round(intensity * 10) / 10,
      structural_depth: Math.round(depth * 10) / 10,
      confidence: Math.round(confidence * 10) / 10,
      relation_band: band,
      relation_label_zh: String(snap.relation_label ?? (band === 'cooperation' ? '合作倾向' : band === 'tension' ? '紧张倾向' : '混合/中性')),
      relation_label_en: band === 'cooperation' ? 'Cooperation' : band === 'tension' ? 'Tension' : 'Mixed / Neutral',
      event_count: Number(snap.included_event_count ?? contribs.length),
      intra_community: false,
      events: contribs.slice(0, 15).map((c) => {
        const names = (c.event_names as Record<string, string>) ?? {};
        return {
          date: String(year),
          event_code: String(c.event_code ?? ''),
          quad_class: 'GPRA_EVENT',
          impact: Number(c.weighted_impact ?? c.base_impact ?? 0),
          subject_zh: names.zh ?? String(c.event_name ?? c.event_code ?? ''),
          subject_en: names.en ?? String(c.event_name ?? c.event_code ?? ''),
          source_tier: 'gpra_verified',
        };
      }),
    });
    nodeSet.add(left);
    nodeSet.add(right);
  }

  if (edges.length === 0) {
    throw new Error('GPRA JSON contained no mappable bilateral edges for tracked countries.');
  }

  const nodes = [...nodeSet].sort();
  const structure = computeStructureInBrowser(nodes, edges, countryMap);
  const commByIso = new Map(structure.node_metrics.map((m) => [m.iso3, m.community_id]));
  for (const e of edges) {
    e.intra_community = commByIso.get(e.a) === commByIso.get(e.b);
  }
  const possible = (nodes.length * (nodes.length - 1)) / 2;
  const avgConf = Math.round((edges.reduce((s, e) => s + e.confidence, 0) / edges.length) * 10) / 10;

  return {
    key,
    year,
    month,
    era_index: politicalYearToEraIndex(year),
    source_mode: 'gpra_snapshot',
    coverage: {
      country_count: nodes.length,
      possible_pair_count: possible,
      covered_pair_count: edges.length,
      coverage_percent: Math.round((edges.length / Math.max(1, possible)) * 1000) / 10,
      avg_confidence: avgConf,
    },
    structure,
    edges,
  };
}
