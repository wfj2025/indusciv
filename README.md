# IndusCiv — 全球产业迁徙与工业文明变迁图谱
**Global Industrial Migration & Civilization Atlas (1760–2025+)**

Inspired by Andrej Karpathy's [`usaciv`](https://karpathy.ai/usaciv/) methodology, **IndusCiv** reconciles real multi-source public datasets onto a global hexagonal strategy map and translates 260 years of global industrial migration into an interactive, bilingual (中文 / English) editorial command atlas.

---

## 核心特性 / Key Features

- **全球矢量战略底座 / Natural Earth 1:50m Vector Backbone**: 206 sovereign territories (967 crisp vector polygons, 22,483 vertices) rendered at 60fps via HiDPI Canvas 2D `Path2D`, with clipped sub-national industrial belt heat halos and country hover telemetry.
- **真实多源公开数据管线 / Real Public Data Python ETL (`etl/`)**:
  - **Natural Earth 50m Admin-0**: High-resolution global sovereign vector boundaries, coastlines & ISO-A3 codes.
  - **Maddison Project Database (via OWID)**: 17,368 country-year real GDP per capita points (1760–2022).
  - **Our World in Data Population**: 48,407 historical population points (1760–2023).
  - **Energy Institute / OWID Energy**: 10,895 country-year primary energy, coal, oil, gas, nuclear, renewables & electricity records (1900–2023).
  - **WRI Global Power Plant Database v1.3**: 34,934 / 34,934 real power plants (**5,707.0 GW**) aggregated into 3,845 pinpoint spatial energy nodes over the vector continents.
  - **World Bank Open Data API**: 10,277 records across Manufacturing Value Added (`NV.IND.MANF.CD`, `NV.IND.MANF.ZS`), GDP (`NY.GDP.MKTP.CD`), R&D % GDP (`GB.XPD.RSDV.GD.ZS`), and Container Port Traffic (`IS.SHP.GOOD.TU`).
  - **UN Comtrade Public v1 API**: 4,983 real bilateral HS-code trade records (2010 vs 2023) across 18 core industrial economies covering HS `61+62`, `72`, `87`, `8517+8471`, `8542`, and `8507+8541` (228 bilateral corridors + mirror-import coverage for TWN/BGD).
- **5 大工业时代 × 6 条核心产业迁徙链 / 5 Industrial Epochs × 6 Chains**:
  - Eras: `1760–1850` (Steam & Textiles) → `1850–1945` (Steel, Rail & Electrification) → `1945–1990` (Mass Production & East Asian Flying Geese) → `1990–2015` (Hyper-Globalization & World's Factory) → `2015–2025+` (Clean Tech, Semiconductors & AI Compute).
  - Chains: Textiles & Apparel · Steel & Shipbuilding · Automotive & EVs · Consumer Electronics · Semiconductors · Clean Energy & AI Compute.
  - **82 Flagship Industrial Hubs** · **53 Animated Migration Arcs** with 4-factor driver decomposition · **20 Industrial Wonders** · **6 Maritime Chokepoints & Trunk Corridors**.
- **交互视图 / Interactive Views**:
  - 13 tactical lenses (`Overview`, `UN Comtrade Bilateral Trade Flows (2010 vs 2023)`, `Tariff & Supply-Chain Shock Simulator`, `WRI Power Grid & Energy`, `World Bank R&D & Tech Frontier`, `Rust Belt & Reinvention`, `Maritime Arteries`, plus 6 dedicated industrial chain lenses) + **Focus Map (`F`)** theater mode.
  - **Tariff & Supply-Chain Shock Simulator**: Stress-test bilateral tariffs (`+5%–100%`) or node disruptions (`10%–95%`) on real UN Comtrade 2023 corridors using sector Armington elasticities to visualize crimson disrupted corridors, emerald rerouting beneficiaries, unmet short-run supply gaps, and price pass-through shocks.
  - **Continuous Year Scrubber (1760–2025)** with `1x/2x` documentary playback & chronological migration reveal.
  - Civilization-style **City / Hub View** & **Dual-Hub Comparator** (overlaid 260-year trajectory SVG, side-by-side 5-yield bars, 1-click classic matchups like Detroit vs. Shenzhen, and live World Bank/Maddison/OWID national benchmarks).
  - **Migration Advisor** (4-factor decomposition: Labor Cost, Energy/Tech, Logistics, Geopolitics).
  - **Global Data Explorer** (2004–2022 World Bank Manufacturing Share & 1820–2022 Maddison GDP Share stacked chart, GDP/cap vs Manufacturing % bubble scatter plot, OWID Power & Low-Carbon Electricity comparison, sortable 82-hub ranking table).
  - **Automated Provenance & Completeness Audit (`data/audit_report.json`)**: Transparently separates empirical public datasets from curated historical synthesis and flags reporting gaps.

---

## 仓库结构 / Repository Layout

```text
indusciv/
├── Makefile
├── etl/
│   ├── requirements.txt             # shapely, requests
│   ├── config.py                    # Canonical 5 eras, 6 chains, public dataset registry
│   ├── fetch_sources.py             # Automated downloader with caching & retries
│   ├── build_hexgrid.py             # Natural Earth -> axial hex grid + WRI 35k power plants spatial join
│   ├── curated_industrial_atlas.py  # 69 bilingual hubs, 43 migration arcs, 17 wonders, maritime routes
│   ├── reconcile_and_audit.py       # Multi-source reconciliation, Civ yields & completeness audit
│   └── run_pipeline.py              # Single-command ETL orchestrator
├── data/
│   ├── raw/                         # Cached raw public datasets (excluded from git)
│   └── audit_report.json            # Generated ETL provenance & completeness report
└── web/                             # React + TypeScript + Vite + Canvas 2D Atlas
    ├── public/data/                 # Generated hexgrid.json, atlas.json, audit_report.json
    └── src/
        ├── components/              # HexMapCanvas, TopBar, LensRail, EraTimeline, RightDrawer, ExplorerModal, ProvenanceModal
        ├── i18n/                    # Complete ZH / EN bilingual dictionary
        ├── styles/                  # Editorial Dark Command Atlas design system
        └── types/                   # Strict TypeScript interfaces
```

---

## 快速启动 / Quick Start

```bash
# 1. Install ETL Python dependencies & run full real-data pipeline
pip install -r etl/requirements.txt
python3 etl/run_pipeline.py

# 2. Install frontend dependencies & launch dev server
cd web
npm install
npm run dev
```

Or simply run `make etl` followed by `make dev`.
