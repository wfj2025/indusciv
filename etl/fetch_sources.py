"""Download and cache real public datasets for IndusCiv."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

import requests

from config import PUBLIC_SOURCES, RAW_DIR, UNIDO_INDICATORS, WB_COUNTRIES, WB_INDICATORS
from fetch_comtrade import fetch_comtrade_bilateral

HEADERS = {"User-Agent": "IndusCiv-ETL/1.0 (Global Industrial Civilization Atlas)"}


def download_file(url: str, dest: Path, force: bool = False, timeout: int = 60) -> dict[str, Any]:
    """Download a file with retry and local caching."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 100 and not force:
        return {
            "status": "cached",
            "path": str(dest),
            "bytes": dest.stat().st_size,
        }

    last_err = None
    for attempt in range(1, 4):
        try:
            with requests.get(url, headers=HEADERS, stream=True, timeout=timeout) as resp:
                resp.raise_for_status()
                tmp = dest.with_suffix(dest.suffix + ".tmp")
                size = 0
                with open(tmp, "wb") as f:
                    for chunk in resp.iter_content(chunk_size=131072):
                        if chunk:
                            f.write(chunk)
                            size += len(chunk)
                tmp.replace(dest)
                return {"status": "downloaded", "path": str(dest), "bytes": size}
        except Exception as exc:
            last_err = exc
            time.sleep(1.5 * attempt)

    raise RuntimeError(f"Failed to download {url} after 3 attempts: {last_err}")


def _fetch_wb_indicator_batch(
    dest: Path,
    indicators: dict[str, str],
    date_range: str,
    label: str,
    force: bool = False,
) -> dict[str, Any]:
    """Fetch a batch of World Bank / UNIDO indicators for tracked economies."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 1000 and not force:
        return {"status": "cached", "path": str(dest), "bytes": dest.stat().st_size}

    country_str = ";".join(WB_COUNTRIES)
    results: dict[str, dict[str, dict[str, float]]] = {}
    meta_counts: dict[str, int] = {}

    for key, indicator in indicators.items():
        results[key] = {}
        page = 1
        total_pages = 1
        records = 0

        while page <= total_pages:
            url = (
                f"https://api.worldbank.org/v2/country/{country_str}/indicator/{indicator}"
                f"?format=json&per_page=1000&date={date_range}&page={page}"
            )
            payload = None
            for attempt in range(1, 4):
                try:
                    resp = requests.get(url, headers=HEADERS, timeout=35)
                    resp.raise_for_status()
                    payload = resp.json()
                    break
                except Exception:
                    time.sleep(1.8 * attempt)

            if not payload or not isinstance(payload, list) or len(payload) < 2:
                break

            header, rows = payload[0], payload[1] or []
            total_pages = int(header.get("pages", 1))
            for row in rows:
                val = row.get("value")
                iso3 = row.get("countryiso3code")
                yr = row.get("date")
                if val is not None and iso3 and yr:
                    results[key].setdefault(iso3, {})[str(yr)] = float(val)
                    records += 1
            page += 1

        meta_counts[key] = records
        print(f"  [{label}] {key} ({indicator}): {records:,} non-null country-year points")

    out = {
        "fetched_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "countries_requested": WB_COUNTRIES,
        "indicators": indicators,
        "record_counts": meta_counts,
        "data": results,
    }
    dest.write_text(json.dumps(out), encoding="utf-8")
    return {"status": "downloaded", "path": str(dest), "bytes": dest.stat().st_size, "counts": meta_counts}


def fetch_worldbank_indicators(dest: Path, force: bool = False) -> dict[str, Any]:
    """Fetch real World Bank indicators for tracked economies (1960-2024)."""
    return _fetch_wb_indicator_batch(dest, WB_INDICATORS, "1960:2024", "WorldBank", force=force)


def fetch_unido_indicators(dest: Path, force: bool = False) -> dict[str, Any]:
    """Fetch real UNIDO CIP & INDSTAT indicators via World Bank API (1990-2024)."""
    return _fetch_wb_indicator_batch(dest, UNIDO_INDICATORS, "1990:2024", "UNIDO", force=force)


def fetch_all(force: bool = False) -> dict[str, Any]:
    """Download all public source files into data/raw/."""
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    report: dict[str, Any] = {}

    for key, info in PUBLIC_SOURCES.items():
        dest = RAW_DIR / info["filename"]
        print(f"[Fetch] {info['name']} -> {dest.name}")
        if key == "worldbank_indicators":
            report[key] = fetch_worldbank_indicators(dest, force=force)
        elif key == "unido_industrial_stats":
            report[key] = fetch_unido_indicators(dest, force=force)
        elif key == "un_comtrade_bilateral":
            report[key] = fetch_comtrade_bilateral(dest, force=force)
        else:
            report[key] = download_file(info["url"], dest, force=force)
        print(f"  -> {report[key]['status']} ({report[key]['bytes'] / 1024:.1f} KB)")

    return report


if __name__ == "__main__":
    fetch_all(force=False)
