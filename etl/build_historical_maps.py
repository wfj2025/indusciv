"""Download and compile real historical world boundaries (1783–1994) from
aourednik/historical-basemaps into compact delta-encoded lazy-loaded shards
under web/public/data/history/world_<year>.json.
"""

from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path
from typing import Any

import requests

from build_vectormap import latlon_to_world
from config import RAW_DIR, WEB_PUBLIC_DATA_DIR

HISTORICAL_YEARS = [1783, 1815, 1880, 1914, 1938, 1945, 1960, 1994]
BASE_URL = "https://raw.githubusercontent.com/aourednik/historical-basemaps/master/geojson"
RING_SCALE = 10000

# Bilingual Chinese names for major historical empires & polities
HISTORICAL_NAME_ZH: dict[str, str] = {
    "British Empire": "大英帝国",
    "United Kingdom": "英国",
    "Great Britain": "大不列颠王国",
    "British India": "英属印度",
    "British Raj": "英属印度",
    "Qing Empire": "清朝",
    "Qing Dynasty": "清朝",
    "China": "中国",
    "Republic of China": "中华民国",
    "People's Republic of China": "中华人民共和国",
    "Russian Empire": "俄罗斯帝国",
    "Russia": "俄罗斯",
    "Soviet Union": "苏联",
    "USSR": "苏联",
    "U.S.S.R.": "苏联",
    "Ottoman Empire": "奥斯曼帝国",
    "Turkey": "土耳其",
    "Austria-Hungary": "奥匈帝国",
    "Austrian Empire": "奥地利帝国",
    "Habsburg Monarchy": "哈布斯堡王朝",
    "Austria": "奥地利",
    "German Empire": "德意志帝国",
    "Germany": "德国",
    "Nazi Germany": "纳粹德国",
    "West Germany": "西德",
    "East Germany": "东德",
    "Prussia": "普鲁士",
    "Kingdom of Prussia": "普鲁士王国",
    "Holy Roman Empire": "神圣罗马帝国",
    "French Empire": "法兰西帝国",
    "French Republic": "法兰西共和国",
    "France": "法国",
    "French West Africa": "法属西非",
    "French Equatorial Africa": "法属赤道非洲",
    "French Indochina": "法属印度支那",
    "Spanish Empire": "西班牙帝国",
    "Spain": "西班牙",
    "New Spain": "新西班牙总督区",
    "Viceroyalty of Peru": "秘鲁总督区",
    "Viceroyalty of New Granada": "新格拉纳达总督区",
    "Viceroyalty of the Río de la Plata": "拉普拉塔总督区",
    "Portuguese Empire": "葡萄牙帝国",
    "Portugal": "葡萄牙",
    "Brazil": "巴西",
    "Empire of Brazil": "巴西帝国",
    "United States": "美国",
    "United States of America": "美国",
    "Canada": "加拿大",
    "Dominion of Canada": "加拿大自治领",
    "Mexico": "墨西哥",
    "Japanese Empire": "日本帝国",
    "Empire of Japan": "日本帝国",
    "Japan": "日本",
    "Tokugawa Shogunate": "德川幕府（日本）",
    "Joseon": "朝鲜王朝",
    "Korea": "朝鲜/韩国",
    "South Korea": "韩国",
    "North Korea": "朝鲜",
    "India": "印度",
    "Maratha Empire": "马拉塔帝国",
    "Maratha Confederacy": "马拉塔联盟",
    "Mughal Empire": "莫卧儿帝国",
    "Persia": "波斯",
    "Iran": "伊朗",
    "Kingdom of Italy": "意大利王国",
    "Italy": "意大利",
    "Poland": "波兰",
    "Polish-Lithuanian Commonwealth": "波兰立陶宛联邦",
    "Sweden": "瑞典",
    "Sweden-Norway": "瑞典-挪威联合王国",
    "Norway": "挪威",
    "Denmark-Norway": "丹麦-挪威",
    "Denmark": "丹麦",
    "Netherlands": "荷兰",
    "Dutch Republic": "荷兰共和国",
    "Dutch East Indies": "荷属东印度",
    "Indonesia": "印度尼西亚",
    "Belgium": "比利时",
    "Belgian Congo": "比属刚果",
    "Australia": "澳大利亚",
    "New Zealand": "新西兰",
    "Argentina": "阿根廷",
    "Chile": "智利",
    "Peru": "秘鲁",
    "Colombia": "哥伦比亚",
    "Venezuela": "委内瑞拉",
    "South Africa": "南非",
    "Union of South Africa": "南非联邦",
    "Egypt": "埃及",
    "Ethiopia": "埃塞俄比亚",
    "Abyssinia": "阿比西尼亚（埃塞俄比亚）",
    "Morocco": "摩洛哥",
    "Saudi Arabia": "沙特阿拉伯",
    "Yugoslavia": "南斯拉夫",
    "Czechoslovakia": "捷克斯洛伐克",
    "Romania": "罗马尼亚",
    "Hungary": "匈牙利",
    "Greece": "希腊",
    "Vietnam": "越南",
    "Thailand": "泰国",
    "Siam": "暹罗（泰国）",
    "Burma": "缅甸",
    "Philippines": "菲律宾",
    "Pakistan": "巴基斯坦",
    "Bangladesh": "孟加拉国",
    "Nigeria": "尼日利亚",
    "Algeria": "阿尔及利亚",
    "Kazakhstan": "哈萨克斯坦",
    "Ukraine": "乌克兰",
}

# Muted imperial palette for archival historical basemaps
IMPERIAL_PALETTE = [
    "#263544", "#2c3a35", "#3a2f2e", "#2f3344",
    "#38362a", "#263b3e", "#362c3a", "#2b3847",
    "#35392c", "#3b322b", "#28363c", "#313240",
]


def _polity_color(name: str) -> str:
    h = int(hashlib.md5(name.encode("utf-8")).hexdigest()[:6], 16)
    return IMPERIAL_PALETTE[h % len(IMPERIAL_PALETTE)]


def _simplify_ring(pts: list[tuple[float, float]], min_dist: float = 0.0014) -> list[tuple[float, float]]:
    if len(pts) <= 4:
        return pts
    out = [pts[0]]
    for p in pts[1:-1]:
        if math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) >= min_dist:
            out.append(p)
    out.append(pts[-1])
    return out


def _ring_area(pts: list[tuple[float, float]]) -> float:
    area = 0.0
    n = len(pts)
    for i in range(n - 1):
        area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1]
    return abs(area) * 0.5


def _delta_encode_ring(pts: list[tuple[float, float]]) -> list[int]:
    if not pts:
        return []
    out: list[int] = []
    px = int(round(pts[0][0] * RING_SCALE))
    py = int(round(pts[0][1] * RING_SCALE))
    out.extend([px, py])
    for x, y in pts[1:]:
        ix = int(round(x * RING_SCALE))
        iy = int(round(y * RING_SCALE))
        dx = ix - px
        dy = iy - py
        if dx == 0 and dy == 0:
            continue
        out.extend([dx, dy])
        px, py = ix, iy
    return out


def build_all_historical_maps(force: bool = False) -> None:
    raw_dir = RAW_DIR / "historical_basemaps"
    raw_dir.mkdir(parents=True, exist_ok=True)
    out_dir = WEB_PUBLIC_DATA_DIR / "history"
    out_dir.mkdir(parents=True, exist_ok=True)

    total_kb = 0.0
    for yr in HISTORICAL_YEARS:
        raw_path = raw_dir / f"world_{yr}.geojson"
        if not raw_path.exists() or raw_path.stat().st_size < 1000 or force:
            url = f"{BASE_URL}/world_{yr}.geojson"
            print(f"[HistoryMap] Downloading {url}...", flush=True)
            resp = requests.get(url, timeout=45)
            resp.raise_for_status()
            raw_path.write_bytes(resp.content)

        geo = json.loads(raw_path.read_text(encoding="utf-8"))
        # Group polygons by polity name so multi-part empires share 1 record
        grouped: dict[str, dict[str, Any]] = {}

        for feat in geo.get("features", []):
            props = feat.get("properties") or {}
            raw_name = (props.get("NAME") or props.get("SUBJECTO") or props.get("PART_OF") or "").strip()
            if not raw_name or raw_name.lower() in ("unclaimed", "antarctica"):
                continue
            geom = feat.get("geometry")
            if not geom:
                continue
            gtype = geom.get("type")
            coords_list = []
            if gtype == "Polygon":
                coords_list = [geom.get("coordinates", [])]
            elif gtype == "MultiPolygon":
                coords_list = geom.get("coordinates", [])

            for poly in coords_list:
                if not poly or not poly[0]:
                    continue
                outer = poly[0]
                # Skip Antarctica rings
                if max((pt[1] for pt in outer), default=-90) < -56.0:
                    continue
                proj = [latlon_to_world(max(-56.0, min(78.0, pt[1])), pt[0]) for pt in outer]
                simp = _simplify_ring(proj, min_dist=0.0014)
                if len(simp) < 4:
                    continue
                area = _ring_area(simp)
                if area < 0.000008:
                    continue
                dring = _delta_encode_ring(simp)
                if len(dring) < 6:
                    continue

                xs = [p[0] for p in simp]
                ys = [p[1] for p in simp]
                minx, maxx = min(xs), max(xs)
                miny, maxy = min(ys), max(ys)

                entry = grouped.get(raw_name)
                if entry is None:
                    zh_name = HISTORICAL_NAME_ZH.get(raw_name, raw_name)
                    entry = {
                        "name": raw_name,
                        "name_zh": zh_name,
                        "color": _polity_color(raw_name),
                        "bbox": [minx, miny, maxx, maxy],
                        "area": 0.0,
                        "main_area": 0.0,
                        "cx": (minx + maxx) * 0.5,
                        "cy": (miny + maxy) * 0.5,
                        "drings": [],
                    }
                    grouped[raw_name] = entry

                entry["drings"].append(dring)
                entry["area"] += area
                b = entry["bbox"]
                b[0] = min(b[0], minx)
                b[1] = min(b[1], miny)
                b[2] = max(b[2], maxx)
                b[3] = max(b[3], maxy)
                if area > entry["main_area"]:
                    entry["main_area"] = area
                    entry["cx"] = round((minx + maxx) * 0.5, 4)
                    entry["cy"] = round((miny + maxy) * 0.5, 4)

        polities = []
        for e in sorted(grouped.values(), key=lambda x: x["area"], reverse=True):
            polities.append(
                {
                    "name": e["name"],
                    "name_zh": e["name_zh"],
                    "color": e["color"],
                    "bbox": [round(v, 4) for v in e["bbox"]],
                    "cx": e["cx"],
                    "cy": e["cy"],
                    "area": round(e["area"], 5),
                    "drings": e["drings"],
                }
            )

        out_path = out_dir / f"world_{yr}.json"
        payload = {
            "year": yr,
            "ring_scale": RING_SCALE,
            "source": "aourednik/historical-basemaps",
            "polities": polities,
        }
        out_path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        kb = out_path.stat().st_size / 1024
        total_kb += kb
        print(f"  [HistoryMap] world_{yr}.json: {len(polities)} polities ({kb:.1f} KB)", flush=True)

    print(f"[HistoryMap] Done! Wrote {len(HISTORICAL_YEARS)} historical basemap shards ({total_kb:.1f} KB total).", flush=True)


if __name__ == "__main__":
    build_all_historical_maps(force=False)
