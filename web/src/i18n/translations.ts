import type { FlowType, Lang, LifecycleState } from '../types/atlas';

export const UI_TEXT = {
  brandTitle: { zh: 'INDUSCIV', en: 'INDUSCIV' },
  brandSub: {
    zh: '全球工业文明变迁图谱',
    en: 'Atlas of Global Industrial Civilization',
  },
  searchPlaceholder: {
    zh: '搜索工业枢纽、国家或奇观…',
    en: 'Search hub, country, or wonder…',
  },
  explorerBtn: { zh: '数据探索器', en: 'Explorer' },
  auditBtn: { zh: '数据溯源', en: 'Provenance' },
  lensesHeader: { zh: '文明总览', en: 'Civilization Overview' },
  sectionBackbone: { zh: '能源与物流底座', en: 'Energy & Logistics Backbone' },
  chainsHeader: { zh: '十二大实体产业', en: '12 Core Industries' },
  sectionMacroSandbox: { zh: '宏观透视与贸易沙盘', en: 'Macro & Trade Sandbox' },
  lensOverview: { zh: '全球工业文明总览', en: 'Global Civilization Overview' },
  lensOverviewDesc: {
    zh: 'Natural Earth 1:50m 矢量底图、产业带热力与全部迁徙航线',
    en: 'Natural Earth 1:50m vector map, industrial belts & active migrations',
  },
  lensTrade: { zh: 'UN Comtrade 双边贸易流', en: 'UN Comtrade Trade Flows' },
  lensTradeDesc: {
    zh: '联合国真实 HS 编码双边出口金额（2010 vs 2023，$B 按线宽映射）',
    en: 'Real UN bilateral HS-code export corridors (2010 vs 2023, width scaled to USD B)',
  },
  lensShock: { zh: '关税/断链冲击模拟器', en: 'Tariff & Shock Simulator' },
  lensShockDesc: {
    zh: '基于 UN Comtrade 真实贸易基数，动态测算加税或断链的冲击缺口与替代迁徙承接地',
    en: 'Stress-test tariffs or disruptions on real UN Comtrade flows to model rerouting & supply gaps',
  },
  shockModeTariff: { zh: '加征关税', en: 'Tariff Shock' },
  shockModeDisrupt: { zh: '节点断链', en: 'Node Disruption' },
  shockSimulateBtn: { zh: '模拟该走廊加税', en: 'Stress-Test Tariff' },
  shockMethodologyNote: {
    zh: '模型说明：基于 UN Comtrade 2023 实证双边贸易基数与分行业 Armington 替代弹性（纺织 3.2 → 芯片 1.1）进行短期情景推演，用于结构性敏感度分析。',
    en: 'Methodology: Scenario stress-test built on UN Comtrade 2023 empirical corridors using sector Armington elasticities (Textiles 3.2 → Silicon 1.1).',
  },
  tradeDossier: { zh: 'UN Comtrade 真实贸易走廊', en: 'UN Comtrade Trade Corridor' },
  tradeYearLabel: { zh: '贸易年份', en: 'Trade Year' },
  tradeChainAll: { zh: '全部12大HS产业', en: 'All 12 HS Chains' },
  tradeMirrorNote: {
    zh: '注：部分非直报地区（如台湾/孟加拉）采用主要贸易伙伴官方镜像进口数据（Mirror Import）补齐。',
    en: 'Note: Non-reporting territories (e.g. TWN/BGD) use official partner Mirror Import data.',
  },
  lensEnergy: { zh: '全球电厂与能源转型', en: 'Power Grid & Energy' },
  lensEnergyDesc: {
    zh: 'WRI 34,934座真实电厂空间节点（悬停/点击查看单座电厂详情）',
    en: '34,934 WRI power plants mapped onto vector continents (hover/click for plant details)',
  },
  powerDossier: { zh: 'WRI 真实电厂集群档案', en: 'WRI Power Plant Cluster' },
  lensUnido: { zh: 'UNIDO 中高技术制造', en: 'UNIDO Tech & CIP' },
  lensUnidoDesc: {
    zh: '联合国工发组织（UNIDO）中高技术制造业占比、出口升级与 INDSTAT 行业结构',
    en: 'UNIDO Medium & High-Tech MVA % (SDG 9.b.1), MHT exports & INDSTAT industrial structure',
  },
  lensRd: { zh: '研发投入与科技壁垒', en: 'R&D & Tech Frontier' },
  lensRdDesc: {
    zh: '世界银行真实 R&D 占 GDP 比重与全球科创集群分布',
    en: 'World Bank R&D expenditure (% of GDP) & global tech hubs',
  },
  lensRust: { zh: '铁锈带与转型重生', en: 'Rust Belt & Reinvention' },
  lensRustDesc: {
    zh: '追踪欧美日传统重工衰退与城市再生轨迹',
    en: 'Deindustrialization, hollowing-out & post-industrial pivots',
  },
  lensMaritime: { zh: '海运动脉与咽喉要道', en: 'Maritime Arteries' },
  lensMaritimeDesc: {
    zh: '苏伊士、马六甲、巴拿马运河与远洋干线',
    en: 'Chokepoints, container hubs & oceanic trade trunks',
  },
  focusMode: { zh: '全屏沙盘', en: 'Focus Map' },
  showPanels: { zh: '显示面板', en: 'Show Panels' },
  compareBtn: { zh: '双城对比', en: 'Compare Hub' },
  exitCompare: { zh: '退出对比', en: 'Exit Compare' },
  comparePick: { zh: '选择对比目标枢纽…', en: 'Pick a hub to compare…' },
  classicMatchups: { zh: '经典工业史对照', en: 'Classic Industrial Matchups' },
  cumulativeTrails: { zh: '叠加历史迁徙轨', en: 'Cumulative Trails' },
  playDocumentary: { zh: '自动演进', en: 'Play 1760–2025' },
  pauseDocumentary: { zh: '暂停演进', en: 'Pause' },
  eraBriefing: { zh: '时代战略简报', en: 'Epoch Briefing' },
  activeMigrations: { zh: '本时代核心产业迁徙', en: 'Key Migrations in This Epoch' },
  clickArcHint: {
    zh: '点击地图上任意迁徙弧线或下方条目，查看驱动因素拆解',
    en: 'Click any migration arc on the map or below to inspect its 4-factor drivers',
  },
  cityViewTitle: { zh: '工业枢纽视图', en: 'Industrial Hub View' },
  yieldsTitle: { zh: '文明产出面板（当前时代）', en: 'Civilization Yields (Active Epoch)' },
  districtsTitle: { zh: '特色城区', en: 'Specialized Districts' },
  wonderTitle: { zh: '工业奇观', en: 'Industrial Wonder' },
  wonderUnlocked: { zh: '已解锁', en: 'UNLOCKED' },
  wonderFuture: { zh: '将于后续时代解锁', en: 'UNLOCKS LATER' },
  trajectoryTitle: { zh: '260年工业实力演化（点击切换时代）', en: '260-Year Trajectory (Click Epoch)' },
  connectedFlows: { zh: '关联产业迁徙', en: 'Connected Migrations' },
  inbound: { zh: '迁入承接', en: 'INBOUND' },
  outbound: { zh: '外迁输出', en: 'OUTBOUND' },
  countryBenchmark: { zh: '所属经济体真实公开数据', en: 'National Empirical Data Benchmark' },
  empiricalSourceNote: {
    zh: '来源：世界银行 / Maddison 历史数据库 / OWID 能源数据',
    en: 'Sources: World Bank / Maddison Project / OWID Energy',
  },
  advisorTitle: { zh: '产业迁徙顾问', en: 'Migration Advisor' },
  driverBreakdown: { zh: '四维驱动因子拆解', en: 'Four-Factor Driver Decomposition' },
  flyToOrigin: { zh: '定位迁出地', en: 'Focus Origin' },
  flyToDest: { zh: '定位承接地', en: 'Focus Destination' },
  noFlowsInEra: {
    zh: '当前筛选镜头与时代下暂无迁徙弧线，可切换镜头或开启“叠加历史迁徙轨”。',
    en: 'No migration arcs in this lens & epoch. Switch lens or enable Cumulative Trails.',
  },
  loadingTitle: {
    zh: '正在载入全球工业文明矢量图谱…',
    en: 'Loading Global Vector Industrial Atlas…',
  },
  loadingSub: {
    zh: '正在加载 Natural Earth 1:50m 全球矢量国界、34,934 座电厂与 260 年宏观序列',
    en: 'Mounting Natural Earth 1:50m vector boundaries, 34,934 power plants & 260-year series',
  },
  regions: {
    global: { zh: '全球', en: 'Global' },
    europe: { zh: '欧洲', en: 'Europe' },
    americas: { zh: '北美', en: 'N. America' },
    eastAsia: { zh: '东亚', en: 'East Asia' },
    southSeAsia: { zh: '南亚/东盟', en: 'S/SE Asia' },
  },
  displayMode: {
    both: { zh: '叠加展示', en: 'Overlay' },
    layout: { zh: '仅产业布局', en: 'Layout Only' },
    flows: { zh: '仅迁徙路径', en: 'Flows Only' },
  },
  explorer: {
    title: { zh: '全球工业数据探索器', en: 'Global Industrial Data Explorer' },
    subtitle: {
      zh: '基于 Maddison 历史GDP（1820–2022）、世界银行制造业增加值与 OWID 能源数据实时联动',
      en: 'Live empirical view powered by Maddison GDP (1820–2022), World Bank Manufacturing & OWID Energy',
    },
    tabShares: { zh: '全球份额变迁', en: 'Global Shares' },
    tabUnido: { zh: 'UNIDO 工业竞争力', en: 'UNIDO Tech & CIP' },
    tabTrade: { zh: 'UN Comtrade 双边贸易', en: 'UN Comtrade Matrix' },
    tabScatter: { zh: '国家散点图', en: 'Economy Scatter' },
    tabEnergy: { zh: '全球电力与低碳', en: 'Power & Clean Grid' },
    tabHubs: { zh: '工业枢纽排行', en: 'Hub Ranking' },
    unidoHint: {
      zh: '数据采自联合国工业发展组织（UNIDO）CIP 工业竞争力数据库与 INDSTAT 制造业行业结构（经由世界银行官方接口）。展示中高技术制造占比（SDG 9.b.1）、中高技术制成品出口占比、人均制造业增加值及四大细分行业构成。',
      en: 'Official UNIDO CIP & INDSTAT industrial indicators (via World Bank API): Medium & High-Tech MVA % (SDG 9.b.1), MHT % of manufactured exports, MVA per capita, and sectoral value-added mix.',
    },
    tradeHint: {
      zh: '数据直接采自 UN Comtrade Public v1 API（HS 61+62 服装、HS 72 钢铁、HS 87 汽车、HS 8517+8471 电子/服务器、HS 8542 芯片、HS 8507+8541 锂电光伏）。点击任意走廊直接在地图上高亮追踪。',
      en: 'Direct empirical flows from UN Comtrade Public v1 API across 6 HS industrial chains (2010 vs 2023). Click any corridor to highlight it on the vector map.',
    },
    shareMetricManf: { zh: '制造业增加值份额 (World Bank, 2004–2022)', en: 'Manufacturing Value Added Share (World Bank, 2004–2022)' },
    shareMetricGdp: { zh: '实际GDP历史份额 (Maddison, 1820–2022)', en: 'Real GDP Historical Share (Maddison, 1820–2022)' },
    shareMetricPop: { zh: '国家人口历史份额 (OWID, 1820–2022)', en: 'Population Historical Share (OWID, 1820–2022)' },
    scatterX: { zh: '人均GDP (Maddison 2011 国际美元, 对数轴)', en: 'GDP per Capita (Maddison 2011 int-$, log scale)' },
    scatterY: { zh: '制造业占GDP比重 % (World Bank)', en: 'Manufacturing % of GDP (World Bank)' },
    scatterHint: { zh: '气泡大小 = 制造业增加值规模（十亿美元）；点击国家或枢纽可直接飞跃至地图定位', en: 'Bubble size = Manufacturing Value Added (USD B). Click any row to fly to its hub on the map.' },
    energyHint: { zh: '横条长度 = 发电总量（TWh，OWID 最新实证）；色段 = 低碳电力（核电+水电+风光）占比。点击经济体飞跃至核心工业枢纽。', en: 'Bar length = Total Electricity Generation (TWh, OWID). Green segment = Low-Carbon Share (Nuclear + Hydro + Wind/Solar). Click any economy to fly to its flagship hub.' },
  },
  provenance: {
    title: { zh: '多源公开数据溯源与完整性审计', en: 'Public Data Provenance & Integrity Audit' },
    subtitle: {
      zh: '借鉴 Karpathy usaciv 工程教训：每次 ETL 构建自动执行覆盖率与引用完整性审计，明确区分实证统计与历史推演层。',
      en: 'Inspired by Karpathy’s usaciv lessons: every ETL run audits completeness & references, separating empirical statistics from historical synthesis.',
    },
    statusPass: { zh: '审计通过 PASS', en: 'AUDIT PASS' },
    empiricalLayer: { zh: '实证统计数据层（公开权威接口）', en: 'Empirical Statistics Layer (Public APIs)' },
    curatedLayer: { zh: '结构化历史推演层（城市兴衰与迁徙机制）', en: 'Curated Historical Synthesis Layer' },
    missingNote: { zh: '缺失与口径透明披露', en: 'Transparent Missing-Data Disclosure' },
  },
} as const;

export const LIFECYCLE_LABELS: Record<LifecycleState, { zh: string; en: string; color: string }> = {
  dormant: { zh: '尚未工业化', en: 'Pre-Industrial', color: '#6b7a8a' },
  emerging: { zh: '萌芽起飞', en: 'Emerging', color: '#38a3b8' },
  peak: { zh: '黄金时代', en: 'Peak Era', color: '#e2b144' },
  rust: { zh: '铁锈衰退', en: 'Rust Belt', color: '#d97742' },
  reborn: { zh: '转型重生', en: 'Reborn', color: '#3ba57a' },
};

export const YIELD_META = [
  { key: 'production', zh: '生产力', en: 'Production', color: '#d97742' },
  { key: 'gold', zh: '金币', en: 'Gold (GDP)', color: '#e2b144' },
  { key: 'science', zh: '科技', en: 'Science', color: '#38a3b8' },
  { key: 'energy', zh: '能源', en: 'Energy', color: '#3ba57a' },
  { key: 'logistics', zh: '物流', en: 'Logistics', color: '#5b9bd5' },
] as const;

export const DISTRICT_LABELS: Record<string, { zh: string; en: string }> = {
  textile_mill: { zh: '纺织工业区', en: 'Textile Mills' },
  steel_works: { zh: '煤钢冶金区', en: 'Steel Works' },
  shipyard: { zh: '深水造船厂', en: 'Super Shipyard' },
  auto_plant: { zh: '汽车总装带', en: 'Auto Assembly' },
  electronics_park: { zh: '电子智造园', en: 'Electronics Park' },
  wafer_fab: { zh: '先进晶圆厂', en: 'Wafer Fab' },
  battery_giga: { zh: '动力电池超级厂', en: 'Battery Gigafactory' },
  ai_compute: { zh: 'AI算力集群', en: 'AI Compute Corridor' },
  mega_port: { zh: '国际枢纽港', en: 'Mega Container Port' },
  campus_rd: { zh: '顶尖科研园区', en: 'R&D Campus' },
  energy_hub: { zh: '能源重化工区', en: 'Energy & Minerals' },
};

export const DRIVER_META = [
  { key: 'labor_cost', zh: '要素与人工成本', en: 'Labor & Cost Arbitrage', color: '#d97742' },
  { key: 'energy_tech', zh: '能源与技术范式', en: 'Energy & Tech Paradigm', color: '#3ba57a' },
  { key: 'logistics', zh: '港口物流与区位', en: 'Logistics & Proximity', color: '#5b9bd5' },
  { key: 'geopolitics', zh: '地缘关税与政策', en: 'Geopolitics & Policy', color: '#e04f44' },
] as const;

export const FUEL_LABELS: Record<string, { zh: string; en: string; color: string }> = {
  coal: { zh: '煤电', en: 'Coal', color: '#e06c38' },
  gas: { zh: '气电', en: 'Gas', color: '#5b9bd5' },
  oil: { zh: '油电', en: 'Oil', color: '#c48148' },
  nuclear: { zh: '核电', en: 'Nuclear', color: '#e2b144' },
  hydro: { zh: '水电', en: 'Hydro', color: '#38a3b8' },
  wind: { zh: '风电', en: 'Wind', color: '#3ba57a' },
  solar: { zh: '光伏', en: 'Solar', color: '#f0c451' },
  biomass: { zh: '生物质', en: 'Biomass', color: '#7cc4a0' },
  waste: { zh: '垃圾发电', en: 'Waste', color: '#8fb868' },
  geo_storage: { zh: '地热/储能', en: 'Geo/Storage', color: '#6ec4c4' },
  geothermal: { zh: '地热', en: 'Geothermal', color: '#6ec4c4' },
  other: { zh: '其他', en: 'Other', color: '#8a99a8' },
};

export const POWER_FILTER_META: Record<string, { zh: string; en: string; color: string }> = {
  all: { zh: '全部电源', en: 'All Power', color: '#edeae4' },
  thermal: { zh: '火电', en: 'Thermal', color: '#e06c38' },
  coal: { zh: '煤电', en: 'Coal', color: '#e06c38' },
  gas: { zh: '气电', en: 'Gas', color: '#5b9bd5' },
  oil: { zh: '油电/热电', en: 'Oil/Cogen', color: '#c48148' },
  hydro: { zh: '水电', en: 'Hydro', color: '#38a3b8' },
  nuclear: { zh: '核电', en: 'Nuclear', color: '#e2b144' },
  non_hydro: { zh: '非水新能源', en: 'Non-Hydro', color: '#3ba57a' },
  wind: { zh: '风电', en: 'Wind', color: '#3ba57a' },
  solar: { zh: '光伏', en: 'Solar', color: '#f0c451' },
  biomass: { zh: '生物质', en: 'Biomass', color: '#7cc4a0' },
  waste: { zh: '垃圾发电', en: 'Waste', color: '#8fb868' },
  geo_storage: { zh: '地热/储能', en: 'Geo/Storage', color: '#6ec4c4' },
};

export const UNIDO_SECTOR_META = [
  { key: 'mach', zh: '机械与交通设备', en: 'Machinery & Transport', color: '#5b9bd5' },
  { key: 'chem', zh: '化学制品', en: 'Chemicals', color: '#38a3b8' },
  { key: 'txtl', zh: '纺织与服装', en: 'Textiles & Apparel', color: '#d97742' },
  { key: 'food', zh: '食品饮料烟草', en: 'Food & Beverages', color: '#e2b144' },
  { key: 'other', zh: '其他制造', en: 'Other Mfg.', color: '#4c5b6b' },
] as const;

export const FLOW_TYPE_META: Record<
  FlowType,
  { zh: string; en: string; color: string; desc_zh: string; desc_en: string }
> = {
  cost_offshoring: {
    zh: '成本梯度外迁',
    en: 'Cost Offshoring',
    color: '#d4a84f',
    desc_zh: '由要素成本与规模效应驱动的跨国梯度转移',
    desc_en: 'Cross-border cost & scale-driven migration',
  },
  outbound_expansion: {
    zh: '产能反向出海',
    en: 'Outbound Expansion',
    color: '#34d399',
    desc_zh: '本土强势产业主动赴海外建厂与全球化布局',
    desc_en: 'Active global factory expansion by leading industrial powers',
  },
  nearshoring: {
    zh: '近岸与友岸重构',
    en: 'Nearshoring',
    color: '#60a5fa',
    desc_zh: '面向欧美大市场的邻近自贸区（墨/东欧/北非等）集聚',
    desc_en: 'Regional FTA clustering close to US/EU end-markets',
  },
  reshoring: {
    zh: '技术/安全回流',
    en: 'Strategic Reshoring',
    color: '#c084fc',
    desc_zh: '产业政策与地缘安全驱动的关键产能逆向回流（如芯片/医药）',
    desc_en: 'Policy & security-driven strategic reshoring (e.g. chips/biopharma)',
  },
  resource_upstream: {
    zh: '资源锁定与产地冶炼',
    en: 'Resource Upstream',
    color: '#f59e0b',
    desc_zh: '围绕关键矿产、低价油气与大宗农产的产地精炼与动脉',
    desc_en: 'Feedstock, critical-mineral & agro-industrial upstream corridors',
  },
};

export function pickText(lang: Lang, zh: string, en: string): string {
  return lang === 'zh' ? zh : en;
}

export function formatPopulation(popM: number | null | undefined, lang: Lang): string {
  if (popM == null || Number.isNaN(popM)) return '—';
  if (lang === 'zh') {
    if (popM >= 100) return `${(popM / 100).toFixed(2)} 亿`;
    if (popM >= 1) return `${Math.round(popM * 100).toLocaleString()} 万`;
    return `${Math.round(popM * 100)} 万`;
  }
  if (popM >= 1000) return `${(popM / 1000).toFixed(2)}B`;
  if (popM >= 10) return `${popM.toFixed(1)}M`;
  return `${popM.toFixed(2)}M`;
}

export function formatCapacityMw(mw: number): string {
  if (mw >= 1000) return `${(mw / 1000).toFixed(2)} GW`;
  return `${Math.round(mw).toLocaleString()} MW`;
}
