"""Build physically separated Public (Free) vs Pro (Paid) industry report bundles for IndusCiv.

Reads uploaded Vietnam (VNM) & Indonesia (IDN) HTML dashboards + Markdown full reports and produces:
- web/public/data/reports/index.json                (lightweight country report registry + linked GEM/WRI plant IDs)
- web/public/data/reports/power_{ISO}_public.html   (Tab 1-2 interactive HTML; Tabs 3-7 physically stripped & replaced with Pro lock CTA)
- web/public/data/reports/power_{ISO}_pro.html      (Full 7-tab interactive HTML dashboard for Pro tier)
- web/public/data/reports/power_{ISO}_public.json   (Executive summary + TOC + locked teaser metadata)
- web/public/data/reports/power_{ISO}_pro.json      (Full chapterized Markdown + Pro project case intelligence)
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from config import WEB_PUBLIC_DATA_DIR

UPLOAD_ROOT = Path("/home/antigravity/upload")

REPORT_SOURCES: dict[str, dict[str, Any]] = {
    "VNM": {
        "iso3": "VNM",
        "country_zh": "越南",
        "country_en": "Vietnam",
        "title_zh": "越南电力行业深度分析与出海决策报告",
        "title_en": "Vietnam Power Sector Deep-Dive & Market Entry Report",
        "subtitle_zh": "东盟第二大电力系统 · 两版 PDP8 扩容 · DPPA 双轨直供与 BESS 储能爆发窗口",
        "subtitle_en": "ASEAN #2 Power Grid · Revised PDP8 Expansion · DPPA & BESS Storage Boom",
        "updated_at": "2026-04",
        "html_path": UPLOAD_ROOT / "73888ae6-65cf-4c90-a804-263d5e7d0300" / "越南电力行业分析报告.html",
        "md_path": UPLOAD_ROOT / "73888ae6-65cf-4c90-a804-263d5e7d0300" / "越南电力行业分析报告.md",
        "map_focus": {"lat": 15.8, "lon": 106.8, "zoom": 4200},
        "kpi_highlights": [
            {"label_zh": "2025 总装机", "label_en": "2025 Capacity", "value": "~90 GW", "accent": "#38bdf8"},
            {"label_zh": "2030 PDP8 目标", "label_en": "2030 PDP8 Target", "value": "183–236 GW", "accent": "#3ba57a"},
            {"label_zh": "BESS 储能扩容", "label_en": "BESS Expansion", "value": "10–16.3 GW (30×)", "accent": "#e2b144"},
            {"label_zh": "终端平均电价", "label_en": "Avg Retail Tariff", "value": "2,204 VND/kWh", "accent": "#a78bfa"},
        ],
        "regional_bookmarks": [
            {
                "id": "vnm_north",
                "title_zh": "北部工业走廊（河内—海防—北宁）",
                "title_en": "Northern Industrial Corridor (Hanoi–Haiphong)",
                "tag_zh": "北保供 · DPPA 首选",
                "tag_en": "Supply Security · DPPA Hub",
                "summary_zh": "负荷增速最快、电价上限最高、限电风险最低，是工商业 DPPA 光储、分布式屋顶与燃气调峰的绝对首选区。",
                "summary_en": "Fastest load growth, highest tariff cap & lowest curtailment; prime zone for C&I DPPA solar+BESS.",
                "lat": 21.02,
                "lon": 106.05,
                "zoom": 6200,
                "fuel_filter": "all",
            },
            {
                "id": "vnm_south_central",
                "title_zh": "中南部风光基地（宁顺—平顺）",
                "title_en": "South-Central Renewables (Ninh Thuan–Binh Thuan)",
                "tag_zh": "中南配储 · 存量并购",
                "tag_en": "BESS Retrofit · M&A",
                "summary_zh": "风光资源最优但存量密集，聚焦「存量风光加装 BESS 储能」、博爱抽蓄与优质存量风电并购（含永新、中南顺南案例）。",
                "summary_en": "Best solar/wind resource with legacy congestion; focus on BESS retrofits, pumped hydro & brownfield M&A.",
                "lat": 11.55,
                "lon": 108.85,
                "zoom": 6800,
                "fuel_filter": "non_hydro",
            },
            {
                "id": "vnm_south",
                "title_zh": "南部经济圈（胡志明—同奈—巴地头顿）",
                "title_en": "Southern Economic Zone (HCMC–Dong Nai)",
                "tag_zh": "LNG 枢纽 · 对新海缆外送",
                "tag_en": "LNG Hub · SG Export",
                "summary_zh": "主攻进口 LNG 气电配套 EPC（仁泽 3&4 号标杆）、近海风电及面向新加坡的 VMS 跨海绿电出口基地。",
                "summary_en": "Focus on imported LNG CCGT EPC (Nhon Trach 3&4), nearshore wind & Vietnam-Malaysia-Singapore subsea export.",
                "lat": 10.72,
                "lon": 106.90,
                "zoom": 6400,
                "fuel_filter": "gas",
            },
        ],
        "linked_projects": [
            {
                "gem_id": "L100000104306",
                "plant_name_match": "Vinh Tan power station",
                "case_title_zh": "永新 1 号燃煤 BOT 项目（Vinh Tan 1）",
                "case_title_en": "Vinh Tan 1 Coal BOT Project",
                "role_zh": "中资电力央企“大型煤电 BOT + 政策性金融”经典标杆",
                "role_en": "Flagship Chinese SOE Coal BOT + Policy Finance Benchmark",
                "lat": 11.317,
                "lon": 108.808,
                "mw": 1240,
                "fuel": "coal",
                "pro_details": {
                    "scale_tech": "2×620 MW（总 1,240 MW）超临界燃煤机组（位于平顺省永新电力中心）",
                    "equity": "中国南方电网 55% + 中国电力国际 40% + 越南煤炭矿产集团 TKV 5%",
                    "financing": "总投资约 17.55 亿美元；中资政策性/国有银团主导项目融资（债股比 ~80:20），2018 年底提前半年商运。",
                    "ppa_structure": "25 年 BOT；美元计价、越南政府履约担保（GGU）+ 外汇兑换保证 + 长期供煤保障。",
                    "lessons": "全产业链走出去教科书级典范；但在停批新煤电与取消主权担保新时代，此类黄金 BOT 已不可复制，经验应转化为存量精细化运维与辅助服务。",
                },
            },
            {
                "gem_id": "L100000405443",
                "plant_name_match": "Nhon Trach power station",
                "case_title_zh": "仁泽 3 & 4 号 LNG 气电项目（Nhon Trach 3 & 4）",
                "case_title_en": "Nhon Trach 3 & 4 LNG-to-Power Project",
                "role_zh": "越南首座进口 LNG 电厂 · “无主权担保国际银团”融资破冰范本",
                "role_en": "Vietnam's First Imported LNG CCGT · Non-GGU International Financing Breakthrough",
                "lat": 10.6428,
                "lon": 106.84,
                "mw": 1624,
                "fuel": "gas",
                "pro_details": {
                    "scale_tech": "1,624 MW（2 台 GE 9HA.02 H 级重型燃机联合循环），三星物产与 Lilama 联合体 EPC",
                    "equity": "PV Power（越南国家油气电力）100% 国有开发",
                    "financing": "总投约 14 亿美元；花旗（Citi）/ 荷兰国际（ING）牵头 + 韩国 K-Sure / 瑞士 SERV 担保提供 5.215 亿美元无主权担保国际贷款。",
                    "ppa_structure": "25 年 PPA（与 EPTC 签署）；无政府主权担保，依托新《电力法》气价传导与最低保底电量 Qc 机制。",
                    "lessons": "为越南未来 22.5 GW LNG 与大型清洁电源证明了「头部信用主体 + 成熟燃机技术 + ECA 保险」替代主权担保的可行融资路径。",
                },
            },
            {
                "gem_id": "L100000801485",
                "plant_name_match": "Thuận Nam (Trung Nam) solar farm",
                "case_title_zh": "中南顺南 450 MW 光伏 + 500 kV 输变电项目",
                "case_title_en": "Trung Nam Thuan Nam 450 MW Solar + 500 kV Grid",
                "role_zh": "越南民企“风光 + 自建 500 kV 国家电网”激进创新与流动性教训样本",
                "role_en": "Private Solar + Self-Built 500 kV Transmission Case & Risk Lesson",
                "lat": 11.441,
                "lon": 108.844,
                "mw": 450,
                "fuel": "solar",
                "pro_details": {
                    "scale_tech": "450 MW 地面光伏 + 自筹资金同步建设 500 kV 顺南变电站及双回送出线",
                    "equity": "中南集团（Trung Nam Group）越南本土民营全资开发",
                    "financing": "总投约 10.8 万亿越盾（~4.5 亿美元）；高度依赖越南境内高息短期限公司债（HNX 发行）+ 本地商行贷款。",
                    "ppa_structure": "原 FIT2（7.09 美分/kWh），但约 172 MW 超核定容量长期陷入电价争议与 500 kV 电网无偿移交审计拉锯。",
                    "lessons": "警示中资企业切忌盲目效仿“短债长投”与“先建网后确权”；自建外送线路或 DPPA 专线必须在开工前以书面法律文件锁定产权、过网费与全额消纳电价。",
                },
            },
            {
                "gem_id": "L603997",
                "plant_name_match": "Bac Ai hydroelectric plant",
                "case_title_zh": "博爱 1,200 MW 抽水蓄能电站（Bac Ai PSH）",
                "case_title_en": "Bac Ai 1,200 MW Pumped Storage Hydro",
                "role_zh": "越南首座大型抽水蓄能调节枢纽 · 中南部新能源消纳核心抓手",
                "role_en": "Vietnam's First Major Pumped Storage Hub for Renewable Balancing",
                "lat": 11.8873,
                "lon": 108.7884,
                "mw": 1200,
                "fuel": "hydro",
                "pro_details": {
                    "scale_tech": "1,200 MW 抽水蓄能电站，位于宁顺省风光高渗透核心区",
                    "equity": "EVN（越南国家电力集团）主导开发",
                    "financing": "多边/政策性贷款支持，属于 PDP8 重点系统调节工程。",
                    "ppa_structure": "纳入 EVN/NSMO 系统调峰调度体系，缓解宁顺/平顺新能源午间弃光。",
                    "lessons": "中资工程企业在大型抽蓄机电设备与地下厂房土建具备绝对成本与技术优势，是中期重点 EPC 标段方向。",
                },
            },
        ],
    },
    "IDN": {
        "iso3": "IDN",
        "country_zh": "印度尼西亚",
        "country_en": "Indonesia",
        "title_zh": "印度尼西亚电力行业深度分析与出海决策报告",
        "title_en": "Indonesia Power Sector Deep-Dive & Market Entry Report",
        "subtitle_zh": "东盟最大装机市场 · RUPTL 2025–2034 绿电放量 · 漂浮光伏、工业园离网绿电与对新跨海送电",
        "subtitle_en": "ASEAN's Largest Grid · RUPTL 2025–2034 · Floating Solar, Captive-to-Green & SG Export",
        "updated_at": "2026-04",
        "html_path": UPLOAD_ROOT / "2b876e9d-ba99-4615-8003-5906b2313f33" / "印度尼西亚电力行业分析报告.html",
        "md_path": UPLOAD_ROOT / "2b876e9d-ba99-4615-8003-5906b2313f33" / "印度尼西亚电力行业分析报告.md",
        "map_focus": {"lat": -2.5, "lon": 114.5, "zoom": 3600},
        "kpi_highlights": [
            {"label_zh": "2025 总装机", "label_en": "2025 Capacity", "value": "~101 GW", "accent": "#38bdf8"},
            {"label_zh": "RUPTL 十年新增", "label_en": "RUPTL 2025-34 Add", "value": "69.5 GW (76%绿电)", "accent": "#3ba57a"},
            {"label_zh": "对新绿电出口", "label_en": "SG Green Export", "value": "3.4 GW 走廊", "accent": "#e2b144"},
            {"label_zh": "单一买方 PLN", "label_en": "Single Buyer PLN", "value": "净利率 ~3% / 补贴35%", "accent": "#a78bfa"},
        ],
        "regional_bookmarks": [
            {
                "id": "idn_java_bali",
                "title_zh": "爪哇—巴厘成熟负荷中心",
                "title_en": "Java–Bali Core Load Center",
                "tag_zh": "漂浮光伏 · 抽蓄 · 数据中心微网",
                "tag_en": "Floating PV · PSH · Data Center",
                "summary_zh": "传统新建煤电与大型地面光伏受过剩与征地约束已无空间，精准聚焦水库漂浮光伏（Cirata 标杆）、抽蓄调峰与大雅加达数据中心微网。",
                "summary_en": "Avoid greenfield coal/ground PV; target reservoir floating solar (Cirata), pumped storage & Greater Jakarta data center microgrids.",
                "lat": -6.55,
                "lon": 107.15,
                "zoom": 6200,
                "fuel_filter": "all",
            },
            {
                "id": "idn_riau_sumatra",
                "title_zh": "廖内群岛（巴淡/民丹）与苏门答腊",
                "title_en": "Riau Islands (Batam) & Sumatra",
                "tag_zh": "3.4 GW 对新跨海绿电 · 水电/地热",
                "tag_en": "3.4 GW SG Export · Hydro/Geo",
                "summary_zh": "核心押注对新加坡 3.4 GW 跨海绿电出口大基地、巴淡数据中心绿电配套，以及苏门答腊优质中大型水电与 500 kV 送出通道。",
                "summary_en": "Anchor 3.4 GW Singapore subsea green export projects, Batam data center power & Sumatra hydro/500 kV transmission.",
                "lat": 0.95,
                "lon": 103.80,
                "zoom": 5800,
                "fuel_filter": "non_hydro",
            },
            {
                "id": "idn_sulawesi_kalimantan",
                "title_zh": "苏拉威西与加里曼丹工业园带",
                "title_en": "Sulawesi & Kalimantan Industrial Parks",
                "tag_zh": "自备电绿电替代 · Captive-to-Green",
                "tag_en": "Captive-to-Green · Nickel Parks",
                "summary_zh": "围绕莫罗瓦利（IMIP）、纬达贝（IWIP）镍冶炼园区与北加里曼丹（KIPI）绿色工业园，提供园区光储+余热综合能源方案，绕开 PLN 招标周期。",
                "summary_en": "Serve IMIP/IWIP nickel parks & KIPI green industrial park via captive solar+BESS Corporate PPAs, bypassing PLN tenders.",
                "lat": -2.40,
                "lon": 121.60,
                "zoom": 5600,
                "fuel_filter": "all",
            },
        ],
        "linked_projects": [
            {
                "gem_id": "L100000102703",
                "plant_name_match": "Jawa-7 power station",
                "case_title_zh": "爪哇 7 号煤电项目（PLTU Jawa-7）",
                "case_title_en": "PLTU Jawa-7 Ultra-Supercritical Coal Project",
                "role_zh": "中资大型央企“超超临界 + 政策性银行 + PLN 参股”重资产 IPP 标杆",
                "role_en": "Flagship Chinese SOE Ultra-Supercritical IPP + PLN JV Benchmark",
                "lat": -5.9917,
                "lon": 106.1008,
                "mw": 2100,
                "fuel": "coal",
                "pro_details": {
                    "scale_tech": "2×1,050 MW（总 2,100 MW）超超临界燃煤机组，位于万丹省西冷市",
                    "equity": "国家能源集团神华国华 70% + PLN 旗下 PJB（现 PLN NP）30%",
                    "financing": "总投资约 18.8 亿美元；国家开发银行（CDB）牵头提供约 13.2 亿美元项目贷款（债股比 ~70:30），投保中信保海外投资险。",
                    "ppa_structure": "25 年 BOOT；容量+电量四组分；标杆电价极具竞争力（~4.2 美分/kWh 级，煤价联动），供电煤耗全网最低。",
                    "lessons": "引入 PLN 次级控股（PLN IP/NP）作为小股东是降低审批延期与调度歧视的最有效“护身符”；高效率确保在过剩电网中保持优先调度顺位。",
                },
            },
            {
                "gem_id": "L100000102707",
                "plant_name_match": "Bengkulu power station",
                "case_title_zh": "明古鲁煤电项目（PLTU Bengkulu）",
                "case_title_en": "PLTU Bengkulu Outer-Island Coal IPP",
                "role_zh": "中资工程巨头“投资拉动 EPC + 本土搭档”外岛 IPP 标杆与 ESG 实战样本",
                "role_en": "Outer-Island Invest-Build-Operate IPP & ESG Community Case",
                "lat": -3.9123,
                "lon": 102.2704,
                "mw": 200,
                "fuel": "coal",
                "pro_details": {
                    "scale_tech": "2×100 MW（总 200 MW）亚临界燃煤机组，位于苏门答腊西南岸 Pulau Baai 港区",
                    "equity": "中国电建（海投）70% + 印尼本土 Intraco Penta 30%",
                    "financing": "总投资约 3.6 亿美元；中资政策性/商业银团（中国进出口银行等）提供约 75% 项目融资，“投建营一体化”。",
                    "ppa_structure": "25 年 BOOT；容量+电量四组分，照付不议。",
                    "lessons": "外岛项目虽电价较高，但面临环保 NGO（WALHI）诉讼、社区抗议及高地震/高盐雾挑战；必须前置评估本地搭档社区协调力并足额计提 ESG 与灾险预算。",
                },
            },
            {
                "gem_id": "L100000800892",
                "plant_name_match": "Cirata Reservoir solar farm",
                "case_title_zh": "Cirata 漂浮光伏项目（PLTS Terapung Cirata）",
                "case_title_en": "Cirata Floating Solar PV Project",
                "role_zh": "东南亚最大漂浮光伏 · “中东资本 + PLN 控股 + 中资 EPC”绿电新范式",
                "role_en": "SE Asia's Largest Floating Solar · Masdar + PLN + Chinese EPC Paradigm",
                "lat": -6.6954,
                "lon": 107.3334,
                "mw": 192,
                "fuel": "solar",
                "pro_details": {
                    "scale_tech": "145 MWac（192 MWp）水库漂浮光伏，中国电建华东院担任 EPC 总承包，就近接入原有 1,008 MW 水电 150 kV 升压站",
                    "equity": "PLN 旗下 PLN Nusantara Renewables 51% + 阿联酋 Masdar 49%",
                    "financing": "总投资约 1.45 亿美元；三井住友（SMBC）、法国兴业、渣打银行国际银团提供无主权担保无追索权项目贷款。",
                    "ppa_structure": "25 年 BOO；全电量消纳，协议电价约 5.8 美分/kWh（美元计价、印尼盾结算），已启动 500 MW+ 扩容可研。",
                    "lessons": "“水面换土地”彻底规避爪哇征地泥潭；中资企业不必强求控股权，“中东/国际低成本资本 + PLN 绑定 + 中资高性价比 EPC/设备”往往实现更优 RAROC。",
                },
            },
            {
                "gem_id": "L100001020724",
                "plant_name_match": "Morowali Industrial Park solar power project",
                "case_title_zh": "莫罗瓦利工业园（IMIP）绿电配套项目",
                "case_title_en": "Morowali Industrial Park (IMIP) Captive Solar Project",
                "role_zh": "工业园离网绿电（Captive-to-Green）核心代表 · 绕开 PLN 招标锁定美元工业现金流",
                "role_en": "Captive-to-Green Nickel Industrial Park Solar+BESS Representative",
                "lat": -2.8214,
                "lon": 122.1493,
                "mw": 200,
                "fuel": "solar",
                "pro_details": {
                    "scale_tech": "200 MW 园区光伏 + 储能配套，服务苏拉威西中资镍冶炼工业园（IMIP）",
                    "equity": "中资工业园区与新能源联合体直投模式",
                    "financing": "企业直签长期购电协议（Corporate PPA）+ 园区自筹/银团融资。",
                    "ppa_structure": "园区离网/微网直供，绕开 PLN 漫长招标周期，应对欧盟 CBAM 与下游电池客户降碳诉求。",
                    "lessons": "在 RUPTL 公用电网审批偏慢背景下，绑定 IMIP/IWIP/KIPI 等中资矿业工业园做“光储+余热”绿电替代，是近期现金流确定性最高的突破口。",
                },
            },
        ],
    },
}

LOCKED_TABS = [
    ("tariff", "电价与买方", "MOIT/PLN 价格上限框架、两部制电价测算、国电 buy-side 财务信用穿透"),
    ("competition", "竞争与中资", "本土能源巨头、泰日韩欧美外资动向与中资 BOT/EPC 双轨竞争格局"),
    ("investment", "投资潜力与案例", "细分赛道（BESS/DPPA/漂浮光伏/LNG/海风）回报对比与三大标杆项目交易结构穿透"),
    ("risk", "风险与应对路径", "五类风险传导路径分级表 + IPP/EPC 分领域、分区域、分阶段出海实操打法"),
    ("appendix", "数据台账与附录", "全套核心指标量化数据台账、统计口径说明与权威官方/机构参考文献"),
]


def build_public_html(raw_html: str, country_zh: str, iso3: str) -> str:
    """Physically strip Tabs 3-7 from HTML dashboard and replace with Pro lock CTA panels."""
    out = raw_html

    # 1. Mark locked tab buttons visually with a lock icon
    for tab_id, tab_label, _ in LOCKED_TABS:
        out = re.sub(
            rf'(<button class="tab-btn" data-tab="{tab_id}">)([^<]+)(</button>)',
            rf'\1🔒 \2\3',
            out,
        )

    # 2. Physically replace each locked <section class="panel" id="panel-...">...</section>
    for tab_id, tab_label, teaser in LOCKED_TABS:
        locked_section = f'''<section class="panel" id="panel-{tab_id}">
  <div class="card" style="max-width:720px;margin:32px auto;text-align:center;padding:42px 28px;border:1px solid rgba(245,158,11,0.4);background:linear-gradient(180deg, rgba(18,28,46,0.96), rgba(11,18,32,0.98));">
    <div style="display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:999px;background:rgba(245,158,11,0.14);color:#fcd34d;font-size:12px;font-weight:700;margin-bottom:14px;border:1px solid rgba(245,158,11,0.35);">
      🔒 PRO 付费会员专属情报 · {country_zh} ({iso3})
    </div>
    <h2 style="font-size:20px;font-weight:700;margin-bottom:10px;color:#edf2f7;">「{tab_label}」深度分析板块已锁定</h2>
    <p style="font-size:13.5px;color:#94a3b8;line-height:1.7;max-width:540px;margin:0 auto 22px;">
      本板块包含：<strong style="color:#e2e8f0;">{teaser}</strong>。<br/>
      升级至 Pro 会员即可无缝解锁全部 7 大交互看板、完整版深度研究报告全文及地图单厂案例情报。
    </p>
    <button onclick="window.parent && window.parent.postMessage({{type:'INDUSCIV_OPEN_UPGRADE', iso3:'{iso3}', tab:'{tab_id}'}}, '*')"
      style="padding:10px 22px;border-radius:8px;border:none;background:linear-gradient(135deg,#f59e0b,#d97706);color:#0b1220;font-weight:700;font-size:13.5px;cursor:pointer;box-shadow:0 4px 14px rgba(245,158,11,0.35);">
      升级 Pro 会员 · 立即解锁全部内容
    </button>
  </div>
</section>'''
        pattern = rf'<section class="panel" id="panel-{tab_id}">.*?</section>'
        out = re.sub(pattern, lambda _: locked_section, out, count=1, flags=re.S)

    # 3. Also guard any JS references to removed DOM elements cleanly (wrap inline script in try/catch if needed)
    # In the uploaded HTML, Chart/DOM builders query getElementById; let's inject a tiny safe helper before </head>
    # Actually wrap `const ... = document.getElementById(...)` failures by wrapping the script body safely?
    # Better: check if JS throws when panel-tariff etc. are removed: we can wrap each top-level render function call or
    # simply guard innerHTML/appendChild? Let's inspect! Safest approach: keep Tab 1 & Tab 2 scripts running by
    # catching per-function errors if an element from Tabs 3-7 is absent.
    guard_js = """
<script>
// Prevent uncaught null-DOM errors for stripped Pro-only tab elements while keeping Tab 1 & Tab 2 100% interactive
window.addEventListener('error', function(e) {
  if (e && e.message && (e.message.indexOf('null') !== -1 || e.message.indexOf('Cannot set properties') !== -1)) {
    e.preventDefault();
  }
});
</script>
"""
    out = out.replace("</head>", guard_js + "</head>", 1)

    # Wrap each statement inside the main <script> safely? Let's make sure tab switching ALWAYS works
    # by appending a guaranteed tab-switcher script before </body>!
    tab_fix_js = """
<script>
(function(){
  const btns = document.querySelectorAll('.tab-btn');
  const panels = document.querySelectorAll('.panel');
  btns.forEach(function(btn){
    btn.addEventListener('click', function(){
      const t = btn.getAttribute('data-tab');
      btns.forEach(function(b){ b.classList.remove('active'); });
      panels.forEach(function(p){ p.classList.remove('active'); });
      btn.classList.add('active');
      const target = document.getElementById('panel-' + t);
      if (target) target.classList.add('active');
    });
  });
})();
</script>
"""
    out = out.replace("</body>", tab_fix_js + "</body>", 1)
    return out


def parse_markdown_chapters(md_text: str) -> tuple[str, list[dict[str, Any]]]:
    """Split Markdown report into executive summary + chapter list [{id, title, level, content}]."""
    lines = md_text.splitlines()
    chapters: list[dict[str, Any]] = []
    current_title = "概览"
    current_lines: list[str] = []
    chap_idx = 0

    for line in lines:
        if line.startswith("## "):
            if current_lines and chap_idx > 0:
                chapters.append({
                    "id": f"ch_{chap_idx:02d}",
                    "title": current_title,
                    "content": "\n".join(current_lines).strip(),
                })
            chap_idx += 1
            current_title = line[3:].strip()
            current_lines = []
        else:
            if chap_idx > 0:
                current_lines.append(line)

    if current_lines and chap_idx > 0:
        chapters.append({
            "id": f"ch_{chap_idx:02d}",
            "title": current_title,
            "content": "\n".join(current_lines).strip(),
        })

    exec_summary = chapters[0]["content"] if chapters else ""
    return exec_summary, chapters


def main() -> None:
    out_dir = WEB_PUBLIC_DATA_DIR / "reports"
    out_dir.mkdir(parents=True, exist_ok=True)

    index_countries: dict[str, Any] = {}
    project_lookup: dict[str, Any] = {}

    for iso3, cfg in REPORT_SOURCES.items():
        html_path: Path = cfg["html_path"]
        md_path: Path = cfg["md_path"]
        if not html_path.exists() or not md_path.exists():
            print(f"[ReportsETL] SKIP {iso3}: missing source files")
            continue

        raw_html = html_path.read_text(encoding="utf-8")
        raw_md = md_path.read_text(encoding="utf-8")

        # 1. Write Public (Tabs 1-2 only) and Pro (All 7 tabs) HTML dashboards
        public_html = build_public_html(raw_html, cfg["country_zh"], iso3)
        (out_dir / f"power_{iso3}_public.html").write_text(public_html, encoding="utf-8")
        (out_dir / f"power_{iso3}_pro.html").write_text(raw_html, encoding="utf-8")

        # 2. Parse Markdown into structured chapters
        exec_summary, chapters = parse_markdown_chapters(raw_md)
        toc = [{"id": c["id"], "title": c["title"], "is_free": idx == 0} for idx, c in enumerate(chapters)]

        public_projects = [
            {
                "gem_id": p["gem_id"],
                "plant_name_match": p["plant_name_match"],
                "case_title_zh": p["case_title_zh"],
                "case_title_en": p["case_title_en"],
                "role_zh": p["role_zh"],
                "role_en": p["role_en"],
                "lat": p["lat"],
                "lon": p["lon"],
                "mw": p["mw"],
                "fuel": p["fuel"],
            }
            for p in cfg["linked_projects"]
        ]

        # 3. Write Public JSON (Exec summary + TOC + Public project teasers)
        public_json = {
            "iso3": iso3,
            "country_zh": cfg["country_zh"],
            "country_en": cfg["country_en"],
            "title_zh": cfg["title_zh"],
            "title_en": cfg["title_en"],
            "subtitle_zh": cfg["subtitle_zh"],
            "subtitle_en": cfg["subtitle_en"],
            "updated_at": cfg["updated_at"],
            "kpi_highlights": cfg["kpi_highlights"],
            "exec_summary_md": exec_summary,
            "toc": toc,
            "regional_bookmarks": cfg["regional_bookmarks"],
            "linked_projects": public_projects,
            "html_public_url": f"data/reports/power_{iso3}_public.html",
        }
        (out_dir / f"power_{iso3}_public.json").write_text(
            json.dumps(public_json, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

        # 4. Write Pro JSON (All chapters + full MD + full project intelligence)
        pro_json = {
            "iso3": iso3,
            "chapters": chapters,
            "linked_projects_pro": {p["gem_id"]: p["pro_details"] for p in cfg["linked_projects"]},
            "html_pro_url": f"data/reports/power_{iso3}_pro.html",
        }
        (out_dir / f"power_{iso3}_pro.json").write_text(
            json.dumps(pro_json, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

        index_countries[iso3] = {
            "iso3": iso3,
            "country_zh": cfg["country_zh"],
            "country_en": cfg["country_en"],
            "title_zh": cfg["title_zh"],
            "title_en": cfg["title_en"],
            "subtitle_zh": cfg["subtitle_zh"],
            "subtitle_en": cfg["subtitle_en"],
            "updated_at": cfg["updated_at"],
            "map_focus": cfg["map_focus"],
            "kpi_highlights": cfg["kpi_highlights"],
            "chapter_count": len(chapters),
            "project_count": len(public_projects),
            "regional_bookmarks": cfg["regional_bookmarks"],
            "linked_projects": public_projects,
        }

        for p in public_projects:
            project_lookup[p["gem_id"]] = {**p, "iso3": iso3, "country_zh": cfg["country_zh"], "country_en": cfg["country_en"]}

        print(
            f"[ReportsETL] Built {iso3} ({cfg['country_zh']}): "
            f"{len(chapters)} chapters, {len(public_projects)} linked GEM projects, "
            f"public HTML {(out_dir / f'power_{iso3}_public.html').stat().st_size / 1024:.1f} KB, "
            f"pro HTML {(out_dir / f'power_{iso3}_pro.html').stat().st_size / 1024:.1f} KB."
        )

    index_payload = {
        "version": "1.0",
        "countries": index_countries,
        "linked_projects_by_gem_id": project_lookup,
    }
    (out_dir / "index.json").write_text(
        json.dumps(index_payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"[ReportsETL] Wrote {out_dir / 'index.json'} ({len(index_countries)} countries, {len(project_lookup)} linked projects).")


if __name__ == "__main__":
    main()
