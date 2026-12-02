"""Fetch real bilateral HS-code trade flows from the UN Comtrade Public v1 Preview API (no API key required)."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

import requests

from config import RAW_DIR

HEADERS = {"User-Agent": "IndusCiv-ETL/1.0 (Global Industrial Civilization Atlas)"}
COMTRADE_URL = "https://comtradeapi.un.org/public/v1/preview/C/A/HS"

# 18 core industrial & trading economies (UN M49 numeric code -> ISO3)
M49_TO_ISO3: dict[int, str] = {
    156: "CHN",
    842: "USA",
    276: "DEU",
    392: "JPN",
    410: "KOR",
    490: "TWN",  # Other Asia, nes (official UN Comtrade code for Taiwan trade)
    704: "VNM",
    484: "MEX",
    699: "IND",
    826: "GBR",
    251: "FRA",
    528: "NLD",
    702: "SGP",
    458: "MYS",
    764: "THA",
    50: "BGD",
    616: "POL",
    380: "ITA",
}

ISO3_TO_M49: dict[str, int] = {v: k for k, v in M49_TO_ISO3.items()}

# Harmonized System (HS) commodity mapping to all 12 global industrial chains
HS_TO_CHAIN: dict[str, str] = {
    "61": "textiles",          # Knitted apparel & clothing
    "62": "textiles",          # Woven apparel & clothing
    "72": "steel_ship",        # Iron & steel
    "87": "automotive",        # Vehicles & auto parts
    "8517": "electronics",     # Smartphones & telecom equipment
    "8471": "electronics",     # Computers, laptops & AI servers
    "8542": "semiconductors",  # Electronic integrated circuits (chips)
    "8507": "cleantech_ai",    # Electric accumulators (Li-ion batteries)
    "8541": "cleantech_ai",    # Solar PV cells/modules & semiconductor devices
    "29": "chemicals_petro",   # Organic chemicals
    "39": "chemicals_petro",   # Plastics & polymer resins
    "84": "machinery_robotics", # Industrial machinery, CNC & robotics
    "88": "aerospace_defense", # Aircraft, spacecraft & parts
    "30": "pharma_biotech",    # Pharmaceutical products
    "9018": "pharma_biotech",  # Medical & surgical instruments
    "04": "food_agri",         # Dairy & processed agricultural goods
    "15": "food_agri",         # Animal/vegetable fats & oils
    "21": "food_agri",         # Miscellaneous edible food preparations
    "26": "minerals_metals",   # Metal ores, slag & ash
    "74": "minerals_metals",   # Copper & copper articles
    "76": "minerals_metals",   # Aluminium & aluminium articles
}

HS_CODES_STR = ",".join(HS_TO_CHAIN.keys())
PARTNERS_STR = ",".join(str(code) for code in M49_TO_ISO3.keys())


def query_comtrade_preview(
    reporter_m49: int,
    period: str,
    flow_code: str = "X",
    cmd_codes_str: str = HS_CODES_STR,
) -> list[dict[str, Any]]:
    """Query UN Comtrade Public v1 preview endpoint with clean dedup filters (p2=0, mot=0, cust=C00)."""
    params = {
        "reporterCode": str(reporter_m49),
        "period": period,
        "partnerCode": PARTNERS_STR,
        "partner2Code": "0",
        "motCode": "0",
        "customsCode": "C00",
        "cmdCode": cmd_codes_str,
        "flowCode": flow_code,
    }
    for attempt in range(1, 4):
        try:
            resp = requests.get(COMTRADE_URL, params=params, headers=HEADERS, timeout=25)
            if resp.status_code == 429:
                time.sleep(2.5 * attempt)
                continue
            resp.raise_for_status()
            payload = resp.json()
            return payload.get("data", []) or []
        except Exception:
            time.sleep(1.5 * attempt)
    return []


def fetch_comtrade_bilateral(dest: Path | None = None, force: bool = False) -> dict[str, Any]:
    """Download bilateral export flows (2010 vs 2023/2022) across 18 core industrial economies for all 12 chains."""
    if dest is None:
        dest = RAW_DIR / "un_comtrade_bilateral.json"
    dest.parent.mkdir(parents=True, exist_ok=True)

    existing_records: list[dict[str, Any]] = []
    existing_chains: set[str] = set()
    reporter_years_used: dict[str, dict[str, str]] = {}

    if dest.exists() and dest.stat().st_size > 2000 and not force:
        try:
            prev = json.loads(dest.read_text(encoding="utf-8"))
            existing_records = prev.get("records", []) or []
            existing_chains = {r.get("chain", "") for r in existing_records}
            reporter_years_used = prev.get("reporter_years_used", {}) or {}
        except Exception:
            existing_records = []
            existing_chains = set()

    target_chains = set(HS_TO_CHAIN.values())
    missing_chains = target_chains - existing_chains
    if not force and not missing_chains and len(existing_records) > 2000:
        return {"status": "cached", "path": str(dest), "bytes": dest.stat().st_size, "records": len(existing_records)}

    # Incremental mode: only query HS codes for missing chains if we already have cached records
    if not force and existing_records and missing_chains:
        active_hs = {k: v for k, v in HS_TO_CHAIN.items() if v in missing_chains}
        raw_records: list[dict[str, Any]] = list(existing_records)
        print(f"[Comtrade] Incremental fetch for {len(missing_chains)} new chains: {sorted(missing_chains)} ({len(active_hs)} HS codes)")
    else:
        active_hs = dict(HS_TO_CHAIN)
        raw_records = []
        reporter_years_used = {}

    active_hs_str = ",".join(active_hs.keys())

    # Query direct exports (flowCode=X) for reporting economies in both 2023 (fallback 2022) and 2010 (fallback 2011)
    direct_reporters = [
        156, 842, 276, 392, 410, 704, 484, 699, 826, 251, 528, 702, 458, 764, 616, 380
    ]

    for m49 in direct_reporters:
        iso3 = M49_TO_ISO3[m49]
        reporter_years_used.setdefault(iso3, {})

        # Modern snapshot: try 2023, fall back to 2022
        rows_now = query_comtrade_preview(m49, "2023", "X", active_hs_str)
        used_now = "2023"
        if len(rows_now) < 10:
            rows_22 = query_comtrade_preview(m49, "2022", "X", active_hs_str)
            if len(rows_22) > len(rows_now):
                rows_now = rows_22
                used_now = "2022"
        reporter_years_used[iso3]["modern"] = used_now

        # Baseline snapshot: try 2010, fall back to 2011
        rows_hist = query_comtrade_preview(m49, "2010", "X", active_hs_str)
        used_hist = "2010"
        if len(rows_hist) < 10:
            rows_11 = query_comtrade_preview(m49, "2011", "X", active_hs_str)
            if len(rows_11) > len(rows_hist):
                rows_hist = rows_11
                used_hist = "2011"
        reporter_years_used[iso3]["baseline"] = used_hist

        for bucket, yr_used, rows in (("modern", used_now, rows_now), ("baseline", used_hist, rows_hist)):
            for r in rows:
                p_code = r.get("partnerCode")
                cmd = str(r.get("cmdCode", ""))
                val = r.get("primaryValue")
                if p_code not in M49_TO_ISO3 or cmd not in active_hs or not val or val <= 0:
                    continue
                to_iso = M49_TO_ISO3[p_code]
                if to_iso == iso3:
                    continue
                raw_records.append(
                    {
                        "bucket": bucket,
                        "year": int(yr_used),
                        "from": iso3,
                        "to": to_iso,
                        "hs": cmd,
                        "chain": HS_TO_CHAIN[cmd],
                        "usd": float(val),
                        "mode": "direct_export",
                    }
                )
        print(f"  [Comtrade] {iso3}: {used_now} ({len(rows_now)} rows), {used_hist} ({len(rows_hist)} rows)")
        time.sleep(0.35)

    # Mirror imports from major importers (USA, CHN, DEU, JPN, KOR, GBR, NLD, SGP, MYS) to capture TWN (490) & BGD (50) exports
    mirror_importers = [842, 156, 276, 392, 410, 826, 528, 702, 458]
    mirror_targets = {490, 50}
    print("  [Comtrade] Fetching mirror imports for TWN (490) & BGD (050) exports...")
    for imp_m49 in mirror_importers:
        imp_iso = M49_TO_ISO3[imp_m49]
        for bucket, try_years in (("modern", ("2023", "2022")), ("baseline", ("2010", "2011"))):
            rows = []
            yr_used = try_years[0]
            for yr in try_years:
                params = {
                    "reporterCode": str(imp_m49),
                    "period": yr,
                    "partnerCode": "490,50",
                    "partner2Code": "0",
                    "motCode": "0",
                    "customsCode": "C00",
                    "cmdCode": active_hs_str,
                    "flowCode": "M",
                }
                try:
                    resp = requests.get(COMTRADE_URL, params=params, headers=HEADERS, timeout=25)
                    if resp.status_code == 200:
                        cand = resp.json().get("data", []) or []
                        if cand:
                            rows = cand
                            yr_used = yr
                            break
                except Exception:
                    pass
                time.sleep(0.3)
            for r in rows:
                p_code = r.get("partnerCode")
                cmd = str(r.get("cmdCode", ""))
                val = r.get("primaryValue")
                if p_code not in mirror_targets or cmd not in active_hs or not val or val <= 0:
                    continue
                from_iso = M49_TO_ISO3[p_code]
                raw_records.append(
                    {
                        "bucket": bucket,
                        "year": int(yr_used),
                        "from": from_iso,
                        "to": imp_iso,
                        "hs": cmd,
                        "chain": HS_TO_CHAIN[cmd],
                        "usd": float(val),
                        "mode": "mirror_import",
                    }
                )
        time.sleep(0.25)

    out = {
        "fetched_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "api_endpoint": COMTRADE_URL,
        "economies": M49_TO_ISO3,
        "hs_to_chain": HS_TO_CHAIN,
        "reporter_years_used": reporter_years_used,
        "record_count": len(raw_records),
        "records": raw_records,
    }
    dest.write_text(json.dumps(out), encoding="utf-8")
    print(f"[Comtrade] Saved {len(raw_records):,} real bilateral HS trade records -> {dest.name} ({dest.stat().st_size / 1024:.1f} KB)")
    return {"status": "downloaded", "path": str(dest), "bytes": dest.stat().st_size, "records": len(raw_records)}


if __name__ == "__main__":
    fetch_comtrade_bilateral(force=False)
