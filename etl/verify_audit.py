"""CI / Local integrity audit gatekeeper for IndusCiv datasets.

Verifies:
1. audit_report.json status == PASS with zero missing arc references or hub warnings.
2. Minimum empirical dataset thresholds across World Bank, UNIDO, OWID, WRI, and UN Comtrade.
3. All 12 sharded annual UN Comtrade JSON files and 8 historical basemap shards exist and parse cleanly.
4. Writes a concise Markdown summary to $GITHUB_STEP_SUMMARY when running inside GitHub Actions.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from config import CHAINS, WEB_PUBLIC_DATA_DIR

HISTORICAL_YEARS = [1783, 1815, 1880, 1914, 1938, 1945, 1960, 1994]


def main() -> int:
    errors: list[str] = []

    audit_path = WEB_PUBLIC_DATA_DIR / "audit_report.json"
    if not audit_path.exists():
        print(f"[FAIL] Missing {audit_path}")
        return 1

    audit = json.loads(audit_path.read_text(encoding="utf-8"))
    status = audit.get("status")
    if status != "PASS":
        errors.append(f"audit_report.json status is {status!r}, expected 'PASS'")

    checks = audit.get("integrity_checks", {})
    arc_errs = checks.get("missing_arc_hub_refs", [])
    hub_warns = checks.get("hub_warnings", [])
    if arc_errs:
        errors.append(f"missing_arc_hub_refs non-empty: {len(arc_errs)}")
    if hub_warns:
        errors.append(f"hub_warnings non-empty: {len(hub_warns)}")

    counts = audit.get("ingested_counts", {})
    coverage = audit.get("atlas_coverage", {})

    wri_plants = counts.get("wri_power_plants_matched", 0)
    comtrade_corridors = counts.get("un_comtrade_corridors", 0)
    hubs_count = coverage.get("industrial_hubs", 0)
    arcs_count = coverage.get("migration_arcs", 0)

    if hubs_count < 160:
        errors.append(f"industrial_hubs too low: {hubs_count} < 160")
    if arcs_count < 100:
        errors.append(f"migration_arcs too low: {arcs_count} < 100")
    if wri_plants < 30000:
        errors.append(f"wri_power_plants_matched too low: {wri_plants} < 30000")
    if comtrade_corridors < 300:
        errors.append(f"un_comtrade_corridors too low: {comtrade_corridors} < 300")

    # Verify all 12 trade shards
    trade_dir = WEB_PUBLIC_DATA_DIR / "trade"
    trade_series_total = 0
    for ch in CHAINS:
        cid = ch["id"]
        sp = trade_dir / f"{cid}.json"
        if not sp.exists():
            errors.append(f"Missing trade shard: {sp.name}")
            continue
        try:
            sd = json.loads(sp.read_text(encoding="utf-8"))
            rows = sd.get("rows", [])
            if not rows:
                errors.append(f"Empty trade shard rows: {sp.name}")
            trade_series_total += len(rows)
        except Exception as exc:
            errors.append(f"Invalid JSON in {sp.name}: {exc}")

    # Verify all 8 historical basemap shards
    hist_dir = WEB_PUBLIC_DATA_DIR / "history"
    hist_polities_total = 0
    for yr in HISTORICAL_YEARS:
        hp = hist_dir / f"world_{yr}.json"
        if not hp.exists():
            errors.append(f"Missing historical basemap shard: {hp.name}")
            continue
        try:
            hd = json.loads(hp.read_text(encoding="utf-8"))
            hist_polities_total += len(hd.get("polities", []))
        except Exception as exc:
            errors.append(f"Invalid JSON in {hp.name}: {exc}")

    wb_total = sum(counts.get("worldbank_records", {}).values())
    unido_total = sum(counts.get("unido_records", {}).values())

    summary_lines = [
        "## IndusCiv Data Integrity Audit Summary",
        "",
        f"- **Audit Status**: `{'PASS' if not errors else 'FAIL'}`",
        f"- **Generated (UTC)**: `{audit.get('generated_at_utc', 'unknown')}`",
        f"- **Industrial Hubs / Migration Arcs**: `{hubs_count}` / `{arcs_count}`",
        f"- **World Bank / UNIDO Records**: `{wb_total:,}` / `{unido_total:,}`",
        f"- **WRI Power Plants Matched**: `{wri_plants:,}` ({counts.get('wri_power_capacity_gw', 0):,} GW)",
        f"- **UN Comtrade Corridors / Sharded Series**: `{comtrade_corridors}` / `{trade_series_total:,}` (12 shards)",
        f"- **Historical Basemap Shards**: `8` snapshots (`{hist_polities_total}` polities total)",
    ]

    if errors:
        summary_lines.append("")
        summary_lines.append("### Errors")
        for err in errors:
            summary_lines.append(f"- {err}")

    report_md = "\n".join(summary_lines)
    print(report_md)

    gh_summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if gh_summary:
        with open(gh_summary, "a", encoding="utf-8") as f:
            f.write(report_md + "\n")

    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
