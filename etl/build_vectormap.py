"""Build crisp Natural Earth 1:50m projected vector country polygons & WRI power plant spatial clusters."""

from __future__ import annotations

import csv
import json
import math
from pathlib import Path
from typing import Any

from shapely.geometry import MultiPolygon, Polygon, shape

from config import HEX_LAT_MAX, HEX_LAT_MIN, RAW_DIR


def latlon_to_world(lat: float, lon: float) -> tuple[float, float]:
    """Project (lat, lon) in degrees to normalized world coordinates x in [0, 1], y in [0.02, 0.48]."""
    lat_rad = math.radians(max(min(lat, 85.0), -85.0))
    scale_x = 0.52 + 0.48 * math.cos(lat_rad)
    x = 0.5 + ((lon / 180.0) * 0.5) * scale_x
    y_norm = (HEX_LAT_MAX - lat) / (HEX_LAT_MAX - HEX_LAT_MIN)
    y = 0.02 + y_norm * 0.46
    return x, y


def normalize_iso3(props: dict[str, Any]) -> tuple[str, str]:
    iso3 = props.get("ISO_A3") or props.get("ADM0_A3") or ""
    name = props.get("NAME") or props.get("ADMIN") or iso3
    if iso3 == "-99" or not iso3:
        iso3 = props.get("ADM0_A3") or props.get("SOV_A3") or "UNK"
    if name == "France":
        iso3 = "FRA"
    elif name == "Norway":
        iso3 = "NOR"
    elif name == "Taiwan":
        iso3 = "TWN"
    elif name == "Kosovo":
        iso3 = "XKX"
    elif name == "Somaliland":
        iso3 = "SOM"
    elif name == "N. Cyprus":
        iso3 = "CYP"
    return iso3, name


RING_SCALE = 10000


def project_ring_delta(coords: Any) -> tuple[list[int], list[float]]:
    """Project polygon exterior ring into compact flat delta-encoded integers [x0, y0, dx1, dy1, ...].
    Scale=10000 gives ~3.6 km precision across the globe at 3.5x smaller JSON size.
    """
    pts: list[tuple[int, int]] = []
    minx, miny, maxx, maxy = 1.0, 1.0, 0.0, 0.0
    prev_x = None
    prev_y = None
    for pt in coords:
        lon, lat = pt[0], pt[1]
        if lat < HEX_LAT_MIN - 2.0 or lat > HEX_LAT_MAX + 4.0:
            lat = max(HEX_LAT_MIN, min(HEX_LAT_MAX, lat))
        wx, wy = latlon_to_world(lat, lon)
        ix = int(round(wx * RING_SCALE))
        iy = int(round(wy * RING_SCALE))
        if prev_x is not None and ix == prev_x and iy == prev_y:
            continue
        pts.append((ix, iy))
        fx, fy = ix / RING_SCALE, iy / RING_SCALE
        if fx < minx:
            minx = fx
        if fx > maxx:
            maxx = fx
        if fy < miny:
            miny = fy
        if fy > maxy:
            maxy = fy
        prev_x, prev_y = ix, iy

    if len(pts) < 3:
        return [], [minx, miny, maxx, maxy]

    flat: list[int] = [pts[0][0], pts[0][1]]
    for i in range(1, len(pts)):
        flat.append(pts[i][0] - pts[i - 1][0])
        flat.append(pts[i][1] - pts[i - 1][1])
    return flat, [minx, miny, maxx, maxy]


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

# Annual timeline checkpoints for 60fps dynamic power-grid animation across 1760–2025
POWER_TIMELINE_YEARS = [1900, 1930, 1950, 1970, 1985, 2000, 2008, 2015, 2020, 2025]

# (typical_build_years, typical_technical_lifetime, default_mid_year_when_missing)
FUEL_LIFECYCLE: dict[str, tuple[int, int, int]] = {
    "coal": (3, 45, 1995),
    "gas": (2, 35, 2003),
    "oil": (2, 35, 1986),
    "nuclear": (6, 50, 1984),
    "hydro": (5, 80, 1978),
    "wind": (2, 28, 2013),
    "solar": (1, 28, 2016),
    "biomass": (2, 30, 2008),
    "waste": (2, 30, 2009),
    "geo_storage": (3, 35, 2005),
    "other": (2, 35, 2002),
}


def estimate_commissioning_year(name: str, fuel_name: str) -> int:
    """Deterministic era-based fallback commissioning year when WRI commissioning_year is blank."""
    _, _, base_yr = FUEL_LIFECYCLE.get(fuel_name, (2, 35, 2000))
    # Stable small spread (-6..+6 yrs) derived from plant name so clusters grow organically over time
    h = sum(ord(ch) * (i + 1) for i, ch in enumerate(name)) % 13 - 6
    return max(1920, min(2021, base_yr + h))


def normalize_detailed_fuel(raw: str) -> tuple[str, int]:
    """Return (broad_category, detailed_fuel_idx) for WRI primary_fuel."""
    f = (raw or "").strip().lower()
    if f in ("coal", "petcoke"):
        return "coal", FUEL_TO_IDX["coal"]
    if f == "gas":
        return "oil_gas", FUEL_TO_IDX["gas"]
    if f in ("oil", "cogeneration"):
        return "oil_gas", FUEL_TO_IDX["oil"]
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
    if f in ("geothermal", "storage", "wave and tidal"):
        return "renewable", FUEL_TO_IDX["geo_storage"]
    return "other", FUEL_TO_IDX["other"]


def build_vector_map() -> dict[str, Any]:
    """Build Natural Earth 50m projected vector polygons and spatially binned WRI power clusters."""
    ne_path = RAW_DIR / "ne_50m_admin_0_countries.geojson"
    gppd_path = RAW_DIR / "global_power_plant_database.csv"

    print("[VectorMap] Loading Natural Earth 1:50m Admin-0 vector polygons...")
    geo = json.loads(ne_path.read_text(encoding="utf-8"))

    countries_vec: list[dict[str, Any]] = []
    total_rings = 0
    total_vertices = 0

    for feat in geo["features"]:
        props = feat.get("properties", {})
        iso3, name = normalize_iso3(props)
        if iso3 == "ATA":
            continue

        geom = shape(feat["geometry"])
        # 0.085 deg (~9 km) preserves crisp 1:50m coastlines while keeping standalone HTML compact
        simp = geom.simplify(0.085, preserve_topology=True)
        polys: list[Polygon] = []
        if isinstance(simp, Polygon):
            polys = [simp]
        elif isinstance(simp, MultiPolygon):
            polys = list(simp.geoms)

        drings: list[list[int]] = []
        minx, miny, maxx, maxy = 1.0, 1.0, 0.0, 0.0
        for poly in polys:
            if poly.area < 0.018:
                if iso3 not in ("SGP", "HKG", "MAC", "BHR", "MLT", "LUX"):
                    continue
            flat, rb = project_ring_delta(poly.exterior.coords)
            if len(flat) >= 6:
                drings.append(flat)
                total_rings += 1
                total_vertices += len(flat) // 2
                minx = min(minx, rb[0])
                miny = min(miny, rb[1])
                maxx = max(maxx, rb[2])
                maxy = max(maxy, rb[3])

        if not drings:
            continue

        countries_vec.append(
            {
                "iso3": iso3,
                "name": name,
                "bbox": [round(minx, 4), round(miny, 4), round(maxx, 4), round(maxy, 4)],
                "drings": drings,
            }
        )

    print(
        f"[VectorMap] Projected {len(countries_vec)} vector territories "
        f"({total_rings:,} polygons, {total_vertices:,} vertices, delta-encoded)."
    )

    # Spatially bin ~35,000 real WRI power plants onto crisp 1.35° geo-cells for the Energy Transition lens,
    # retaining top-5 preview in vectormap.json and full 34k archive in lazy-loaded power_plants.json.
    power_cells: dict[tuple[int, int], dict[str, Any]] = {}
    plants_total = 0
    plants_matched = 0
    total_mw = 0.0

    if gppd_path.exists():
        print("[VectorMap] Binning WRI Global Power Plant Database into spatial energy nodes...")
        cell_deg = 1.35
        with open(gppd_path, "r", encoding="utf-8", errors="ignore") as f:
            reader = csv.DictReader(f)
            for row in reader:
                try:
                    lat = float(row["latitude"])
                    lon = float(row["longitude"])
                    cap = float(row["capacity_mw"])
                except (ValueError, KeyError, TypeError):
                    continue
                if lat < HEX_LAT_MIN or lat > HEX_LAT_MAX or cap <= 0:
                    continue
                plants_total += 1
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
                        "iso_mw": {},
                        "fuel_mw": {},
                        "fuel_first_yr": {},
                        "plants": [],
                    }
                    power_cells[key] = cell
                cell["lat_w"] += lat * cap
                cell["lon_w"] += lon * cap
                cell["mw"] += cap
                cell["cnt"] += 1
                broad_fuel, fuel_idx = normalize_detailed_fuel(row.get("primary_fuel", ""))
                fuel_name = FUEL_TYPES[fuel_idx]
                if broad_fuel == "coal":
                    cell["coal"] += cap
                elif broad_fuel in ("nuclear", "hydro", "renewable"):
                    cell["clean"] += cap

                iso = (row.get("country") or "").strip().upper()[:3]
                if iso:
                    cell["iso_mw"][iso] = cell["iso_mw"].get(iso, 0.0) + cap

                p_name = (row.get("name") or "").strip()[:48] or "Unnamed Plant"
                p_owner = (row.get("owner") or "").strip()[:36]
                p_source = (row.get("source") or "").strip()[:40]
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

                cell["fuel_mw"][fuel_idx] = cell["fuel_mw"].get(fuel_idx, 0.0) + cap
                prev_fy = cell["fuel_first_yr"].get(fuel_idx)
                if prev_fy is None or p_yr < prev_fy:
                    cell["fuel_first_yr"][fuel_idx] = p_yr

                p_gen = 0.0
                for gcol in (
                    "generation_gwh_2019",
                    "generation_gwh_2018",
                    "generation_gwh_2017",
                    "estimated_generation_gwh_2017",
                    "estimated_generation_gwh_2016",
                ):
                    raw_g = (row.get(gcol) or "").strip()
                    if raw_g:
                        try:
                            gv = float(raw_g)
                            if gv > 0:
                                p_gen = round(gv, 1)
                                break
                        except ValueError:
                            pass

                cell["plants"].append((cap, p_name, fuel_idx, p_yr, p_gen, round(lat, 3), round(lon, 3), p_owner, p_source, yr_est))
                plants_matched += 1
                total_mw += cap

    # Keep all clusters >= 5 MW (maximizes coverage for smaller/developing countries)
    valid_cells = [c for c in power_cells.values() if c["mw"] >= 5.0]
    valid_cells.sort(key=lambda c: int(round(c["mw"])))

    # Deduplicate source strings for compact power_plants.json
    source_table: list[str] = []
    source_to_idx: dict[str, int] = {}

    def get_source_idx(src: str) -> int:
        if not src:
            return -1
        idx = source_to_idx.get(src)
        if idx is None:
            idx = len(source_table)
            source_to_idx[src] = idx
            source_table.append(src)
        return idx

    # Compact power node tuples for vectormap.json:
    # [x*10000, y*10000, mw_int, clean_pct, coal_pct, count, iso3, top5_plants, first_yr, timeline_mw_10, fuel_stats]
    # where fuel_stats = [[fuel_idx, mw_int, first_yr], ...]
    # Full plant list per node for lazy-loaded power_plants.json:
    # [[name, fuel_idx, mw_int, year, gen_gwh, lat, lon, owner, source_idx, yr_est], ...]
    power_nodes: list[list[Any]] = []
    all_cluster_plants: list[list[list[Any]]] = []
    detailed_plants_preview = 0
    detailed_plants_full = 0

    for cell in valid_cells:
        mw = cell["mw"]
        clat = cell["lat_w"] / mw
        clon = cell["lon_w"] / mw
        wx, wy = latlon_to_world(clat, clon)
        clean_pct = int(round((cell["clean"] / mw) * 100))
        coal_pct = int(round((cell["coal"] / mw) * 100))
        dom_iso = max(cell["iso_mw"].items(), key=lambda kv: kv[1])[0] if cell["iso_mw"] else ""

        sorted_plants = sorted(cell["plants"], key=lambda p: p[0], reverse=True)
        first_yr = min(p[3] for p in sorted_plants)

        # Compute cumulative active operating MW at each timeline checkpoint
        timeline_mw: list[int] = []
        for ty in POWER_TIMELINE_YEARS:
            active_sum = sum(p[0] for p in sorted_plants if p[3] <= ty)
            timeline_mw.append(int(round(active_sum)))

        fuel_stats = [
            [f_idx, max(1, int(round(f_mw))), cell["fuel_first_yr"][f_idx]]
            for f_idx, f_mw in sorted(cell["fuel_mw"].items(), key=lambda kv: kv[1], reverse=True)
        ]

        top_plants = [
            [p_name, fuel_idx, max(1, int(round(cap))), p_yr, p_gen, plat, plon, p_owner, p_source, yr_est]
            for cap, p_name, fuel_idx, p_yr, p_gen, plat, plon, p_owner, p_source, yr_est in sorted_plants[:5]
        ]
        full_plants = [
            [p_name, fuel_idx, max(1, int(round(cap))), p_yr, p_gen, plat, plon, p_owner, get_source_idx(p_source), yr_est]
            for cap, p_name, fuel_idx, p_yr, p_gen, plat, plon, p_owner, p_source, yr_est in sorted_plants
        ]
        detailed_plants_preview += len(top_plants)
        detailed_plants_full += len(full_plants)

        power_nodes.append([
            int(round(wx * RING_SCALE)),
            int(round(wy * RING_SCALE)),
            int(round(mw)),
            clean_pct,
            coal_pct,
            int(cell["cnt"]),
            dom_iso,
            top_plants,
            first_yr,
            timeline_mw,
            fuel_stats,
        ])
        all_cluster_plants.append(full_plants)

    print(
        f"  -> Aggregated {plants_matched:,}/{plants_total:,} plants ({total_mw / 1000:,.1f} GW) "
        f"into {len(power_nodes):,} spatial energy nodes ({detailed_plants_preview:,} preview + {detailed_plants_full:,} full plant records)."
    )

    return {
        "meta": {
            "source": "Natural Earth 1:50m Admin-0 Countries",
            "projection": "Pseudocylindrical Equal-Balance (Natural Earth Style)",
            "ring_scale": RING_SCALE,
            "lat_min": HEX_LAT_MIN,
            "lat_max": HEX_LAT_MAX,
            "territory_count": len(countries_vec),
            "polygon_count": total_rings,
            "vertex_count": total_vertices,
            "power_plants_total": plants_total,
            "power_plants_matched": plants_matched,
            "power_plants_exported": detailed_plants_full,
            "power_capacity_gw": round(total_mw / 1000.0, 1),
            "power_node_count": len(power_nodes),
            "fuel_types": FUEL_TYPES,
            "power_timeline_years": POWER_TIMELINE_YEARS,
        },
        "countries": countries_vec,
        "power_nodes": power_nodes,
        "power_plants_payload": {
            "fuel_types": FUEL_TYPES,
            "sources": source_table,
            "total_plants": detailed_plants_full,
            "nodes": all_cluster_plants,
        },
    }


if __name__ == "__main__":
    out = build_vector_map()
    print(json.dumps(out["meta"], indent=2))
