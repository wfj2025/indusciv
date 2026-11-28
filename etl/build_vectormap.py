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


def project_ring(coords: Any) -> list[list[float]]:
    """Project a polygon exterior ring into compact [x, y] pairs rounded to 4 decimals."""
    ring: list[list[float]] = []
    prev_x = None
    prev_y = None
    for pt in coords:
        lon, lat = pt[0], pt[1]
        if lat < HEX_LAT_MIN - 2.0 or lat > HEX_LAT_MAX + 4.0:
            lat = max(HEX_LAT_MIN, min(HEX_LAT_MAX, lat))
        wx, wy = latlon_to_world(lat, lon)
        rx = round(wx, 4)
        ry = round(wy, 4)
        if prev_x is not None and abs(rx - prev_x) < 0.0002 and abs(ry - prev_y) < 0.0002:
            continue
        ring.append([rx, ry])
        prev_x, prev_y = rx, ry
    return ring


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
        # Simplify lightly in degrees (0.065 deg ~ 7 km) for crisp 1:50m coastlines & fast Canvas rendering
        simp = geom.simplify(0.065, preserve_topology=True)
        polys: list[Polygon] = []
        if isinstance(simp, Polygon):
            polys = [simp]
        elif isinstance(simp, MultiPolygon):
            polys = list(simp.geoms)

        rings: list[list[list[float]]] = []
        minx, miny, maxx, maxy = 1.0, 1.0, 0.0, 0.0
        for poly in polys:
            if poly.area < 0.012:
                # Keep tiny strategic territories (Singapore, Hong Kong, Bahrain, Malta, etc.)
                if iso3 not in ("SGP", "HKG", "MAC", "BHR", "MLT", "LUX"):
                    continue
            ring = project_ring(poly.exterior.coords)
            if len(ring) >= 3:
                rings.append(ring)
                total_rings += 1
                total_vertices += len(ring)
                for rx, ry in ring:
                    if rx < minx:
                        minx = rx
                    if rx > maxx:
                        maxx = rx
                    if ry < miny:
                        miny = ry
                    if ry > maxy:
                        maxy = ry

        if not rings:
            continue

        countries_vec.append(
            {
                "iso3": iso3,
                "name": name,
                "bbox": [round(minx, 4), round(miny, 4), round(maxx, 4), round(maxy, 4)],
                "rings": rings,
            }
        )

    print(
        f"[VectorMap] Projected {len(countries_vec)} vector territories "
        f"({total_rings:,} polygons, {total_vertices:,} vertices)."
    )

    # Spatially bin ~35,000 real WRI power plants onto crisp 1.1° geo-cells for the Energy Transition lens
    power_cells: dict[tuple[int, int], dict[str, float]] = {}
    plants_total = 0
    plants_matched = 0
    total_mw = 0.0

    if gppd_path.exists():
        print("[VectorMap] Binning WRI Global Power Plant Database into spatial energy nodes...")
        cell_deg = 1.15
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
                    cell = {"lat_w": 0.0, "lon_w": 0.0, "mw": 0.0, "coal": 0.0, "clean": 0.0, "cnt": 0.0}
                    power_cells[key] = cell
                cell["lat_w"] += lat * cap
                cell["lon_w"] += lon * cap
                cell["mw"] += cap
                cell["cnt"] += 1
                fuel = normalize_fuel(row.get("primary_fuel", ""))
                if fuel == "coal":
                    cell["coal"] += cap
                elif fuel in ("nuclear", "hydro", "renewable"):
                    cell["clean"] += cap
                plants_matched += 1
                total_mw += cap

    # Compact power node tuples: [x, y, mw, clean_pct, coal_pct, count]
    power_nodes: list[list[float]] = []
    for cell in power_cells.values():
        mw = cell["mw"]
        if mw < 15.0:
            continue
        clat = cell["lat_w"] / mw
        clon = cell["lon_w"] / mw
        wx, wy = latlon_to_world(clat, clon)
        clean_pct = int(round((cell["clean"] / mw) * 100))
        coal_pct = int(round((cell["coal"] / mw) * 100))
        power_nodes.append([round(wx, 4), round(wy, 4), round(mw, 1), clean_pct, coal_pct, int(cell["cnt"])])

    power_nodes.sort(key=lambda n: n[2])  # Smallest first so major plants render cleanly on top
    print(
        f"  -> Aggregated {plants_matched:,}/{plants_total:,} plants ({total_mw / 1000:,.1f} GW) "
        f"into {len(power_nodes):,} spatial energy nodes."
    )

    return {
        "meta": {
            "source": "Natural Earth 1:50m Admin-0 Countries",
            "projection": "Pseudocylindrical Equal-Balance (Natural Earth Style)",
            "lat_min": HEX_LAT_MIN,
            "lat_max": HEX_LAT_MAX,
            "territory_count": len(countries_vec),
            "polygon_count": total_rings,
            "vertex_count": total_vertices,
            "power_plants_total": plants_total,
            "power_plants_matched": plants_matched,
            "power_capacity_gw": round(total_mw / 1000.0, 1),
            "power_node_count": len(power_nodes),
        },
        "countries": countries_vec,
        "power_nodes": power_nodes,
    }


if __name__ == "__main__":
    out = build_vector_map()
    print(json.dumps(out["meta"], indent=2))
