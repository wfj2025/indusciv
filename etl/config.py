"""Canonical configuration for the IndusCiv ETL pipeline."""

from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
RAW_DIR = DATA_DIR / "raw"
WEB_PUBLIC_DATA_DIR = ROOT_DIR / "web" / "public" / "data"

# Five epochs of global industrial civilization (1760 -> 2025)
ERAS = [
    {
        "id": "era_1",
        "index": 0,
        "year_start": 1760,
        "year_end": 1850,
        "anchor_year": 1820,
        "title_en": "Age of Steam & Textiles",
        "title_zh": "时代 I · 蒸汽与纺织革命",
        "subtitle_en": "Coal, mechanized looms, and the birth of the factory system in Britain and the North Atlantic.",
        "subtitle_zh": "煤炭、珍妮纺纱机与工厂制度在英国与北大西洋率先点燃工业文明。",
        "paradigm_en": "Steam Power · Mechanized Textiles · Canals & Early Rail",
        "paradigm_zh": "蒸汽动力 · 机械棉纺 · 运河与早期铁路",
        "energy_dominant_en": "Coal & Waterpower",
        "energy_dominant_zh": "煤炭与水力",
        "headline_stat_en": "Britain accounts for ~20–25% of global industrial output by 1850 despite <2% of world population.",
        "headline_stat_zh": "至1850年，英国以不足全球2%的人口贡献了约20%–25%的全球工业产出。",
        "briefing_en": (
            "The First Industrial Revolution concentrated mechanized cotton textiles, iron smelting, and steam engineering "
            "around coal seams in Lancashire, the West Midlands, Clydeside, Wallonia, and New England. Water-powered mills "
            "gave way to Watt steam engines, turning Manchester into 'Cottonopolis' and drawing raw cotton across the Atlantic."
        ),
        "briefing_zh": (
            "第一次工业革命围绕煤铁富集区展开：英国兰开夏、西米德兰兹、克莱德河谷、比利时瓦隆与美国新英格兰率先完成棉纺与炼铁机械化。"
            "水力纺纱厂逐步让位于瓦特蒸汽机，曼彻斯特成为“棉都”，跨大西洋原料与制成品分工体系由此成形。"
        ),
    },
    {
        "id": "era_2",
        "index": 1,
        "year_start": 1850,
        "year_end": 1945,
        "anchor_year": 1913,
        "title_en": "Steel, Rail & Electrification",
        "title_zh": "时代 II · 钢铁、铁路与电气化工",
        "subtitle_en": "Bessemer steel, chemical empires, and assembly lines shift the industrial core to Germany and the US.",
        "subtitle_zh": "贝塞麦炼钢、有机化工与福特流水线推动全球工业重心西移美国、东扩德国与日本。",
        "paradigm_en": "Heavy Steel · Chemicals · Internal Combustion · Electrification",
        "paradigm_zh": "重型钢铁 · 现代化工 · 内燃机与流水线 · 电气化",
        "energy_dominant_en": "Coal, Oil & Grid Electricity",
        "energy_dominant_zh": "煤炭、石油与电网电力",
        "headline_stat_en": "The US and Germany overtake Britain in steel and machinery; Detroit pioneers mass automotive production.",
        "headline_stat_zh": "美德两国在钢铁与机械制造全面超越英国；底特律开启现代汽车大规模流水线时代。",
        "briefing_en": (
            "The Second Industrial Revolution scaled production through open-hearth steel, synthetic chemicals, telegraphy, "
            "and electric power. The Ruhr Valley forged Europe's heavy-industry heartland, while the American Manufacturing Belt "
            "(Pittsburgh, Detroit, Chicago, Cleveland) became the world's largest industrial engine. Meiji Japan built the Keihin "
            "and Hanshin belts, and the USSR erected heavy-industry fortresses in the Donbas and Urals."
        ),
        "briefing_zh": (
            "第二次工业革命以平炉炼钢、合成化工与电网普及为标志。德国鲁尔区成为欧洲重工业心脏，美国五大湖制造带（匹兹堡、底特律、芝加哥、克利夫兰）"
            "跃升为世界最大工业引擎；明治维新后的日本建成京滨与阪神工业带，苏联则在顿巴斯与乌拉尔建起超大规模重工业基地。"
        ),
    },
    {
        "id": "era_3",
        "index": 2,
        "year_start": 1945,
        "year_end": 1990,
        "anchor_year": 1980,
        "title_en": "Mass Production & East Asian Flying Geese",
        "title_zh": "时代 III · 战后大生产与东亚雁行崛起",
        "subtitle_en": "Containerization and lean manufacturing propel Japan and the Four Tigers while Western Rust Belts emerge.",
        "subtitle_zh": "集装箱海运与精益制造推动日本及亚洲四小龙工业起飞，欧美传统重工业带开始锈蚀。",
        "paradigm_en": "Container Shipping · Lean Auto · Consumer Electronics · Early Silicon",
        "paradigm_zh": "集装箱航运 · 精益汽车 · 消费电子 · 早期硅谷半导体",
        "energy_dominant_en": "Oil, Nuclear & Natural Gas",
        "energy_dominant_zh": "石油、核能与天然气",
        "headline_stat_en": "Japan overtakes the US in auto output (1980); Korea & Taiwan scale shipbuilding, steel, and semiconductors.",
        "headline_stat_zh": "1980年日本汽车产量超越美国；韩台在造船、钢铁与半导体领域完成阶梯式追赶。",
        "briefing_en": (
            "Post-war Bretton Woods trade and standardized shipping containers collapsed oceanic freight costs. Under the "
            "'Flying Geese' model, textiles and light assembly migrated from the US and Europe to Japan, then onward to South Korea, "
            "Taiwan, Hong Kong, and Singapore. Toyota City perfected lean manufacturing, Silicon Valley invented the integrated circuit, "
            "and traditional coal-and-steel capitals from Manchester to Pittsburgh entered structural deindustrialization."
        ),
        "briefing_zh": (
            "战后自由贸易体系与标准化集装箱革命大幅压低跨洋运费。在“雁行模式”下，纺织与轻工组装先从欧美迁往日本，再向韩国、中国台湾、香港与新加坡梯度转移。"
            "丰田市打磨出精益生产体系，硅谷孕育出集成电路产业，而曼彻斯特、鲁尔、匹兹堡与底特律则陆续步入去工业化阵痛。"
        ),
    },
    {
        "id": "era_4",
        "index": 3,
        "year_start": 1990,
        "year_end": 2015,
        "anchor_year": 2010,
        "title_en": "Hyper-Globalization & the World's Factory",
        "title_zh": "时代 IV · 超级全球化与“世界工厂”",
        "subtitle_en": "China joins the WTO and scales unmatched coastal supply clusters; global value chains stretch across oceans.",
        "subtitle_zh": "中国加入WTO后珠三角与长三角集群爆发，全球供应链跨洋深度分工达到历史峰值。",
        "paradigm_en": "Global Value Chains · ICT & Mobile Assembly · Mega Container Ports",
        "paradigm_zh": "全球价值链 · 智能手机与ICT集群 · 超级集装箱枢纽港",
        "energy_dominant_en": "Coal, Oil & Rapid Grid Expansion",
        "energy_dominant_zh": "煤电扩张、石油与特高压电网",
        "headline_stat_en": "China overtakes the US as the world's #1 manufacturing nation in 2010 (~20% -> ~28% global share).",
        "headline_stat_zh": "2010年中国超越美国成为全球第一制造大国，全球制造业份额从不足5%跃升至近三成。",
        "briefing_en": (
            "Following China's 2001 WTO accession, the Pearl River Delta (Shenzhen, Dongguan, Guangzhou) and Yangtze River Delta "
            "(Shanghai, Suzhou, Kunshan, Ningbo) assembled the densest supplier ecosystems in industrial history. Taiwan's Hsinchu "
            "and South Korea's Suwon/Hwaseong dominated logic and memory silicon, Germany's Mittelstand supplied precision machinery, "
            "and mega-ports in Shanghai, Singapore, and Rotterdam formed the arteries of hyper-globalization."
        ),
        "briefing_zh": (
            "2001年中国加入WTO后，珠三角（深圳、东莞、广州）与长三角（上海、苏州、昆山、宁波）构建起人类工业史上密度最高的配套生态。"
            "中国台湾新竹与韩国水原/华城垄断先进逻辑与存储芯片制造，德国精密机床与日系上游材料深度嵌入跨国分工，上海、新加坡与鹿特丹港成为全球动脉。"
        ),
    },
    {
        "id": "era_5",
        "index": 4,
        "year_start": 2015,
        "year_end": 2025,
        "anchor_year": 2024,
        "title_en": "Clean Tech, Silicon & AI Compute Realignment",
        "title_zh": "时代 V · 新能源、先进芯片与 AI 算力重构",
        "subtitle_en": "EVs, batteries, solar, AI clusters, and 'China+1' friend-shoring redraw the map of industrial power.",
        "subtitle_zh": "电动汽车、动力电池、先进晶圆回流与“中国+1”近岸外包正在重绘21世纪工业版图。",
        "paradigm_en": "EV & Batteries · Sub-3nm Silicon · AI Data Centers · China+1 & Nearshoring",
        "paradigm_zh": "新能源三样 · 先进制程晶圆 · AI 算力基建 · 中国+1与近岸外包",
        "energy_dominant_en": "Solar, Wind, Grid Storage & Nuclear Revival",
        "energy_dominant_zh": "光伏、风电、储能与核电复兴",
        "headline_stat_en": "China produces >75% of global Li-ion cells & solar modules; Vietnam, India, and Mexico absorb assembly shifts.",
        "headline_stat_zh": "中国贡献全球超75%的锂电池与光伏组件产能；越南、印度与墨西哥加速承接组装与近岸制造。",
        "briefing_en": (
            "Industrial civilization enters a multipolar technological race. China leads the global electrification stack—batteries "
            "(Ningde, Changzhou), EVs (Shenzhen, Hefei, Shanghai), and solar—while labor-intensive and export-oriented assembly "
            "diversifies toward Vietnam (Bac Ninh, Hai Phong), India (Tamil Nadu, Gujarat), and Mexico (Monterrey). Simultaneously, "
            "sub-3nm semiconductor fabs expand from Hsinchu and Pyeongtaek to Phoenix, Kumamoto, and Dresden, while hyperscale AI "
            "compute clusters turn electricity itself into the decisive industrial bottleneck."
        ),
        "briefing_zh": (
            "工业文明步入多极竞合的新阶段。中国在电动化全栈——动力电池（宁德、常州）、新能源车（深圳、合肥、上海）与光伏——建立压倒性规模优势；"
            "同时，劳动密集与面向欧美市场的组装环节向越南（北宁/海防）、印度（泰米尔纳德/古吉拉特）与墨西哥（蒙特雷）扩散。"
            "另一端，先进制程晶圆厂自新竹、平泽向凤凰城、熊本、德累斯顿延伸，超大规模 AI 算力集群让“电力与电网”重新成为决定工业上限的硬约束。"
        ),
    },
]

# Six industrial chains with carefully curated editorial color palette (no purple-on-dark!)
CHAINS = [
    {
        "id": "textiles",
        "name_en": "Textiles & Apparel",
        "name_zh": "纺织与服装",
        "short_en": "Textiles",
        "short_zh": "纺织",
        "color": "#d97742",  # Warm terracotta / copper
        "summary_en": "The archetype of flying-geese industrial migration: five full waves chasing low labor cost across 260 years.",
        "summary_zh": "最经典的五轮雁行迁徙样本：260年间沿着劳动力成本梯度五次跨洲大转移。",
    },
    {
        "id": "steel_ship",
        "name_en": "Steel & Shipbuilding",
        "name_zh": "钢铁与造船",
        "short_en": "Steel/Ship",
        "short_zh": "钢船",
        "color": "#5b9bd5",  # Industrial steel blue
        "summary_en": "The backbone of heavy infrastructure, moving from coal-rich inland basins to deepwater East Asian super-yards.",
        "summary_zh": "重工业文明的脊梁：从内陆煤铁盆地演进为依托深水良港的东亚超级钢厂与船厂。",
    },
    {
        "id": "automotive",
        "name_en": "Automotive & EVs",
        "name_zh": "汽车与电动车",
        "short_en": "Auto/EV",
        "short_zh": "汽车",
        "color": "#e04f44",  # Economist editorial crimson
        "summary_en": "From Detroit's assembly line to German precision, Japanese lean systems, and China's electric-vehicle disruption.",
        "summary_zh": "从底特律流水线到德系精工、日系精益制造，再到中国智能电动车的范式重洗。",
    },
    {
        "id": "electronics",
        "name_en": "Consumer Electronics",
        "name_zh": "消费电子组装",
        "short_en": "Electronics",
        "short_zh": "电子",
        "color": "#38a3b8",  # Maritime teal
        "summary_en": "Radios, TVs, PCs, and smartphones migrating from the US & Japan to the Pearl/Yangtze deltas and now Vietnam & India.",
        "summary_zh": "收音机、彩电、PC与智能手机依次经美日、四小龙、中国沿海向越南与印度扩散。",
    },
    {
        "id": "semiconductors",
        "name_en": "Semiconductors",
        "name_zh": "半导体与晶圆",
        "short_en": "Silicon",
        "short_zh": "芯片",
        "color": "#e2b144",  # Wafer brass gold
        "summary_en": "The crown jewel of modern industry: US design & tools, Dutch lithography, Japanese materials, and East Asian mega-fabs.",
        "summary_zh": "现代工业皇冠：美系设计设备、荷兰光刻、日系材料与东亚超级晶圆代工的极高壁垒协作与回流。",
    },
    {
        "id": "cleantech_ai",
        "name_en": "Clean Energy & AI Compute",
        "name_zh": "新能源与AI算力",
        "short_en": "Clean/AI",
        "short_zh": "绿能/AI",
        "color": "#3ba57a",  # Clean emerald green
        "summary_en": "The twin frontiers of the 2020s: gigafactories for batteries & solar alongside gigawatt-scale AI compute corridors.",
        "summary_zh": "21世纪新双核：动力电池与光伏超级工厂，叠加吉瓦级 AI 算力与电力走廊。",
    },
    {
        "id": "chemicals_petro",
        "name_en": "Chemicals, Petrochem & Materials",
        "name_zh": "化工、石化与新材料",
        "short_en": "Chem/Mat",
        "short_zh": "化工材料",
        "color": "#c98a3b",  # Warm refinery amber
        "summary_en": "From German coal-tar dyes & Swiss chemistry to US Gulf Coast refining, Middle East mega-crackers, and China's chemical-materials scale.",
        "summary_zh": "从德瑞煤焦油有机化工起步，经美国墨西哥湾炼化走廊，向中东油气基地与中国沿海超级化工园扩张。",
    },
    {
        "id": "machinery_robotics",
        "name_en": "Precision Machinery & Robotics",
        "name_zh": "精密机床与工业机器人",
        "short_en": "Robotics",
        "short_zh": "机床机电",
        "color": "#7b9ec9",  # Precision steel slate
        "summary_en": "The 'mother machines' of industry: German Mittelstand & Swiss tooling, Japanese robotics, and China's automation surge.",
        "summary_zh": "“工业母机”与自动化核心：德瑞精密机床、日本工业机器人与伺服系统，以及中国智造装备集群崛起。",
    },
    {
        "id": "aerospace_defense",
        "name_en": "Aerospace & Aviation",
        "name_zh": "航空航天与高端装备",
        "short_en": "Aerospace",
        "short_zh": "航空航天",
        "color": "#9bb3cc",  # Aero titanium silver-blue
        "summary_en": "The apex of systems integration: Seattle & Southern California, Toulouse's Airbus valley, Montreal, São José dos Campos, and China's COMAC.",
        "summary_zh": "现代系统工程巅峰：西雅图波音与图卢兹空客双雄，延伸至蒙特利尔、巴西航空谷及上海/西安大飞机产业链。",
    },
    {
        "id": "pharma_biotech",
        "name_en": "Pharma, Biotech & MedTech",
        "name_zh": "生物医药与医疗器械",
        "short_en": "Biotech",
        "short_zh": "生物医药",
        "color": "#4fb89a",  # Bio-mint teal
        "summary_en": "From Basel & Boston/New Jersey R&D strongholds to Ireland's biologics hubs, India's generic API powerhouse, and China's CXO clusters.",
        "summary_zh": "从巴塞尔与波士顿/新泽西原研高地，向爱尔兰生物制剂基地、印度原料药与仿制药中心及中国长三角 CXO 扩散。",
    },
    {
        "id": "food_agri",
        "name_en": "Food Processing & Agribusiness",
        "name_zh": "食品加工与现代农工",
        "short_en": "AgriFood",
        "short_zh": "食品农工",
        "color": "#b8a04b",  # Harvest ochre gold
        "summary_en": "Industrialization of the food chain: from Chicago meatpacking & Rotterdam ports to Brazil/Argentina soy-protein hubs, New Zealand dairy, and Asian cold-chain clusters.",
        "summary_zh": "农业工业化与全球冷链：从芝加哥肉联厂与荷兰食品谷，延展至巴西/阿根廷粮油肉类、新西兰乳业与东南亚精深加工基地。",
    },
    {
        "id": "minerals_metals",
        "name_en": "Critical Minerals & Non-Ferrous",
        "name_zh": "关键矿产与有色冶炼",
        "short_en": "Minerals",
        "short_zh": "关键矿产",
        "color": "#c97a40",  # Copper-ore terracotta
        "summary_en": "The resource backbone of electrification: Chilean & Peruvian copper/lithium, Australian iron & spodumene, Indonesian nickel smelting, DRC cobalt, and China's rare-earth refining.",
        "summary_zh": "电气化时代的矿业底座：智利/秘鲁铜锂、澳大利亚铁矿与锂辉石、印尼红土镍矿本土冶炼、刚果（金）钴铜及中国稀土精炼。",
    },
]

# Public dataset registry for automated download & provenance reporting
PUBLIC_SOURCES = {
    "natural_earth_countries": {
        "name": "Natural Earth 50m Admin-0 Countries (Vector)",
        "provider": "Natural Earth",
        "url": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
        "filename": "ne_50m_admin_0_countries.geojson",
        "license": "Public Domain",
        "coverage": "High-resolution 1:50m global sovereign vector boundaries, coastlines & ISO-A3 codes",
    },
    "owid_maddison_gdp": {
        "name": "Maddison Project Database — Historical GDP per Capita (1760–2022)",
        "provider": "University of Groningen / Our World in Data",
        "url": "https://ourworldindata.org/grapher/gdp-per-capita-maddison-project-database.csv?v=1&csvType=full&useColumnShortNames=true",
        "filename": "owid_maddison_gdp_pc.csv",
        "license": "CC BY 4.0",
        "coverage": "Long-run real GDP per capita (2011 int-$) from 1760 to 2022",
    },
    "owid_population": {
        "name": "Historical World Population (1760–2023)",
        "provider": "HYDE / UN WPP via Our World in Data",
        "url": "https://ourworldindata.org/grapher/population.csv?v=1&csvType=full&useColumnShortNames=true",
        "filename": "owid_population.csv",
        "license": "CC BY 4.0",
        "coverage": "Country-level historical population from 1760 to 2023",
    },
    "owid_energy": {
        "name": "Energy Institute & OWID Energy Dataset (1900–2023)",
        "provider": "Energy Institute / Ember / Our World in Data",
        "url": "https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv",
        "filename": "owid_energy_data.csv",
        "license": "CC BY 4.0",
        "coverage": "Primary energy, coal, oil, gas, nuclear, renewables & electricity TWh",
    },
    "wri_power_plants": {
        "name": "Global Power Plant Database (v1.3)",
        "provider": "World Resources Institute (WRI)",
        "url": "https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv",
        "filename": "global_power_plant_database.csv",
        "license": "CC BY 4.0",
        "coverage": "~35,000 georeferenced power plants (MW, fuel type & 2013-2019 generation time series)",
    },
    "gem_power_tracker": {
        "name": "Global Integrated Power Tracker (GIPT, Feb 2025)",
        "provider": "Global Energy Monitor (GEM)",
        "url": "https://open-energy-transition.github.io/global_energy_monitor_power_tracker/Global-Integrated-Power-February-2025-update-II.xlsx",
        "filename": "gem_gipt.xlsx",
        "license": "CC BY 4.0",
        "coverage": "~142,200 unit-level records across ~109,800 global power stations (coal, gas/oil, nuclear, hydro, wind, solar, bioenergy, geothermal)",
    },
    "worldbank_indicators": {
        "name": "World Bank Open Data — Manufacturing, GDP, R&D & Port Traffic (1960–2024)",
        "provider": "The World Bank",
        "url": "https://api.worldbank.org/v2/",
        "filename": "worldbank_indicators.json",
        "license": "CC BY 4.0",
        "coverage": "NV.IND.MANF.CD, NV.IND.MANF.ZS, NY.GDP.MKTP.CD, GB.XPD.RSDV.GD.ZS, IS.SHP.GOOD.TU",
    },
    "un_comtrade_bilateral": {
        "name": "UN Comtrade Public v1 — Bilateral HS Commodity Trade Flows (2010 vs 2023)",
        "provider": "United Nations Statistics Division (UNSD)",
        "url": "https://comtradeapi.un.org/public/v1/preview/C/A/HS",
        "filename": "un_comtrade_bilateral.json",
        "license": "UN Open Data",
        "coverage": "Real bilateral exports across 18 core industrial economies covering all 12 HS industrial chains",
    },
    "unido_industrial_stats": {
        "name": "UNIDO Industrial Statistics — CIP & INDSTAT (via World Bank API)",
        "provider": "United Nations Industrial Development Organization (UNIDO)",
        "url": "https://stat.unido.org/",
        "filename": "unido_indicators.json",
        "license": "CC BY 4.0 / UN Open Data",
        "coverage": "Medium & high-tech MVA % (SDG 9.b.1), MHT exports %, and INDSTAT sectoral structure (Machinery, Chemicals, Textiles, Food)",
    },
}

# Hex grid spatial resolution (projected width in hex units)
# ~155 hex columns across longitude gives ~11,000 global land hexes — crisp detail & 60fps Canvas rendering
HEX_GRID_COLS = 188
HEX_LAT_MIN = -56.0  # Exclude Antarctica to maximize inhabited industrial landmass visibility
HEX_LAT_MAX = 74.0

# Major countries tracked in World Bank batching (~69 industrial & emerging economies covering >98% of global manufacturing)
WB_COUNTRIES = [
    "GBR", "USA", "DEU", "FRA", "BEL", "NLD", "ITA", "ESP", "POL", "CZE",
    "SWE", "CHE", "AUT", "FIN", "NOR", "RUS", "UKR", "TUR", "JPN", "KOR",
    "CHN", "HKG", "SGP", "MYS", "THA", "VNM", "IDN", "PHL", "IND", "BGD",
    "PAK", "AUS", "NZL", "CAN", "MEX", "BRA", "ARG", "CHL", "COL", "ZAF",
    "EGY", "MAR", "NGA", "SAU", "ARE", "ISR", "IRL", "HUN", "ROU", "PRT",
    "DNK", "GRC", "KAZ", "PER", "ETH", "LKA", "QAT", "DZA", "KEN", "COD",
    "SRB", "SVK", "BGR", "UZB", "OMN", "KWT", "JOR", "GHA", "AGO",
]

WB_INDICATORS = {
    "manf_usd": "NV.IND.MANF.CD",       # Manufacturing, value added (current US$)
    "manf_pct": "NV.IND.MANF.ZS",       # Manufacturing, value added (% of GDP)
    "gdp_usd": "NY.GDP.MKTP.CD",        # GDP (current US$)
    "rd_pct": "GB.XPD.RSDV.GD.ZS",      # R&D expenditure (% of GDP)
    "port_teu": "IS.SHP.GOOD.TU",       # Container port traffic (TEU)
}

# UNIDO (United Nations Industrial Development Organization) CIP & INDSTAT official indicators via World Bank API
UNIDO_INDICATORS = {
    "mht_va_pct": "NV.MNF.TECH.ZS.UN",   # Medium & high-tech manufacturing value added (% MVA, UNIDO CIP / SDG 9.b.1)
    "mht_exp_pct": "TX.MNF.TECH.ZS.UN",  # Medium & high-tech exports (% manufactured exports, UNIDO CIP)
    "mach_va_pct": "NV.MNF.MTRN.ZS.UN",  # Machinery & transport equipment (% MVA, UNIDO INDSTAT)
    "chem_va_pct": "NV.MNF.CHEM.ZS.UN",  # Chemicals (% MVA, UNIDO INDSTAT)
    "txtl_va_pct": "NV.MNF.TXTL.ZS.UN",  # Textiles & clothing (% MVA, UNIDO INDSTAT)
    "food_va_pct": "NV.MNF.FBTO.ZS.UN",  # Food, beverages & tobacco (% MVA, UNIDO INDSTAT)
}
