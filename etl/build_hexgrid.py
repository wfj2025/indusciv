"""Build a Civilization-style global hexagonal spatial backbone from Natural Earth & WRI Power Plants."""

from __future__ import annotations

import csv
import json
import math
from pathlib import Path
from typing import Any

from shapely.geometry import Point, shape
from shapely.prepared import prep

from config import HEX_GRID_COLS, HEX_LAT_MAX, HEX_LAT_MIN, RAW_DIR

# Natural Earth / Equirectangular-corrected projection scaled cleanly to a hex lattice.
# Using a gentle Robinson-inspired cosine longitude compression keeps high latitudes
# balanced while maintaining clean hexagonal adjacency across the entire world map.


def latlon_to_world(lat: float, lon: float) -> tuple[float, float]:
    """Project (lat, lon) in degrees to normalized world coordinates x in [0, 1], y in [0, 0.48]."""
    # Gentle pseudocylindrical compression (similar to Winkel/Natural Earth feel)
    lat_rad = math.radians(max(min(lat, 85.0), -85.0))
    scale_x = 0.52 + 0.48 * math.cos(lat_rad)
    x = 0.5 + ((lon / 180.0) * 0.5) * scale_x
    # Map [HEX_LAT_MAX, HEX_LAT_MIN] -> [0.02, 0.48]
    y_norm = (HEX_LAT_MAX - lat) / (HEX_LAT_MAX - HEX_LAT_MIN)
    y = 0.02 + y_norm * 0.46
    return x, y


def world_to_latlon(x: float, y: float) -> tuple[float, float] | None:
    """Inverse projection from normalized world coordinates to (lat, lon)."""
    y_norm = (y - 0.02) / 0.46
    lat = HEX_LAT_MAX - y_norm * (HEX_LAT_MAX - HEX_LAT_MIN)
    if lat < HEX_LAT_MIN or lat > HEX_LAT_MAX:
        return None
    lat_rad = math.radians(lat)
    scale_x = 0.52 + 0.48 * math.cos(lat_rad)
    lon = ((x - 0.5) / (0.5 * scale_x)) * 180.0
    if lon < -180.0 or lon > 180.0:
        return None
    return lat, lon


def classify_biome(lat: float, lon: float) -> int:
    """Lightweight biome/terrain code for Civilization-style hex shading.
    0=temperate, 1=arid/desert, 2=boreal/tundra, 3=tropical, 4=highland/steppe
    """
    abs_lat = abs(lat)
    if abs_lat >= 58:
        return 2  # boreal/subarctic
    if abs_lat <= 14:
        # Sahara/Arabia check excluded by lat, equatorial belts are tropical
        return 3
    # Major arid belts (Sahara, Arabia, Central Asia, Outback, SW US/Northern Mexico)
    if 14 <= lat <= 33 and -16 <= lon <= 62:
        return 1
    if -31 <= lat <= -17 and 115 <= lon <= 143:
        return 1
    if 36 <= lat <= 46 and 52 <= lon <= 106:
        return 4  # Central Asian steppe/highland
    if 27 <= lat <= 38 and 78 <= lon <= 102:
        return 4  # Tibetan plateau / highlands
    if 22 <= lat <= 35 and -118 <= lon <= -100:
        return 1  # SW US / N Mexico arid
    if -30 <= lat <= -12 and -76 <= lon <= -65:
        return 4  # Andes
    return 0


def load_country_geometries(ne_path: Path) -> list[dict[str, Any]]:
    """Load Natural Earth country polygons with prepared geometries & bounding boxes."""
    geo = json.loads(ne_path.read_text(encoding="utf-8"))
    countries: list[dict[str, Any]] = []
    for feat in geo["features"]:
        props = feat.get("properties", {})
        iso3 = props.get("ISO_A3") or props.get("ADM0_A3") or ""
        # Natural Earth notoriously sets ISO_A3 = -99 for France, Norway, Taiwan, etc.
        if iso3 == "-99" or not iso3:
            iso3 = props.get("ADM0_A3") or props.get("SOV_A3") or "UNK"
        # Normalize specific Natural Earth quirks
        name = props.get("NAME") or props.get("ADMIN") or iso3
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
        if iso3 == "ATA":
            continue

        geom = shape(feat["geometry"])
        countries.append(
            {
                "iso3": iso3,
                "name": name,
                "continent": props.get("CONTINENT", ""),
                "subregion": props.get("SUBREGION", ""),
                "bounds": geom.bounds,  # (minx, miny, maxx, maxy)
                "prep": prep(geom),
            }
        )
    return countries


def normalize_fuel(raw: str) -> str:
    f = (raw or "").strip().lower()
    if f in ("coal", "petcoke"):
        return "coal"
    if f in ("gas", "oil", "cogeneration"):
        return "oil_gas"
    if f == "nuclear":
        return "nuclear"
    if f == "hydro":
        return "hydro"
    if f in ("solar", "wind", "geothermal", "biomass", "wave and tidal", "storage"):
        return "renewable"
    return "other"


def build_hex_grid() -> dict[str, Any]:
    """Generate global pointy-top axial hex grid and aggregate WRI power plants onto tiles."""
    ne_path = RAW_DIR / "ne_110m_admin_0_countries.geojson"
    gppd_path = RAW_DIR / "global_power_plant_database.csv"

    print("[HexGrid] Loading Natural Earth country geometries...")
    countries = load_country_geometries(ne_path)

    # Pointy-top hex geometry in normalized world space (x in [0, 1], y in [0, 0.5])
    dx = 1.0 / HEX_GRID_COLS
    hex_r = dx / math.sqrt(3.0)
    dy = 1.5 * hex_r
    rows = int(0.50 / dy) + 1

    print(f"[HexGrid] Sampling {HEX_GRID_COLS}x{rows} pointy-top lattice (hex_r={hex_r:.5f})...")
    land_hexes: dict[tuple[int, int], dict[str, Any]] = {}

    for r in range(rows):
        y = 0.015 + r * dy
        x_offset = (dx * 0.5) if (r % 2 == 1) else 0.0
        for c in range(HEX_GRID_COLS):
            x = x_offset + c * dx
            if x < 0.005 or x > 0.995:
                continue
            latlon = world_to_latlon(x, y)
            if not latlon:
                continue
            lat, lon = latlon
            pt = Point(lon, lat)
            matched = None
            for country in countries:
                minx, miny, maxx, maxy = country["bounds"]
                if minx <= lon <= maxx and miny <= lat <= maxy:
                    if country["prep"].contains(pt):
                        matched = country
                        break
            if matched:
                land_hexes[(c, r)] = {
                    "c": c,
                    "r": r,
                    "x": round(x, 5),
                    "y": round(y, 5),
                    "lat": round(lat, 2),
                    "lon": round(lon, 2),
                    "iso3": matched["iso3"],
                    "biome": classify_biome(lat, lon),
                    "coastal": 0,
                    "pw_mw": 0.0,
                    "pw_coal": 0.0,
                    "pw_gas": 0.0,
                    "pw_nuc": 0.0,
                    "pw_hyd": 0.0,
                    "pw_ren": 0.0,
                    "pw_cnt": 0,
                }

    # Mark coastal hexes (any land hex missing one of its 6 odd-r neighbors)
    for (c, r), hx in land_hexes.items():
        if r % 2 == 0:
            neighbors = [(c - 1, r), (c + 1, r), (c - 1, r - 1), (c, r - 1), (c - 1, r + 1), (c, r + 1)]
        else:
            neighbors = [(c - 1, r), (c + 1, r), (c, r - 1), (c + 1, r - 1), (c, r + 1), (c + 1, r + 1)]
        if any(nb not in land_hexes for nb in neighbors):
            hx["coastal"] = 1

    print(f"[HexGrid] Built {len(land_hexes):,} land hexes.")

    # Spatially aggregate ~35,000 real WRI power plants onto the nearest land hex
    plants_total = 0
    plants_matched = 0
    total_mw = 0.0
    if gppd_path.exists():
        print("[HexGrid] Aggregating WRI Global Power Plant Database onto hex tiles...")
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
                wx, wy = latlon_to_world(lat, lon)
                est_r = round((wy - 0.015) / dy)
                est_off = (dx * 0.5) if (est_r % 2 == 1) else 0.0
                est_c = round((wx - est_off) / dx)

                # Search small neighborhood (3x3) for exact/nearest land hex
                best_key = None
                best_d2 = 1e9
                for dr in (-1, 0, 1):
                    rr = est_r + dr
                    for dc in (-1, 0, 1):
                        key = (est_c + dc, rr)
                        hx = land_hexes.get(key)
                        if hx is not None:
                            d2 = (hx["x"] - wx) ** 2 + (hx["y"] - wy) ** 2
                            if d2 < best_d2:
                                best_d2 = d2
                                best_key = key

                if best_key is not None and best_d2 < (dx * 1.8) ** 2:
                    hx = land_hexes[best_key]
                    hx["pw_mw"] += cap
                    hx["pw_cnt"] += 1
                    fuel = normalize_fuel(row.get("primary_fuel", ""))
                    if fuel == "coal":
                        hx["pw_coal"] += cap
                    elif fuel == "oil_gas":
                        hx["pw_gas"] += cap
                    elif fuel == "nuclear":
                        hx["pw_nuc"] += cap
                    elif fuel == "hydro":
                        hx["pw_hyd"] += cap
                    elif fuel == "renewable":
                        hx["pw_ren"] += cap
                    plants_matched += 1
                    total_mw += cap

        print(
            f"  -> Matched {plants_matched:,}/{plants_total:,} power plants "
            f"({total_mw / 1000.0:,.1f} GW total capacity) onto hex tiles."
        )

    return {
        "grid_meta": {
            "cols": HEX_GRID_COLS,
            "rows": rows,
            "dx": round(dx, 6),
            "dy": round(dy, 6),
            "hex_r": round(hex_r, 6),
            "lat_min": HEX_LAT_MIN,
            "lat_max": HEX_LAT_MAX,
            "land_hex_count": len(land_hexes),
            "power_plants_total": plants_total,
            "power_plants_matched": plants_matched,
            "power_capacity_gw": round(total_mw / 1000.0, 1),
        },
        "hexes": list(land_hexes.values()),
    }


if __name__ == "__main__":
    res = build_hex_grid()
    print(json.dumps(res["grid_meta"], indent=2))
