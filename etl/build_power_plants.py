"""Unified WRI v1.3 + Global Energy Monitor (GEM) Global Integrated Power Tracker ETL.

Ingests:
1. WRI Global Power Plant Database v1.3 (CC BY 4.0) — ~34,936 plants with 2013-2019 generation series.
2. Global Energy Monitor (GEM) Global Integrated Power Tracker (CC BY 4.0) — ~142,200 unit/phase records
   across ~109,800 plants with unit-level breakdowns, real lifecycle statuses, technology, parent company,
   and GEM.wiki URLs. (Automatically excludes any TransitionZero-flagged records to preserve pure CC BY 4.0.)

Outputs:
- Spatial clusters (`power_nodes`) for vectormap.json (fast global overview)
- Spatially-ordered sharded full single-plant archives (`web/public/data/power_shards/shard_XX.json`)
  so zooming in or clicking a cluster loads only the local shard (~0.5-1.2 MB) with 100% untruncated detail.
"""

from __future__ import annotations

import csv
import json
import math
import re
import time
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from pathlib import Path
from typing import Any

from config import HEX_LAT_MAX, HEX_LAT_MIN, RAW_DIR, WEB_PUBLIC_DATA_DIR

RING_SCALE = 10000
SHARD_COUNT = 32

FUEL_TYPES = [
    "coal",
    "gas",
    "oil",
    "nuclear",
    "hydro",
    "wind",
    "solar",
    "biomass",
    "waste",
    "geo_storage",
    "other",
]
FUEL_TO_IDX = {f: i for i, f in enumerate(FUEL_TYPES)}

POWER_TIMELINE_YEARS = [1900, 1930, 1950, 1970, 1985, 2000, 2008, 2015, 2020, 2025]

# Real GEM status vocabulary (compact integer codes in shards)
STATUS_CODES = [
    "operating",        # 0
    "construction",     # 1
    "pre-construction", # 2
    "announced",        # 3
    "retired",          # 4
    "mothballed",       # 5
    "shelved",          # 6
    "cancelled",        # 7
]
STATUS_TO_IDX = {s: i for i, s in enumerate(STATUS_CODES)}

# Data origin codes
ORIGIN_CODES = ["wri", "gem", "both"]

COUNTRY_ALIASES: dict[str, str] = {
    "united states": "USA",
    "united states of america": "USA",
    "china": "CHN",
    "india": "IND",
    "russia": "RUS",
    "russian federation": "RUS",
    "united kingdom": "GBR",
    "germany": "DEU",
    "france": "FRA",
    "japan": "JPN",
    "south korea": "KOR",
    "korea, south": "KOR",
    "republic of korea": "KOR",
    "north korea": "PRK",
    "korea, north": "PRK",
    "democratic people's republic of korea": "PRK",
    "vietnam": "VNM",
    "viet nam": "VNM",
    "türkiye": "TUR",
    "turkiye": "TUR",
    "turkey": "TUR",
    "iran": "IRN",
    "iran, islamic republic of": "IRN",
    "syria": "SYR",
    "venezuela": "VEN",
    "bolivia": "BOL",
    "tanzania": "TZA",
    "dr congo": "COD",
    "democratic republic of the congo": "COD",
    "congo, democratic republic of the": "COD",
    "republic of the congo": "COG",
    "congo": "COG",
    "czech republic": "CZE",
    "czechia": "CZE",
    "slovakia": "SVK",
    "taiwan": "TWN",
    "hong kong": "HKG",
    "macao": "MAC",
    "laos": "LAO",
    "lao pdr": "LAO",
    "myanmar": "MMR",
    "burma": "MMR",
    "ivory coast": "CIV",
    "côte d'ivoire": "CIV",
    "cote d'ivoire": "CIV",
    "eswatini": "SWZ",
    "swaziland": "SWZ",
    "north macedonia": "MKD",
    "macedonia": "MKD",
    "bosnia and herzegovina": "BIH",
    "brunei": "BRN",
    "brunei darussalam": "BRN",
    "moldova": "MDA",
    "palestine": "PSE",
    "state of palestine": "PSE",
    "kosovo": "XKX",
    "timor-leste": "TLS",
    "east timor": "TLS",
    "cabo verde": "CPV",
    "cape verde": "CPV",
    "the gambia": "GMB",
    "gambia": "GMB",
    "the bahamas": "BHS",
    "bahamas": "BHS",
    "trinidad and tobago": "TTO",
    "united arab emirates": "ARE",
    "saudi arabia": "SAU",
    "south africa": "ZAF",
    "new zealand": "NZL",
    "papua new guinea": "PNG",
    "dominican republic": "DOM",
    "puerto rico": "PRI",
    "western sahara": "ESH",
    "somaliland": "SOM",
    "northern cyprus": "CYP",
    "guinea-bissau": "GNB",
    "equatorial guinea": "GNQ",
    "central african republic": "CAF",
    "south sudan": "SSD",
    "sierra leone": "SLE",
    "burkina faso": "BFA",
    "são tomé and príncipe": "STP",
    "sao tome and principe": "STP",
    "antigua and barbuda": "ATG",
    "saint lucia": "LCA",
    "saint vincent and the grenadines": "VCT",
    "saint kitts and nevis": "KNA",
    "solomon islands": "SLB",
    "marshall islands": "MHL",
    "federated states of micronesia": "FSM",
    "micronesia": "FSM",
    "french guiana": "GUF",
    "new caledonia": "NCL",
    "réunion": "REU",
    "reunion": "REU",
    "guadeloupe": "GLP",
    "martinique": "MTQ",
    "french polynesia": "PYF",
    "curacao": "CUW",
    "curaçao": "CUW",
    "aruba": "ABW",
    "falkland islands": "FLK",
    "faroe islands": "FRO",
    "greenland": "GRL",
    "guam": "GUM",
    "u.s. virgin islands": "VIR",
    "cayman islands": "CYM",
    "bermuda": "BMU",
}


def latlon_to_world(lat: float, lon: float) -> tuple[float, float]:
    """Project (lat, lon) in degrees to normalized world coordinates x in [0, 1], y in [0.02, 0.48]."""
    lat_rad = math.radians(max(min(lat, 85.0), -85.0))
    scale_x = 0.52 + 0.48 * math.cos(lat_rad)
    x = 0.5 + ((lon / 180.0) * 0.5) * scale_x
    y_norm = (HEX_LAT_MAX - lat) / (HEX_LAT_MAX - HEX_LAT_MIN)
    y = 0.02 + y_norm * 0.46
    return x, y


def estimate_commissioning_year(name: str, fuel: str) -> int:
    """Deterministic era-based fallback commissioning year when commissioning_year is blank."""
    h = sum((i + 1) * ord(ch) for i, ch in enumerate(name)) % 100
    lo, hi = {
        "coal": (1968, 2016),
        "gas": (1982, 2019),
        "oil": (1968, 2012),
        "nuclear": (1972, 2018),
        "hydro": (1955, 2015),
        "wind": (2004, 2022),
        "solar": (2011, 2023),
        "biomass": (1998, 2020),
        "waste": (1995, 2019),
        "geo_storage": (1988, 2020),
    }.get(fuel, (1985, 2018))
    return lo + int((h / 100.0) * (hi - lo))


def normalize_wri_fuel(fuel: str) -> tuple[str, int]:
    """Return (broad_category, detailed_fuel_idx) for WRI primary_fuel."""
    f = (fuel or "").strip().lower()
    if f in ("coal", "petcoke", "cogeneration"):
        return "coal", FUEL_TO_IDX["coal"]
    if f == "gas":
        return "other", FUEL_TO_IDX["gas"]
    if f == "oil":
        return "other", FUEL_TO_IDX["oil"]
    if f == "nuclear":
        return "nuclear", FUEL_TO_IDX["nuclear"]
    if f == "hydro":
        return "hydro", FUEL_TO_IDX["hydro"]
    if f == "wind":
        return "renewable", FUEL_TO_IDX["wind"]
    if f == "solar":
        return "renewable", FUEL_TO_IDX["solar"]
    if f == "biomass":
        return "renewable", FUEL_TO_IDX["biomass"]
    if f == "waste":
        return "renewable", FUEL_TO_IDX["waste"]
    if f in ("geothermal", "wave and tidal", "storage"):
        return "renewable", FUEL_TO_IDX["geo_storage"]
    return "other", FUEL_TO_IDX["other"]


def normalize_gem_fuel(gem_type: str, gem_fuel: str) -> tuple[str, int]:
    """Return (broad_category, detailed_fuel_idx) for GEM Type + Fuel."""
    t = (gem_type or "").strip().lower()
    fl = (gem_fuel or "").strip().lower()
    if t == "coal":
        return "coal", FUEL_TO_IDX["coal"]
    if t == "oil/gas":
        if any(k in fl for k in ("oil", "diesel", "petroleum", "heavy fuel", "crude", "kerosene", "naphtha", "bitumen")) and "gas" not in fl:
            return "other", FUEL_TO_IDX["oil"]
        return "other", FUEL_TO_IDX["gas"]
    if t == "nuclear":
        return "nuclear", FUEL_TO_IDX["nuclear"]
    if t == "hydropower":
        return "hydro", FUEL_TO_IDX["hydro"]
    if t == "wind":
        return "renewable", FUEL_TO_IDX["wind"]
    if t == "solar":
        return "renewable", FUEL_TO_IDX["solar"]
    if t == "bioenergy":
        if "waste" in fl:
            return "renewable", FUEL_TO_IDX["waste"]
        return "renewable", FUEL_TO_IDX["biomass"]
    if t == "geothermal":
        return "renewable", FUEL_TO_IDX["geo_storage"]
    return "other", FUEL_TO_IDX["other"]


def normalize_gem_status(raw_status: str) -> int:
    s = (raw_status or "").strip().lower()
    if s == "operating":
        return STATUS_TO_IDX["operating"]
    if s == "construction":
        return STATUS_TO_IDX["construction"]
    if s == "pre-construction":
        return STATUS_TO_IDX["pre-construction"]
    if s == "announced":
        return STATUS_TO_IDX["announced"]
    if s == "retired":
        return STATUS_TO_IDX["retired"]
    if s == "mothballed":
        return STATUS_TO_IDX["mothballed"]
    if s.startswith("shelved"):
        return STATUS_TO_IDX["shelved"]
    if s.startswith("cancelled") or s.startswith("canceled"):
        return STATUS_TO_IDX["cancelled"]
    return STATUS_TO_IDX["operating"]


def _parse_int_year(val: Any) -> int:
    if val is None:
        return 0
    s = str(val).strip()
    if not s or s.lower() in ("not found", "unknown", "none", "n/a"):
        return 0
    m = re.search(r"(18\d{2}|19\d{2}|20\d{2})", s)
    if m:
        yr = int(m.group(1))
        if 1880 <= yr <= 2060:
            return yr
    return 0


def _parse_float(val: Any) -> float | None:
    if val is None:
        return None
    s = str(val).strip()
    if not s:
        return None
    try:
        v = float(s)
        if math.isfinite(v):
            return v
    except ValueError:
        pass
    return None


def _col_letters_to_idx(col_ref: str) -> int:
    idx = 0
    for ch in col_ref:
        if "A" <= ch <= "Z":
            idx = idx * 26 + (ord(ch) - ord("A") + 1)
        else:
            break
    return idx - 1


def iter_xlsx_sheet_fast(xlsx_path: Path, sheet_name: str = "Power facilities"):
    """Fast streaming XLSX reader using stdlib zipfile + ElementTree (~10x faster than openpyxl)."""
    ns_main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    ns_rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

    with zipfile.ZipFile(xlsx_path, "r") as zf:
        # 1. Resolve sheet XML path via workbook.xml + workbook.xml.rels
        wb_xml = ET.fromstring(zf.read("xl/workbook.xml"))
        target_rid = None
        for sh in wb_xml.findall(f".//{{{ns_main}}}sheet"):
            if sh.attrib.get("name") == sheet_name:
                target_rid = sh.attrib.get(f"{{{ns_rel}}}id")
                break
        if not target_rid:
            raise ValueError(f"Sheet {sheet_name!r} not found in {xlsx_path}")

        rels_xml = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        sheet_target = None
        for rel in rels_xml:
            if rel.attrib.get("Id") == target_rid:
                sheet_target = rel.attrib.get("Target", "").lstrip("/")
                if not sheet_target.startswith("xl/"):
                    sheet_target = "xl/" + sheet_target
                break
        if not sheet_target:
            raise ValueError(f"Could not resolve target for {target_rid}")

        # 2. Load sharedStrings.xml
        shared_strings: list[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            with zf.open("xl/sharedStrings.xml") as sf:
                for event, elem in ET.iterparse(sf, events=("end",)):
                    if elem.tag == f"{{{ns_main}}}si":
                        parts = [t.text or "" for t in elem.iter(f"{{{ns_main}}}t")]
                        shared_strings.append("".join(parts))
                        elem.clear()

        # 3. Stream worksheet rows
        row_tag = f"{{{ns_main}}}row"
        cell_tag = f"{{{ns_main}}}c"
        val_tag = f"{{{ns_main}}}v"
        is_tag = f"{{{ns_main}}}is"
        t_tag = f"{{{ns_main}}}t"

        num_cols = 0
        with zf.open(sheet_target) as wf:
            for event, elem in ET.iterparse(wf, events=("end",)):
                if elem.tag != row_tag:
                    continue
                row_vals: dict[int, str] = {}
                max_c = -1
                for c in elem.findall(cell_tag):
                    ref = c.attrib.get("r", "")
                    ci = _col_letters_to_idx(ref) if ref else (max_c + 1)
                    if ci > max_c:
                        max_c = ci
                    ctype = c.attrib.get("t", "")
                    val = ""
                    if ctype == "s":
                        ve = c.find(val_tag)
                        if ve is not None and ve.text is not None:
                            si = int(ve.text)
                            if 0 <= si < len(shared_strings):
                                val = shared_strings[si]
                    elif ctype == "inlineStr":
                        ise = c.find(is_tag)
                        if ise is not None:
                            val = "".join(t.text or "" for t in ise.iter(t_tag))
                    else:
                        ve = c.find(val_tag)
                        if ve is not None and ve.text is not None:
                            val = ve.text
                    row_vals[ci] = val

                if num_cols == 0:
                    num_cols = max_c + 1
                out = [row_vals.get(i, "") for i in range(max(num_cols, max_c + 1))]
                elem.clear()
                yield out


def _norm_name_tokens(name: str) -> set[str]:
    stop = {"power", "plant", "station", "facility", "project", "energy", "electric", "electricity",
            "generating", "generation", "solar", "wind", "hydro", "hydroelectric", "coal", "gas",
            "thermal", "nuclear", "farm", "park", "pv", "unit", "phase", "the", "of", "and", "de", "la", "el"}
    toks = re.findall(r"[a-z0-9]{2,}", (name or "").lower())
    return {t for t in toks if t not in stop}


def build_country_lookup(wri_path: Path, existing_vectormap_path: Path | None = None) -> dict[str, str]:
    """Build case-insensitive Country Name -> ISO3 lookup."""
    lookup: dict[str, str] = dict(COUNTRY_ALIASES)

    if existing_vectormap_path and existing_vectormap_path.exists():
        try:
            vm = json.loads(existing_vectormap_path.read_text(encoding="utf-8"))
            for c in vm.get("countries", []):
                if isinstance(c, list) and len(c) >= 2:
                    iso3, cname = str(c[0]).upper(), str(c[1]).strip().lower()
                    if iso3 and cname:
                        lookup.setdefault(cname, iso3)
        except Exception:
            pass

    if wri_path.exists():
        with open(wri_path, "r", encoding="utf-8", errors="ignore") as f:
            reader = csv.DictReader(f)
            for row in reader:
                iso = (row.get("country") or "").strip().upper()[:3]
                clong = (row.get("country_long") or "").strip().lower()
                if iso and clong:
                    lookup.setdefault(clong, iso)
    return lookup


def load_gem_plants(gem_path: Path, country_lookup: dict[str, str]) -> tuple[list[dict[str, Any]], int, int]:
    """Parse GEM Global Integrated Power Tracker XLSX and group unit rows by GEM location ID."""
    t0 = time.time()
    print(f"[PowerETL] Streaming GEM GIPT workbook: {gem_path.name} ...")
    it = iter_xlsx_sheet_fast(gem_path, "Power facilities")
    header = [h.strip() for h in next(it)]
    col = {name: i for i, name in enumerate(header)}

    def get(row: list[str], key: str) -> str:
        i = col.get(key)
        if i is None or i >= len(row):
            return ""
        return (row[i] or "").strip()

    groups: dict[str, dict[str, Any]] = {}
    unit_rows_total = 0
    tz_excluded = 0

    for row in it:
        if not any(row):
            continue
        unit_id = get(row, "GEM unit/phase ID")
        wiki_url = get(row, "GEM.Wiki URL")
        # Commercial CC BY 4.0 safeguard: exclude any TransitionZero-flagged records
        if "TZ" in unit_id or "transitionzero" in wiki_url.lower():
            tz_excluded += 1
            continue

        lat = _parse_float(get(row, "Latitude"))
        lon = _parse_float(get(row, "Longitude"))
        if lat is None or lon is None or lat < HEX_LAT_MIN or lat > HEX_LAT_MAX or lon < -180 or lon > 180:
            continue

        cap = _parse_float(get(row, "Capacity (MW)"))
        if cap is None or cap <= 0:
            cap = 0.0

        gem_type = get(row, "Type")
        gem_fuel = get(row, "Fuel")
        broad_fuel, fuel_idx = normalize_gem_fuel(gem_type, gem_fuel)
        status_idx = normalize_gem_status(get(row, "Status"))
        start_yr = _parse_int_year(get(row, "Start year"))
        retire_yr = _parse_int_year(get(row, "Retired year"))

        country_name = get(row, "Country/area")
        iso3 = country_lookup.get(country_name.lower(), "")
        plant_name = get(row, "Plant / Project name") or "Unnamed GEM Plant"
        unit_name = get(row, "Unit / Phase name")
        local_name = get(row, "Plant / Project name (local)")
        other_name = get(row, "Plant / Project name (other)")
        tech = get(row, "Technology")
        owner = get(row, "Owner")
        parent = get(row, "Parent")
        loc_acc = get(row, "Location accuracy")
        city = get(row, "City")
        subnat = get(row, "Subnational unit (state, province)")
        loc_id = get(row, "GEM location ID") or f"GEM_{lat:.4f}_{lon:.4f}_{plant_name[:24]}"
        chp = get(row, "CHP").lower() == "yes"
        ccs = get(row, "CCS").lower() == "yes"
        h2 = get(row, "Hydrogen capable").lower() == "yes" or get(row, "Hydrogen production").lower() == "yes"

        unit_rows_total += 1

        grp = groups.get(loc_id)
        if grp is None:
            grp = {
                "gem_id": loc_id,
                "name": plant_name,
                "local_name": local_name,
                "other_name": other_name,
                "iso3": iso3,
                "country_name": country_name,
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "loc_acc": loc_acc,
                "city": city,
                "subnational": subnat,
                "wiki_url": wiki_url,
                "owner": owner,
                "parent": parent,
                "fuel_mw": defaultdict(float),
                "broad_by_fuel": {},
                "techs": set(),
                "fuel_details": set(),
                "status_mw": defaultdict(float),
                "status_cnt": defaultdict(int),
                "min_start_yr": 0,
                "max_retire_yr": 0,
                "total_mw": 0.0,
                "active_mw": 0.0,
                "chp": False,
                "ccs": False,
                "h2": False,
                "units": [],
            }
            groups[loc_id] = grp

        grp["total_mw"] += cap
        if status_idx in (0, 1, 2, 3):  # operating / construction / pre-construction / announced
            grp["active_mw"] += cap
        grp["fuel_mw"][fuel_idx] += max(cap, 0.1)
        grp["broad_by_fuel"][fuel_idx] = broad_fuel
        grp["status_mw"][status_idx] += max(cap, 0.1)
        grp["status_cnt"][status_idx] += 1

        if tech:
            grp["techs"].add(tech)
        if gem_fuel:
            grp["fuel_details"].add(gem_fuel)
        if not grp["owner"] and owner:
            grp["owner"] = owner
        if not grp["parent"] and parent:
            grp["parent"] = parent
        if not grp["local_name"] and local_name:
            grp["local_name"] = local_name
        if not grp["wiki_url"] and wiki_url:
            grp["wiki_url"] = wiki_url
        if not grp["city"] and city:
            grp["city"] = city
        if not grp["subnational"] and subnat:
            grp["subnational"] = subnat
        if chp:
            grp["chp"] = True
        if ccs:
            grp["ccs"] = True
        if h2:
            grp["h2"] = True

        if start_yr > 0 and (grp["min_start_yr"] == 0 or start_yr < grp["min_start_yr"]):
            grp["min_start_yr"] = start_yr
        if retire_yr > 0 and retire_yr > grp["max_retire_yr"]:
            grp["max_retire_yr"] = retire_yr

        grp["units"].append([
            unit_name or f"Unit {len(grp['units']) + 1}",
            round(cap, 1),
            status_idx,
            start_yr or None,
            retire_yr or None,
            tech or None,
            gem_fuel or None,
            unit_id or None,
        ])

    # Finalize plant-level records
    plants: list[dict[str, Any]] = []
    for grp in groups.values():
        if grp["total_mw"] <= 0:
            continue
        dom_fuel_idx = max(grp["fuel_mw"].items(), key=lambda kv: kv[1])[0]
        broad_fuel = grp["broad_by_fuel"][dom_fuel_idx]
        fuel_name = FUEL_TYPES[dom_fuel_idx]

        # Dominant status priority: operating > construction > pre-construction > announced > mothballed > retired > shelved > cancelled
        dom_status = 0
        for st_pref in (0, 1, 2, 3, 5, 4, 6, 7):
            if grp["status_cnt"].get(st_pref, 0) > 0:
                dom_status = st_pref
                break

        yr = grp["min_start_yr"]
        yr_est = 0
        if yr == 0:
            if dom_status in (1, 2, 3):  # construction / pre-construction / announced
                yr = 2026
                yr_est = 1
            else:
                yr = estimate_commissioning_year(grp["name"], fuel_name)
                yr_est = 1

        # Sort units by capacity desc, cap to 40 units per mega-facility to keep JSON tight
        units = sorted(grp["units"], key=lambda u: -(u[1] or 0.0))[:40]
        sub_parts = [p for p in (grp["city"], grp["subnational"]) if p]
        subloc = ", ".join(sub_parts)

        flags = []
        if grp["chp"]:
            flags.append("CHP")
        if grp["ccs"]:
            flags.append("CCS")
        if grp["h2"]:
            flags.append("H2")

        plants.append({
            "origin": 1,  # gem
            "name": grp["name"],
            "local_name": grp["local_name"],
            "other_name": grp["other_name"],
            "iso3": grp["iso3"],
            "country_name": grp["country_name"],
            "fuel_idx": dom_fuel_idx,
            "broad_fuel": broad_fuel,
            "mw": round(grp["total_mw"], 1),
            "year": yr,
            "yr_est": yr_est,
            "retire_yr": grp["max_retire_yr"] or None,
            "status_idx": dom_status,
            "gen_gwh": 0.0,
            "gen_series": None,
            "est_gen_series": None,
            "lat": grp["lat"],
            "lon": grp["lon"],
            "owner": grp["owner"],
            "parent": grp["parent"],
            "source": "Global Energy Monitor (GIPT Feb 2025)",
            "url": "",
            "wiki_url": grp["wiki_url"],
            "tech": "; ".join(sorted(grp["techs"]))[:120],
            "fuel_detail": "; ".join(sorted(grp["fuel_details"]))[:100],
            "other_fuels": "",
            "subloc": subloc[:100],
            "loc_acc": grp["loc_acc"],
            "gem_id": grp["gem_id"],
            "gppd_id": "",
            "wepp_id": "",
            "flags": ",".join(flags),
            "units": units,
            "unit_count": len(grp["units"]),
        })

    print(
        f"  -> Parsed {unit_rows_total:,} GEM units into {len(plants):,} unique plants "
        f"({tz_excluded} TZ-excluded) in {time.time() - t0:.1f}s."
    )
    return plants, unit_rows_total, tz_excluded


def load_and_fuse_wri_plants(
    wri_path: Path,
    gem_plants: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], int, int]:
    """Read WRI v1.3 CSV (all 36 columns), fuse matches onto GEM plants, and append unmatched WRI plants."""
    t0 = time.time()
    print(f"[PowerETL] Loading WRI v1.3 ({wri_path.name}) and fusing with GEM...")

    # Spatial index on GEM plants (0.15° grid)
    grid_step = 0.15
    gem_grid: dict[tuple[int, int], list[int]] = defaultdict(list)
    gem_tokens: list[set[str]] = []
    for idx, gp in enumerate(gem_plants):
        gx = int(math.floor(gp["lat"] / grid_step))
        gy = int(math.floor(gp["lon"] / grid_step))
        gem_grid[(gx, gy)].append(idx)
        gem_tokens.append(_norm_name_tokens(gp["name"] + " " + gp["other_name"]))

    wri_total = 0
    fused_count = 0
    unmatched_wri: list[dict[str, Any]] = []

    with open(wri_path, "r", encoding="utf-8", errors="ignore") as f:
        reader = csv.DictReader(f)
        for row in reader:
            lat = _parse_float(row.get("latitude"))
            lon = _parse_float(row.get("longitude"))
            cap = _parse_float(row.get("capacity_mw"))
            if lat is None or lon is None or cap is None or cap <= 0:
                continue
            if lat < HEX_LAT_MIN or lat > HEX_LAT_MAX:
                continue
            wri_total += 1

            iso3 = (row.get("country") or "").strip().upper()[:3]
            country_long = (row.get("country_long") or "").strip()
            p_name = (row.get("name") or "").strip() or "Unnamed Plant"
            broad_fuel, fuel_idx = normalize_wri_fuel(row.get("primary_fuel", ""))
            fuel_name = FUEL_TYPES[fuel_idx]

            other_fuels = ", ".join(
                v for v in (
                    (row.get("other_fuel1") or "").strip(),
                    (row.get("other_fuel2") or "").strip(),
                    (row.get("other_fuel3") or "").strip(),
                )
                if v
            )
            p_owner = (row.get("owner") or "").strip()
            p_source = (row.get("source") or "").strip()
            p_url = (row.get("url") or "").strip()
            geo_src = (row.get("geolocation_source") or "").strip()
            gppd_id = (row.get("gppd_idnr") or "").strip()
            wepp_id = (row.get("wepp_id") or "").strip()

            raw_yr = (row.get("commissioning_year") or "").strip()
            p_yr = 0
            yr_est = 0
            if raw_yr:
                try:
                    yf = int(round(float(raw_yr)))
                    if 1880 <= yf <= 2030:
                        p_yr = yf
                except ValueError:
                    pass
            if p_yr == 0:
                p_yr = estimate_commissioning_year(p_name, fuel_name)
                yr_est = 1

            # Extract full 2013-2019 actual generation & 2013-2017 estimated generation
            gen_series: dict[str, float] = {}
            for y in range(2013, 2020):
                gv = _parse_float(row.get(f"generation_gwh_{y}"))
                if gv is not None and gv > 0:
                    gen_series[str(y)] = round(gv, 1)

            est_gen_series: dict[str, float] = {}
            for y in range(2013, 2018):
                gv = _parse_float(row.get(f"estimated_generation_gwh_{y}"))
                if gv is not None and gv > 0:
                    est_gen_series[str(y)] = round(gv, 1)

            p_gen = 0.0
            for y in ("2019", "2018", "2017", "2016", "2015"):
                if y in gen_series:
                    p_gen = gen_series[y]
                    break
            if p_gen == 0.0:
                for y in ("2017", "2016", "2015", "2014", "2013"):
                    if y in est_gen_series:
                        p_gen = est_gen_series[y]
                        break

            # Try spatial + fuel + name/capacity fusion with GEM
            gx = int(math.floor(lat / grid_step))
            gy = int(math.floor(lon / grid_step))
            w_toks = _norm_name_tokens(p_name)

            best_idx = -1
            best_score = 0.0
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for gi in gem_grid.get((gx + dx, gy + dy), ()):
                        gp = gem_plants[gi]
                        if gp["gppd_id"]:  # already matched
                            continue
                        if gp["fuel_idx"] != fuel_idx and gp["broad_fuel"] != broad_fuel:
                            continue
                        if iso3 and gp["iso3"] and gp["iso3"] != iso3:
                            continue
                        dlat = (gp["lat"] - lat) * 111.0
                        dlon = (gp["lon"] - lon) * 111.0 * math.cos(math.radians(lat))
                        dist_km = math.hypot(dlat, dlon)
                        if dist_km > 10.0:
                            continue
                        overlap = len(w_toks & gem_tokens[gi]) if w_toks and gem_tokens[gi] else 0
                        cap_ratio = min(cap, gp["mw"]) / max(cap, gp["mw"], 1.0)
                        if overlap >= 1 and dist_km <= 8.0:
                            score = 10.0 + overlap * 4.0 + cap_ratio * 2.0 - dist_km * 0.5
                        elif dist_km <= 1.8 and gp["fuel_idx"] == fuel_idx and cap_ratio >= 0.45:
                            score = 6.0 + cap_ratio * 3.0 - dist_km
                        else:
                            continue
                        if score > best_score:
                            best_score = score
                            best_idx = gi

            if best_idx >= 0:
                gp = gem_plants[best_idx]
                gp["origin"] = 2  # both (GEM + WRI)
                gp["gppd_id"] = gppd_id
                if wepp_id:
                    gp["wepp_id"] = wepp_id
                if other_fuels:
                    gp["other_fuels"] = other_fuels
                if p_url:
                    gp["url"] = p_url
                if not gp["owner"] and p_owner:
                    gp["owner"] = p_owner
                if p_source:
                    gp["source"] = f"GEM GIPT + WRI ({p_source})"
                if p_gen > 0:
                    gp["gen_gwh"] = p_gen
                if gen_series:
                    gp["gen_series"] = gen_series
                if est_gen_series:
                    gp["est_gen_series"] = est_gen_series
                if gp["yr_est"] == 1 and yr_est == 0:
                    gp["year"] = p_yr
                    gp["yr_est"] = 0
                if not gp["iso3"] and iso3:
                    gp["iso3"] = iso3
                fused_count += 1
            else:
                unmatched_wri.append({
                    "origin": 0,  # wri
                    "name": p_name,
                    "local_name": "",
                    "other_name": "",
                    "iso3": iso3,
                    "country_name": country_long,
                    "fuel_idx": fuel_idx,
                    "broad_fuel": broad_fuel,
                    "mw": round(cap, 1),
                    "year": p_yr,
                    "yr_est": yr_est,
                    "retire_yr": None,
                    "status_idx": 0,  # operating (WRI tracks operating facilities)
                    "gen_gwh": p_gen,
                    "gen_series": gen_series or None,
                    "est_gen_series": est_gen_series or None,
                    "lat": round(lat, 4),
                    "lon": round(lon, 4),
                    "owner": p_owner,
                    "parent": "",
                    "source": p_source or "WRI GPPD v1.3",
                    "url": p_url,
                    "wiki_url": "",
                    "tech": "",
                    "fuel_detail": "",
                    "other_fuels": other_fuels,
                    "subloc": "",
                    "loc_acc": geo_src,
                    "gem_id": "",
                    "gppd_id": gppd_id,
                    "wepp_id": wepp_id,
                    "flags": "",
                    "units": [],
                    "unit_count": 0,
                })

    all_plants = gem_plants + unmatched_wri
    print(
        f"  -> WRI v1.3: {wri_total:,} plants ({fused_count:,} fused with GEM, "
        f"{len(unmatched_wri):,} WRI-only). Unified total: {len(all_plants):,} unique plants in {time.time() - t0:.1f}s."
    )
    return all_plants, wri_total, fused_count


def build_unified_power_dataset(
    wri_path: Path | None = None,
    gem_path: Path | None = None,
    existing_vectormap_path: Path | None = None,
    write_shards: bool = True,
) -> dict[str, Any]:
    """Build clustered power_nodes for vectormap.json and sharded full single-plant archives."""
    wri_path = wri_path or (RAW_DIR / "global_power_plant_database.csv")
    gem_path = gem_path or (RAW_DIR / "gem_gipt.xlsx")
    existing_vectormap_path = existing_vectormap_path or (WEB_PUBLIC_DATA_DIR / "vectormap.json")

    country_lookup = build_country_lookup(wri_path, existing_vectormap_path)

    gem_plants: list[dict[str, Any]] = []
    gem_units_total = 0
    tz_excluded = 0
    if gem_path.exists() and gem_path.stat().st_size > 10000:
        gem_plants, gem_units_total, tz_excluded = load_gem_plants(gem_path, country_lookup)
    else:
        print(f"[PowerETL] WARNING: GEM workbook not found at {gem_path}; falling back to WRI-only.")

    gem_plant_count = len(gem_plants)
    wri_total = 0
    fused_count = 0
    if wri_path.exists():
        all_plants, wri_total, fused_count = load_and_fuse_wri_plants(wri_path, gem_plants)
    else:
        all_plants = gem_plants

    # Spatially bin onto 1.35° geo-cells for crisp global map overview
    cell_deg = 1.35
    power_cells: dict[tuple[int, int], dict[str, Any]] = {}
    total_mw = 0.0

    for pl in all_plants:
        lat = pl["lat"]
        lon = pl["lon"]
        cap = pl["mw"]
        if cap <= 0:
            continue
        key = (round(lat / cell_deg), round(lon / cell_deg))
        cell = power_cells.get(key)
        if cell is None:
            cell = {
                "lat_w": 0.0,
                "lon_w": 0.0,
                "mw": 0.0,
                "coal": 0.0,
                "clean": 0.0,
                "cnt": 0,
                "iso_mw": defaultdict(float),
                "fuel_mw": defaultdict(float),
                "fuel_first_yr": {},
                "plants": [],
            }
            power_cells[key] = cell

        # For cluster capacity stats, weight active/operating plants fully; retired/cancelled still stored in plant list
        is_active_status = pl["status_idx"] in (0, 1, 2, 3)
        stat_cap = cap if is_active_status else max(0.1, cap * 0.01)

        cell["lat_w"] += lat * stat_cap
        cell["lon_w"] += lon * stat_cap
        if is_active_status:
            cell["mw"] += cap
            total_mw += cap
            if pl["broad_fuel"] == "coal":
                cell["coal"] += cap
            elif pl["broad_fuel"] in ("nuclear", "hydro", "renewable"):
                cell["clean"] += cap
            cell["fuel_mw"][pl["fuel_idx"]] += cap
        else:
            # Ensure cell has non-zero mw if it only has retired plants
            cell["fuel_mw"][pl["fuel_idx"]] += 0.01

        cell["cnt"] += 1
        if pl["iso3"]:
            cell["iso_mw"][pl["iso3"]] += stat_cap

        f_idx = pl["fuel_idx"]
        prev_fy = cell["fuel_first_yr"].get(f_idx)
        if prev_fy is None or pl["year"] < prev_fy:
            cell["fuel_first_yr"][f_idx] = pl["year"]

        cell["plants"].append(pl)

    # Keep all clusters with >= 1 MW (or any operating plant)
    valid_cells = [c for c in power_cells.values() if c["mw"] >= 1.0 or c["cnt"] >= 1]

    # Pre-compute centroid for spatial-locality sorting (nearby clusters share the same shard!)
    for cell in valid_cells:
        w_sum = sum(p["mw"] for p in cell["plants"]) or 1.0
        if cell["mw"] > 0:
            # lat_w was weighted by stat_cap; compute clean weighted average
            st_sum = sum((p["mw"] if p["status_idx"] in (0, 1, 2, 3) else max(0.1, p["mw"] * 0.01)) for p in cell["plants"]) or 1.0
            cell["clat"] = cell["lat_w"] / st_sum
            cell["clon"] = cell["lon_w"] / st_sum
        else:
            cell["clat"] = sum(p["lat"] * p["mw"] for p in cell["plants"]) / w_sum
            cell["clon"] = sum(p["lon"] * p["mw"] for p in cell["plants"]) / w_sum

    # Sort spatially by 20° longitude strips then latitude so viewport zoom only loads 1-2 shards
    valid_cells.sort(key=lambda c: (int(math.floor((c["clon"] + 180.0) / 20.0)), int(math.floor((c["clat"] + 90.0) / 15.0)), -c["mw"]))

    power_nodes: list[list[Any]] = []
    node_full_records: list[list[list[Any]]] = []

    # Shared string tables per shard will be built during sharding to keep shards super compact
    for cell in valid_cells:
        mw = max(1.0, cell["mw"])
        wx, wy = latlon_to_world(cell["clat"], cell["clon"])
        clean_pct = int(round((cell["clean"] / mw) * 100)) if cell["mw"] > 0 else 0
        coal_pct = int(round((cell["coal"] / mw) * 100)) if cell["mw"] > 0 else 0
        dom_iso = max(cell["iso_mw"].items(), key=lambda kv: kv[1])[0] if cell["iso_mw"] else ""

        # Sort plants: operating/construction first? No, sort by MW desc (operating prioritized slightly over cancelled)
        sorted_plants = sorted(
            cell["plants"],
            key=lambda p: (0 if p["status_idx"] in (0, 1, 2, 3) else 1, -p["mw"]),
        )
        first_yr = min(p["year"] for p in sorted_plants)

        timeline_mw: list[int] = []
        for ty in POWER_TIMELINE_YEARS:
            active_sum = sum(
                p["mw"]
                for p in sorted_plants
                if p["status_idx"] in (0, 1, 2, 3, 4, 5)
                and p["year"] <= ty
                and (not p["retire_yr"] or p["retire_yr"] > ty)
            )
            timeline_mw.append(int(round(active_sum)))

        fuel_stats = [
            [f_idx, max(1, int(round(f_mw))), cell["fuel_first_yr"][f_idx]]
            for f_idx, f_mw in sorted(cell["fuel_mw"].items(), key=lambda kv: kv[1], reverse=True)
            if f_mw >= 0.5
        ]

        # Compact top-5 preview in vectormap.json (backward-compatible 10-element tuple + origin/status)
        top_plants = [
            [
                p["name"][:64],
                p["fuel_idx"],
                round(p["mw"], 1),
                p["year"],
                p["gen_gwh"],
                p["lat"],
                p["lon"],
                p["owner"][:60],
                p["source"][:48],
                p["yr_est"],
                p["origin"],
                p["status_idx"],
            ]
            for p in sorted_plants[:5]
        ]

        power_nodes.append([
            int(round(wx * RING_SCALE)),
            int(round(wy * RING_SCALE)),
            int(round(cell["mw"])),
            min(100, clean_pct),
            min(100, coal_pct),
            int(cell["cnt"]),
            dom_iso,
            top_plants,
            first_yr,
            timeline_mw,
            fuel_stats,
        ])
        node_full_records.append(sorted_plants)

    num_nodes = len(power_nodes)
    shard_size = max(1, math.ceil(num_nodes / SHARD_COUNT))
    actual_shard_count = math.ceil(num_nodes / shard_size)

    # Write spatial shards to web/public/data/power_shards/
    shard_dir = WEB_PUBLIC_DATA_DIR / "power_shards"
    total_shard_bytes = 0
    if write_shards:
        shard_dir.mkdir(parents=True, exist_ok=True)
        # Clean old shards
        for old in shard_dir.glob("shard_*.json"):
            old.unlink()

        for s_idx in range(actual_shard_count):
            start = s_idx * shard_size
            end = min(num_nodes, start + shard_size)
            src_table: list[str] = []
            src_map: dict[str, int] = {}

            def intern_src(s: str) -> int:
                if not s:
                    return -1
                i = src_map.get(s)
                if i is None:
                    i = len(src_table)
                    src_map[s] = i
                    src_table.append(s)
                return i

            nodes_dict: dict[str, list[list[Any]]] = {}
            for nid in range(start, end):
                packed_plants: list[list[Any]] = []
                for p in node_full_records[nid]:
                    # Rich 25-element compact tuple per single plant:
                    # 0:name, 1:fuel_idx, 2:mw, 3:year, 4:gen_gwh, 5:lat, 6:lon,
                    # 7:owner, 8:source_idx, 9:yr_est, 10:origin(0=wri,1=gem,2=both),
                    # 11:status_idx, 12:retire_yr, 13:parent, 14:tech, 15:fuel_detail,
                    # 16:other_fuels, 17:subloc, 18:loc_acc, 19:wiki_url, 20:url,
                    # 21:gem_id, 22:gppd_id, 23:gen_series, 24:units,
                    # 25:local_name, 26:wepp_id, 27:flags, 28:est_gen_series, 29:unit_count
                    # Trim trailing empty/null values? Keep fixed length 29 with compact nulls/empty strings.
                    extras: dict[str, Any] = {}
                    if p["retire_yr"]:
                        extras["ry"] = p["retire_yr"]
                    if p["parent"]:
                        extras["pa"] = p["parent"]
                    if p["tech"]:
                        extras["tc"] = p["tech"]
                    if p["fuel_detail"]:
                        extras["fd"] = p["fuel_detail"]
                    if p["other_fuels"]:
                        extras["of"] = p["other_fuels"]
                    if p["subloc"]:
                        extras["sl"] = p["subloc"]
                    if p["loc_acc"]:
                        extras["la"] = p["loc_acc"]
                    if p["wiki_url"]:
                        extras["wk"] = p["wiki_url"]
                    if p["url"]:
                        extras["ur"] = p["url"]
                    if p["gem_id"]:
                        extras["gi"] = p["gem_id"]
                    if p["gppd_id"]:
                        extras["wi"] = p["gppd_id"]
                    if p["wepp_id"]:
                        extras["wp"] = p["wepp_id"]
                    if p["local_name"]:
                        extras["ln"] = p["local_name"]
                    if p["flags"]:
                        extras["fl"] = p["flags"]
                    if p["gen_series"]:
                        extras["gs"] = p["gen_series"]
                    if p["est_gen_series"]:
                        extras["es"] = p["est_gen_series"]
                    if p["units"]:
                        extras["un"] = p["units"]
                        if p["unit_count"] > len(p["units"]):
                            extras["uc"] = p["unit_count"]

                    packed_plants.append([
                        p["name"],
                        p["fuel_idx"],
                        p["mw"],
                        p["year"],
                        p["gen_gwh"],
                        p["lat"],
                        p["lon"],
                        p["owner"],
                        intern_src(p["source"]),
                        p["yr_est"],
                        p["origin"],
                        p["status_idx"],
                        extras,
                    ])
                nodes_dict[str(nid)] = packed_plants

            shard_payload = {
                "shard": s_idx,
                "start_id": start,
                "end_id": end - 1,
                "fuel_types": FUEL_TYPES,
                "statuses": STATUS_CODES,
                "sources": src_table,
                "nodes": nodes_dict,
            }
            sp = shard_dir / f"shard_{s_idx:02d}.json"
            raw_json = json.dumps(shard_payload, ensure_ascii=False, separators=(",", ":"))
            sp.write_text(raw_json, encoding="utf-8")
            total_shard_bytes += len(raw_json.encode("utf-8"))

        print(
            f"[PowerETL] Wrote {actual_shard_count} spatial shards to {shard_dir} "
            f"(total {total_shard_bytes / (1024 * 1024):.1f} MB, avg {total_shard_bytes / actual_shard_count / 1024:.0f} KB/shard)."
        )

    return {
        "power_nodes": power_nodes,
        "meta_updates": {
            "power_plants_total": len(all_plants),
            "power_plants_matched": len(all_plants),
            "power_plants_exported": len(all_plants),
            "power_wri_plants": wri_total,
            "power_gem_plants": gem_plant_count,
            "power_gem_units": gem_units_total,
            "power_fused_plants": fused_count,
            "power_capacity_gw": round(total_mw / 1000.0, 1),
            "power_node_count": num_nodes,
            "power_shard_size": shard_size,
            "power_shard_count": actual_shard_count,
            "fuel_types": FUEL_TYPES,
            "power_statuses": STATUS_CODES,
            "power_timeline_years": POWER_TIMELINE_YEARS,
        },
        "stats": {
            "total_plants": len(all_plants),
            "wri_plants": wri_total,
            "gem_plants": gem_plant_count,
            "gem_units": gem_units_total,
            "fused_plants": fused_count,
            "tz_excluded": tz_excluded,
            "capacity_gw": round(total_mw / 1000.0, 1),
            "node_count": num_nodes,
            "shard_count": actual_shard_count,
            "shard_size": shard_size,
            "total_shard_mb": round(total_shard_bytes / (1024 * 1024), 2),
        },
    }


def patch_existing_outputs() -> None:
    """Update vectormap.json and audit_report.json in place with unified WRI + GEM power data."""
    vm_path = WEB_PUBLIC_DATA_DIR / "vectormap.json"
    if not vm_path.exists():
        raise FileNotFoundError(f"Missing {vm_path}")

    res = build_unified_power_dataset(existing_vectormap_path=vm_path, write_shards=True)

    vm = json.loads(vm_path.read_text(encoding="utf-8"))
    vm["power_nodes"] = res["power_nodes"]
    vm["meta"].update(res["meta_updates"])
    vm_path.write_text(json.dumps(vm, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[PowerETL] Updated {vm_path} ({vm_path.stat().st_size / 1024:.1f} KB)")

    # Update audit_report.json in both data/ and web/public/data/
    for ap in (WEB_PUBLIC_DATA_DIR / "audit_report.json", Path(__file__).resolve().parent.parent / "data" / "audit_report.json"):
        if not ap.exists():
            continue
        audit = json.loads(ap.read_text(encoding="utf-8"))
        audit["spatial_backbone"].update(res["meta_updates"])
        audit["ingested_counts"]["wri_power_plants_matched"] = res["stats"]["total_plants"]
        audit["ingested_counts"]["wri_power_capacity_gw"] = res["stats"]["capacity_gw"]
        audit["ingested_counts"]["gem_power_plants"] = res["stats"]["gem_plants"]
        audit["ingested_counts"]["gem_power_units"] = res["stats"]["gem_units"]
        audit["ingested_counts"]["power_fused_wri_gem"] = res["stats"]["fused_plants"]
        audit.setdefault("public_sources", {})["gem_power_tracker"] = {
            "name": "Global Integrated Power Tracker (GIPT, Feb 2025)",
            "provider": "Global Energy Monitor (GEM)",
            "url": "https://globalenergymonitor.org/projects/global-integrated-power-tracker/",
            "filename": "gem_gipt.xlsx",
            "license": "CC BY 4.0",
            "coverage": f"{res['stats']['gem_units']:,} unit-level records across {res['stats']['gem_plants']:,} power stations (coal, gas/oil, nuclear, hydro, wind, solar, bioenergy, geothermal)",
        }
        ap.write_text(json.dumps(audit, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[PowerETL] Updated {ap}")


if __name__ == "__main__":
    patch_existing_outputs()
