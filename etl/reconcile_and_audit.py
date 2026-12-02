"""Reconcile multi-source public datasets onto Natural Earth 50m vector territories & industrial hubs, and run data audit."""

from __future__ import annotations

import csv
import json
import math
import time
from pathlib import Path
from typing import Any

from build_vectormap import build_vector_map, latlon_to_world
from config import CHAINS, DATA_DIR, ERAS, PUBLIC_SOURCES, RAW_DIR, WEB_PUBLIC_DATA_DIR
from curated_industrial_atlas import INDUSTRIAL_HUBS, MARITIME_CHOKEPOINTS, MARITIME_ROUTES, MIGRATION_ARCS
from industrial_expansion import (
    EXISTING_HUB_FOUNDING,
    EXISTING_HUB_NEW_CHAINS,
    EXTRA_INDUSTRIAL_HUBS,
    EXTRA_MIGRATION_ARCS,
)
from industrial_expansion_part2 import (
    ARC_FLOW_TYPE_OVERRIDES,
    EXISTING_HUB_CHAINS_PART2,
    EXTRA_INDUSTRIAL_HUBS_PART2,
    EXTRA_MIGRATION_ARCS_PART2,
)

# Bilingual country names for top tracked economies in Explorer, Hover Telemetry & City View
COUNTRY_NAMES: dict[str, tuple[str, str]] = {
    "GBR": ("United Kingdom", "英国"),
    "USA": ("United States", "美国"),
    "DEU": ("Germany", "德国"),
    "FRA": ("France", "法国"),
    "BEL": ("Belgium", "比利时"),
    "NLD": ("Netherlands", "荷兰"),
    "ITA": ("Italy", "意大利"),
    "ESP": ("Spain", "西班牙"),
    "PRT": ("Portugal", "葡萄牙"),
    "DNK": ("Denmark", "丹麦"),
    "GRC": ("Greece", "希腊"),
    "POL": ("Poland", "波兰"),
    "CZE": ("Czechia", "捷克"),
    "SVK": ("Slovakia", "斯洛伐克"),
    "SRB": ("Serbia", "塞尔维亚"),
    "BGR": ("Bulgaria", "保加利亚"),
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
    "KHM": ("Cambodia", "柬埔寨"),
    "IDN": ("Indonesia", "印度尼西亚"),
    "PHL": ("Philippines", "菲律宾"),
    "IND": ("India", "印度"),
    "BGD": ("Bangladesh", "孟加拉国"),
    "PAK": ("Pakistan", "巴基斯坦"),
    "LKA": ("Sri Lanka", "斯里兰卡"),
    "AUS": ("Australia", "澳大利亚"),
    "NZL": ("New Zealand", "新西兰"),
    "CAN": ("Canada", "加拿大"),
    "MEX": ("Mexico", "墨西哥"),
    "BRA": ("Brazil", "巴西"),
    "ARG": ("Argentina", "阿根廷"),
    "CHL": ("Chile", "智利"),
    "COL": ("Colombia", "哥伦比亚"),
    "PER": ("Peru", "秘鲁"),
    "ZAF": ("South Africa", "南非"),
    "EGY": ("Egypt", "埃及"),
    "MAR": ("Morocco", "摩洛哥"),
    "DZA": ("Algeria", "阿尔及利亚"),
    "NGA": ("Nigeria", "尼日利亚"),
    "KEN": ("Kenya", "肯尼亚"),
    "COD": ("DR Congo", "刚果（金）"),
    "SAU": ("Saudi Arabia", "沙特阿拉伯"),
    "ARE": ("UAE", "阿联酋"),
    "QAT": ("Qatar", "卡塔尔"),
    "OMN": ("Oman", "阿曼"),
    "KWT": ("Kuwait", "科威特"),
    "ISR": ("Israel", "以色列"),
    "ETH": ("Ethiopia", "埃塞俄比亚"),
    "HUN": ("Hungary", "匈牙利"),
    "ROU": ("Romania", "罗马尼亚"),
    "KAZ": ("Kazakhstan", "哈萨克斯坦"),
    "UZB": ("Uzbekistan", "乌兹别克斯坦"),
}

TIMELINE_YEARS = [1820, 1870, 1913, 1950, 1970, 1980, 1990, 2000, 2004, 2007, 2010, 2013, 2016, 2019, 2022]


def nearest_value(series: dict[int, float], target_year: int, max_gap: int = 12) -> tuple[float | None, int | None]:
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


# Flagship industrial anchor hub per UN Comtrade tracked economy for crisp map arc routing
TRADE_ANCHOR_HUB: dict[str, str] = {
    "CHN": "shanghai_suzhou",
    "USA": "chicago",
    "DEU": "ruhr",
    "JPN": "tokyo_yokohama",
    "KOR": "seoul_pyeongtaek",
    "TWN": "hsinchu_tainan",
    "VNM": "bac_ninh_haiphong",
    "MEX": "monterrey",
    "IND": "mumbai_pune",
    "GBR": "london",
    "FRA": "lyon_lille",
    "NLD": "rotterdam",
    "SGP": "singapore",
    "MYS": "penang",
    "THA": "bangkok_rayong",
    "BGD": "dhaka",
    "POL": "silesia_prague",
    "ITA": "milan_turin",
}


def build_comtrade_payload(
    path: Path,
    hub_by_id: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Aggregate raw UN Comtrade HS bilateral records into compact 2010 vs 2023 trade corridors."""
    if not path.exists():
        return {"corridors": [], "anchors": {}, "hs_labels": {}}, {"raw_records": 0, "corridors": 0}

    raw = json.loads(path.read_text(encoding="utf-8"))
    records = raw.get("records", [])

    # Deduplicate & sum by (chain, from, to, bucket)
    agg: dict[tuple[str, str, str], dict[str, Any]] = {}
    for r in records:
        key = (r["chain"], r["from"], r["to"])
        entry = agg.get(key)
        if entry is None:
            entry = {
                "id": f"ct_{r['chain']}_{r['from']}_{r['to']}",
                "chain": r["chain"],
                "from": r["from"],
                "to": r["to"],
                "usd_2010": 0.0,
                "usd_2023": 0.0,
                "y2010": None,
                "y2023": None,
                "hs": set(),
                "mode": r.get("mode", "direct_export"),
            }
            agg[key] = entry
        if r["bucket"] == "modern":
            entry["usd_2023"] += float(r["usd"])
            entry["y2023"] = r["year"]
        else:
            entry["usd_2010"] += float(r["usd"])
            entry["y2010"] = r["year"]
        entry["hs"].add(str(r["hs"]))

    # Keep top ~38 corridors per chain (min $0.4B in either 2010 or 2023)
    by_chain: dict[str, list[dict[str, Any]]] = {}
    for entry in agg.values():
        u10 = round(entry["usd_2010"] / 1e9, 2)
        u23 = round(entry["usd_2023"] / 1e9, 2)
        if max(u10, u23) < 0.4:
            continue
        pct = round(((u23 - u10) / u10) * 100.0, 1) if u10 >= 0.1 else None
        by_chain.setdefault(entry["chain"], []).append(
            {
                "id": entry["id"],
                "chain": entry["chain"],
                "from": entry["from"],
                "to": entry["to"],
                "usd_2010_b": u10,
                "usd_2023_b": u23,
                "y2010": entry["y2010"] or 2010,
                "y2023": entry["y2023"] or 2023,
                "pct_change": pct,
                "hs": sorted(entry["hs"]),
                "mode": entry["mode"],
            }
        )

    corridors: list[dict[str, Any]] = []
    chain_totals_2023: dict[str, float] = {}
    for ch, items in by_chain.items():
        items.sort(key=lambda x: max(x["usd_2023_b"], x["usd_2010_b"]), reverse=True)
        top_items = items[:38]
        corridors.extend(top_items)
        chain_totals_2023[ch] = round(sum(x["usd_2023_b"] for x in items), 1)

    corridors.sort(key=lambda x: x["usd_2023_b"], reverse=True)

    anchors: dict[str, Any] = {}
    for iso3, hid in TRADE_ANCHOR_HUB.items():
        h = hub_by_id.get(hid)
        if not h:
            continue
        exp_23 = round(sum(c["usd_2023_b"] for c in corridors if c["from"] == iso3), 1)
        imp_23 = round(sum(c["usd_2023_b"] for c in corridors if c["to"] == iso3), 1)
        anchors[iso3] = {
            "hub_id": hid,
            "x": h["x"],
            "y": h["y"],
            "exp_2023_b": exp_23,
            "imp_2023_b": imp_23,
        }

    hs_labels = {
        "textiles": {"code": "HS 61+62", "zh": "针织与梭织服装", "en": "Apparel & Clothing"},
        "steel_ship": {"code": "HS 72", "zh": "钢铁制品", "en": "Iron & Steel"},
        "automotive": {"code": "HS 87", "zh": "汽车及核心零部件", "en": "Vehicles & Auto Parts"},
        "electronics": {"code": "HS 8517+8471", "zh": "智能手机、通信与计算机/AI服务器", "en": "Phones, Telecom & Computers/Servers"},
        "semiconductors": {"code": "HS 8542", "zh": "集成电路与芯片", "en": "Electronic Integrated Circuits"},
        "cleantech_ai": {"code": "HS 8507+8541", "zh": "锂离子动力电池与光伏组件", "en": "Li-ion Batteries & Solar PV"},
        "chemicals_petro": {"code": "HS 29+39", "zh": "有机化工与合成树脂塑料", "en": "Organic Chemicals & Plastics"},
        "machinery_robotics": {"code": "HS 84", "zh": "工业机械、机床与自动化设备", "en": "Industrial Machinery & Automation"},
        "aerospace_defense": {"code": "HS 88", "zh": "航空航天器及核心部件", "en": "Aircraft, Spacecraft & Parts"},
        "pharma_biotech": {"code": "HS 30+9018", "zh": "医药制剂与医疗外科器械", "en": "Pharmaceuticals & MedTech"},
        "food_agri": {"code": "HS 04+15+21", "zh": "乳品、油脂与深加工食品", "en": "Dairy, Oils & Processed Food"},
        "minerals_metals": {"code": "HS 26+74+76", "zh": "金属矿砂、精炼铜与原铝", "en": "Metal Ores, Copper & Aluminium"},
    }

    payload = {
        "fetched_at_utc": raw.get("fetched_at_utc"),
        "hs_labels": hs_labels,
        "anchors": anchors,
        "corridors": corridors,
    }
    stats = {
        "raw_records": len(records),
        "corridors_published": len(corridors),
        "economies_covered": len(anchors),
        "chain_totals_2023_b": chain_totals_2023,
    }
    return payload, stats


def build_country_profiles(
    maddison: dict[str, dict[int, float]],
    population: dict[str, dict[int, float]],
    energy: dict[str, dict[int, dict[str, float]]],
    wb: dict[str, dict[str, dict[int, float]]],
    unido: dict[str, dict[str, dict[int, float]]],
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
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
            u_mht, _ = nearest_value(unido.get("mht_va_pct", {}).get(iso3, {}), ay, max_gap=6) if ay >= 1990 else (None, None)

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
                    "mht_va_pct": round(u_mht, 1) if u_mht is not None else None,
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

        latest_manf, latest_manf_y = nearest_value(wb.get("manf_usd", {}).get(iso3, {}), 2023, max_gap=5)
        latest_manf_pct, _ = nearest_value(wb.get("manf_pct", {}).get(iso3, {}), 2023, max_gap=5)
        latest_gdp, _ = nearest_value(wb.get("gdp_usd", {}).get(iso3, {}), 2023, max_gap=5)
        latest_rd, _ = nearest_value(wb.get("rd_pct", {}).get(iso3, {}), 2022, max_gap=6)
        latest_port, _ = nearest_value(wb.get("port_teu", {}).get(iso3, {}), 2022, max_gap=5)
        latest_gdppc, _ = nearest_value(maddison.get(iso3, {}), 2022, max_gap=4)
        latest_pop, _ = nearest_value(population.get(iso3, {}), 2023, max_gap=3)

        # UNIDO CIP & INDSTAT latest figures
        latest_mht_va, latest_mht_y = nearest_value(unido.get("mht_va_pct", {}).get(iso3, {}), 2024, max_gap=8)
        latest_mht_exp, _ = nearest_value(unido.get("mht_exp_pct", {}).get(iso3, {}), 2024, max_gap=8)
        latest_mach, _ = nearest_value(unido.get("mach_va_pct", {}).get(iso3, {}), 2023, max_gap=10)
        latest_chem, _ = nearest_value(unido.get("chem_va_pct", {}).get(iso3, {}), 2023, max_gap=10)
        latest_txtl, _ = nearest_value(unido.get("txtl_va_pct", {}).get(iso3, {}), 2023, max_gap=10)
        latest_food, _ = nearest_value(unido.get("food_va_pct", {}).get(iso3, {}), 2023, max_gap=10)

        unido_sectors = None
        if any(v is not None for v in (latest_mach, latest_chem, latest_txtl, latest_food)):
            mach_v = round(latest_mach or 0.0, 1)
            chem_v = round(latest_chem or 0.0, 1)
            txtl_v = round(latest_txtl or 0.0, 1)
            food_v = round(latest_food or 0.0, 1)
            other_v = round(max(0.0, 100.0 - (mach_v + chem_v + txtl_v + food_v)), 1)
            unido_sectors = {
                "mach": mach_v,
                "chem": chem_v,
                "txtl": txtl_v,
                "food": food_v,
                "other": other_v,
            }

        mva_pc = round(latest_manf / latest_pop, 0) if (latest_manf and latest_pop and latest_pop > 0) else None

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
                "mva_pc": mva_pc,
                "gdp_usd_b": round(latest_gdp / 1e9, 1) if latest_gdp else None,
                "gdp_pc": round(latest_gdppc, 0) if latest_gdppc else None,
                "pop_m": round(latest_pop / 1e6, 2) if latest_pop else None,
                "rd_pct": round(latest_rd, 2) if latest_rd else None,
                "port_m_teu": round(latest_port / 1e6, 2) if latest_port else None,
                "unido_mht_va_pct": round(latest_mht_va, 1) if latest_mht_va is not None else None,
                "unido_mht_exp_pct": round(latest_mht_exp, 1) if latest_mht_exp is not None else None,
                "unido_mht_year": latest_mht_y,
                "unido_sectors": unido_sectors,
                "elec_twh": round(latest_e["electricity_generation"], 1)
                if latest_e and "electricity_generation" in latest_e
                else None,
                "low_carbon_pct": round(latest_e["low_carbon_share_elec"], 1)
                if latest_e and "low_carbon_share_elec" in latest_e
                else None,
            },
        }

    key_powers = ["GBR", "USA", "DEU", "JPN", "CHN", "IND", "KOR", "MEX", "VNM"]
    global_timeline: list[dict[str, Any]] = []

    for yr in TIMELINE_YEARS:
        row: dict[str, Any] = {"year": yr, "gdp_shares": {}, "manf_shares": {}, "pop_shares": {}}
        tot_gdp = 0.0
        gdp_vals: dict[str, float] = {}
        tot_pop = 0.0
        pop_vals: dict[str, float] = {}
        for iso3 in all_isos:
            gpc, _ = nearest_value(maddison.get(iso3, {}), yr, max_gap=20 if yr < 1900 else 5)
            pop, _ = nearest_value(population.get(iso3, {}), yr, max_gap=20 if yr < 1900 else 5)
            if pop and pop > 0:
                pop_vals[iso3] = pop
                tot_pop += pop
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

        if tot_pop > 0:
            used_p = 0.0
            for iso3 in key_powers:
                sh = round((pop_vals.get(iso3, 0.0) / tot_pop) * 100.0, 2)
                row["pop_shares"][iso3] = sh
                used_p += sh
            row["pop_shares"]["OTH"] = round(max(0.0, 100.0 - used_p), 2)
            row["tracked_pop_b"] = round(tot_pop / 1e9, 2)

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
    districts = set(hub.get("districts", []))
    yields_per_era = []

    for e_idx, era_state in enumerate(hub["eras"]):
        p = int(era_state["power"])
        chains = set(era_state["chains"])
        state = era_state["state"]
        c_snap = country_profile["eras"][e_idx] if country_profile else {}

        manf_bonus = min(14, int((c_snap.get("manf_pct") or 18) * 0.45)) if p > 25 else 0
        production = min(100, max(2, int(p * 0.92 + manf_bonus * 0.4)))

        gdp_pc = c_snap.get("gdp_pc") or 4000
        gdp_factor = min(35, int(math.log10(max(gdp_pc, 400)) * 9))
        gold = min(100, max(4, int(p * 0.65 + gdp_factor)))
        if state == "reborn":
            gold = min(100, gold + 14)

        rd_pct = c_snap.get("rd_pct") or (2.0 if e_idx >= 3 and p >= 65 else 0.6)
        sci = int(p * 0.45 + min(28, rd_pct * 9))
        if "campus_rd" in districts or "wafer_fab" in districts or "ai_compute" in districts:
            sci += 18 if e_idx >= 2 else 8
        if "semiconductors" in chains or "cleantech_ai" in chains:
            sci += 12
        science = min(100, max(2, sci))

        elec_twh = c_snap.get("elec_twh") or 0
        e_boost = min(22, int(math.log10(max(elec_twh, 1) + 1) * 7)) if elec_twh else (12 if p > 60 else 4)
        energy_y = int(p * 0.68 + e_boost)
        if "energy_hub" in districts or "steel_works" in districts or "ai_compute" in districts or "battery_giga" in districts:
            energy_y += 10
        energy_score = min(100, max(3, energy_y))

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
    """Run full ETL reconciliation onto Natural Earth 50m vector polygons & run completeness audit."""
    t0 = time.time()
    print("=== IndusCiv Vector Map Reconciliation & Audit ===")

    vec_data = build_vector_map()
    vec_meta = vec_data["meta"]
    vec_countries = vec_data["countries"]
    power_nodes = vec_data["power_nodes"]

    print("[Reconcile] Parsing OWID Maddison GDP, Population, Energy, World Bank & UNIDO data...")
    maddison, mad_cnt = load_owid_single_metric(RAW_DIR / "owid_maddison_gdp_pc.csv", "gdp_per_capita")
    population, pop_cnt = load_owid_single_metric(RAW_DIR / "owid_population.csv", "population_historical")
    energy, eng_cnt = load_owid_energy(RAW_DIR / "owid_energy_data.csv")
    wb, wb_counts = load_worldbank(RAW_DIR / "worldbank_indicators.json")
    unido_path = RAW_DIR / "unido_indicators.json"
    unido, unido_counts = load_worldbank(unido_path) if unido_path.exists() else ({}, {})

    country_profiles, global_timeline = build_country_profiles(maddison, population, energy, wb, unido)

    # Merge base hubs (enriched with historical founding dates & new chains) + expanded global hubs (Part 1 & Part 2)
    merged_hubs: list[dict[str, Any]] = []
    for base_hub in [*INDUSTRIAL_HUBS, *EXTRA_INDUSTRIAL_HUBS, *EXTRA_INDUSTRIAL_HUBS_PART2]:
        h = dict(base_hub)
        hid = h["id"]
        if any(existing["id"] == hid for existing in merged_hubs):
            continue
        founding = EXISTING_HUB_FOUNDING.get(hid)
        if founding and "founded_year" not in h:
            h["founded_year"] = founding[0]
            h["founded_event_zh"] = founding[1]
            h["founded_event_en"] = founding[2]
        extra_chains = list(EXISTING_HUB_NEW_CHAINS.get(hid, [])) + list(EXISTING_HUB_CHAINS_PART2.get(hid, []))
        if extra_chains:
            new_eras = []
            for e_idx, es in enumerate(h["eras"]):
                es_copy = dict(es)
                chains_list = list(es_copy.get("chains", []))
                if es_copy.get("state") != "dormant" and es_copy.get("power", 0) >= 22:
                    for ch in extra_chains:
                        if ch in ("pharma_biotech", "aerospace_defense") and e_idx < 2:
                            continue
                        if ch in ("chemicals_petro", "machinery_robotics", "food_agri", "minerals_metals") and e_idx < 1:
                            continue
                        if ch not in chains_list:
                            chains_list.append(ch)
                es_copy["chains"] = chains_list
                new_eras.append(es_copy)
            h["eras"] = new_eras
        merged_hubs.append(h)

    # Enrich industrial hubs with exact vector world coordinates & yields
    print(f"[Reconcile] Enriching {len(merged_hubs)} industrial hubs & computing Civilization yields...")
    hub_by_id: dict[str, Any] = {}
    enriched_hubs: list[dict[str, Any]] = []
    hub_audit_warnings: list[str] = []

    for hub in merged_hubs:
        wx, wy = latlon_to_world(hub["lat"], hub["lon"])
        c_prof = country_profiles.get(hub["iso3"])
        if c_prof is None:
            hub_audit_warnings.append(f"Hub {hub['id']} ISO3 {hub['iso3']} missing from country_profiles")
        if "founded_year" not in hub:
            hub_audit_warnings.append(f"Hub {hub['id']} missing founded_year")

        yields = compute_hub_yields(hub, c_prof)
        eh = {
            **hub,
            "x": round(wx, 5),
            "y": round(wy, 5),
            "yields": yields,
        }
        enriched_hubs.append(eh)
        hub_by_id[hub["id"]] = eh

    # Attach per-era industrial intensity, rust score & active chains directly onto each vector territory
    chain_ids = [c["id"] for c in CHAINS]
    chain_to_idx = {cid: i for i, cid in enumerate(chain_ids)}

    hubs_by_iso: dict[str, list[dict[str, Any]]] = {}
    for h in enriched_hubs:
        hubs_by_iso.setdefault(h["iso3"], []).append(h)

    for vc in vec_countries:
        iso3 = vc["iso3"]
        prof = country_profiles.get(iso3)
        local_hubs = hubs_by_iso.get(iso3, [])
        era_power = []
        era_rust = []
        era_chains: list[list[int]] = []

        for e_idx in range(len(ERAS)):
            # National empirical baseline from Maddison GDP/cap + World Bank Mfg %
            base = 6.0
            if prof:
                snap = prof["eras"][e_idx]
                gpc = snap.get("gdp_pc") or 0
                mp = snap.get("manf_pct") or 14
                if gpc > 0:
                    base = min(62.0, max(8.0, (math.log10(max(gpc, 500)) - 2.65) * 28.0 * (0.65 + 0.35 * min(mp / 26.0, 1.0))))
            hub_max = max((h["eras"][e_idx]["power"] for h in local_hubs), default=0)
            blended = int(round(min(100.0, max(base, base * 0.45 + hub_max * 0.62))))
            era_power.append(blended)

            rust_score = 0
            for h in local_hubs:
                st = h["eras"][e_idx]["state"]
                if st == "rust":
                    rust_score = max(rust_score, 85)
                elif st == "reborn":
                    rust_score = max(rust_score, 32)
            era_rust.append(rust_score)

            ch_set = set()
            for h in local_hubs:
                if h["eras"][e_idx]["power"] >= 28:
                    for ch in h["eras"][e_idx]["chains"]:
                        ci = chain_to_idx.get(ch)
                        if ci is not None:
                            ch_set.add(ci)
            era_chains.append(sorted(ch_set))

        vc["era_power"] = era_power
        vc["era_rust"] = era_rust
        vc["era_chains"] = era_chains
        vc["low_carbon_pct"] = prof["latest"]["low_carbon_pct"] if prof and prof["latest"]["low_carbon_pct"] is not None else None
        vc["rd_pct"] = prof["latest"]["rd_pct"] if prof and prof["latest"]["rd_pct"] is not None else None
        vc["mht_va_pct"] = prof["latest"]["unido_mht_va_pct"] if prof and prof["latest"]["unido_mht_va_pct"] is not None else None
        vc_pop, _ = nearest_value(population.get(iso3, {}), 2023, max_gap=4)
        vc["pop_m"] = round(vc_pop / 1e6, 2) if vc_pop is not None else None

    # Project maritime chokepoints & trunk routes
    chokepoints_out = []
    for cp in MARITIME_CHOKEPOINTS:
        wx, wy = latlon_to_world(cp["lat"], cp["lon"])
        chokepoints_out.append({**cp, "x": round(wx, 5), "y": round(wy, 5)})

    routes_out = []
    for rt in MARITIME_ROUTES:
        pts = [[round(v, 5) for v in latlon_to_world(lat, lon)] for lat, lon in rt["points"]]
        routes_out.append({**rt, "xy": pts})

    arc_errors: list[str] = []
    arcs_out = []
    chain_arc_counts: dict[str, int] = {c["id"]: 0 for c in CHAINS}
    era_arc_counts: dict[int, int] = {e["index"]: 0 for e in ERAS}
    flow_type_counts: dict[str, int] = {}

    for arc in [*MIGRATION_ARCS, *EXTRA_MIGRATION_ARCS, *EXTRA_MIGRATION_ARCS_PART2]:
        if arc["from"] not in hub_by_id or arc["to"] not in hub_by_id:
            arc_errors.append(f"Arc {arc['id']} references unknown hub: {arc['from']} -> {arc['to']}")
            continue
        chain_arc_counts[arc["chain"]] = chain_arc_counts.get(arc["chain"], 0) + 1
        era_arc_counts[arc["era"]] = era_arc_counts.get(arc["era"], 0) + 1
        parts = [p.strip() for p in arc["year_span"].replace("-", "–").split("–")]
        ys = int(parts[0]) if parts and parts[0].isdigit() else ERAS[arc["era"]]["year_start"]
        ye = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else ERAS[arc["era"]]["year_end"]
        ftype = arc.get("flow_type") or ARC_FLOW_TYPE_OVERRIDES.get(arc["id"], "cost_offshoring")
        flow_type_counts[ftype] = flow_type_counts.get(ftype, 0) + 1
        arcs_out.append({**arc, "year_start": ys, "year_end": ye, "flow_type": ftype})

    comtrade_payload, comtrade_stats = build_comtrade_payload(
        RAW_DIR / "un_comtrade_bilateral.json",
        hub_by_id,
    )

    countries_with_wb_manf = sorted(
        iso for iso, p in country_profiles.items() if p["latest"]["manf_usd_b"] is not None
    )
    countries_missing_wb_manf = sorted(
        iso for iso, p in country_profiles.items() if p["latest"]["manf_usd_b"] is None
    )

    audit_report = {
        "generated_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "pipeline_duration_sec": round(time.time() - t0, 2),
        "status": "PASS" if not arc_errors else "WARN",
        "spatial_backbone": vec_meta,
        "public_sources": PUBLIC_SOURCES,
        "ingested_counts": {
            "natural_earth_territories": vec_meta["territory_count"],
            "natural_earth_polygons": vec_meta["polygon_count"],
            "natural_earth_vertices": vec_meta["vertex_count"],
            "owid_maddison_gdp_points": mad_cnt,
            "owid_population_points": pop_cnt,
            "owid_energy_country_years": eng_cnt,
            "wri_power_plants_matched": vec_meta["power_plants_matched"],
            "wri_power_capacity_gw": vec_meta["power_capacity_gw"],
            "worldbank_records": wb_counts,
            "unido_records": unido_counts,
            "un_comtrade_records": comtrade_stats["raw_records"],
            "un_comtrade_corridors": comtrade_stats["corridors_published"],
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
            "comtrade_summary": comtrade_stats,
        },
        "integrity_checks": {
            "arc_reference_errors": arc_errors,
            "hub_spatial_warnings": hub_audit_warnings,
            "data_layers_disclosure": {
                "official_statistics_en": (
                    "Natural Earth 1:50m Admin-0 vector boundaries, Country GDP per capita (1760–2022 Maddison), "
                    "Population (1760–2023 OWID), Energy & Electricity (1900–2023 Energy Institute/OWID), "
                    "Manufacturing Value Added, R&D & Port TEU (1960–2024 World Bank), UNIDO CIP & INDSTAT industrial "
                    "technology and sectoral shares (1990–2024), 34,900+ Power Plants (WRI), "
                    "and UN Comtrade bilateral HS-code export/mirror trade flows (2010 vs 2023) are ingested directly from public empirical datasets."
                ),
                "official_statistics_zh": (
                    "Natural Earth 1:50m 全球矢量国界底图、国家级历史人均GDP（1760–2022 Maddison）、历史人口（1760–2023 OWID）、"
                    "能源与电力结构（1900–2023 Energy Institute/OWID）、制造业增加值/研发投入/港口吞吐量（1960–2024 世界银行）、"
                    "联合国工业发展组织 UNIDO 中高技术制造与 INDSTAT 行业结构（1990–2024）、全球3.5万座发电厂实证详情（WRI）"
                    "及 UN Comtrade 双边 HS 编码真实贸易流（2010 vs 2023）均直接由公开权威数据源自动化采集。"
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

    WEB_PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    vec_out_path = WEB_PUBLIC_DATA_DIR / "vectormap.json"
    plants_out_path = WEB_PUBLIC_DATA_DIR / "power_plants.json"
    atlas_out_path = WEB_PUBLIC_DATA_DIR / "atlas.json"
    audit_web_path = WEB_PUBLIC_DATA_DIR / "audit_report.json"
    audit_root_path = DATA_DIR / "audit_report.json"

    legacy_hex = WEB_PUBLIC_DATA_DIR / "hexgrid.json"
    if legacy_hex.exists():
        legacy_hex.unlink()

    vec_payload = {
        "meta": vec_meta,
        "countries": vec_countries,
        "power_nodes": power_nodes,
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
        "comtrade": comtrade_payload,
    }

    vec_out_path.write_text(json.dumps(vec_payload, separators=(",", ":")), encoding="utf-8")
    plants_out_path.write_text(
        json.dumps(vec_data["power_plants_payload"], ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    atlas_out_path.write_text(json.dumps(atlas_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    audit_text = json.dumps(audit_report, ensure_ascii=False, indent=2)
    audit_web_path.write_text(audit_text, encoding="utf-8")
    audit_root_path.write_text(audit_text, encoding="utf-8")

    print(
        f"[Done] Wrote vectormap.json ({vec_out_path.stat().st_size / 1024:.1f} KB), "
        f"power_plants.json ({plants_out_path.stat().st_size / 1024:.1f} KB), "
        f"atlas.json ({atlas_out_path.stat().st_size / 1024:.1f} KB), "
        f"audit_report.json in {audit_report['pipeline_duration_sec']}s."
    )
    print(
        f"       Audit status: {audit_report['status']} | Territories: {vec_meta['territory_count']} "
        f"| Polygons: {vec_meta['polygon_count']} | Hubs: {len(enriched_hubs)} | Arcs: {len(arcs_out)}"
    )
    return audit_report


if __name__ == "__main__":
    reconcile_all()
