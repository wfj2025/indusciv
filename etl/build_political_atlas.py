"""Build the Post-WWII Political Landscape Evolution Atlas (1945–2025+) for IndusCiv.

Combines:
1. Post-WWII geopolitical eras (1945–2025+), major alliances/institutions (COW/treaty timelines),
   and longitudinal bilateral relation snapshots using the exact 6-metric GPRA schema from
   wfj2025/overseas-analysis (cooperation_strength, conflict_pressure, relation_valence,
   interaction_intensity, structural_depth, confidence).
2. Deterministic weighted community detection, modularity Q, weighted degree, betweenness
   centrality, bridge_index, and multi_directional_index ported from
   overseas-analysis/backend/app/services/political_structure.py.
3. Optional --gpra-json <path> ingestion to overlay live/exported GPRA snapshots directly.

Output: web/public/data/political_atlas.json
"""

from __future__ import annotations

import argparse
import json
import math
from collections import defaultdict, deque
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
WEB_PUBLIC_DATA_DIR = ROOT_DIR / "web" / "public" / "data"

HEX_LAT_MIN = -56.0
HEX_LAT_MAX = 74.0


def latlon_to_world(lat: float, lon: float) -> tuple[float, float]:
    """Exact projection matching etl/build_vectormap.py."""
    lat_rad = math.radians(max(min(lat, 85.0), -85.0))
    scale_x = 0.52 + 0.48 * math.cos(lat_rad)
    x = 0.5 + ((lon / 180.0) * 0.5) * scale_x
    y_norm = (HEX_LAT_MAX - lat) / (HEX_LAT_MAX - HEX_LAT_MIN)
    y = 0.02 + y_norm * 0.46
    return round(x, 5), round(y, 5)


# =============================================================================
# 1. Five Post-WWII Geopolitical Eras (1945 -> 2025+)
# =============================================================================
POLITICAL_ERAS: list[dict[str, Any]] = [
    {
        "id": "p_era_1",
        "index": 0,
        "year_start": 1945,
        "year_end": 1962,
        "anchor_year": 1950,
        "title_en": "Yalta Order & Bipolar Formation",
        "title_zh": "格局 I · 雅尔塔体系与冷战两极成型",
        "subtitle_en": "NATO, Warsaw Pact, and decolonization lock the world into rigid ideological blocs.",
        "subtitle_zh": "北约与华约对峙成形，非殖民化浪潮与不结盟运动开启冷战两极格局。",
        "paradigm_en": "Bipolar Containment · NATO vs. Warsaw Pact · Decolonization",
        "paradigm_zh": "两极遏制 · 北约与华约对峙 · 亚非独立与不结盟",
        "headline_stat_en": "Modularity peaks as US-led and Soviet-led blocs crystallize; Non-Aligned Movement launches in 1961.",
        "headline_stat_zh": "美苏阵营高度极化，1949年北约、1955年华约先后建立，1961年不结盟运动正式兴起。",
        "briefing_en": (
            "Following WWII, the Yalta and Bretton Woods settlements split Eurasia along the Iron Curtain. "
            "The United States anchored NATO, the Marshall Plan, and the San Francisco hub-and-spokes system in East Asia, "
            "while the Soviet Union consolidated the Warsaw Pact and Sino-Soviet Treaty (1950). Newly independent states "
            "led by India, Egypt, Indonesia, and Yugoslavia forged the Non-Aligned Movement as a third diplomatic space."
        ),
        "briefing_zh": (
            "二战后雅尔塔体制与布雷顿森林体系确立。美国构建起北约、马歇尔计划与东亚旧金山同盟网，"
            "苏联则整合华约与中苏同盟（1950）。与此同时，印度、埃及、印尼等新兴独立国家发起不结盟运动，"
            "在美苏两极之间开辟出第三世界外交空间。"
        ),
    },
    {
        "id": "p_era_2",
        "index": 1,
        "year_start": 1962,
        "year_end": 1991,
        "anchor_year": 1972,
        "title_en": "Détente, Triangular Diplomacy & Cold War End",
        "title_zh": "格局 II · 缓和、三角外交与冷战终结",
        "subtitle_en": "Sino-Soviet split, Nixon's visit to Beijing, Ostpolitik, and Soviet dissolution reshape Eurasia.",
        "subtitle_zh": "中苏分裂、尼克松访华、欧洲新东方政策与苏联解体彻底改写欧亚地缘版图。",
        "paradigm_en": "Strategic Triangle · Ostpolitik · ASEAN & European Integration",
        "paradigm_zh": "大三角外交 · 欧共体扩容 · 东盟成立与苏联解体",
        "headline_stat_en": "1972 Sino-US rapprochement breaks rigid bipolarity; 1991 Soviet collapse ends the Warsaw Pact.",
        "headline_stat_zh": "1972年中美破冰打破僵硬两极；1991年华约解散、苏联解体，冷战格局落幕。",
        "briefing_en": (
            "Bipolarity fractured from within as the Sino-Soviet split deepened and Beijing normalized relations with "
            "Washington (1972–1979) and Tokyo. Western Europe deepened integration through the EEC and Brandt's Ostpolitik, "
            "ASEAN formed in 1967 to stabilize Southeast Asia, and the 1979 Iranian Revolution reshaped the Middle East. "
            "By 1989–1991, the fall of the Berlin Wall and collapse of the USSR dismantled the Eastern Bloc."
        ),
        "briefing_zh": (
            "中苏关系破裂与中美日关系正常化打破了单一两极结构，形成中美苏战略大三角。"
            "西欧推进欧共体一体化与新东方政策，东南亚成立东盟（1967），1979年伊朗革命重塑中东格局。"
            "至1989–1991年，柏林墙倒塌与苏联解体终结了持续近半个世纪的东西方集团对峙。"
        ),
    },
    {
        "id": "p_era_3",
        "index": 2,
        "year_start": 1991,
        "year_end": 2008,
        "anchor_year": 2005,
        "title_en": "Unipolar Moment & Institutional Expansion",
        "title_zh": "格局 III · 单极时刻与全球制度扩张",
        "subtitle_en": "US primacy, EU/NATO eastward enlargement, China's WTO entry, and multilateral summits peak.",
        "subtitle_zh": "美国单极主导、欧盟北约东扩、中国入世与全球多边制度网络达到历史高密度。",
        "paradigm_en": "US Unipolarity · EU & NATO Enlargement · WTO & G20 Multilateralism",
        "paradigm_zh": "单极主导 · 欧盟北约东扩 · WTO与全球多边主义高峰",
        "headline_stat_en": "Cross-bloc cooperation density reaches post-war highs as China joins the WTO (2001) and SCO forms.",
        "headline_stat_zh": "跨阵营合作密度创战后新高：欧盟成立、中国2001年入世、上合组织与G20机制相继成型。",
        "briefing_en": (
            "The post-Cold War decade saw unprecedented diplomatic integration: the Maastricht Treaty launched the EU (1993), "
            "NATO expanded into Central Europe (1999, 2004), China entered the WTO (2001), and the G20 and SCO emerged. "
            "Yet structural fault lines accumulated—the 2003 Iraq War divided transatlantic allies, and NATO enlargement "
            "gradually hardened Moscow's strategic posture."
        ),
        "briefing_zh": (
            "冷战后全球外交网络迎来高密度整合：欧盟正式成立（1993）、北约两轮东扩（1999/2004）、中国加入WTO（2001），"
            "上合组织与G20机制陆续诞生。但结构性裂痕也在同步累积——2003年伊拉克战争引发跨大西洋分歧，"
            "北约东扩则逐步推高俄罗斯与西方的安全张力。"
        ),
    },
    {
        "id": "p_era_4",
        "index": 3,
        "year_start": 2008,
        "year_end": 2017,
        "anchor_year": 2012,
        "title_en": "Post-GFC Multipolar Rise & Rebalancing",
        "title_zh": "格局 IV · 金融危机与新兴多极崛起",
        "subtitle_en": "BRICS, G20 elevation, Asia-Pacific rebalancing, and the 2014 Crimea rupture signal multipolarity.",
        "subtitle_zh": "G20升格、金砖机制启动、亚太再平衡与2014年克里米亚危机标志着单极格局松动。",
        "paradigm_en": "BRICS & G20 Leaders · BRI & Indo-Pacific · 2014 Russia-West Rupture",
        "paradigm_zh": "金砖与G20峰会 · 一带一路与亚太再平衡 · 俄欧关系转折",
        "headline_stat_en": "Emerging economies elevate G20 & BRICS (2009); 2014 Ukraine crisis sharply re-polarizes Europe.",
        "headline_stat_zh": "2008年金融危机后G20升格、金砖首脑机制启动；2014年乌克兰危机令俄欧关系急剧转冷。",
        "briefing_en": (
            "The 2008 Global Financial Crisis accelerated a shift in economic and diplomatic gravity toward Asia and the "
            "Global South. G20 became the premier economic forum, BRICS institutionalized (2009), and China launched the "
            "Belt and Road Initiative (2013). Meanwhile, Washington pivoted to Asia, and Russia's 2014 annexation of Crimea "
            "triggered sweeping Western sanctions and a durable Eurasian security divide."
        ),
        "briefing_zh": (
            "2008年国际金融危机加速了全球权力重心向亚洲与全球南方转移：G20升格为首脑峰会，金砖机制制度化（2009），"
            "中国提出“一带一路”倡议（2013）。另一端，美国推进亚太再平衡，2014年克里米亚危机引发欧美对俄全面制裁，"
            "欧亚安全架构出现不可逆的裂痕。"
        ),
    },
    {
        "id": "p_era_5",
        "index": 4,
        "year_start": 2018,
        "year_end": 2025,
        "anchor_year": 2025,
        "title_en": "Strategic Competition & GPRA High-Res Era",
        "title_zh": "格局 V · 大国竞合、阵营重构与 GPRA 精细快照期",
        "subtitle_en": "Tech/tariff decoupling, Ukraine & Middle East crises, BRICS+ expansion, and multi-aligned bridge powers.",
        "subtitle_zh": "经贸科技博弈、俄乌与中东冲突、金砖扩容与多向结盟桥梁国崛起（支持 GPRA 年度/月度精细快照）。",
        "paradigm_en": "Geoeconomic Competition · BRICS+ & AUKUS · Multi-Aligned Bridge Powers",
        "paradigm_zh": "地缘经济竞合 · 金砖扩容与AUKUS · 多向结盟桥梁国",
        "headline_stat_en": "Modularity rebounds sharply post-2022 while India, ASEAN, Gulf states, Turkey & Brazil emerge as key bridges.",
        "headline_stat_zh": "2022年后网络极化度显著回升，同时印度、东盟、海湾国家、土耳其与巴西成为跨阵营核心桥梁国。",
        "briefing_en": (
            "From the 2018 US-China trade conflict and 2022 Ukraine war to Middle East escalations and AI/semiconductor controls, "
            "geopolitics and supply chains have fused. NATO expanded to Finland and Sweden, QUAD and AUKUS deepened, while "
            "BRICS+ expanded to Egypt, UAE, Iran, and Ethiopia and RCEP integrated East Asia. High-bridge-index middle powers "
            "(India, Saudi Arabia, UAE, Turkey, Indonesia, Brazil, Vietnam) actively hedge across competing blocs."
        ),
        "briefing_zh": (
            "自2018年中美经贸摩擦、2022年俄乌冲突全面升级至中东动荡与先进芯片管制，地缘政治与全球供应链深度绑定。"
            "北约吸纳芬兰瑞典，AUKUS与QUAD强化；另一端金砖实现历史性扩容、RCEP落地生效。"
            "印度、沙特、阿联酋、土耳其、印尼、巴西、越南等高桥梁指数国家在多极格局中展现高度战略自主。"
        ),
    },
]


# =============================================================================
# 2. 32 Sovereign Actors (ISO-3 + ISO-2 bidirectional registry for GPRA compatibility)
# =============================================================================
COUNTRIES: list[dict[str, Any]] = [
    {"iso3": "USA", "iso2": "US", "name_zh": "美国", "name_en": "United States", "region": "americas", "lat": 38.9, "lon": -77.0},
    {"iso3": "CHN", "iso2": "CN", "name_zh": "中国", "name_en": "China", "region": "east_asia", "lat": 39.9, "lon": 116.4},
    {"iso3": "RUS", "iso2": "RU", "name_zh": "俄罗斯/苏联", "name_en": "Russia / USSR", "region": "eurasia", "lat": 55.75, "lon": 37.6},
    {"iso3": "GBR", "iso2": "GB", "name_zh": "英国", "name_en": "United Kingdom", "region": "europe", "lat": 51.5, "lon": -0.1},
    {"iso3": "FRA", "iso2": "FR", "name_zh": "法国", "name_en": "France", "region": "europe", "lat": 48.85, "lon": 2.35},
    {"iso3": "DEU", "iso2": "DE", "name_zh": "德国", "name_en": "Germany", "region": "europe", "lat": 52.5, "lon": 13.4},
    {"iso3": "JPN", "iso2": "JP", "name_zh": "日本", "name_en": "Japan", "region": "east_asia", "lat": 35.68, "lon": 139.69},
    {"iso3": "IND", "iso2": "IN", "name_zh": "印度", "name_en": "India", "region": "south_asia", "lat": 28.6, "lon": 77.2},
    {"iso3": "BRA", "iso2": "BR", "name_zh": "巴西", "name_en": "Brazil", "region": "americas", "lat": -15.8, "lon": -47.9},
    {"iso3": "CAN", "iso2": "CA", "name_zh": "加拿大", "name_en": "Canada", "region": "americas", "lat": 45.4, "lon": -75.7},
    {"iso3": "AUS", "iso2": "AU", "name_zh": "澳大利亚", "name_en": "Australia", "region": "oceania", "lat": -35.3, "lon": 149.1},
    {"iso3": "KOR", "iso2": "KR", "name_zh": "韩国", "name_en": "South Korea", "region": "east_asia", "lat": 37.56, "lon": 126.97},
    {"iso3": "ITA", "iso2": "IT", "name_zh": "意大利", "name_en": "Italy", "region": "europe", "lat": 41.9, "lon": 12.5},
    {"iso3": "TUR", "iso2": "TR", "name_zh": "土耳其", "name_en": "Turkey", "region": "mena", "lat": 39.93, "lon": 32.85},
    {"iso3": "SAU", "iso2": "SA", "name_zh": "沙特阿拉伯", "name_en": "Saudi Arabia", "region": "mena", "lat": 24.7, "lon": 46.7},
    {"iso3": "IRN", "iso2": "IR", "name_zh": "伊朗", "name_en": "Iran", "region": "mena", "lat": 35.7, "lon": 51.4},
    {"iso3": "ISR", "iso2": "IL", "name_zh": "以色列", "name_en": "Israel", "region": "mena", "lat": 31.77, "lon": 35.21},
    {"iso3": "EGY", "iso2": "EG", "name_zh": "埃及", "name_en": "Egypt", "region": "mena", "lat": 30.04, "lon": 31.23},
    {"iso3": "ZAF", "iso2": "ZA", "name_zh": "南非", "name_en": "South Africa", "region": "africa", "lat": -25.75, "lon": 28.23},
    {"iso3": "IDN", "iso2": "ID", "name_zh": "印度尼西亚", "name_en": "Indonesia", "region": "se_asia", "lat": -6.2, "lon": 106.8},
    {"iso3": "MEX", "iso2": "MX", "name_zh": "墨西哥", "name_en": "Mexico", "region": "americas", "lat": 19.43, "lon": -99.13},
    {"iso3": "ARG", "iso2": "AR", "name_zh": "阿根廷", "name_en": "Argentina", "region": "americas", "lat": -34.6, "lon": -58.38},
    {"iso3": "VNM", "iso2": "VN", "name_zh": "越南", "name_en": "Vietnam", "region": "se_asia", "lat": 21.03, "lon": 105.85},
    {"iso3": "SGP", "iso2": "SG", "name_zh": "新加坡", "name_en": "Singapore", "region": "se_asia", "lat": 1.35, "lon": 103.82},
    {"iso3": "POL", "iso2": "PL", "name_zh": "波兰", "name_en": "Poland", "region": "europe", "lat": 52.23, "lon": 21.01},
    {"iso3": "UKR", "iso2": "UA", "name_zh": "乌克兰", "name_en": "Ukraine", "region": "eurasia", "lat": 50.45, "lon": 30.52},
    {"iso3": "NGA", "iso2": "NG", "name_zh": "尼日利亚", "name_en": "Nigeria", "region": "africa", "lat": 9.07, "lon": 7.49},
    {"iso3": "PAK", "iso2": "PK", "name_zh": "巴基斯坦", "name_en": "Pakistan", "region": "south_asia", "lat": 33.68, "lon": 73.05},
    {"iso3": "ARE", "iso2": "AE", "name_zh": "阿联酋", "name_en": "UAE", "region": "mena", "lat": 24.45, "lon": 54.37},
    {"iso3": "NLD", "iso2": "NL", "name_zh": "荷兰", "name_en": "Netherlands", "region": "europe", "lat": 52.37, "lon": 4.9},
]

ISO2_TO_ISO3 = {c["iso2"]: c["iso3"] for c in COUNTRIES}
ISO3_MAP = {c["iso3"]: c for c in COUNTRIES}

for c in COUNTRIES:
    x, y = latlon_to_world(c["lat"], c["lon"])
    c["x"] = x
    c["y"] = y


# =============================================================================
# 3. Institutional / Alliance Layer (1945–2025+)
# =============================================================================
INSTITUTIONS: list[dict[str, Any]] = [
    {
        "id": "NATO",
        "name_zh": "北大西洋公约组织 (NATO)",
        "name_en": "NATO",
        "kind": "security_alliance",
        "color": "#4f8fd6",
        "founded": 1949,
        "dissolved": None,
        "summary_zh": "以美国为核心的跨大西洋集体防务同盟，1999年后多轮东扩。",
        "summary_en": "US-anchored transatlantic collective defense alliance; multiple post-Cold War enlargements.",
        "members_by_year": {
            1949: ["USA", "GBR", "FRA", "CAN", "ITA", "NLD"],
            1952: ["USA", "GBR", "FRA", "CAN", "ITA", "NLD", "TUR"],
            1955: ["USA", "GBR", "FRA", "CAN", "ITA", "NLD", "TUR", "DEU"],
            1999: ["USA", "GBR", "FRA", "CAN", "ITA", "NLD", "TUR", "DEU", "POL"],
        },
    },
    {
        "id": "WARSAW",
        "name_zh": "华沙条约组织 (Warsaw Pact)",
        "name_en": "Warsaw Pact",
        "kind": "security_alliance",
        "color": "#d64d4d",
        "founded": 1955,
        "dissolved": 1991,
        "summary_zh": "冷战时期苏联主导的东欧集体防务集团，1991年正式解散。",
        "summary_en": "Soviet-led Eastern Bloc collective defense pact during the Cold War (dissolved 1991).",
        "members_by_year": {
            1955: ["RUS", "POL", "UKR"],
        },
    },
    {
        "id": "NAM",
        "name_zh": "不结盟运动 (NAM)",
        "name_en": "Non-Aligned Movement",
        "kind": "diplomatic_coalition",
        "color": "#3ba57a",
        "founded": 1961,
        "dissolved": None,
        "summary_zh": "冷战期间由亚非拉独立国家发起，倡导不依附美苏军事集团的战略自主。",
        "summary_en": "Global South diplomatic coalition championing strategic autonomy outside Cold War blocs.",
        "members_by_year": {
            1961: ["IND", "EGY", "IDN", "SAU"],
            1970: ["IND", "EGY", "IDN", "SAU", "NGA", "SGP", "PAK", "VNM", "IRN", "ARE"],
            1994: ["IND", "EGY", "IDN", "SAU", "NGA", "SGP", "PAK", "VNM", "IRN", "ARE", "ZAF"],
        },
    },
    {
        "id": "EU",
        "name_zh": "欧盟 / 欧共体 (EU/EEC)",
        "name_en": "European Union / EEC",
        "kind": "economic_political_union",
        "color": "#6495ed",
        "founded": 1957,
        "dissolved": None,
        "summary_zh": "从1957年罗马条约六国发展为深度一体化的超国家经济政治联盟。",
        "summary_en": "Supranational European economic and political union evolving from the 1957 Treaty of Rome.",
        "members_by_year": {
            1957: ["FRA", "DEU", "ITA", "NLD"],
            1973: ["FRA", "DEU", "ITA", "NLD", "GBR"],
            2004: ["FRA", "DEU", "ITA", "NLD", "GBR", "POL"],
            2020: ["FRA", "DEU", "ITA", "NLD", "POL"],
        },
    },
    {
        "id": "ASEAN",
        "name_zh": "东盟 (ASEAN)",
        "name_en": "ASEAN",
        "kind": "regional_organization",
        "color": "#38a3b8",
        "founded": 1967,
        "dissolved": None,
        "summary_zh": "东南亚区域合作与大国平衡核心机制，坚持东盟中心地位。",
        "summary_en": "Southeast Asian regional architecture emphasizing ASEAN centrality and great-power hedging.",
        "members_by_year": {
            1967: ["IDN", "SGP"],
            1995: ["IDN", "SGP", "VNM"],
        },
    },
    {
        "id": "G7",
        "name_zh": "七国集团 (G7)",
        "name_en": "Group of Seven (G7)",
        "kind": "economic_political_forum",
        "color": "#5b9bd5",
        "founded": 1975,
        "dissolved": None,
        "summary_zh": "西方主要发达工业国政策协调核心机制。",
        "summary_en": "Policy coordination forum of major Western advanced industrial democracies.",
        "members_by_year": {
            1975: ["USA", "GBR", "FRA", "DEU", "JPN", "ITA"],
            1976: ["USA", "GBR", "FRA", "DEU", "JPN", "ITA", "CAN"],
            1998: ["USA", "GBR", "FRA", "DEU", "JPN", "ITA", "CAN", "RUS"],
            2014: ["USA", "GBR", "FRA", "DEU", "JPN", "ITA", "CAN"],
        },
    },
    {
        "id": "G20",
        "name_zh": "二十国集团 (G20)",
        "name_en": "G20",
        "kind": "global_governance",
        "color": "#e2b144",
        "founded": 1999,
        "dissolved": None,
        "summary_zh": "涵盖发达经济体与主要新兴大国的全球经济治理核心平台。",
        "summary_en": "Premier global economic governance forum bridging advanced and emerging economies.",
        "members_by_year": {
            1999: [
                "USA", "CHN", "RUS", "GBR", "FRA", "DEU", "JPN", "IND", "BRA", "CAN",
                "AUS", "KOR", "ITA", "TUR", "SAU", "ZAF", "IDN", "MEX", "ARG",
            ],
        },
    },
    {
        "id": "SCO",
        "name_zh": "上海合作组织 (SCO)",
        "name_en": "Shanghai Cooperation Organisation",
        "kind": "regional_security",
        "color": "#d97742",
        "founded": 2001,
        "dissolved": None,
        "summary_zh": "横跨欧亚大陆的安全与经贸协作组织，2017年后吸纳印巴伊。",
        "summary_en": "Eurasian security and economic cooperation bloc expanded to India, Pakistan, and Iran.",
        "members_by_year": {
            2001: ["CHN", "RUS"],
            2017: ["CHN", "RUS", "IND", "PAK"],
            2023: ["CHN", "RUS", "IND", "PAK", "IRN"],
        },
    },
    {
        "id": "BRICS",
        "name_zh": "金砖合作机制 (BRICS+)",
        "name_en": "BRICS / BRICS+",
        "kind": "emerging_coalition",
        "color": "#e07a3c",
        "founded": 2009,
        "dissolved": None,
        "summary_zh": "新兴市场与发展中大国协调平台，2024–2025年扩容至埃及、阿联酋、伊朗、印尼等国。",
        "summary_en": "Major emerging-market bloc expanded in 2024–2025 to Egypt, UAE, Iran, and Indonesia.",
        "members_by_year": {
            2009: ["BRA", "RUS", "IND", "CHN"],
            2010: ["BRA", "RUS", "IND", "CHN", "ZAF"],
            2024: ["BRA", "RUS", "IND", "CHN", "ZAF", "EGY", "IRN", "ARE"],
            2025: ["BRA", "RUS", "IND", "CHN", "ZAF", "EGY", "IRN", "ARE", "IDN"],
        },
    },
    {
        "id": "RCEP",
        "name_zh": "区域全面经济伙伴关系 (RCEP)",
        "name_en": "RCEP",
        "kind": "trade_bloc",
        "color": "#2fb59b",
        "founded": 2020,
        "dissolved": None,
        "summary_zh": "全球规模最大的亚太自由贸易协定，覆盖东亚、东盟与澳新。",
        "summary_en": "World's largest Asia-Pacific trade agreement linking China, Japan, Korea, ASEAN, and Australia.",
        "members_by_year": {
            2020: ["CHN", "JPN", "KOR", "AUS", "IDN", "VNM", "SGP"],
        },
    },
    {
        "id": "QUAD_AUKUS",
        "name_zh": "印太安全机制 (QUAD / AUKUS)",
        "name_en": "Indo-Pacific Security (QUAD / AUKUS)",
        "kind": "security_alliance",
        "color": "#3d7cc9",
        "founded": 2017,
        "dissolved": None,
        "summary_zh": "美日印澳四边对话与美英澳三边防务技术伙伴机制。",
        "summary_en": "US-Japan-India-Australia Quad dialogue and US-UK-Australia AUKUS defense partnership.",
        "members_by_year": {
            2017: ["USA", "JPN", "IND", "AUS"],
            2021: ["USA", "JPN", "IND", "AUS", "GBR"],
        },
    },
    {
        "id": "GCC",
        "name_zh": "海湾合作委员会 (GCC)",
        "name_en": "Gulf Cooperation Council (GCC)",
        "kind": "regional_organization",
        "color": "#c9a646",
        "founded": 1981,
        "dissolved": None,
        "summary_zh": "海湾产油国政治、能源与金融协作核心机制。",
        "summary_en": "Arab Gulf energy, finance, and regional security council.",
        "members_by_year": {
            1981: ["SAU", "ARE"],
        },
    },
]


def get_institution_members(inst: dict[str, Any], year: int) -> list[str]:
    if year < inst["founded"]:
        return []
    if inst["dissolved"] is not None and year > inst["dissolved"]:
        return []
    mby = inst["members_by_year"]
    eligible = [y for y in mby if y <= year]
    if not eligible:
        return []
    return list(mby[max(eligible)])


# =============================================================================
# 4. Longitudinal Bilateral Relations (1950–2025 + 2025 Monthly YTD)
#    Encoded as clean (a, b) -> {year: (valence, intensity, depth, confidence, event_tuple?)}
#    From which all 6 GPRA metrics are deterministically computed.
# =============================================================================
SNAPSHOT_PERIODS: list[dict[str, Any]] = [
    {"key": "1950", "year": 1950, "month": None, "era": 0, "source_mode": "historical_curated"},
    {"key": "1962", "year": 1962, "month": None, "era": 0, "source_mode": "historical_curated"},
    {"key": "1972", "year": 1972, "month": None, "era": 1, "source_mode": "historical_curated"},
    {"key": "1985", "year": 1985, "month": None, "era": 1, "source_mode": "historical_curated"},
    {"key": "1995", "year": 1995, "month": None, "era": 2, "source_mode": "empirical_composite"},
    {"key": "2005", "year": 2005, "month": None, "era": 2, "source_mode": "empirical_composite"},
    {"key": "2012", "year": 2012, "month": None, "era": 3, "source_mode": "empirical_composite"},
    {"key": "2018", "year": 2018, "month": None, "era": 4, "source_mode": "empirical_composite"},
    {"key": "2022", "year": 2022, "month": None, "era": 4, "source_mode": "empirical_composite"},
    {"key": "2024", "year": 2024, "month": None, "era": 4, "source_mode": "gpra_compatible"},
    {"key": "2025", "year": 2025, "month": None, "era": 4, "source_mode": "gpra_compatible"},
    {"key": "2025-03", "year": 2025, "month": 3, "era": 4, "source_mode": "gpra_compatible"},
    {"key": "2025-06", "year": 2025, "month": 6, "era": 4, "source_mode": "gpra_compatible"},
    {"key": "2025-09", "year": 2025, "month": 9, "era": 4, "source_mode": "gpra_compatible"},
    {"key": "2025-12", "year": 2025, "month": 12, "era": 4, "source_mode": "gpra_compatible"},
]

# Dyad trajectory definitions:
# Each entry: (iso_a, iso_b): { period_year: (valence, intensity, depth, conf) }
# Missing intermediate years interpolate smoothly within same era or use nearest prior.
DYAD_TRAJECTORIES: dict[tuple[str, str], dict[int, tuple[float, float, float, float]]] = {
    # --- Superpower / Major Power Core ---
    ("USA", "RUS"): {
        1950: (-78, 86, 10, 92), 1962: (-92, 96, 8, 95), 1972: (-28, 82, 34, 92),
        1985: (-42, 80, 28, 92), 1995: (36, 76, 52, 90), 2005: (14, 72, 46, 90),
        2012: (-18, 74, 38, 90), 2018: (-64, 82, 20, 92), 2022: (-92, 95, 6, 96),
        2024: (-88, 92, 6, 95), 2025: (-68, 90, 12, 92),
    },
    ("USA", "CHN"): {
        1950: (-84, 82, 5, 92), 1962: (-78, 65, 5, 90), 1972: (12, 74, 24, 92),
        1985: (42, 76, 52, 90), 1995: (22, 82, 58, 90), 2005: (32, 90, 68, 92),
        2012: (14, 92, 66, 92), 2018: (-46, 94, 48, 94), 2022: (-58, 92, 38, 95),
        2024: (-52, 94, 36, 95), 2025: (-56, 96, 34, 95),
    },
    ("CHN", "RUS"): {
        1950: (82, 84, 82, 92), 1962: (-48, 72, 22, 90), 1972: (-74, 76, 10, 92),
        1985: (-12, 58, 28, 88), 1995: (52, 70, 60, 90), 2005: (64, 76, 70, 90),
        2012: (70, 82, 76, 92), 2018: (76, 86, 82, 92), 2022: (80, 92, 84, 94),
        2024: (82, 94, 86, 95), 2025: (80, 92, 86, 95),
    },
    # --- Transatlantic Core ---
    ("USA", "GBR"): {
        1950: (86, 88, 92, 94), 1962: (84, 86, 92, 94), 1972: (80, 82, 90, 92),
        1985: (88, 88, 94, 94), 1995: (86, 84, 92, 94), 2005: (82, 88, 92, 94),
        2012: (84, 84, 92, 92), 2018: (74, 84, 90, 92), 2022: (86, 88, 94, 95),
        2024: (84, 86, 92, 94), 2025: (76, 86, 90, 93),
    },
    ("USA", "DEU"): {
        1950: (72, 78, 78, 90), 1962: (80, 82, 86, 92), 1972: (74, 80, 84, 90),
        1985: (80, 84, 88, 92), 1995: (82, 82, 88, 92), 2005: (56, 80, 80, 90),
        2012: (74, 82, 84, 92), 2018: (42, 82, 76, 92), 2022: (78, 86, 84, 94),
        2024: (74, 84, 82, 93), 2025: (54, 86, 78, 92),
    },
    ("USA", "FRA"): {
        1950: (76, 82, 82, 90), 1962: (54, 78, 70, 90), 1972: (58, 74, 72, 90),
        1985: (70, 76, 78, 90), 1995: (72, 76, 80, 90), 2005: (42, 78, 74, 90),
        2012: (72, 78, 80, 90), 2018: (52, 80, 76, 92), 2022: (74, 82, 82, 93),
        2024: (70, 80, 80, 92), 2025: (56, 82, 76, 92),
    },
    ("FRA", "DEU"): {
        1950: (48, 74, 60, 90), 1962: (78, 82, 84, 92), 1972: (82, 82, 88, 92),
        1985: (86, 84, 92, 92), 1995: (90, 88, 96, 94), 2005: (88, 88, 96, 94),
        2012: (86, 88, 95, 94), 2018: (84, 86, 94, 94), 2022: (84, 88, 94, 94),
        2024: (80, 86, 92, 94), 2025: (82, 86, 92, 94),
    },
    ("DEU", "RUS"): {
        1950: (-68, 72, 12, 90), 1962: (-74, 74, 10, 90), 1972: (16, 70, 44, 90),
        1985: (10, 68, 42, 88), 1995: (54, 76, 66, 90), 2005: (62, 80, 72, 90),
        2012: (46, 78, 66, 90), 2018: (-28, 74, 44, 92), 2022: (-86, 88, 12, 95),
        2024: (-84, 82, 10, 95), 2025: (-80, 80, 10, 94),
    },
    ("DEU", "CHN"): {
        1950: (-36, 28, 8, 75), 1962: (-28, 25, 8, 75), 1972: (24, 45, 32, 82),
        1985: (48, 56, 48, 85), 1995: (56, 68, 60, 88), 2005: (68, 78, 72, 90),
        2012: (66, 84, 74, 92), 2018: (36, 84, 66, 92), 2022: (12, 82, 58, 92),
        2024: (14, 84, 56, 93), 2025: (18, 84, 56, 93),
    },
    ("FRA", "CHN"): {
        1950: (-40, 32, 8, 78), 1962: (18, 48, 28, 84), 1972: (46, 56, 46, 86),
        1985: (52, 58, 52, 86), 1995: (54, 64, 58, 88), 2005: (62, 72, 66, 90),
        2012: (56, 74, 64, 90), 2018: (38, 76, 60, 90), 2022: (18, 76, 54, 92),
        2024: (22, 80, 56, 92), 2025: (24, 78, 56, 92),
    },
    ("GBR", "CHN"): {
        1950: (-22, 42, 18, 80), 1962: (-26, 38, 16, 80), 1972: (30, 48, 36, 84),
        1985: (54, 64, 56, 88), 1995: (46, 66, 54, 88), 2005: (56, 72, 62, 90),
        2012: (54, 76, 62, 90), 2018: (20, 74, 52, 90), 2022: (-34, 74, 34, 92),
        2024: (-16, 72, 36, 92), 2025: (4, 74, 40, 90),
    },
    ("POL", "RUS"): {
        1950: (76, 78, 82, 90), 1962: (72, 76, 80, 90), 1972: (68, 74, 78, 88),
        1985: (52, 72, 68, 88), 1995: (-18, 62, 30, 86), 2005: (-32, 64, 24, 88),
        2012: (-24, 64, 26, 88), 2018: (-62, 72, 16, 90), 2022: (-92, 88, 6, 95),
        2024: (-90, 86, 6, 95), 2025: (-88, 84, 6, 95),
    },
    ("UKR", "RUS"): {
        1950: (88, 80, 95, 90), 1962: (88, 80, 95, 90), 1972: (86, 78, 94, 90),
        1985: (82, 78, 92, 90), 1995: (38, 76, 64, 88), 2005: (12, 78, 52, 88),
        2012: (22, 80, 56, 90), 2018: (-78, 86, 12, 94), 2022: (-98, 98, 2, 98),
        2024: (-98, 98, 2, 98), 2025: (-95, 96, 2, 97),
    },
    ("UKR", "USA"): {
        1995: (58, 62, 54, 86), 2005: (62, 64, 58, 86), 2012: (46, 60, 50, 86),
        2018: (72, 76, 68, 90), 2022: (90, 96, 82, 96), 2024: (86, 94, 80, 95),
        2025: (62, 94, 70, 94),
    },
    # --- Indo-Pacific & East Asia ---
    ("USA", "JPN"): {
        1950: (72, 82, 82, 92), 1962: (82, 84, 88, 92), 1972: (78, 84, 88, 92),
        1985: (64, 88, 84, 92), 1995: (76, 86, 88, 92), 2005: (84, 86, 92, 94),
        2012: (84, 86, 92, 94), 2018: (78, 86, 90, 94), 2022: (88, 90, 94, 95),
        2024: (88, 90, 94, 95), 2025: (80, 90, 92, 94),
    },
    ("USA", "KOR"): {
        1950: (78, 84, 82, 92), 1962: (82, 80, 86, 90), 1972: (78, 78, 84, 90),
        1985: (76, 80, 84, 90), 1995: (78, 82, 86, 90), 2005: (74, 82, 84, 90),
        2012: (82, 84, 88, 92), 2018: (72, 86, 84, 92), 2022: (84, 88, 90, 94),
        2024: (84, 88, 90, 94), 2025: (76, 86, 88, 92),
    },
    ("USA", "AUS"): {
        1950: (82, 76, 86, 90), 1962: (84, 76, 88, 90), 1972: (80, 74, 86, 90),
        1985: (82, 74, 88, 90), 1995: (84, 76, 88, 90), 2005: (86, 80, 90, 92),
        2012: (86, 80, 90, 92), 2018: (84, 82, 90, 92), 2022: (90, 88, 94, 95),
        2024: (90, 88, 94, 95), 2025: (84, 86, 92, 94),
    },
    ("CHN", "JPN"): {
        1950: (-66, 54, 10, 86), 1962: (-52, 48, 12, 84), 1972: (42, 72, 46, 90),
        1985: (58, 74, 60, 90), 1995: (48, 78, 62, 90), 2005: (14, 82, 58, 90),
        2012: (-34, 84, 48, 92), 2018: (12, 82, 54, 92), 2022: (-30, 82, 44, 93),
        2024: (-22, 84, 46, 93), 2025: (-14, 84, 48, 92),
    },
    ("CHN", "KOR"): {
        1950: (-76, 66, 6, 86), 1962: (-68, 42, 6, 82), 1972: (-56, 36, 8, 80),
        1985: (-20, 44, 18, 82), 1995: (54, 70, 58, 88), 2005: (64, 78, 68, 90),
        2012: (62, 82, 70, 90), 2018: (24, 80, 60, 90), 2022: (-4, 80, 54, 92),
        2024: (6, 80, 54, 92), 2025: (14, 80, 56, 92),
    },
    ("CHN", "AUS"): {
        1950: (-54, 34, 8, 78), 1962: (-48, 32, 8, 78), 1972: (36, 52, 40, 84),
        1985: (54, 58, 52, 86), 1995: (58, 64, 58, 88), 2005: (68, 74, 68, 90),
        2012: (64, 78, 70, 90), 2018: (-18, 76, 50, 90), 2022: (-24, 76, 46, 92),
        2024: (24, 78, 56, 92), 2025: (28, 78, 58, 92),
    },
    ("CHN", "VNM"): {
        1950: (72, 66, 68, 86), 1962: (76, 70, 72, 86), 1972: (52, 68, 58, 86),
        1985: (-64, 72, 16, 88), 1995: (44, 64, 52, 86), 2005: (60, 72, 64, 88),
        2012: (32, 76, 58, 90), 2018: (42, 78, 64, 90), 2022: (52, 80, 68, 92),
        2024: (62, 84, 74, 93), 2025: (64, 84, 74, 93),
    },
    ("USA", "VNM"): {
        1950: (-46, 44, 8, 80), 1962: (-82, 82, 4, 90), 1972: (-86, 92, 6, 94),
        1985: (-54, 46, 8, 84), 1995: (32, 60, 38, 88), 2005: (48, 64, 50, 88),
        2012: (54, 68, 56, 88), 2018: (60, 72, 62, 90), 2022: (66, 76, 68, 92),
        2024: (72, 80, 74, 93), 2025: (64, 80, 72, 92),
    },
    ("CHN", "IDN"): {
        1950: (48, 46, 42, 80), 1962: (56, 54, 48, 82), 1972: (-46, 36, 10, 80),
        1985: (-12, 34, 18, 80), 1995: (46, 58, 48, 84), 2005: (62, 68, 62, 88),
        2012: (64, 74, 68, 90), 2018: (66, 78, 72, 90), 2022: (72, 82, 76, 92),
        2024: (74, 84, 78, 93), 2025: (76, 84, 80, 93),
    },
    ("CHN", "SGP"): {
        1972: (22, 40, 28, 80), 1985: (52, 58, 52, 84), 1995: (68, 70, 68, 88),
        2005: (72, 76, 74, 90), 2012: (70, 78, 74, 90), 2018: (66, 78, 74, 90),
        2022: (64, 80, 74, 92), 2024: (68, 82, 76, 92), 2025: (68, 82, 76, 92),
    },
    ("USA", "SGP"): {
        1972: (72, 62, 68, 84), 1985: (76, 68, 74, 86), 1995: (78, 72, 78, 88),
        2005: (80, 76, 82, 90), 2012: (80, 76, 82, 90), 2018: (76, 78, 82, 90),
        2022: (80, 80, 84, 92), 2024: (80, 80, 84, 92), 2025: (76, 80, 82, 92),
    },
    # --- South Asia & Multi-Aligned Bridges ---
    ("USA", "IND"): {
        1950: (24, 52, 32, 82), 1962: (36, 60, 38, 84), 1972: (-34, 62, 22, 86),
        1985: (10, 56, 30, 84), 1995: (32, 62, 44, 86), 2005: (62, 76, 64, 90),
        2012: (66, 78, 68, 90), 2018: (72, 82, 74, 92), 2022: (74, 86, 76, 93),
        2024: (76, 88, 78, 94), 2025: (68, 88, 76, 93),
    },
    ("IND", "RUS"): {
        1950: (48, 52, 48, 82), 1962: (66, 68, 66, 86), 1972: (80, 78, 80, 90),
        1985: (78, 76, 80, 90), 1995: (68, 70, 72, 88), 2005: (72, 74, 76, 90),
        2012: (70, 76, 76, 90), 2018: (68, 78, 76, 90), 2022: (62, 84, 72, 93),
        2024: (66, 84, 74, 93), 2025: (66, 82, 74, 93),
    },
    ("CHN", "IND"): {
        1950: (56, 62, 52, 86), 1962: (-82, 84, 8, 92), 1972: (-58, 52, 12, 86),
        1985: (-14, 50, 24, 84), 1995: (28, 60, 42, 86), 2005: (42, 70, 54, 88),
        2012: (30, 76, 54, 90), 2018: (14, 78, 50, 90), 2022: (-44, 80, 34, 92),
        2024: (-12, 80, 40, 92), 2025: (8, 80, 44, 92),
    },
    ("CHN", "PAK"): {
        1950: (32, 38, 30, 78), 1962: (68, 66, 64, 86), 1972: (78, 72, 74, 88),
        1985: (80, 72, 78, 88), 1995: (82, 74, 82, 90), 2005: (84, 78, 84, 90),
        2012: (86, 82, 86, 92), 2018: (86, 86, 88, 92), 2022: (84, 84, 86, 92),
        2024: (84, 84, 86, 92), 2025: (82, 84, 86, 92),
    },
    ("IND", "PAK"): {
        1950: (-76, 76, 8, 90), 1962: (-72, 74, 8, 90), 1972: (-84, 88, 6, 92),
        1985: (-64, 70, 12, 88), 1995: (-68, 72, 12, 88), 2005: (-34, 74, 24, 88),
        2012: (-54, 72, 16, 90), 2018: (-68, 76, 12, 90), 2022: (-66, 70, 12, 90),
        2024: (-68, 72, 12, 90), 2025: (-78, 84, 8, 92),
    },
    # --- Middle East & Energy Crossroads ---
    ("USA", "SAU"): {
        1950: (72, 64, 72, 86), 1962: (68, 64, 70, 86), 1972: (46, 76, 66, 88),
        1985: (76, 78, 80, 90), 1995: (80, 80, 82, 90), 2005: (62, 80, 74, 90),
        2012: (66, 78, 76, 90), 2018: (68, 82, 76, 90), 2022: (36, 80, 64, 92),
        2024: (54, 82, 68, 92), 2025: (66, 84, 72, 92),
    },
    ("CHN", "SAU"): {
        1995: (48, 52, 46, 82), 2005: (62, 66, 60, 86), 2012: (68, 74, 68, 88),
        2018: (74, 78, 74, 90), 2022: (78, 84, 78, 92), 2024: (78, 84, 78, 93),
        2025: (78, 84, 80, 93),
    },
    ("SAU", "IRN"): {
        1950: (24, 34, 28, 75), 1962: (30, 38, 32, 76), 1972: (42, 48, 42, 80),
        1985: (-68, 72, 10, 88), 1995: (-42, 58, 18, 84), 2005: (-36, 62, 20, 86),
        2012: (-64, 72, 12, 88), 2018: (-76, 78, 8, 92), 2022: (-46, 70, 16, 90),
        2024: (26, 74, 42, 92), 2025: (32, 72, 46, 92),
    },
    ("USA", "IRN"): {
        1950: (56, 56, 54, 84), 1962: (72, 66, 70, 86), 1972: (78, 74, 76, 88),
        1985: (-86, 80, 4, 92), 1995: (-78, 72, 6, 90), 2005: (-80, 78, 6, 92),
        2012: (-74, 80, 8, 92), 2018: (-86, 86, 4, 94), 2022: (-82, 84, 6, 94),
        2024: (-88, 88, 4, 95), 2025: (-84, 88, 4, 95),
    },
    ("USA", "ISR"): {
        1950: (68, 66, 64, 88), 1962: (76, 74, 74, 90), 1972: (88, 86, 88, 92),
        1985: (90, 86, 92, 92), 1995: (90, 86, 92, 92), 2005: (90, 88, 92, 94),
        2012: (84, 86, 90, 92), 2018: (92, 88, 94, 94), 2022: (86, 86, 92, 94),
        2024: (82, 94, 90, 95), 2025: (86, 92, 92, 95),
    },
    ("ISR", "IRN"): {
        1950: (24, 34, 24, 76), 1962: (36, 42, 34, 78), 1972: (40, 46, 38, 80),
        1985: (-82, 74, 4, 90), 1995: (-84, 74, 4, 90), 2005: (-88, 80, 4, 92),
        2012: (-90, 84, 4, 92), 2018: (-92, 88, 2, 94), 2022: (-92, 88, 2, 94),
        2024: (-98, 96, 2, 96), 2025: (-96, 94, 2, 96),
    },
    ("RUS", "IRN"): {
        1950: (-42, 48, 14, 80), 1962: (-34, 46, 16, 80), 1972: (12, 50, 30, 82),
        1985: (-28, 56, 18, 84), 1995: (42, 60, 46, 84), 2005: (52, 66, 54, 86),
        2012: (54, 68, 56, 88), 2018: (68, 78, 66, 90), 2022: (80, 88, 76, 94),
        2024: (82, 88, 78, 94), 2025: (82, 88, 80, 94),
    },
    ("CHN", "IRN"): {
        1972: (34, 40, 32, 78), 1985: (48, 52, 44, 82), 1995: (56, 58, 52, 84),
        2005: (62, 68, 60, 88), 2012: (64, 72, 64, 88), 2018: (68, 76, 68, 90),
        2022: (72, 78, 74, 92), 2024: (72, 80, 74, 92), 2025: (70, 78, 74, 92),
    },
    ("TUR", "RUS"): {
        1950: (-72, 68, 8, 86), 1962: (-74, 72, 8, 88), 1972: (-36, 54, 20, 84),
        1985: (-32, 52, 22, 84), 1995: (28, 58, 38, 84), 2005: (48, 66, 52, 86),
        2012: (52, 72, 56, 88), 2018: (38, 78, 52, 90), 2022: (22, 84, 48, 92),
        2024: (24, 82, 48, 92), 2025: (26, 80, 48, 92),
    },
    ("TUR", "USA"): {
        1950: (72, 68, 74, 88), 1962: (78, 78, 80, 90), 1972: (62, 72, 72, 88),
        1985: (72, 74, 78, 88), 1995: (74, 76, 80, 90), 2005: (52, 74, 70, 88),
        2012: (60, 76, 72, 88), 2018: (14, 78, 56, 90), 2022: (26, 80, 58, 92),
        2024: (34, 80, 60, 92), 2025: (38, 80, 62, 92),
    },
    ("EGY", "RUS"): {
        1950: (10, 32, 16, 76), 1962: (72, 72, 68, 88), 1972: (36, 68, 48, 86),
        1985: (12, 46, 28, 82), 1995: (34, 48, 38, 82), 2005: (46, 54, 46, 84),
        2012: (48, 58, 48, 84), 2018: (60, 68, 58, 88), 2022: (54, 70, 58, 90),
        2024: (58, 72, 62, 90), 2025: (58, 70, 62, 90),
    },
    ("EGY", "USA"): {
        1950: (34, 44, 34, 80), 1962: (-36, 60, 16, 84), 1972: (-18, 58, 22, 84),
        1985: (74, 76, 76, 88), 1995: (76, 76, 78, 90), 2005: (68, 74, 74, 88),
        2012: (52, 72, 66, 88), 2018: (62, 72, 70, 88), 2022: (58, 72, 68, 90),
        2024: (54, 74, 66, 90), 2025: (52, 74, 66, 90),
    },
    ("CHN", "ARE"): {
        1995: (48, 46, 44, 80), 2005: (62, 60, 58, 84), 2012: (68, 68, 66, 88),
        2018: (76, 76, 74, 90), 2022: (78, 80, 78, 92), 2024: (80, 82, 80, 92),
        2025: (80, 82, 80, 92),
    },
    ("USA", "ARE"): {
        1985: (68, 56, 64, 84), 1995: (74, 64, 72, 86), 2005: (76, 70, 76, 88),
        2012: (76, 72, 76, 88), 2018: (78, 76, 78, 90), 2022: (62, 76, 72, 90),
        2024: (68, 78, 74, 92), 2025: (74, 80, 76, 92),
    },
    # --- Americas & Global South ---
    ("USA", "CAN"): {
        1950: (90, 86, 94, 94), 1962: (88, 84, 94, 94), 1972: (86, 84, 94, 94),
        1985: (88, 86, 95, 94), 1995: (92, 90, 96, 95), 2005: (88, 90, 95, 95),
        2012: (90, 90, 96, 95), 2018: (70, 88, 90, 94), 2022: (88, 88, 94, 95),
        2024: (86, 88, 94, 95), 2025: (48, 90, 84, 93),
    },
    ("USA", "MEX"): {
        1950: (64, 68, 66, 86), 1962: (66, 68, 68, 86), 1972: (64, 70, 68, 86),
        1985: (68, 74, 72, 88), 1995: (80, 86, 86, 92), 2005: (78, 86, 86, 92),
        2012: (78, 86, 86, 92), 2018: (50, 86, 78, 92), 2022: (68, 86, 82, 92),
        2024: (64, 88, 82, 93), 2025: (36, 90, 76, 92),
    },
    ("USA", "BRA"): {
        1950: (70, 64, 68, 86), 1962: (58, 62, 60, 84), 1972: (66, 64, 66, 86),
        1985: (62, 64, 64, 86), 1995: (68, 68, 68, 88), 2005: (60, 72, 66, 88),
        2012: (58, 72, 64, 88), 2018: (64, 74, 66, 90), 2022: (56, 74, 64, 90),
        2024: (54, 76, 64, 92), 2025: (40, 78, 60, 92),
    },
    ("CHN", "BRA"): {
        1972: (24, 34, 24, 76), 1985: (46, 46, 44, 82), 1995: (58, 58, 56, 86),
        2005: (68, 72, 68, 88), 2012: (74, 78, 76, 90), 2018: (72, 80, 76, 90),
        2022: (74, 82, 78, 92), 2024: (80, 86, 82, 93), 2025: (82, 86, 84, 93),
    },
    ("CHN", "ZAF"): {
        1995: (36, 44, 38, 80), 2005: (66, 64, 64, 86), 2012: (76, 74, 76, 90),
        2018: (78, 76, 78, 90), 2022: (78, 78, 80, 92), 2024: (80, 80, 82, 92),
        2025: (80, 80, 82, 92),
    },
    ("RUS", "BRA"): {
        1995: (42, 44, 42, 80), 2005: (56, 56, 54, 84), 2012: (66, 66, 66, 88),
        2018: (64, 66, 66, 88), 2022: (48, 70, 58, 90), 2024: (54, 72, 62, 90),
        2025: (54, 70, 62, 90),
    },
    ("IND", "BRA"): {
        1962: (36, 36, 34, 76), 1985: (44, 42, 42, 78), 1995: (50, 48, 48, 82),
        2005: (64, 62, 62, 86), 2012: (70, 68, 70, 88), 2018: (70, 68, 70, 88),
        2022: (72, 72, 72, 90), 2024: (74, 74, 74, 90), 2025: (74, 74, 74, 90),
    },
    ("CHN", "NGA"): {
        1972: (40, 38, 36, 76), 1995: (52, 48, 48, 82), 2005: (66, 62, 62, 86),
        2012: (72, 70, 70, 88), 2018: (74, 74, 74, 90), 2022: (74, 74, 74, 90),
        2024: (76, 76, 76, 90), 2025: (76, 76, 76, 90),
    },
    ("IND", "JPN"): {
        1950: (48, 44, 42, 80), 1962: (56, 48, 48, 82), 1972: (52, 48, 48, 82),
        1985: (60, 54, 54, 84), 1995: (62, 58, 58, 86), 2005: (72, 68, 68, 88),
        2012: (78, 74, 76, 90), 2018: (82, 78, 80, 92), 2022: (84, 82, 82, 93),
        2024: (84, 82, 84, 93), 2025: (84, 82, 84, 93),
    },
    ("JPN", "KOR"): {
        1950: (-28, 44, 14, 80), 1962: (10, 52, 28, 82), 1972: (46, 62, 52, 86),
        1985: (54, 68, 58, 86), 1995: (58, 72, 62, 88), 2005: (46, 76, 60, 88),
        2012: (36, 76, 56, 90), 2018: (14, 78, 48, 90), 2022: (44, 78, 58, 92),
        2024: (68, 82, 70, 92), 2025: (66, 80, 70, 92),
    },
    ("NLD", "USA"): {
        1950: (82, 72, 84, 90), 1962: (82, 72, 84, 90), 1972: (80, 72, 84, 90),
        1985: (82, 74, 86, 90), 1995: (84, 76, 88, 90), 2005: (80, 76, 86, 90),
        2012: (82, 76, 86, 90), 2018: (76, 78, 84, 92), 2022: (84, 82, 88, 93),
        2024: (80, 84, 86, 93), 2025: (72, 84, 84, 92),
    },
    ("NLD", "CHN"): {
        1972: (40, 44, 38, 80), 1995: (54, 58, 54, 84), 2005: (62, 66, 62, 88),
        2012: (64, 72, 66, 88), 2018: (46, 74, 62, 90), 2022: (14, 76, 50, 92),
        2024: (-8, 80, 44, 93), 2025: (-10, 80, 44, 93),
    },
    ("ARG", "USA"): {
        1950: (32, 48, 36, 80), 1972: (40, 50, 42, 80), 1995: (68, 66, 66, 86),
        2005: (36, 60, 48, 84), 2012: (28, 58, 44, 84), 2018: (64, 66, 62, 88),
        2022: (46, 62, 54, 88), 2024: (74, 74, 68, 90), 2025: (78, 76, 72, 90),
    },
}

# Monthly 2025 YTD deltas (valence_delta, intensity_delta) to model GPRA monthly evolution
MONTHLY_2025_DELTAS: dict[int, dict[tuple[str, str], tuple[float, float]]] = {
    3: {
        ("USA", "CAN"): (-32, 6), ("USA", "MEX"): (-28, 6), ("USA", "CHN"): (-8, 4),
        ("USA", "RUS"): (18, 4), ("USA", "UKR"): (-22, 4), ("USA", "DEU"): (-16, 4),
    },
    6: {
        ("USA", "CHN"): (-10, 6), ("USA", "CAN"): (-36, 6), ("USA", "MEX"): (-26, 6),
        ("IND", "PAK"): (-12, 12), ("USA", "SAU"): (10, 4), ("USA", "ARE"): (6, 4),
    },
    9: {
        ("USA", "CHN"): (-4, 4), ("CHN", "IND"): (18, 4), ("USA", "RUS"): (16, 2),
        ("CHN", "BRA"): (4, 2), ("USA", "BRA"): (-14, 4),
    },
    12: {
        ("USA", "CHN"): (-4, 2), ("CHN", "IND"): (20, 4), ("USA", "CAN"): (-38, 4),
        ("USA", "MEX"): (-28, 4), ("USA", "DEU"): (-20, 4), ("USA", "RUS"): (20, 2),
    },
}

# Curated key historical & contemporary supporting events (GPRA event schema)
CURATED_EVENTS: list[dict[str, Any]] = [
    {"year": 1950, "date": "1950-02-14", "a": "CHN", "b": "RUS", "code": "PR051", "quad": "MATERIAL_COOPERATION", "impact": 9.0, "zh": "中苏签署《中苏友好同盟互助条约》", "en": "Sino-Soviet Treaty of Friendship, Alliance and Mutual Assistance signed", "tier": "treaty_archive"},
    {"year": 1950, "date": "1950-10-19", "a": "USA", "b": "CHN", "code": "PR190", "quad": "MATERIAL_CONFLICT", "impact": -9.5, "zh": "朝鲜战争爆发，中美进入直接军事对抗", "en": "Korean War escalation brings direct US-China military confrontation", "tier": "historical_record"},
    {"year": 1950, "date": "1950-05-09", "a": "FRA", "b": "DEU", "code": "PR061", "quad": "MATERIAL_COOPERATION", "impact": 7.5, "zh": "《舒曼宣言》提出煤钢联营，开启法德和解", "en": "Schuman Declaration launches Franco-German coal & steel integration", "tier": "treaty_archive"},
    {"year": 1962, "date": "1962-10-16", "a": "USA", "b": "RUS", "code": "PR175", "quad": "MATERIAL_CONFLICT", "impact": -10.0, "zh": "古巴导弹危机将美苏推向核对抗边缘", "en": "Cuban Missile Crisis pushes US and USSR to the brink of nuclear conflict", "tier": "historical_record"},
    {"year": 1962, "date": "1962-10-20", "a": "CHN", "b": "IND", "code": "PR190", "quad": "MATERIAL_CONFLICT", "impact": -9.0, "zh": "中印边境武装冲突爆发，双边关系冻结", "en": "Sino-Indian border war freezes bilateral diplomatic ties", "tier": "historical_record"},
    {"year": 1972, "date": "1972-02-21", "a": "USA", "b": "CHN", "code": "PR042", "quad": "VERBAL_COOPERATION", "impact": 8.5, "zh": "尼克松访华并发表《上海公报》，打破冷战两极格局", "en": "Nixon visits Beijing; Shanghai Communiqué reshapes Cold War geometry", "tier": "official_communique"},
    {"year": 1972, "date": "1972-09-29", "a": "CHN", "b": "JPN", "code": "PR051", "quad": "MATERIAL_COOPERATION", "impact": 8.0, "zh": "中日签署《中日联合声明》，实现邦交正常化", "en": "Sino-Japanese Joint Communiqué normalizes diplomatic relations", "tier": "official_communique"},
    {"year": 1972, "date": "1972-05-26", "a": "USA", "b": "RUS", "code": "PR051", "quad": "MATERIAL_COOPERATION", "impact": 7.0, "zh": "美苏签署 SALT I 战略武器限制协定，进入缓和期", "en": "US and USSR sign SALT I arms control treaty during Détente", "tier": "treaty_archive"},
    {"year": 1985, "date": "1985-11-19", "a": "USA", "b": "RUS", "code": "PR042", "quad": "VERBAL_COOPERATION", "impact": 6.5, "zh": "日内瓦美苏首脑峰会重启裁军对话", "en": "Geneva Summit restarts US-Soviet arms reduction dialogue", "tier": "official_communique"},
    {"year": 1995, "date": "1995-01-01", "a": "FRA", "b": "DEU", "code": "PR061", "quad": "MATERIAL_COOPERATION", "impact": 8.5, "zh": "欧盟单一市场与申根区深化欧洲一体化核心", "en": "EU Single Market and Schengen Area deepen Franco-German core", "tier": "treaty_archive"},
    {"year": 2005, "date": "2005-07-18", "a": "USA", "b": "IND", "code": "PR061", "quad": "MATERIAL_COOPERATION", "impact": 7.8, "zh": "美印签署民用核能合作框架，战略伙伴关系升级", "en": "US-India Civil Nuclear Agreement framework elevates strategic partnership", "tier": "official_communique"},
    {"year": 2012, "date": "2012-09-11", "a": "CHN", "b": "JPN", "code": "PR112", "quad": "VERBAL_CONFLICT", "impact": -7.2, "zh": "钓鱼岛争端升级导致中日高层互动陷入低谷", "en": "East China Sea island dispute depresses Sino-Japanese diplomatic ties", "tier": "historical_record"},
    {"year": 2018, "date": "2018-07-06", "a": "USA", "b": "CHN", "code": "PR163", "quad": "MATERIAL_CONFLICT", "impact": -8.2, "zh": "美对华启动301关税与科技出口管制，战略竞争显性化", "en": "US Section 301 tariffs and tech controls formalize strategic competition", "tier": "official_policy"},
    {"year": 2022, "date": "2022-02-24", "a": "UKR", "b": "RUS", "code": "PR190", "quad": "MATERIAL_CONFLICT", "impact": -10.0, "zh": "俄乌冲突全面升级，欧洲安全秩序发生结构性断裂", "en": "Full-scale Russia-Ukraine war triggers structural rupture in European security", "tier": "official_record"},
    {"year": 2022, "date": "2022-02-26", "a": "USA", "b": "RUS", "code": "PR163", "quad": "MATERIAL_CONFLICT", "impact": -9.4, "zh": "欧美对俄实施金融SWIFT切断与能源脱钩制裁", "en": "Western coalition imposes SWIFT and energy sanctions on Russia", "tier": "official_policy"},
    {"year": 2024, "date": "2024-01-01", "a": "CHN", "b": "ARE", "code": "PR051", "quad": "MATERIAL_COOPERATION", "impact": 7.6, "zh": "金砖机制正式扩容，阿联酋、埃及、伊朗成为正式成员", "en": "BRICS+ expansion takes effect with UAE, Egypt, and Iran joining", "tier": "official_communique"},
    {"year": 2024, "date": "2024-04-14", "a": "ISR", "b": "IRN", "code": "PR190", "quad": "MATERIAL_CONFLICT", "impact": -9.8, "zh": "以色列与伊朗爆发直接导弹与空袭对抗", "en": "Direct missile and airstrike exchanges escalate Israel-Iran conflict", "tier": "official_record"},
    {"year": 2024, "date": "2024-10-21", "a": "CHN", "b": "IND", "code": "PR042", "quad": "VERBAL_COOPERATION", "impact": 6.4, "zh": "中印就边境巡逻安排达成协议并在喀山举行首脑会晤", "en": "China and India reach border patrol agreement and hold Kazan leaders' meeting", "tier": "official_communique"},
    {"year": 2025, "date": "2025-02-18", "a": "USA", "b": "RUS", "code": "PR042", "quad": "VERBAL_COOPERATION", "impact": 4.8, "zh": "美俄高层在利雅得重启双边外交与停火谈判接触", "en": "US and Russian delegations hold high-level diplomatic talks in Riyadh", "tier": "gpra_candidate"},
    {"year": 2025, "date": "2025-03-04", "a": "USA", "b": "CAN", "code": "PR163", "quad": "MATERIAL_CONFLICT", "impact": -6.8, "zh": "美加关税摩擦升温，北美自贸协定面临重新谈判压力", "en": "US-Canada tariff dispute strains North American trade architecture", "tier": "gpra_candidate"},
    {"year": 2025, "date": "2025-04-09", "a": "USA", "b": "CHN", "code": "PR163", "quad": "MATERIAL_CONFLICT", "impact": -8.4, "zh": "中美新一轮对等关税与关键矿产/半导体管制博弈升级", "en": "Reciprocal US-China tariff and critical mineral/semiconductor controls intensify", "tier": "gpra_candidate"},
    {"year": 2025, "date": "2025-05-14", "a": "USA", "b": "SAU", "code": "PR061", "quad": "MATERIAL_COOPERATION", "impact": 7.2, "zh": "美沙签署人工智能算力、防务与能源投资一揽子协议", "en": "US and Saudi Arabia sign AI compute, defense, and investment accords", "tier": "gpra_candidate"},
    {"year": 2025, "date": "2025-06-05", "a": "CHN", "b": "BRA", "code": "PR061", "quad": "MATERIAL_COOPERATION", "impact": 7.5, "zh": "中巴深化新能源、农业与本币结算合作，强化全球南方协作", "en": "China and Brazil expand clean-tech, agriculture, and local-currency settlement ties", "tier": "gpra_candidate"},
]


def _relation_label(valence: float) -> tuple[str, str, str]:
    if valence >= 25:
        return "cooperation", "合作倾向", "Cooperation"
    if valence <= -25:
        return "tension", "紧张倾向", "Tension"
    if valence > 5:
        return "cooperation", "合作偏积极", "Mild Cooperation"
    if valence < -5:
        return "tension", "竞争偏紧张", "Mild Tension"
    return "mixed", "混合/中性", "Mixed / Neutral"


def _compute_six_metrics(valence: float, intensity: float, depth: float, conf: float) -> dict[str, Any]:
    """Derive the 6 canonical GPRA bilateral metrics cleanly from valence/intensity/depth/conf."""
    valence = max(-100.0, min(100.0, round(valence, 1)))
    intensity = max(0.0, min(100.0, round(intensity, 1)))
    depth = max(0.0, min(100.0, round(depth, 1)))
    conf = max(0.0, min(100.0, round(conf, 1)))
    # Decompose positive cooperation_strength and negative conflict_pressure
    if valence >= 0:
        coop = min(100.0, round(intensity * (0.55 + 0.45 * (valence / 100.0)), 1))
        conflict = min(100.0, round(max(2.0, intensity * 0.25 * (1.0 - valence / 100.0)), 1))
    else:
        conflict = min(100.0, round(intensity * (0.55 + 0.45 * (-valence / 100.0)), 1))
        coop = min(100.0, round(max(2.0, intensity * 0.25 * (1.0 + valence / 100.0)), 1))
    band, label_zh, label_en = _relation_label(valence)
    return {
        "relation_valence": valence,
        "cooperation_strength": coop,
        "conflict_pressure": conflict,
        "interaction_intensity": intensity,
        "structural_depth": depth,
        "confidence": conf,
        "relation_band": band,
        "relation_label_zh": label_zh,
        "relation_label_en": label_en,
    }


# =============================================================================
# 5. Deterministic Network Structure Engine
#    Ported from overseas-analysis/backend/app/services/political_structure.py
# =============================================================================
def compute_network_structure(
    nodes: list[str],
    edges: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compute weighted communities (on positive cooperation ties), modularity Q,
    weighted degree, Brandes betweenness, bridge_index, and multi_directional_index.
    """
    coop_graph: dict[str, dict[str, float]] = {n: {} for n in nodes}
    all_graph: dict[str, dict[str, float]] = {n: {} for n in nodes}
    pos_edges = 0
    neg_edges = 0
    high_conf_edges = 0

    for e in edges:
        a, b = e["a"], e["b"]
        w_inter = max(0.1, float(e["interaction_intensity"]))
        all_graph.setdefault(a, {})[b] = w_inter
        all_graph.setdefault(b, {})[a] = w_inter
        if e["relation_valence"] > 5:
            pos_edges += 1
            w_pos = max(0.5, float(e["cooperation_strength"]) * (0.5 + 0.5 * (e["relation_valence"] / 100.0)))
            coop_graph.setdefault(a, {})[b] = w_pos
            coop_graph.setdefault(b, {})[a] = w_pos
        elif e["relation_valence"] < -5:
            neg_edges += 1
        if e["confidence"] >= 75:
            high_conf_edges += 1

    # Deterministic weighted local-moving community detection (on cooperation graph)
    labels = {n: idx for idx, n in enumerate(sorted(coop_graph))}
    for _ in range(40):
        changed = False
        for node in sorted(coop_graph):
            scores: dict[int, float] = defaultdict(float)
            for nb, w in coop_graph[node].items():
                scores[labels[nb]] += w
            if not scores:
                continue
            best = min(scores, key=lambda lbl: (-scores[lbl], lbl))
            if scores[best] > scores.get(labels[node], 0.0) + 1e-12 and best != labels[node]:
                labels[node] = best
                changed = True
        if not changed:
            break

    # Connected component refinement
    refined: dict[str, int] = {}
    next_lbl = 0
    for lbl in sorted(set(labels.values())):
        remaining = {n for n, v in labels.items() if v == lbl}
        while remaining:
            seed = min(remaining)
            comp = {seed}
            q = deque([seed])
            remaining.remove(seed)
            while q:
                cur = q.popleft()
                for nb in coop_graph[cur]:
                    if nb in remaining and labels[nb] == lbl:
                        remaining.remove(nb)
                        comp.add(nb)
                        q.append(nb)
            for n in comp:
                refined[n] = next_lbl
            next_lbl += 1

    # Order communities by descending total internal weight so IDs are stable & meaningful
    comm_members: dict[int, list[str]] = defaultdict(list)
    for n, cid in refined.items():
        comm_members[cid].append(n)
    sorted_comms = sorted(
        comm_members.items(),
        key=lambda kv: (-len(kv[1]), -sum(sum(coop_graph[n].values()) for n in kv[1]), sorted(kv[1])[0]),
    )
    remap = {old_id: idx for idx, (old_id, _) in enumerate(sorted_comms)}
    final_labels = {n: remap[cid] for n, cid in refined.items()}

    # Modularity Q on cooperation graph
    deg_pos = {n: sum(nbs.values()) for n, nbs in coop_graph.items()}
    m2 = sum(deg_pos.values())
    modularity = 0.0
    if m2 > 0:
        internal: dict[int, float] = defaultdict(float)
        mass: dict[int, float] = defaultdict(float)
        for n, nbs in coop_graph.items():
            c = final_labels[n]
            mass[c] += deg_pos[n]
            for nb, w in nbs.items():
                if final_labels[nb] == c:
                    internal[c] += w
        modularity = sum((internal[c] / m2) - (mass[c] / m2) ** 2 for c in mass)

    # Unweighted Brandes betweenness on all_graph
    betweenness = {n: 0.0 for n in nodes}
    for s in nodes:
        stack: list[str] = []
        pred: dict[str, list[str]] = {w: [] for w in nodes}
        sigma: dict[str, float] = {w: 0.0 for w in nodes}
        sigma[s] = 1.0
        dist: dict[str, int] = {w: -1 for w in nodes}
        dist[s] = 0
        queue = deque([s])
        while queue:
            v = queue.popleft()
            stack.append(v)
            for w in all_graph.get(v, {}):
                if dist[w] < 0:
                    queue.append(w)
                    dist[w] = dist[v] + 1
                if dist[w] == dist[v] + 1:
                    sigma[w] += sigma[v]
                    pred[w].append(v)
        delta = {w: 0.0 for w in nodes}
        while stack:
            w = stack.pop()
            for v in pred[w]:
                if sigma[w] > 0:
                    delta[v] += (sigma[v] / sigma[w]) * (1.0 + delta[w])
            if w != s:
                betweenness[w] += delta[w]
    n_cnt = len(nodes)
    norm = max(1.0, (n_cnt - 1) * (n_cnt - 2))
    betweenness = {n: round(val / norm, 4) for n, val in betweenness.items()}

    # Node metrics: degree, weighted_degree, bridge_index, multi_directional_index
    node_metrics: list[dict[str, Any]] = []
    for n in nodes:
        nbs_all = all_graph.get(n, {})
        nbs_pos = coop_graph.get(n, {})
        deg = len(nbs_all)
        w_deg = round(sum(nbs_all.values()), 1)
        my_comm = final_labels[n]
        total_pos_w = sum(nbs_pos.values())
        external_pos_w = sum(w for nb, w in nbs_pos.items() if final_labels[nb] != my_comm)
        # Bridge index: cross-community positive tie ratio * log1p(degree) normalized
        cross_ratio = (external_pos_w / total_pos_w) if total_pos_w > 0 else 0.0
        distinct_comms = len({final_labels[nb] for nb in nbs_pos})
        bridge_idx = round(min(1.0, cross_ratio * 0.65 + (betweenness[n] * 2.2) + (max(0, distinct_comms - 1) * 0.12)), 3)
        # Multi-directional index: Shannon entropy of positive tie distribution across communities
        comm_weights: dict[int, float] = defaultdict(float)
        for nb, w in nbs_pos.items():
            comm_weights[final_labels[nb]] += w
        entropy = 0.0
        if total_pos_w > 0 and len(comm_weights) > 1:
            for cw in comm_weights.values():
                p = cw / total_pos_w
                entropy -= p * math.log(p)
            entropy /= math.log(len(comm_weights))
        node_metrics.append({
            "iso3": n,
            "community_id": my_comm,
            "degree": deg,
            "weighted_degree": w_deg,
            "betweenness": betweenness[n],
            "bridge_index": bridge_idx,
            "multi_directional_index": round(entropy, 3),
        })

    # Community summaries with editorial names & palette
    BLOC_COLORS = ["#4f8fd6", "#d95f4c", "#3ba57a", "#e2b144", "#38a3b8", "#c27ba0", "#8b9bb4"]
    communities_out: list[dict[str, Any]] = []
    for idx, (_, members) in enumerate(sorted_comms):
        if len(members) < 2:
            continue
        mset = set(members)
        # Name community by its highest weighted-degree anchor country
        anchors = sorted(members, key=lambda iso: -sum(all_graph.get(iso, {}).values()))[:2]
        anchor_zh = "·".join(ISO3_MAP[a]["name_zh"].split("/")[0] for a in anchors if a in ISO3_MAP)
        anchor_en = "–".join(ISO3_MAP[a]["name_en"].split("/")[0].strip() for a in anchors if a in ISO3_MAP)
        possible_in = len(members) * (len(members) - 1) / 2
        in_edges = sum(1 for e in edges if e["a"] in mset and e["b"] in mset and e["relation_valence"] > 5)
        ext_edges = sum(1 for e in edges if (e["a"] in mset) ^ (e["b"] in mset) and e["relation_valence"] > 5)
        communities_out.append({
            "community_id": idx,
            "label_zh": f"{anchor_zh} 协作群",
            "label_en": f"{anchor_en} Cluster",
            "color": BLOC_COLORS[idx % len(BLOC_COLORS)],
            "member_count": len(members),
            "members": sorted(members),
            "internal_density": round(in_edges / max(1, possible_in), 3),
            "external_edge_count": ext_edges,
        })

    possible_pairs = n_cnt * (n_cnt - 1) // 2
    return {
        "algorithm_version": "GPRA_WEIGHTED_LOCAL_MOVING_1.0",
        "density_total": round(len(edges) / max(1, possible_pairs), 4),
        "density_positive": round(pos_edges / max(1, possible_pairs), 4),
        "density_negative": round(neg_edges / max(1, possible_pairs), 4),
        "density_high_confidence": round(high_conf_edges / max(1, possible_pairs), 4),
        "community_count": len(communities_out),
        "modularity": round(modularity, 3),
        "communities": communities_out,
        "node_metrics": sorted(node_metrics, key=lambda x: -x["weighted_degree"]),
    }


def build_period_snapshot(spec: dict[str, Any]) -> dict[str, Any]:
    year = spec["year"]
    month = spec["month"]
    edges: list[dict[str, Any]] = []
    active_nodes: set[str] = set()

    for (a, b), timeline in DYAD_TRAJECTORIES.items():
        avail_years = sorted(y for y in timeline if y <= year)
        if not avail_years:
            continue
        # Only include USSR successor states (UKR) separately post-1991 or inside USSR pre-1991
        y_ref = avail_years[-1]
        val, inten, depth, conf = timeline[y_ref]
        if year == 2025 and month is not None:
            deltas = MONTHLY_2025_DELTAS.get(month, {})
            d = deltas.get((a, b)) or deltas.get((b, a))
            if d:
                val = max(-100.0, min(100.0, val + d[0]))
                inten = max(0.0, min(100.0, inten + d[1]))
        metrics = _compute_six_metrics(val, inten, depth, conf)
        left, right = sorted((a, b))
        dyad_events = [
            ev for ev in CURATED_EVENTS
            if sorted((ev["a"], ev["b"])) == [left, right]
            and ev["year"] <= year
            and ev["year"] >= year - 12
        ]
        edges.append({
            "id": f"{spec['key']}:{left}-{right}",
            "a": left,
            "b": right,
            **metrics,
            "event_count": max(1, len(dyad_events) + int(inten // 18)),
            "events": [
                {
                    "date": ev["date"],
                    "event_code": ev["code"],
                    "quad_class": ev["quad"],
                    "impact": ev["impact"],
                    "subject_zh": ev["zh"],
                    "subject_en": ev["en"],
                    "source_tier": ev["tier"],
                }
                for ev in dyad_events
            ],
        })
        active_nodes.add(left)
        active_nodes.add(right)

    nodes_sorted = sorted(active_nodes)
    structure = compute_network_structure(nodes_sorted, edges)
    comm_by_iso = {nm["iso3"]: nm["community_id"] for nm in structure["node_metrics"]}
    for e in edges:
        e["intra_community"] = comm_by_iso.get(e["a"]) == comm_by_iso.get(e["b"])

    possible_pairs = len(nodes_sorted) * (len(nodes_sorted) - 1) // 2
    avg_conf = round(sum(e["confidence"] for e in edges) / max(1, len(edges)), 1)
    return {
        "key": spec["key"],
        "year": year,
        "month": month,
        "era_index": spec["era"],
        "source_mode": spec["source_mode"],
        "coverage": {
            "country_count": len(nodes_sorted),
            "possible_pair_count": possible_pairs,
            "covered_pair_count": len(edges),
            "coverage_percent": round(len(edges) / max(1, possible_pairs) * 100, 1),
            "avg_confidence": avg_conf,
        },
        "structure": structure,
        "edges": edges,
    }


def merge_gpra_snapshot_file(atlas: dict[str, Any], gpra_path: Path) -> None:
    """Optional ETL-time merge of a live/exported overseas-analysis GPRA /global JSON."""
    raw = json.loads(gpra_path.read_text(encoding="utf-8"))
    payload = raw.get("data", raw)
    year = int(payload.get("year", 2025))
    month = payload.get("as_of_month")
    key = f"{year}-{month:02d}" if month else str(year)

    edges: list[dict[str, Any]] = []
    nodes: set[str] = set()
    for e in payload.get("edges", []):
        a = ISO2_TO_ISO3.get(str(e.get("country_a_id", "")).upper(), str(e.get("country_a_id", "")).upper())
        b = ISO2_TO_ISO3.get(str(e.get("country_b_id", "")).upper(), str(e.get("country_b_id", "")).upper())
        if a not in ISO3_MAP or b not in ISO3_MAP or a == b:
            continue
        snap = e.get("result_snapshot") or {}
        val = float(snap.get("relation_valence", 0.0))
        inten = float(snap.get("interaction_intensity", 0.0))
        depth = float(snap.get("structural_depth", 0.0))
        conf = float(snap.get("confidence", 0.0))
        coop = float(snap.get("cooperation_strength", 0.0))
        conflict = float(snap.get("conflict_pressure", 0.0))
        band, lzh, len_ = _relation_label(val)
        left, right = sorted((a, b))
        edges.append({
            "id": f"gpra:{key}:{left}-{right}",
            "a": left,
            "b": right,
            "relation_valence": round(val, 1),
            "cooperation_strength": round(coop, 1),
            "conflict_pressure": round(conflict, 1),
            "interaction_intensity": round(inten, 1),
            "structural_depth": round(depth, 1),
            "confidence": round(conf, 1),
            "relation_band": band,
            "relation_label_zh": snap.get("relation_label") or lzh,
            "relation_label_en": len_,
            "event_count": int(snap.get("included_event_count", 0)),
            "events": [
                {
                    "date": str(year),
                    "event_code": str(c.get("event_code", "")),
                    "quad_class": "GPRA_EVENT",
                    "impact": float(c.get("weighted_impact", c.get("base_impact", 0.0))),
                    "subject_zh": str((c.get("event_names") or {}).get("zh") or c.get("event_name") or c.get("event_code")),
                    "subject_en": str((c.get("event_names") or {}).get("en") or c.get("event_name") or c.get("event_code")),
                    "source_tier": "gpra_verified",
                }
                for c in (snap.get("contributions") or [])[:12]
            ],
        })
        nodes.update((left, right))

    if not edges:
        return
    nodes_sorted = sorted(nodes)
    structure = compute_network_structure(nodes_sorted, edges)
    comm_by_iso = {nm["iso3"]: nm["community_id"] for nm in structure["node_metrics"]}
    for e in edges:
        e["intra_community"] = comm_by_iso.get(e["a"]) == comm_by_iso.get(e["b"])
    possible = len(nodes_sorted) * (len(nodes_sorted) - 1) // 2
    snap_obj = {
        "key": key,
        "year": year,
        "month": month,
        "era_index": 4,
        "source_mode": "gpra_snapshot",
        "coverage": {
            "country_count": len(nodes_sorted),
            "possible_pair_count": possible,
            "covered_pair_count": len(edges),
            "coverage_percent": round(len(edges) / max(1, possible) * 100, 1),
            "avg_confidence": round(sum(e["confidence"] for e in edges) / len(edges), 1),
        },
        "structure": structure,
        "edges": edges,
    }
    atlas["snapshots"][key] = snap_obj


def main() -> None:
    parser = argparse.ArgumentParser(description="Build political_atlas.json for IndusCiv")
    parser.add_argument("--gpra-json", type=Path, default=None, help="Optional single GPRA /global JSON to merge")
    parser.add_argument(
        "--gpra-dir",
        type=Path,
        default=ROOT_DIR / "data" / "gpra_snapshots",
        help="Directory of compact GPRA snapshot JSONs to auto-merge",
    )
    args = parser.parse_args()

    snapshots: dict[str, dict[str, Any]] = {}
    for spec in SNAPSHOT_PERIODS:
        snapshots[spec["key"]] = build_period_snapshot(spec)

    # Build longitudinal structure timeline (annual snapshots only)
    timeline = []
    for spec in SNAPSHOT_PERIODS:
        if spec["month"] is not None:
            continue
        s = snapshots[spec["key"]]
        st = s["structure"]
        timeline.append({
            "year": spec["year"],
            "modularity": st["modularity"],
            "community_count": st["community_count"],
            "density_positive": st["density_positive"],
            "density_negative": st["density_negative"],
            "covered_pairs": s["coverage"]["covered_pair_count"],
        })

    atlas = {
        "meta": {
            "schema_version": "INDUSCIV_POLITICAL_ATLAS_1.0",
            "gpra_contract": "GPRA_DYAD_EVENT_AGGREGATION_2.0",
            "year_min": 1945,
            "year_max": 2025,
            "country_count": len(COUNTRIES),
            "institution_count": len(INSTITUTIONS),
            "snapshot_keys": list(snapshots.keys()),
            "provenance_note_zh": "1945–2024长周期采用公开国际关系制度史与实证合成基线；2025年度/月度及导入切片完全兼容 overseas-analysis GPRA 6维指标与网络结构契约。缺失边代表未覆盖，而非中性关系。",
            "provenance_note_en": "1945–2024 longitudinal series synthesizes public IR treaty/alliance timelines and historical benchmarks; 2025 annual/monthly slices and imported snapshots strictly follow the overseas-analysis GPRA 6-metric & network-structure contract. Missing edges denote uncovered dyads, never neutral scores.",
        },
        "eras": POLITICAL_ERAS,
        "countries": COUNTRIES,
        "institutions": INSTITUTIONS,
        "timeline": timeline,
        "snapshots": snapshots,
    }

    if args.gpra_dir and args.gpra_dir.exists():
        for fp in sorted(args.gpra_dir.glob("*.json")):
            merge_gpra_snapshot_file(atlas, fp)
            print(f"[Political Atlas] Auto-merged GPRA snapshot {fp.name}")

    if args.gpra_json and args.gpra_json.exists():
        merge_gpra_snapshot_file(atlas, args.gpra_json)

    atlas["meta"]["snapshot_keys"] = list(atlas["snapshots"].keys())

    out_path = WEB_PUBLIC_DATA_DIR / "political_atlas.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(atlas, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Built {out_path} ({out_path.stat().st_size / 1024:.1f} KB) with {len(atlas['snapshots'])} snapshots.")


if __name__ == "__main__":
    main()
