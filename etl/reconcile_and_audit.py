"""Reconcile multi-source public datasets onto the global hex grid & industrial hubs, and run data audit."""

from __future__ import annotations

import csv
import json
import math
import time
from pathlib import Path
from typing import Any

from build_hexgrid import build_hex_grid, latlon_to_world
from config import CHAINS, DATA_DIR, ERAS, PUBLIC_SOURCES, RAW_DIR, WEB_PUBLIC_DATA_DIR
from curated_industrial_atlas import INDUSTRIAL_HUBS, MARITIME_CHOKEPOINTS, MARITIME_ROUTES, MIGRATION_ARCS

# Bilingual country names for top tracked economies in Explorer & City View
COUNTRY_NAMES: dict[str, tuple[str, str]] = {
    "GBR": ("United Kingdom", "英国"),
    "USA": ("United States", "美国"),
    "DEU": ("Germany", "德国"),
    "FRA": ("France", "法国"),
    "BEL": ("Belgium", "比利时"),
    "NLD": ("Netherlands", "荷兰"),
    "ITA": ("Italy", "意大利"),
    "ESP": ("Spain", "西班牙"),
    "POL": ("Poland", "波兰"),
    "CZE": ("Czechia", "捷克"),
    "SWE": ("Sweden", "瑞典"),
    "CHE": ("Switzerland", "瑞士"),
    "AUT": ("Austria", "奥地利"),
    "FIN": ("Finland", "芬兰"),
    "NOR": ("Norway", "挪威"),
    "IRL": ("Ireland", "爱尔兰"),
    "RUS": ("Russia", "俄罗斯"),
    "UKR": ("Ukraine", "乌克兰"),
    "TUR": ("Turkey", "土耳其"),
    "JPN": ("Japan", "日本"),
    "KOR": ("South Korea", "韩国"),
    "CHN": ("China", "中国"),
    "TWN": ("Taiwan (China)", "中国台湾"),
    "HKG": ("Hong Kong (China)", "中国香港"),
    "SGP": ("Singapore", "新加坡"),
    "MYS": ("Malaysia", "马来西亚"),
    "THA": ("Thailand", "泰国"),
    "VNM": ("Vietnam", "越南"),
    "IDN": ("Indonesia", "印度尼西亚"),
    "PHL": ("Philippines", "菲律宾"),
    "IND": ("India", "印度"),
    "BGD": ("Bangladesh", "孟加拉国"),
    "PAK": ("Pakistan", "巴基斯坦"),
    "AUS": ("Australia", "澳大利亚"),
    "CAN": ("Canada", "加拿大"),
    "MEX": ("Mexico", "墨西哥"),
    "BRA": ("Brazil", "巴西"),
    "ARG": ("Argentina", "阿根廷"),
    "CHL": ("Chile", "智利"),
    "ZAF": ("South Africa", "南非"),
    "EGY": ("Egypt", "埃及"),
    "MAR": ("Morocco", "摩洛哥"),
    "NGA": ("Nigeria", "尼日利亚"),
    "SAU": ("Saudi Arabia", "沙特阿拉伯"),
    "ARE": ("UAE", "阿联酋"),
    "ISR": ("Israel", "以色列"),
    "ETH": ("Ethiopia", "埃塞俄比亚"),
    "HUN": ("Hungary", "匈牙利"),
    "ROU": ("Romania", "罗马尼亚"),
    "KAZ": ("Kazakhstan", "哈萨克斯坦"),
}

TIMELINE_YEARS = [1820, 1870, 1913, 1950, 1970, 1980, 1990, 2000, 2004, 2007, 2010, 2013, 2016, 2019, 2022]


def nearest_value(series: dict[int, float], target_year: int, max_gap: int = 12) -> tuple[float | None, int | None]:
    """Find the closest non-null value within +/- max_gap years."""
    if not series:
        return None, None
    best_y = None
    best_dist = max_gap + 1
    for y in series:
        dist = abs(y - target_year)
        if dist < best_dist:
            best_dist = dist
            best_y = y
    if best_y is None:
        return None, None
    return series[best_y], best_y


def load_owid_single_metric(path: Path, value_col: str) -> tuple[dict[str, dict[int, float]], int]:
    """Parse an OWID CSV with columns (entity, code, year, <value_col>)."""
    out: dict[str, dict[int, float]] = {}
    count = 0
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        reader = csv.DictReader(f)
        for row in reader:
            iso3 = (row.get("code") or "").strip()
            if len(iso3) != 3:
                continue
            try:
                yr = int(float(row["year"]))
                val = float(row[value_col])
            except (ValueError, KeyError, TypeError):
                continue
            if yr < 1750:
                continue
            out.setdefault(iso3, {})[yr] = val
            count += 1
    return out, count


def load_owid_energy(path: Path) -> tuple[dict[str, dict[int, dict[str, float]]], int]:
    """Parse OWID Energy CSV for key industrial energy metrics."""
    cols = [
        "primary_energy_consumption",
        "coal_consumption",
        "oil_consumption",
        "gas_consumption",
        "nuclear_consumption",
        "renewables_consumption",
        "electricity_generation",
        "low_carbon_share_elec",
        "solar_electricity",
        "wind_electricity",
    ]
    out: dict[str, dict[int, dict[str, float]]] = {}
    count = 0
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        reader = csv.DictReader(f)
        for row in reader:
            iso3 = (row.get("iso_code") or "").strip()
            if len(iso3) != 3:
                continue
            try:
                yr = int(float(row["year"]))
            except (ValueError, KeyError, TypeError):
                continue
            if yr < 1900:
                continue
            rec: dict[str, float] = {}
            for col in cols:
                raw = row.get(col)
                if raw not in (None, ""):
                    try:
                        rec[col] = float(raw)
                    except ValueError:
                        pass
            if rec:
                out.setdefault(iso3, {})[yr] = rec
                count += 1
    return out, count


def load_worldbank(path: Path) -> tuple[dict[str, dict[str, dict[int, float]]], dict[str, int]]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    parsed: dict[str, dict[str, dict[int, float]]] = {}
    for metric, countries in raw.get("data", {}).items():
        parsed[metric] = {}
        for iso3, yr_map in countries.items():
            parsed[metric][iso3] = {int(y): float(v) for y, v in yr_map.items()}
    return parsed, raw.get("record_counts", {})


def build_country_profiles(
    maddison: dict[str, dict[int, float]],
    population: dict[str, dict[int, float]],
    energy: dict[str, dict[int, dict[str, float]]],
    wb: dict[str, dict[str, dict[int, float]]],
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Combine Maddison, OWID Population, OWID Energy & World Bank into unified country records."""
    all_isos = sorted(set(COUNTRY_NAMES.keys()))
    profiles: dict[str, Any] = {}

    for iso3 in all_isos:
        en_name, zh_name = COUNTRY_NAMES[iso3]
        era_snaps = []
        for era in ERAS:
            ay = era["anchor_year"]
            gdp_pc, _ = nearest_value(maddison.get(iso3, {}), ay, max_gap=25 if ay < 1900 else 6)
            pop, _ = nearest_value(population.get(iso3, {}), ay, max_gap=20 if ay < 1900 else 5)
            real_gdp_b = round((gdp_pc * pop) / 1e9, 2) if (gdp_pc and pop) else None

            wb_manf, _ = nearest_value(wb.get("manf_usd", {}).get(iso3, {}), ay, max_gap=5) if ay >= 1960 else (None, None)
            wb_manf_pct, _ = nearest_value(wb.get("manf_pct", {}).get(iso3, {}), ay, max_gap=5) if ay >= 1960 else (None, None)
            wb_gdp, _ = nearest_value(wb.get("gdp_usd", {}).get(iso3, {}), ay, max_gap=5) if ay >= 1960 else (None, None)
            wb_rd, _ = nearest_value(wb.get("rd_pct", {}).get(iso3, {}), ay, max_gap=6) if ay >= 1995 else (None, None)
            wb_port, _ = nearest_value(wb.get("port_teu", {}).get(iso3, {}), ay, max_gap=5) if ay >= 2000 else (None, None)

            # Nearest energy snapshot
            e_map = energy.get(iso3, {})
            e_rec = None
            if e_map and ay >= 1900:
                best_ey = min(e_map.keys(), key=lambda y: abs(y - ay))
                if abs(best_ey - ay) <= (15 if ay < 1950 else 5):
                    e_rec = e_map[best_ey]

            era_snaps.append(
                {
                    "era": era["index"],
                    "year": ay,
                    "gdp_pc": round(gdp_pc, 0) if gdp_pc is not None else None,
                    "pop_m": round(pop / 1e6, 2) if pop is not None else None,
                    "hist_gdp_b": real_gdp_b,
                    "manf_usd_b": round(wb_manf / 1e9, 2) if wb_manf is not None else None,
                    "manf_pct": round(wb_manf_pct, 1) if wb_manf_pct is not None else None,
                    "wb_gdp_b": round(wb_gdp / 1e9, 1) if wb_gdp is not None else None,
                    "rd_pct": round(wb_rd, 2) if wb_rd is not None else None,
                    "port_m_teu": round(wb_port / 1e6, 2) if wb_port is not None else None,
                    "primary_twh": round(e_rec["primary_energy_consumption"], 1)
                    if e_rec and "primary_energy_consumption" in e_rec
                    else None,
                    "elec_twh": round(e_rec["electricity_generation"], 1)
                    if e_rec and "electricity_generation" in e_rec
                    else None,
                    "coal_twh": round(e_rec["coal_consumption"], 1)
                    if e_rec and "coal_consumption" in e_rec
                    else None,
                    "low_carbon_pct": round(e_rec["low_carbon_share_elec"], 1)
                    if e_rec and "low_carbon_share_elec" in e_rec
                    else None,
                }
            )

        # Latest empirical snapshot (2022–2024)
        latest_manf, latest_manf_y = nearest_value(wb.get("manf_usd", {}).get(iso3, {}), 2023, max_gap=5)
        latest_manf_pct, _ = nearest_value(wb.get("manf_pct", {}).get(iso3, {}), 2023, max_gap=5)
        latest_gdp, _ = nearest_value(wb.get("gdp_usd", {}).get(iso3, {}), 2023, max_gap=5)
        latest_rd, _ = nearest_value(wb.get("rd_pct", {}).get(iso3, {}), 2022, max_gap=6)
        latest_port, _ = nearest_value(wb.get("port_teu", {}).get(iso3, {}), 2022, max_gap=5)
        latest_gdppc, _ = nearest_value(maddison.get(iso3, {}), 2022, max_gap=4)
        latest_pop, _ = nearest_value(population.get(iso3, {}), 2023, max_gap=3)

        latest_e = None
        if energy.get(iso3):
            best_y = max(y for y in energy[iso3].keys() if y <= 2023)
            latest_e = energy[iso3][best_y]

        profiles[iso3] = {
            "iso3": iso3,
            "name_en": en_name,
            "name_zh": zh_name,
            "eras": era_snaps,
            "latest": {
                "manf_usd_b": round(latest_manf / 1e9, 1) if latest_manf else None,
                "manf_year": latest_manf_y,
                "manf_pct": round(latest_manf_pct, 1) if latest_manf_pct else None,
                "gdp_usd_b": round(latest_gdp / 1e9, 1) if latest_gdp else None,
                "gdp_pc": round(latest_gdppc, 0) if latest_gdppc else None,
                "pop_m": round(latest_pop / 1e6, 2) if latest_pop else None,
                "rd_pct": round(latest_rd, 2) if latest_rd else None,
                "port_m_teu": round(latest_port / 1e6, 2) if latest_port else None,
                "elec_twh": round(latest_e["electricity_generation"], 1)
                if latest_e and "electricity_generation" in latest_e
                else None,
                "low_carbon_pct": round(latest_e["low_carbon_share_elec"], 1)
                if latest_e and "low_carbon_share_elec" in latest_e
                else None,
            },
        }

    # Build global long-run share timeline for Explorer (stacked chart of top industrial powers)
    key_powers = ["GBR", "USA", "DEU", "JPN", "CHN", "IND", "KOR", "MEX", "VNM"]
    global_timeline: list[dict[str, Any]] = []

    for yr in TIMELINE_YEARS:
        row: dict[str, Any] = {"year": yr, "gdp_shares": {}, "manf_shares": {}}
        # Maddison real GDP share (1820..2022)
        tot_gdp = 0.0
        gdp_vals: dict[str, float] = {}
        for iso3 in all_isos:
            gpc, _ = nearest_value(maddison.get(iso3, {}), yr, max_gap=20 if yr < 1900 else 5)
            pop, _ = nearest_value(population.get(iso3, {}), yr, max_gap=20 if yr < 1900 else 5)
            if gpc and pop:
                val = gpc * pop
                gdp_vals[iso3] = val
                tot_gdp += val
        if tot_gdp > 0:
            used = 0.0
            for iso3 in key_powers:
                sh = round((gdp_vals.get(iso3, 0.0) / tot_gdp) * 100.0, 2)
                row["gdp_shares"][iso3] = sh
                used += sh
            row["gdp_shares"]["OTH"] = round(max(0.0, 100.0 - used), 2)

        # World Bank Manufacturing Value Added share (2004..2022: continuous coverage across USA, CHN, DEU, JPN, KOR, IND, MEX, VNM, GBR)
        if yr >= 2004:
            tot_m = 0.0
            m_vals: dict[str, float] = {}
            for iso3 in all_isos:
                mv, _ = nearest_value(wb.get("manf_usd", {}).get(iso3, {}), yr, max_gap=3)
                if mv and mv > 0:
                    m_vals[iso3] = mv
                    tot_m += mv
            if tot_m > 0:
                used_m = 0.0
                for iso3 in key_powers:
                    sh = round((m_vals.get(iso3, 0.0) / tot_m) * 100.0, 2)
                    row["manf_shares"][iso3] = sh
                    used_m += sh
                row["manf_shares"]["OTH"] = round(max(0.0, 100.0 - used_m), 2)

        global_timeline.append(row)

    return profiles, global_timeline


def compute_hub_yields(hub: dict[str, Any], country_profile: dict[str, Any] | None) -> list[dict[str, int]]:
    """Translate real economic & curated hub metrics into 5 Civilization-style Yields per era."""
    districts = set(hub.get("districts", []))
    yields_per_era = []

    for e_idx, era_state in enumerate(hub["eras"]):
        p = int(era_state["power"])
        chains = set(era_state["chains"])
        state = era_state["state"]
        c_snap = country_profile["eras"][e_idx] if country_profile else {}

        # Production (gears): hub industrial power + country manufacturing ratio boost
        manf_bonus = min(14, int((c_snap.get("manf_pct") or 18) * 0.45)) if p > 25 else 0
        production = min(100, max(2, int(p * 0.92 + manf_bonus * 0.4)))

        # Gold (GDP/wealth): anchored on real Maddison GDP/cap & hub scale
        gdp_pc = c_snap.get("gdp_pc") or 4000
        gdp_factor = min(35, int(math.log10(max(gdp_pc, 400)) * 9))
        gold = min(100, max(4, int(p * 0.65 + gdp_factor)))
        if state == "reborn":
            gold = min(100, gold + 14)

        # Science (beakers): R&D campus, wafers, AI compute, country R&D %
        rd_pct = c_snap.get("rd_pct") or (2.0 if e_idx >= 3 and p >= 65 else 0.6)
        sci = int(p * 0.45 + min(28, rd_pct * 9))
        if "campus_rd" in districts or "wafer_fab" in districts or "ai_compute" in districts:
            sci += 18 if e_idx >= 2 else 8
        if "semiconductors" in chains or "cleantech_ai" in chains:
            sci += 12
        science = min(100, max(2, sci))

        # Energy (lightning): power hub, heavy industry, country electricity TWh
        elec_twh = c_snap.get("elec_twh") or 0
        e_boost = min(22, int(math.log10(max(elec_twh, 1) + 1) * 7)) if elec_twh else (12 if p > 60 else 4)
        energy_y = int(p * 0.68 + e_boost)
        if "energy_hub" in districts or "steel_works" in districts or "ai_compute" in districts or "battery_giga" in districts:
            energy_y += 10
        energy_score = min(100, max(3, energy_y))

        # Logistics (anchor): mega port, coastal hub, container TEU
        port_teu = c_snap.get("port_m_teu") or 0
        port_boost = min(24, int(math.log10(max(port_teu, 0.1) + 1) * 14)) if port_teu else 0
        logi = int(p * 0.58 + port_boost)
        if "mega_port" in districts or "shipyard" in districts:
            logi += 20
        logistics = min(100, max(4, logi))

        yields_per_era.append(
            {
                "production": production,
                "gold": gold,
                "science": science,
                "energy": energy_score,
                "logistics": logistics,
            }
        )
    return yields_per_era


def reconcile_all() -> dict[str, Any]:
    """Run full ETL reconciliation, hex spatial scoring, and completeness audit."""
    t0 = time.time()
    print("=== IndusCiv Reconciliation & Audit ===")

    hex_data = build_hex_grid()
    hexes = hex_data["hexes"]
    grid_meta = hex_data["grid_meta"]

    print("[Reconcile] Parsing OWID Maddison GDP, Population, Energy & World Bank API data...")
    maddison, mad_cnt = load_owid_single_metric(RAW_DIR / "owid_maddison_gdp_pc.csv", "gdp_per_capita")
    population, pop_cnt = load_owid_single_metric(RAW_DIR / "owid_population.csv", "population_historical")
    energy, eng_cnt = load_owid_energy(RAW_DIR / "owid_energy_data.csv")
    wb, wb_counts = load_worldbank(RAW_DIR / "worldbank_indicators.json")

    country_profiles, global_timeline = build_country_profiles(maddison, population, energy, wb)

    # Project hubs onto world coordinates and match nearest hex
    print("[Reconcile] Enriching industrial hubs & computing Civilization yields...")
    hub_by_id: dict[str, Any] = {}
    enriched_hubs: list[dict[str, Any]] = []
    hub_audit_warnings: list[str] = []

    for hub in INDUSTRIAL_HUBS:
        wx, wy = latlon_to_world(hub["lat"], hub["lon"])
        # Find nearest hex
        best_idx = 0
        best_d2 = 1e9
        for idx, hx in enumerate(hexes):
            d2 = (hx["x"] - wx) ** 2 + (hx["y"] - wy) ** 2
            if d2 < best_d2:
                best_d2 = d2
                best_idx = idx
        if best_d2 > 0.0025:
            hub_audit_warnings.append(f"Hub {hub['id']} nearest hex distance high ({math.sqrt(best_d2):.4f})")

        c_prof = country_profiles.get(hub["iso3"])
        if c_prof is None:
            hub_audit_warnings.append(f"Hub {hub['id']} ISO3 {hub['iso3']} missing from country_profiles")

        yields = compute_hub_yields(hub, c_prof)
        eh = {
            **hub,
            "x": round(wx, 5),
            "y": round(wy, 5),
            "hex_idx": best_idx,
            "yields": yields,
        }
        enriched_hubs.append(eh)
        hub_by_id[hub["id"]] = eh

    # Compute per-hex era industrial intensity & dominant chain (for hex heatmap & chain lenses!)
    print("[Reconcile] Computing spatio-temporal industrial intensity across all land hexes...")
    chain_ids = [c["id"] for c in CHAINS]
    chain_to_idx = {cid: i for i, cid in enumerate(chain_ids)}

    # Precompute country baseline GDP/cap normalized per era so entire industrial nations subtly shade
    country_era_base: dict[str, list[float]] = {}
    for iso3, prof in country_profiles.items():
        bases = []
        for snap in prof["eras"]:
            gpc = snap.get("gdp_pc") or 0
            mp = snap.get("manf_pct") or 12
            if gpc > 0:
                val = min(1.0, (math.log10(max(gpc, 500)) - 2.7) / 2.0) * (0.65 + 0.35 * min(mp / 28.0, 1.0))
                bases.append(max(0.0, round(val, 3)))
            else:
                bases.append(0.08)
        country_era_base[iso3] = bases

    # Compact hex output format to keep browser payload small (~500 KB) & parse instant:
    # Each hex entry:
    # [x, y, iso3, biome, coastal, pw_mw, pw_coal, pw_ren_pct, era_p[5], era_rust[5], era_dom_chain[5]]
    compact_hexes = []
    radius_sq = 0.0022  # ~4.7% of world width spatial influence radius around industrial belts

    for hx in hexes:
        iso3 = hx["iso3"]
        c_bases = country_era_base.get(iso3, [0.06, 0.08, 0.12, 0.16, 0.20])
        era_power = []
        era_rust = []
        era_dom_chain = []

        for e_idx in range(len(ERAS)):
            hub_influence = 0.0
            rust_influence = 0.0
            chain_scores = [0.0] * len(chain_ids)

            for hub in enriched_hubs:
                dx = hx["x"] - hub["x"]
                if abs(dx) > 0.095:
                    continue
                dy = hx["y"] - hub["y"]
                if abs(dy) > 0.095:
                    continue
                d2 = dx * dx + dy * dy
                if d2 > 0.0085:
                    continue
                es = hub["eras"][e_idx]
                p_norm = es["power"] / 100.0
                if p_norm <= 0.12:
                    continue
                w = math.exp(-d2 / radius_sq)
                contrib = w * p_norm
                if contrib > hub_influence:
                    hub_influence = contrib
                if es["state"] == "rust":
                    rust_influence = max(rust_influence, w * 0.95)
                elif es["state"] == "reborn":
                    rust_influence = max(rust_influence, w * 0.32)
                for ch in es["chains"]:
                    ci = chain_to_idx.get(ch)
                    if ci is not None:
                        chain_scores[ci] += contrib

            # Blend national macro baseline + local industrial cluster kernel
            blended = min(1.0, c_bases[e_idx] * 0.36 + hub_influence * 0.88)
            era_power.append(int(round(blended * 100)))
            era_rust.append(int(round(min(1.0, rust_influence) * 100)))

            max_ch = max(chain_scores)
            if max_ch >= 0.14:
                era_dom_chain.append(chain_scores.index(max_ch))
            else:
                era_dom_chain.append(-1)

        pw_mw = round(hx["pw_mw"], 1)
        pw_coal = round(hx["pw_coal"], 1)
        pw_clean = hx["pw_ren"] + hx["pw_hyd"] + hx["pw_nuc"]
        pw_clean_pct = int(round((pw_clean / hx["pw_mw"]) * 100)) if hx["pw_mw"] > 0 else 0

        compact_hexes.append(
            [
                hx["x"],
                hx["y"],
                iso3,
                hx["biome"],
                hx["coastal"],
                pw_mw,
                pw_coal,
                pw_clean_pct,
                era_power,
                era_rust,
                era_dom_chain,
            ]
        )

    # Project maritime chokepoints & trunk routes
    chokepoints_out = []
    for cp in MARITIME_CHOKEPOINTS:
        wx, wy = latlon_to_world(cp["lat"], cp["lon"])
        chokepoints_out.append({**cp, "x": round(wx, 5), "y": round(wy, 5)})

    routes_out = []
    for rt in MARITIME_ROUTES:
        pts = [[round(v, 5) for v in latlon_to_world(lat, lon)] for lat, lon in rt["points"]]
        routes_out.append({**rt, "xy": pts})

    # Verify all migration arcs reference valid hubs
    arc_errors: list[str] = []
    arcs_out = []
    chain_arc_counts: dict[str, int] = {c["id"]: 0 for c in CHAINS}
    era_arc_counts: dict[int, int] = {e["index"]: 0 for e in ERAS}

    for arc in MIGRATION_ARCS:
        if arc["from"] not in hub_by_id or arc["to"] not in hub_by_id:
            arc_errors.append(f"Arc {arc['id']} references unknown hub: {arc['from']} -> {arc['to']}")
            continue
        chain_arc_counts[arc["chain"]] = chain_arc_counts.get(arc["chain"], 0) + 1
        era_arc_counts[arc["era"]] = era_arc_counts.get(arc["era"], 0) + 1
        arcs_out.append(arc)

    # Automated completeness & provenance audit report (Karpathy usaciv guardrail!)
    countries_with_wb_manf = sorted(
        iso for iso, p in country_profiles.items() if p["latest"]["manf_usd_b"] is not None
    )
    countries_missing_wb_manf = sorted(
        iso for iso, p in country_profiles.items() if p["latest"]["manf_usd_b"] is None
    )
    hex_isos = sorted({hx["iso3"] for hx in hexes})

    audit_report = {
        "generated_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "pipeline_duration_sec": round(time.time() - t0, 2),
        "status": "PASS" if not arc_errors else "WARN",
        "spatial_backbone": grid_meta,
        "public_sources": PUBLIC_SOURCES,
        "ingested_counts": {
            "natural_earth_land_hexes": len(hexes),
            "natural_earth_distinct_iso3": len(hex_isos),
            "owid_maddison_gdp_points": mad_cnt,
            "owid_population_points": pop_cnt,
            "owid_energy_country_years": eng_cnt,
            "wri_power_plants_matched": grid_meta["power_plants_matched"],
            "wri_power_capacity_gw": grid_meta["power_capacity_gw"],
            "worldbank_records": wb_counts,
        },
        "atlas_coverage": {
            "eras": len(ERAS),
            "chains": len(CHAINS),
            "industrial_hubs": len(enriched_hubs),
            "wonders": sum(1 for h in enriched_hubs if h.get("wonder")),
            "migration_arcs": len(arcs_out),
            "arcs_by_chain": chain_arc_counts,
            "arcs_by_era": era_arc_counts,
            "maritime_chokepoints": len(chokepoints_out),
            "tracked_economies": len(country_profiles),
            "economies_with_worldbank_manf": len(countries_with_wb_manf),
            "economies_without_worldbank_manf": countries_missing_wb_manf,
        },
        "integrity_checks": {
            "arc_reference_errors": arc_errors,
            "hub_spatial_warnings": hub_audit_warnings,
            "data_layers_disclosure": {
                "official_statistics_en": (
                    "Country GDP per capita (1760–2022 Maddison), Population (1760–2023 OWID), Energy & Electricity "
                    "(1900–2023 Energy Institute/OWID), Manufacturing Value Added, R&D & Port TEU (1960–2024 World Bank), "
                    "and 35,000+ Power Plants (WRI) are ingested directly from public empirical datasets."
                ),
                "official_statistics_zh": (
                    "国家级历史人均GDP（1760–2022 Maddison）、历史人口（OWID）、能源与电力结构（1900–2023 Energy Institute/OWID）、"
                    "制造业增加值/研发投入/港口吞吐量（1960–2024 世界银行）及全球3.5万座发电厂坐标（WRI）均直接由公开权威数据源自动化采集。"
                ),
                "historical_reconstruction_en": (
                    "Sub-national city lifecycle states (emerging/peak/rust/reborn), Civilization district badges, "
                    "and 4-factor migration driver scores are structured historical syntheses grounded in economic history."
                ),
                "historical_reconstruction_zh": (
                    "城市/产业带兴衰状态（萌芽/鼎盛/铁锈/重生）、《文明》特色城区标签与迁徙四因子权重，系基于经济史文献与产业数据构建的结构化推演层。"
                ),
            },
        },
    }

    # Write outputs
    WEB_PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    hex_out_path = WEB_PUBLIC_DATA_DIR / "hexgrid.json"
    atlas_out_path = WEB_PUBLIC_DATA_DIR / "atlas.json"
    audit_web_path = WEB_PUBLIC_DATA_DIR / "audit_report.json"
    audit_root_path = DATA_DIR / "audit_report.json"

    hex_payload = {
        "meta": grid_meta,
        "schema": [
            "x", "y", "iso3", "biome", "coastal",
            "pw_mw", "pw_coal", "pw_clean_pct",
            "era_power", "era_rust", "era_dom_chain",
        ],
        "hexes": compact_hexes,
    }
    atlas_payload = {
        "eras": ERAS,
        "chains": CHAINS,
        "hubs": enriched_hubs,
        "arcs": arcs_out,
        "chokepoints": chokepoints_out,
        "routes": routes_out,
        "countries": country_profiles,
        "global_timeline": global_timeline,
    }

    hex_out_path.write_text(json.dumps(hex_payload, separators=(",", ":")), encoding="utf-8")
    atlas_out_path.write_text(json.dumps(atlas_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    audit_text = json.dumps(audit_report, ensure_ascii=False, indent=2)
    audit_web_path.write_text(audit_text, encoding="utf-8")
    audit_root_path.write_text(audit_text, encoding="utf-8")

    print(
        f"[Done] Wrote hexgrid.json ({hex_out_path.stat().st_size / 1024:.1f} KB), "
        f"atlas.json ({atlas_out_path.stat().st_size / 1024:.1f} KB), "
        f"audit_report.json in {audit_report['pipeline_duration_sec']}s."
    )
    print(f"       Audit status: {audit_report['status']} | Hubs: {len(enriched_hubs)} | Arcs: {len(arcs_out)} | Land Hexes: {len(hexes):,}")
    return audit_report


if __name__ == "__main__":
    reconcile_all()
