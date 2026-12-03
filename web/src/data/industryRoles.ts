import type { ChainId, IndustrialHub, Lang } from '../types/atlas';

export interface HsSubGroup {
  id: string;
  zh: string;
  en: string;
  codes: string[];
}

export interface HsChapterDef {
  code: string;
  zh: string;
  en: string;
  group: string;
}

/** L1 backbone groups for Textiles & Apparel (HS 2022 Chapters 50–67) */
export const TEXTILE_HS_GROUPS: HsSubGroup[] = [
  {
    id: 'grp:50-55',
    zh: '上游纤维纱线 (50-55)',
    en: 'Fibers & Yarn (50-55)',
    codes: ['50', '51', '52', '53', '54', '55'],
  },
  {
    id: 'grp:56-60',
    zh: '中游织物面料 (56-60)',
    en: 'Fabrics & Knits (56-60)',
    codes: ['56', '57', '58', '59', '60'],
  },
  {
    id: 'grp:61-63',
    zh: '下游成衣家纺 (61-63)',
    en: 'Apparel & Home (61-63)',
    codes: ['61', '62', '63'],
  },
  {
    id: 'grp:64-67',
    zh: '鞋帽穿戴 (64-67)',
    en: 'Footwear & Headgear (64-67)',
    codes: ['64', '65', '66', '67'],
  },
];

/** L2 complete HS 2022 2-digit chapters (50–67) for Textiles, Apparel & Footwear */
export const TEXTILE_HS_CHAPTERS: HsChapterDef[] = [
  { code: '50', zh: '50 蚕丝', en: '50 Silk', group: 'grp:50-55' },
  { code: '51', zh: '51 羊毛及动物细毛纱线与机织物', en: '51 Wool & Fine Animal Hair', group: 'grp:50-55' },
  { code: '52', zh: '52 棉花、棉纱及棉机织物', en: '52 Cotton, Yarn & Woven Fabrics', group: 'grp:50-55' },
  { code: '53', zh: '53 其他植物纺织纤维与纸纱', en: '53 Vegetable Textile Fibers', group: 'grp:50-55' },
  { code: '54', zh: '54 化学纤维长丝', en: '54 Man-Made Filaments', group: 'grp:50-55' },
  { code: '55', zh: '55 化学纤维短纤', en: '55 Man-Made Staple Fibers', group: 'grp:50-55' },
  { code: '56', zh: '56 絮胎、毡呢、无纺织物及特种纱线', en: '56 Wadding, Felt & Nonwovens', group: 'grp:56-60' },
  { code: '57', zh: '57 地毯及纺织材料的其他铺地制品', en: '57 Carpets & Textile Floor Coverings', group: 'grp:56-60' },
  { code: '58', zh: '58 特种机织物、簇绒织物及刺绣品', en: '58 Special Woven Fabrics & Embroidery', group: 'grp:56-60' },
  { code: '59', zh: '59 浸渍/涂布织物及工业用纺织品', en: '59 Coated & Technical Textiles', group: 'grp:56-60' },
  { code: '60', zh: '60 针织物及钩编织物', en: '60 Knitted or Crocheted Fabrics', group: 'grp:56-60' },
  { code: '61', zh: '61 针织或钩编的服装及衣着附件', en: '61 Knitted Apparel & Clothing', group: 'grp:61-63' },
  { code: '62', zh: '62 非针织或非钩编的服装及衣着附件', en: '62 Woven Apparel & Clothing', group: 'grp:61-63' },
  { code: '63', zh: '63 其他纺织制成品、家纺及成套物品', en: '63 Home Textiles & Made-up Articles', group: 'grp:61-63' },
  { code: '64', zh: '64 鞋靴、护腿及类似品及其零件', en: '64 Footwear & Parts', group: 'grp:64-67' },
  { code: '65', zh: '65 帽类及其零件', en: '65 Headgear & Parts', group: 'grp:64-67' },
  { code: '66', zh: '66 雨伞、阳伞、手杖、鞭子及其零件', en: '66 Umbrellas, Parasols & Canes', group: 'grp:64-67' },
  { code: '67', zh: '67 已加工羽毛羽绒及其制品、人造花', en: '67 Prepared Feathers & Artificial Flowers', group: 'grp:64-67' },
];

/** Strip multi-industry parenthetical clutter from hub titles for crisp, topic-pure industry lists */
export function cleanHubDisplayName(rawName: string): string {
  return rawName.split('（')[0].split(' (')[0].trim();
}

/** Chain-specific role descriptions & priority boosts so hubs show 100% on-topic info per industry */
const HUB_CHAIN_ROLES: Partial<
  Record<ChainId, Record<string, { zh: string; en: string; boost?: number }>>
> = {
  textiles: {
    hangzhou_shaoxing: {
      zh: '柯桥全球最大轻纺面料与化纤交易制造中心',
      en: 'Keqiao world-leading chemical-fiber & fabric hub',
      boost: 26,
    },
    guangzhou_foshan: {
      zh: '番禺/中大面料与跨境快时尚柔性成衣集群（Shein生态）',
      en: 'Panyu/Zhongda rapid-response fast-fashion apparel cluster',
      boost: 24,
    },
    dhaka: {
      zh: '全球第二大成衣出口制造中心（欧美快时尚主力承接地）',
      en: 'World #2 garment export powerhouse for EU/US apparel',
      boost: 26,
    },
    xiamen_quanzhou: {
      zh: '晋江/石狮全球运动鞋服与功能性纺织品牌集群',
      en: 'Jinjiang/Shishi global sportswear, footwear & apparel hub',
      boost: 24,
    },
    ho_chi_minh: {
      zh: '越南南部成衣、运动鞋靴与功能面料出口重镇',
      en: 'Southern Vietnam footwear & garment export belt',
      boost: 22,
    },
    ningbo_yiwu: {
      zh: '雅戈尔男装、义乌针织袜业与浙东轻纺出口带',
      en: 'Zhejiang knitwear, hosiery & apparel export cluster',
      boost: 20,
    },
    istanbul_bursa: {
      zh: '面向欧盟的高效近岸快反成衣、家纺与毛织中心',
      en: 'EU nearshoring fast-fashion, home-textile & weaving hub',
      boost: 22,
    },
    ahmedabad_surat: {
      zh: '“印度曼彻斯特”棉纺与苏拉特化纤织物中心',
      en: 'Gujarat cotton spinning & Surat synthetic fabric hub',
      boost: 22,
    },
    chennai_tamilnadu: {
      zh: '蒂鲁布尔（Tiruppur）印度针织成衣与皮革鞋靴出口带',
      en: 'Tiruppur knitwear apparel & leather-footwear export corridor',
      boost: 16,
    },
    karachi_faisalabad: {
      zh: '巴基斯坦费萨拉巴德棉纱、家纺与牛仔布出口心脏',
      en: 'Faisalabad cotton yarn, home textiles & denim hub',
      boost: 20,
    },
    chittagong_port: {
      zh: '孟加拉吉大港成衣出口加工区与海运门户',
      en: 'Chittagong apparel EPZ & garment shipping gateway',
      boost: 18,
    },
    phnom_penh: {
      zh: '柬埔寨免关税成衣、箱包与鞋靴出口制造带',
      en: 'Cambodia duty-free garment, travel-goods & footwear hub',
      boost: 18,
    },
    danang_binhduong: {
      zh: '越南中南部鞋服与家纺外溢加工走廊',
      en: 'Central-South Vietnam footwear & apparel spillover belt',
      boost: 14,
    },
    bac_ninh_haiphong: {
      zh: '越南北部服装代工与中越跨境面料承接带',
      en: 'Northern Vietnam garment assembly & cross-border fabric belt',
      boost: -10, // Electronics-primary hub, demote slightly in Textiles ranking
    },
    manchester: {
      zh: '第一次工业革命全球机械棉纺摇篮',
      en: 'First Industrial Revolution mechanized cotton-spinning cradle',
      boost: 25,
    },
    milan_turin: {
      zh: '意大利高端奢侈面料、皮具鞋靴与成衣设计制造中心',
      en: 'Italian luxury fabrics, leather footwear & fashion cluster',
      boost: 18,
    },
    tangier: {
      zh: '摩洛哥面向西班牙/欧盟的快时尚近岸成衣基地',
      en: 'Morocco fast-fashion nearshoring hub for EU/Inditex',
      boost: 16,
    },
    addis_ethiopia: {
      zh: '东非哈瓦萨工业园零碳绿电成衣制造新兴承接地',
      en: 'East Africa Hawassa green-power apparel manufacturing park',
      boost: 16,
    },
    tashkent_navoi: {
      zh: '中亚棉纺全链条与欧亚成衣出口基地',
      en: 'Central Asia vertical cotton-to-apparel manufacturing hub',
      boost: 14,
    },
    lahore_sialkot: {
      zh: '旁遮普棉纺服装与体育轻工穿戴出口重镇',
      en: 'Punjab cotton apparel & sporting-goods textile hub',
      boost: 14,
    },
    medellin_bogota: {
      zh: '哥伦比亚安第斯时尚成衣与美洲近岸针织中心',
      en: 'Colombian fashion knitwear & Americas nearshoring hub',
      boost: 12,
    },
  },
  automotive: {
    stuttgart_munich: { zh: '奔驰/保时捷/宝马全球豪华车与动力总成心脏', en: 'Mercedes, Porsche & BMW global engineering core', boost: 24 },
    toyota_nagoya: { zh: '丰田精益生产（TPS）发源地与日本核心汽车集群', en: 'Toyota Production System cradle & Japan auto core', boost: 24 },
    detroit: { zh: '福特流水线诞生地与北美传统汽车工程中心', en: 'Birthplace of Ford assembly line & US auto engineering', boost: 22 },
    hefei_wuhan: { zh: '中国新能源汽车与智能网联整车超级增长极', en: 'China NEV & smart EV manufacturing powerhouse', boost: 22 },
    shenzhen_dongguan: { zh: '比亚迪总部与华南智能电动车三电核心', en: 'BYD HQ & South China EV powertrain cluster', boost: 22 },
    shanghai_suzhou: { zh: '特斯拉上海超级工厂、上汽与长三角汽车供应链心脏', en: 'Tesla Gigafactory Shanghai & Yangtze auto supply chain', boost: 22 },
    chongqing_liangjiang: { zh: '长安/赛力斯西南新能源汽车与汽摩全链集群', en: 'Changan/Seres Southwest China NEV hub', boost: 20 },
    monterrey: { zh: '北美 USMCA 近岸汽车与零部件出口桥头堡', en: 'USMCA nearshoring auto & parts export powerhouse', boost: 20 },
    bratislava_kosice: { zh: '全球人均汽车产量最高走廊（大众/起亚/沃尔沃）', en: 'World #1 per-capita auto corridor (VW/Kia/Volvo)', boost: 20 },
    bangkok_rayong: { zh: '“亚洲底特律”与中资电动车东南亚制造中心', en: 'Detroit of Asia & Chinese EV ASEAN manufacturing hub', boost: 18 },
    ulsan_pohang: { zh: '现代汽车全球最大单体整车厂与出口港', en: 'Hyundai world-largest single auto complex', boost: 20 },
    guangzhou_foshan: { zh: '广汽/广丰/小鹏华南整车与智能座舱基地', en: 'GAC/XPeng South China auto & smart-cockpit hub', boost: 16 },
  },
  semiconductors: {
    hsinchu_tainan: { zh: '台积电先进制程（3nm/2nm）全球晶圆代工绝对心脏', en: 'TSMC global leading-edge foundry epicenter', boost: 28 },
    seoul_pyeongtaek: { zh: '三星/SK海力士全球存储芯片（DRAM/HBM）霸主', en: 'Samsung & SK Hynix global memory/HBM powerhouse', boost: 26 },
    silicon_valley: { zh: '英伟达/AMD/博通与全球芯片设计 EDA 创新大脑', en: 'NVIDIA/AMD/EDA global chip design brain', boost: 24 },
    eindhoven: { zh: 'ASML 全球唯一 EUV 光刻机垄断研发制造中心', en: 'ASML sole global EUV lithography stronghold', boost: 26 },
    shanghai_suzhou: { zh: '中芯国际/华虹晶圆制造与长三角封测设备集群', en: 'SMIC/HuaHong foundry & Yangtze IC equipment belt', boost: 20 },
    phoenix: { zh: '台积电亚利桑那与英特尔美国先进晶圆回流核心', en: 'TSMC Arizona & Intel US advanced fab reshoring core', boost: 20 },
    kumamoto_kyushu: { zh: '台积电-索尼 JASM 熊本厂与日本“硅岛”复兴核心', en: 'TSMC-Sony JASM & Japan Silicon Island revival', boost: 20 },
    dresden: { zh: '“萨克森硅谷”英飞凌/博世/台积电欧洲车规芯片核心', en: 'Silicon Saxony automotive & power IC hub', boost: 20 },
  },
};

export function getHubIndustryRole(hub: IndustrialHub, chainId: ChainId, lang: Lang): string {
  const custom = HUB_CHAIN_ROLES[chainId]?.[hub.id];
  if (custom) return lang === 'zh' ? custom.zh : custom.en;
  return lang === 'zh' ? hub.tagline_zh : hub.tagline_en;
}

export function getHubIndustryScore(hub: IndustrialHub, chainId: ChainId, eraIndex: number): number {
  const es = hub.eras[eraIndex];
  if (!es || !es.chains.includes(chainId)) return -1;
  const idx = es.chains.indexOf(chainId);
  // Primary chain gets +16, secondary +6, tertiary/quaternary -4 so dedicated capitals outrank general mega-cities
  const posBonus = idx === 0 ? 16 : idx === 1 ? 6 : -4;
  const customBoost = HUB_CHAIN_ROLES[chainId]?.[hub.id]?.boost ?? 0;
  return es.power + posBonus + customBoost;
}
