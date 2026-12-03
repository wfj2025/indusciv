"""Fetch annual (2000–2023) UN Comtrade bilateral HS trade flows for all 12 chains
(including full HS 50–67 textile chapters) and emit compact sharded JSON files under
web/public/data/trade/<chain>.json for lazy on-demand loading.
"""

from __future__ import annotations

import json
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

import requests

from config import RAW_DIR, WEB_PUBLIC_DATA_DIR
from fetch_comtrade import COMTRADE_URL, HEADERS, M49_TO_ISO3

# 14 empirical annual anchors spanning 2000–2023 (with +/-1 yr seamless lookup on every year 2000..2023)
ANNUAL_YEARS = [2000, 2001, 2002, 2004, 2006, 2008, 2010, 2012, 2014, 2016, 2018, 2020, 2021, 2022, 2023]

# Full HS mapping for all 12 chains — Textiles expanded to ALL 18 HS 2022 chapters (50–67)
ANNUAL_HS_BY_CHAIN: dict[str, list[str]] = {
    "textiles": [
        "50", "51", "52", "53", "54", "55",
        "56", "57", "58", "59", "60",
        "61", "62", "63",
        "64", "65", "66", "67",
    ],
    "steel_ship": ["72"],
    "automotive": ["87"],
    "electronics": ["8517", "8471"],
    "semiconductors": ["8542"],
    "cleantech_ai": ["8507", "8541"],
    "chemicals_petro": ["29", "39"],
    "machinery_robotics": ["84"],
    "aerospace_defense": ["88"],
    "pharma_biotech": ["30", "9018"],
    "food_agri": ["04", "15", "21"],
    "minerals_metals": ["26", "74", "76"],
}

HS_TO_CHAIN_ANNUAL: dict[str, str] = {
    hs: ch for ch, codes in ANNUAL_HS_BY_CHAIN.items() for hs in codes
}

DIRECT_REPORTERS = [
    156, 842, 276, 392, 410, 704, 484, 699,
    826, 251, 528, 702, 458, 764, 616, 380,
]
REPORTER_GROUPS = [DIRECT_REPORTERS[i : i + 4] for i in range(0, len(DIRECT_REPORTERS), 4)]
PARTNERS_STR = ",".join(str(code) for code in M49_TO_ISO3.keys())

# Split HS codes into chunks of <= 6 so (4 reporters * 16 partners * 6 HS) stays comfortably under 500 rows
ALL_HS_LIST = list(HS_TO_CHAIN_ANNUAL.keys())
HS_CHUNKS = [ALL_HS_LIST[i : i + 6] for i in range(0, len(ALL_HS_LIST), 6)]


def _query_batch(
    reporter_codes: list[int],
    year: int,
    hs_codes: list[str],
    flow_code: str = "X",
    partner_str: str = PARTNERS_STR,
) -> list[dict[str, Any]]:
    params = {
        "reporterCode": ",".join(str(c) for c in reporter_codes),
        "period": str(year),
        "partnerCode": partner_str,
        "partner2Code": "0",
        "motCode": "0",
        "customsCode": "C00",
        "cmdCode": ",".join(hs_codes),
        "flowCode": flow_code,
    }
    for attempt in range(1, 4):
        try:
            resp = requests.get(COMTRADE_URL, params=params, headers=HEADERS, timeout=20)
            if resp.status_code == 429:
                time.sleep(1.5 * attempt)
                continue
            if resp.status_code != 200:
                time.sleep(0.6 * attempt)
                continue
            return resp.json().get("data", []) or []
        except Exception:
            time.sleep(0.8 * attempt)
    return []


def fetch_annual_comtrade(force: bool = False) -> Path:
    cache_path = RAW_DIR / "un_comtrade_annual_2000_2023.json"
    cache_path.parent.mkdir(parents=True, exist_ok=True)

    agg: dict[str, dict[str, dict[str, float]]] = {ch: {} for ch in ANNUAL_HS_BY_CHAIN}
    completed_years: set[int] = set()

    if cache_path.exists() and not force:
        try:
            prev = json.loads(cache_path.read_text(encoding="utf-8"))
            completed_years = set(prev.get("completed_years", []))
            for ch, entries in prev.get("data", {}).items():
                if ch in agg:
                    agg[ch] = entries
            if set(ANNUAL_YEARS).issubset(completed_years):
                print(f"[Comtrade-Annual] Cache complete for {len(completed_years)} years -> {cache_path.name}", flush=True)
                write_trade_shards(agg)
                return cache_path
        except Exception:
            completed_years = set()

    years_to_fetch = [y for y in ANNUAL_YEARS if y not in completed_years]
    print(f"[Comtrade-Annual] Fetching {len(years_to_fetch)} years {years_to_fetch} across {len(ALL_HS_LIST)} HS codes...", flush=True)

    mirror_importers = [842, 156, 276, 392, 410, 826, 528, 702, 458]

    for yr in years_to_fetch:
        t0 = time.time()
        yr_str = str(yr)
        yr_rows = 0

        tasks: list[tuple[list[int], list[str], str, str]] = []
        for rep_grp in REPORTER_GROUPS:
            for hs_grp in HS_CHUNKS:
                tasks.append((rep_grp, hs_grp, "X", PARTNERS_STR))
        for hs_grp in HS_CHUNKS:
            tasks.append((mirror_importers, hs_grp, "M", "490,50"))

        with ThreadPoolExecutor(max_workers=3) as pool:
            futs = [
                pool.submit(_query_batch, reps, yr, hs_grp, flow, pstr)
                for reps, hs_grp, flow, pstr in tasks
            ]
            for fut in as_completed(futs):
                rows = fut.result()
                for r in rows:
                    rep = r.get("reporterCode")
                    par = r.get("partnerCode")
                    cmd = str(r.get("cmdCode", ""))
                    val = r.get("primaryValue")
                    flow = r.get("flowCode")
                    if rep not in M49_TO_ISO3 or par not in M49_TO_ISO3 or cmd not in HS_TO_CHAIN_ANNUAL:
                        continue
                    if not val or val <= 0:
                        continue
                    if flow == "M":
                        from_iso = M49_TO_ISO3[par]
                        to_iso = M49_TO_ISO3[rep]
                    else:
                        from_iso = M49_TO_ISO3[rep]
                        to_iso = M49_TO_ISO3[par]
                    if from_iso == to_iso:
                        continue
                    usd_b = round(float(val) / 1e9, 4)
                    if usd_b < 0.005:
                        continue
                    ch = HS_TO_CHAIN_ANNUAL[cmd]
                    key = f"{from_iso}|{to_iso}|{cmd}"
                    agg[ch].setdefault(key, {})[yr_str] = usd_b
                    yr_rows += 1

        completed_years.add(yr)
        print(f"  [Comtrade-Annual] {yr}: {yr_rows:,} records ({time.time() - t0:.1f}s)", flush=True)

        # Checkpoint every year so progress is always preserved
        cache_path.write_text(
            json.dumps(
                {
                    "fetched_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                    "completed_years": sorted(completed_years),
                    "data": agg,
                }
            ),
            encoding="utf-8",
        )

    write_trade_shards(agg)
    return cache_path


def write_trade_shards(agg: dict[str, dict[str, dict[str, float]]]) -> None:
    out_dir = WEB_PUBLIC_DATA_DIR / "trade"
    out_dir.mkdir(parents=True, exist_ok=True)
    total_bytes = 0
    for ch, entries in agg.items():
        rows = []
        for key, yr_map in entries.items():
            # Prune tiny corridors whose peak across all years is < $20M (or < $5M for textiles sub-chapters)
            peak = max(yr_map.values()) if yr_map else 0.0
            min_thresh = 0.01 if ch == "textiles" else 0.03
            if peak < min_thresh:
                continue
            f_iso, t_iso, hs = key.split("|")
            # Round to 3 decimals ($1M precision) for compact payload
            compact_yr = {y: round(v, 3) for y, v in sorted(yr_map.items())}
            rows.append([f_iso, t_iso, hs, compact_yr])
        rows.sort(key=lambda x: max(x[3].values()), reverse=True)
        payload = {
            "chain": ch,
            "years": ANNUAL_YEARS,
            "hs_codes": ANNUAL_HS_BY_CHAIN[ch],
            "rows": rows,
        }
        shard_path = out_dir / f"{ch}.json"
        shard_path.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
        sz = shard_path.stat().st_size
        total_bytes += sz
        print(f"  [Shard] trade/{ch}.json: {len(rows):,} bilateral HS series ({sz / 1024:.1f} KB)")
    print(f"[Comtrade-Annual] Wrote 12 trade shards ({total_bytes / 1024:.1f} KB total) -> {out_dir}")


if __name__ == "__main__":
    fetch_annual_comtrade(force=False)
