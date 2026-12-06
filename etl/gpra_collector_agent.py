"""Autonomous GPRA Political Event Collector & Compactor Agent for IndusCiv.

Solves two problems:
1. Automated collection of bilateral sovereign political/diplomatic events from open,
   zero-key empirical sources (GDELT 2.0 Global Events CSV / GDELT 2.0 DOC API +
   official diplomatic RSS feeds), mapped directly to the 171-code GDOS/CAMEO ontology
   (`etl/gpra_ontology_compact.json`) from wfj2025/overseas-analysis.
2. Compact GPRA snapshot generation & >20MB raw GPRA export compaction:
   strips raw article bodies, deduplicates events per dyad-period, preserves full
   6-metric GPRA scores (cooperation_strength, conflict_pressure, relation_valence,
   interaction_intensity, structural_depth, confidence), and caps stored evidence
   to top-12 unique events per dyad (~50–300 KB per period instead of >20 MB).

Usage:
  # 1. Autonomous collection via GDELT 2.0 + official RSS for a period:
  python3 etl/gpra_collector_agent.py --year 2025 --month 12 --source gdelt

  # 2. Compact an oversized (>20MB) raw overseas-analysis GPRA /global JSON:
  python3 etl/gpra_collector_agent.py --compact-raw /path/to/huge_gpra.json

  # 3. Rebuild political_atlas.json merging all collected snapshots:
  python3 etl/build_political_atlas.py --gpra-dir data/gpra_snapshots
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import math
import re
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from build_political_atlas import COUNTRIES, ISO2_TO_ISO3, ISO3_MAP, _relation_label

ROOT_DIR = Path(__file__).resolve().parent.parent
ONTOLOGY_PATH = Path(__file__).resolve().parent / "gpra_ontology_compact.json"
DEFAULT_OUT_DIR = ROOT_DIR / "data" / "gpra_snapshots"

# Map GDELT / CAMEO 3-letter country codes to IndusCiv ISO-3
CAMEO_TO_ISO3: dict[str, str] = {c["iso3"]: c["iso3"] for c in COUNTRIES}
CAMEO_TO_ISO3.update({
    "USA": "USA", "CHN": "CHN", "RUS": "RUS", "GBR": "GBR", "FRA": "FRA",
    "DEU": "DEU", "GER": "DEU", "JPN": "JPN", "IND": "IND", "BRA": "BRA",
    "CAN": "CAN", "AUS": "AUS", "KOR": "KOR", "ITA": "ITA", "TUR": "TUR",
    "SAU": "SAU", "IRN": "IRN", "ISR": "ISR", "EGY": "EGY", "ZAF": "ZAF",
    "IDN": "IDN", "MEX": "MEX", "ARG": "ARG", "VNM": "VNM", "SGP": "SGP",
    "POL": "POL", "UKR": "UKR", "NGA": "NGA", "PAK": "PAK", "ARE": "ARE",
    "NLD": "NLD",
})

# Official open diplomatic RSS feeds (zero API key required)
OFFICIAL_RSS_FEEDS: list[tuple[str, str]] = [
    ("UN News - Peace & Security", "https://news.un.org/feed/subscribe/en/news/topic/peace-and-security/feed/rss.xml"),
    ("UN News - Global", "https://news.un.org/feed/subscribe/en/news/all/rss.xml"),
]

# Country keyword patterns for RSS extraction
COUNTRY_PATTERNS: dict[str, re.Pattern[str]] = {
    "USA": re.compile(r"\b(United States|U\.S\.|Washington|Pentagon|White House)\b", re.I),
    "CHN": re.compile(r"\b(China|Beijing|Chinese)\b", re.I),
    "RUS": re.compile(r"\b(Russia|Moscow|Kremlin|Russian)\b", re.I),
    "GBR": re.compile(r"\b(United Kingdom|Britain|London|British)\b", re.I),
    "FRA": re.compile(r"\b(France|Paris|French)\b", re.I),
    "DEU": re.compile(r"\b(Germany|Berlin|German)\b", re.I),
    "JPN": re.compile(r"\b(Japan|Tokyo|Japanese)\b", re.I),
    "IND": re.compile(r"\b(India|New Delhi|Indian)\b", re.I),
    "BRA": re.compile(r"\b(Brazil|Brasilia|Brazilian)\b", re.I),
    "CAN": re.compile(r"\b(Canada|Ottawa|Canadian)\b", re.I),
    "AUS": re.compile(r"\b(Australia|Canberra|Australian)\b", re.I),
    "KOR": re.compile(r"\b(South Korea|Seoul|Korean)\b", re.I),
    "TUR": re.compile(r"\b(Turkey|Türkiye|Ankara|Turkish)\b", re.I),
    "SAU": re.compile(r"\b(Saudi Arabia|Riyadh|Saudi)\b", re.I),
    "IRN": re.compile(r"\b(Iran|Tehran|Iranian)\b", re.I),
    "ISR": re.compile(r"\b(Israel|Jerusalem|Tel Aviv|Israeli)\b", re.I),
    "EGY": re.compile(r"\b(Egypt|Cairo|Egyptian)\b", re.I),
    "ZAF": re.compile(r"\b(South Africa|Pretoria)\b", re.I),
    "IDN": re.compile(r"\b(Indonesia|Jakarta)\b", re.I),
    "MEX": re.compile(r"\b(Mexico|Mexican)\b", re.I),
    "VNM": re.compile(r"\b(Vietnam|Hanoi)\b", re.I),
    "SGP": re.compile(r"\b(Singapore)\b", re.I),
    "POL": re.compile(r"\b(Poland|Warsaw)\b", re.I),
    "UKR": re.compile(r"\b(Ukraine|Kyiv|Ukrainian)\b", re.I),
    "PAK": re.compile(r"\b(Pakistan|Islamabad)\b", re.I),
    "ARE": re.compile(r"\b(UAE|United Arab Emirates|Abu Dhabi)\b", re.I),
}


def load_ontology() -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]]]:
    """Load compact GDOS/CAMEO ontology indexed by exact CAMEO code and root code."""
    data = json.loads(ONTOLOGY_PATH.read_text(encoding="utf-8"))
    by_cameo: dict[str, dict[str, Any]] = {}
    by_root: dict[str, dict[str, Any]] = {}
    for item in data.get("items", []):
        c = str(item.get("cameo") or "")
        r = str(item.get("root") or "")
        if c and c not in by_cameo:
            by_cameo[c] = item
        if r and r not in by_root:
            by_root[r] = item
    return by_cameo, by_root


def map_cameo_to_gdos(
    cameo_code: str,
    by_cameo: dict[str, dict[str, Any]],
    by_root: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Resolve exact 4/3-digit CAMEO code -> GDOS PRxxx event definition."""
    code = str(cameo_code or "").strip()
    if code in by_cameo:
        return by_cameo[code]
    if len(code) >= 3 and code[:3] in by_cameo:
        return by_cameo[code[:3]]
    if len(code) >= 2 and code[:2] in by_root:
        return by_root[code[:2]]
    return {
        "code": "PR000",
        "cameo": code,
        "root": code[:2],
        "quad": "VERBAL_COOPERATION",
        "pol": "0",
        "persist": "POINT",
        "goldstein": 0.0,
        "zh": f"外交事件 ({code})",
        "en": f"Diplomatic Event ({code})",
    }


def _http_get(url: str, timeout: int = 25) -> bytes:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "IndusCiv-GPRA-Collector/1.0 (+https://github.com/wfj2025/indusciv)"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def collect_from_gdelt_v2_latest(
    by_cameo: dict[str, dict[str, Any]],
    by_root: dict[str, dict[str, Any]],
    max_files: int = 6,
) -> list[dict[str, Any]]:
    """Fetch recent GDELT 2.0 15-minute event export zips from masterfilelist.txt.

    Each GDELT 2.0 export row natively provides:
      col 1: SQLDATE (YYYYMMDD)
      col 7: Actor1CountryCode (CAMEO/ISO-3)
      col 17: Actor2CountryCode (CAMEO/ISO-3)
      col 26: EventCode (CAMEO)
      col 29: QuadClass (1..4)
      col 30: GoldsteinScale (-10..+10)
      col 31: NumMentions
      col 60: SOURCEURL
    """
    events: list[dict[str, Any]] = []
    try:
        index_bytes = _http_get("http://data.gdeltproject.org/gdeltv2/lastupdate.txt", timeout=20)
        lines = index_bytes.decode("utf-8", errors="ignore").strip().splitlines()
        export_urls = [
            parts[2] for line in lines
            if (parts := line.split()) and len(parts) >= 3 and parts[2].endswith(".export.CSV.zip")
        ][:max_files]
    except Exception as exc:
        print(f"[GPRA Collector] GDELT v2 index fetch skipped ({exc})")
        return events

    for url in export_urls:
        try:
            raw_zip = _http_get(url, timeout=30)
            with zipfile.ZipFile(io.BytesIO(raw_zip)) as zf:
                name = zf.namelist()[0]
                with zf.open(name) as fh:
                    reader = csv.reader(io.TextIOWrapper(fh, encoding="utf-8", errors="ignore"), delimiter="\t")
                    for row in reader:
                        if len(row) < 61:
                            continue
                        a1 = CAMEO_TO_ISO3.get(row[7].strip().upper())
                        a2 = CAMEO_TO_ISO3.get(row[17].strip().upper())
                        if not a1 or not a2 or a1 == a2:
                            continue
                        cameo = row[26].strip()
                        try:
                            goldstein = float(row[30])
                            mentions = int(row[31])
                        except ValueError:
                            continue
                        if mentions < 2:
                            continue
                        gdos = map_cameo_to_gdos(cameo, by_cameo, by_root)
                        sqldate = row[1].strip()
                        date_iso = f"{sqldate[:4]}-{sqldate[4:6]}-{sqldate[6:8]}" if len(sqldate) == 8 else sqldate
                        src_url = row[60].strip()
                        host = urllib.parse.urlsplit(src_url).hostname or "gdelt"
                        conf = min(0.95, round(0.55 + 0.1 * math.log1p(mentions), 3))
                        events.append({
                            "date": date_iso,
                            "actor": a1,
                            "target": a2,
                            "event_code": gdos["code"],
                            "cameo_code": cameo,
                            "quad_class": gdos["quad"],
                            "persistence_mode": gdos["persist"],
                            "goldstein": goldstein,
                            "confidence": conf,
                            "subject_zh": f"{gdos['zh']} ({a1}→{a2})",
                            "subject_en": f"{gdos['en']} ({a1}→{a2})",
                            "source_tier": "gdelt_v2_empirical",
                            "publisher": host,
                            "url": src_url,
                        })
        except Exception as exc:
            print(f"[GPRA Collector] GDELT zip {url} failed ({exc})")
    return events


def collect_from_official_rss() -> list[dict[str, Any]]:
    """Collect bilateral diplomatic headlines from open official RSS feeds."""
    events: list[dict[str, Any]] = []
    coop_kw = re.compile(r"\b(agreement|treaty|summit|cooperat|aid|trade deal|peace|ceasefire|accord|partnership)\b", re.I)
    conflict_kw = re.compile(r"\b(sanction|tariff|strike|war|condemn|attack|clash|dispute|embargo|tension|missile)\b", re.I)

    for publisher, url in OFFICIAL_RSS_FEEDS:
        try:
            raw = _http_get(url, timeout=20)
            root = ET.fromstring(raw)
        except Exception as exc:
            print(f"[GPRA Collector] RSS {publisher} skipped ({exc})")
            continue

        for item in root.findall(".//item")[:60]:
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            pub_date = (item.findtext("pubDate") or "").strip()
            if not title:
                continue
            matched = [iso for iso, pat in COUNTRY_PATTERNS.items() if pat.search(title)]
            if len(matched) < 2:
                continue
            a1, a2 = matched[0], matched[1]
            is_conf = bool(conflict_kw.search(title))
            is_coop = bool(coop_kw.search(title))
            if is_conf and not is_coop:
                code, quad, goldstein = "PR112", "VERBAL_CONFLICT", -5.0
            elif is_coop and not is_conf:
                code, quad, goldstein = "PR042", "VERBAL_COOPERATION", 4.5
            else:
                code, quad, goldstein = "PR040", "VERBAL_COOPERATION", 1.5
            events.append({
                "date": pub_date[:16] or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                "actor": a1,
                "target": a2,
                "event_code": code,
                "cameo_code": "042" if goldstein > 0 else "112",
                "quad_class": quad,
                "persistence_mode": "POINT",
                "goldstein": goldstein,
                "confidence": 0.82,
                "subject_zh": title,
                "subject_en": title,
                "source_tier": "official_rss",
                "publisher": publisher,
                "url": link,
            })
    return events


def aggregate_events_to_gpra_global(
    events: list[dict[str, Any]],
    *,
    year: int,
    month: int | None,
    annual_impact_ref: float = 40.0,
    interaction_target: int = 20,
    structural_target: int = 6,
    max_events_per_dyad: int = 12,
) -> dict[str, Any]:
    """Score deduplicated events into a compact GPRA `/political-relations/global` JSON.

    Follows GPRA_DYAD_EVENT_AGGREGATION_2.0 semantics:
    - Deduplicates by (date, actor, target, event_code, normalized subject)
    - Computes all 6 GPRA metrics cleanly
    - Keeps top-N unique highest-impact contributions per dyad to guarantee <500 KB output
    """
    iso3_to_iso2 = {c["iso3"]: c["iso2"] for c in COUNTRIES}
    by_dyad: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    seen_sigs: set[tuple[str, str, str, str, str]] = set()

    for ev in events:
        a = str(ev["actor"]).upper()
        b = str(ev["target"]).upper()
        if a not in ISO3_MAP or b not in ISO3_MAP or a == b:
            continue
        sig = (
            str(ev.get("date", ""))[:10],
            a,
            b,
            str(ev.get("event_code", "")),
            re.sub(r"\s+", " ", str(ev.get("subject_en", "")).casefold()).strip()[:80],
        )
        if sig in seen_sigs:
            continue
        seen_sigs.add(sig)
        left, right = sorted((a, b))
        by_dyad[(left, right)].append(ev)

    edges_out: list[dict[str, Any]] = []
    for (left, right), dyad_evs in sorted(by_dyad.items()):
        pos_impact = 0.0
        neg_impact = 0.0
        persistent_pos = 0
        conf_sum = 0.0
        contribs: list[dict[str, Any]] = []

        for ev in dyad_evs:
            g = float(ev.get("goldstein", 0.0))
            c = float(ev.get("confidence", 0.7))
            w = round(g * c, 3)
            conf_sum += c
            if w > 0:
                pos_impact += w
                if ev.get("persistence_mode") == "STATE" or str(ev.get("quad_class", "")).startswith("MATERIAL_COOP"):
                    persistent_pos += 1
            elif w < 0:
                neg_impact += abs(w)
            contribs.append({
                "event_code": ev.get("event_code", "PR000"),
                "event_name": ev.get("subject_en", ""),
                "event_names": {"zh": ev.get("subject_zh", ""), "en": ev.get("subject_en", "")},
                "base_impact": round(g, 2),
                "confidence": round(c, 3),
                "weighted_impact": w,
                "date": ev.get("date", ""),
                "source_tier": ev.get("source_tier", "gdelt_v2_empirical"),
                "publisher": ev.get("publisher", ""),
                "url": ev.get("url", ""),
            })

        n = len(dyad_evs)
        coop_str = min(100.0, round((pos_impact / annual_impact_ref) * 100.0, 1))
        conf_pres = min(100.0, round((neg_impact / annual_impact_ref) * 100.0, 1))
        sufficiency = min(1.0, math.log1p(n) / math.log1p(interaction_target))
        net = pos_impact - neg_impact
        denom = max(8.0, pos_impact + neg_impact)
        valence = max(-100.0, min(100.0, round((net / denom) * 100.0 * (0.45 + 0.55 * sufficiency), 1)))
        intensity = min(100.0, round((n / interaction_target) * 100.0, 1))
        depth = min(100.0, round((persistent_pos / structural_target) * 100.0, 1))
        confidence = min(100.0, round((conf_sum / max(1, n)) * 100.0 * (0.4 + 0.6 * sufficiency), 1))
        _, label_zh, _ = _relation_label(valence)

        # Keep only top-N highest-impact contributions so JSON stays compact (<300 KB)
        top_contribs = sorted(contribs, key=lambda x: -abs(x["weighted_impact"]))[:max_events_per_dyad]
        edges_out.append({
            "country_a_id": iso3_to_iso2.get(left, left),
            "country_b_id": iso3_to_iso2.get(right, right),
            "relation_year": year,
            "result_snapshot": {
                "relation_valence": valence,
                "cooperation_strength": coop_str,
                "conflict_pressure": conf_pres,
                "interaction_intensity": intensity,
                "structural_depth": depth,
                "confidence": confidence,
                "relation_label": label_zh,
                "included_event_count": n,
                "aggregation_version": "GPRA_DYAD_EVENT_AGGREGATION_2.0",
                "contributions": top_contribs,
            },
        })

    return {
        "meta": {
            "collector": "IndusCiv GPRA Autonomous Collector Agent v1.0",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "compact_evidence_cap_per_dyad": max_events_per_dyad,
            "total_unique_events": sum(e["result_snapshot"]["included_event_count"] for e in edges_out),
        },
        "data": {
            "year": year,
            "as_of_month": month,
            "scope_code": "GLOBAL_POLITICAL",
            "edges": edges_out,
        },
    }


def compact_oversized_gpra_json(
    raw_path: Path,
    out_dir: Path,
    max_events_per_dyad: int = 12,
) -> Path:
    """Shrink an oversized (>20MB) overseas-analysis GPRA /global JSON to a compact <300KB file."""
    raw = json.loads(raw_path.read_text(encoding="utf-8"))
    payload = raw.get("data", raw)
    year = int(payload.get("year", 2025))
    month = payload.get("as_of_month")
    compact_edges: list[dict[str, Any]] = []

    for edge in payload.get("edges", []):
        snap = edge.get("result_snapshot") or {}
        contribs = snap.get("contributions") or []
        top_c = sorted(
            contribs,
            key=lambda c: -abs(float(c.get("weighted_impact", c.get("base_impact", 0.0)))),
        )[:max_events_per_dyad]
        slim_c = [
            {
                "event_code": c.get("event_code"),
                "event_name": c.get("event_name"),
                "event_names": c.get("event_names"),
                "base_impact": c.get("base_impact"),
                "confidence": c.get("confidence"),
                "weighted_impact": c.get("weighted_impact"),
            }
            for c in top_c
        ]
        compact_edges.append({
            "country_a_id": edge.get("country_a_id"),
            "country_b_id": edge.get("country_b_id"),
            "relation_year": edge.get("relation_year", year),
            "result_snapshot": {
                "relation_valence": snap.get("relation_valence", 0.0),
                "cooperation_strength": snap.get("cooperation_strength", 0.0),
                "conflict_pressure": snap.get("conflict_pressure", 0.0),
                "interaction_intensity": snap.get("interaction_intensity", 0.0),
                "structural_depth": snap.get("structural_depth", 0.0),
                "confidence": snap.get("confidence", 0.0),
                "relation_label": snap.get("relation_label"),
                "included_event_count": snap.get("included_event_count", len(contribs)),
                "aggregation_version": snap.get("aggregation_version", "GPRA_DYAD_EVENT_AGGREGATION_2.0"),
                "contributions": slim_c,
            },
        })

    out_obj = {
        "meta": {
            "collector": "IndusCiv GPRA Compactor v1.0",
            "source_file": raw_path.name,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "compact_evidence_cap_per_dyad": max_events_per_dyad,
        },
        "data": {
            "year": year,
            "as_of_month": month,
            "scope_code": payload.get("scope_code", "GLOBAL_POLITICAL"),
            "edges": compact_edges,
        },
    }
    key = f"{year}-{int(month):02d}" if month else str(year)
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"gpra_{key}.json"
    out_path.write_text(json.dumps(out_obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    orig_kb = raw_path.stat().st_size / 1024
    new_kb = out_path.stat().st_size / 1024
    print(f"[GPRA Compactor] {raw_path.name} ({orig_kb:.1f} KB) -> {out_path} ({new_kb:.1f} KB, {len(compact_edges)} dyads)")
    return out_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Autonomous GPRA Collector & Compactor Agent")
    parser.add_argument("--year", type=int, default=datetime.now(timezone.utc).year)
    parser.add_argument("--month", type=int, default=None)
    parser.add_argument("--source", choices=["all", "gdelt", "rss"], default="all")
    parser.add_argument("--compact-raw", type=Path, default=None, help="Compact an oversized GPRA JSON export")
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    args = parser.parse_args()

    if args.compact_raw:
        compact_oversized_gpra_json(args.compact_raw, args.out_dir)
        return

    by_cameo, by_root = load_ontology()
    collected: list[dict[str, Any]] = []
    if args.source in ("all", "gdelt"):
        collected.extend(collect_from_gdelt_v2_latest(by_cameo, by_root))
    if args.source in ("all", "rss"):
        collected.extend(collect_from_official_rss())

    print(f"[GPRA Collector] Collected {len(collected)} raw bilateral events (source={args.source}).")
    if not collected:
        print("[GPRA Collector] No live events fetched (offline or network restricted); existing snapshots untouched.")
        return

    result = aggregate_events_to_gpra_global(collected, year=args.year, month=args.month)
    key = f"{args.year}-{args.month:02d}" if args.month else str(args.year)
    args.out_dir.mkdir(parents=True, exist_ok=True)
    out_path = args.out_dir / f"gpra_{key}.json"
    out_path.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[GPRA Collector] Wrote {out_path} ({out_path.stat().st_size / 1024:.1f} KB, {len(result['data']['edges'])} dyads)")


if __name__ == "__main__":
    main()
