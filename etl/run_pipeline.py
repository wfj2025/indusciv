"""Single-command orchestrator for the IndusCiv public data ETL pipeline."""

from __future__ import annotations

import argparse

from fetch_sources import fetch_all
from reconcile_and_audit import reconcile_all


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the IndusCiv real public data ETL pipeline.")
    parser.add_argument("--force-fetch", action="store_true", help="Re-download raw datasets even if cached.")
    parser.add_argument("--skip-fetch", action="store_true", help="Skip download step and use cached raw files.")
    args = parser.parse_args()

    if not args.skip_fetch:
        fetch_all(force=args.force_fetch)
    reconcile_all()


if __name__ == "__main__":
    main()
