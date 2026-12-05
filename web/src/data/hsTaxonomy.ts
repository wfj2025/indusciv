import type { ChainId } from '../types/atlas';
import type { HsChapterDef, HsSubGroup } from './industryRoles';

export interface FullHsChapter extends HsChapterDef {
  chain: ChainId;
  section_zh: string;
  section_en: string;
}

/**
 * Complete HS 2022 2-digit classification (Chapters 01–97, 96 active chapters; Ch. 77 reserved by WCO)
 * mapped cleanly onto IndusCiv's 12 physical core industries & L1 sub-sector groups.
 * Reference: WCO HS 2022 & Harvard Growth Lab cid-harvard/classifications.
 */
export const FULL_HS_CHAPTERS: FullHsChapter[] = [
  // ────────── FOOD & AGRIBUSINESS (01–24) ──────────
  { code: '01', zh: '01 活动物', en: '01 Live Animals', chain: 'food_agri', group: 'grp:food_raw', section_zh: '农畜与水产', section_en: 'Live & Animal' },
  { code: '02', zh: '02 肉及食用杂碎', en: '02 Meat & Edible Offal', chain: 'food_agri', group: 'grp:food_raw', section_zh: '农畜与水产', section_en: 'Live & Animal' },
  { code: '03', zh: '03 鱼、甲壳及水生无脊椎动物', en: '03 Fish & Seafood', chain: 'food_agri', group: 'grp:food_raw', section_zh: '农畜与水产', section_en: 'Live & Animal' },
  { code: '04', zh: '04 乳品、蛋品及天然蜂蜜', en: '04 Dairy, Eggs & Honey', chain: 'food_agri', group: 'grp:food_raw', section_zh: '农畜与水产', section_en: 'Live & Animal' },
  { code: '05', zh: '05 其他动物产品', en: '05 Other Animal Products', chain: 'food_agri', group: 'grp:food_raw', section_zh: '农畜与水产', section_en: 'Live & Animal' },
  { code: '06', zh: '06 活树及其他活植物、切花', en: '06 Live Plants & Flowers', chain: 'food_agri', group: 'grp:food_crop', section_zh: '谷物蔬果', section_en: 'Vegetable Crops' },
  { code: '07', zh: '07 食用蔬菜、根及块茎', en: '07 Edible Vegetables', chain: 'food_agri', group: 'grp:food_crop', section_zh: '谷物蔬果', section_en: 'Vegetable Crops' },
  { code: '08', zh: '08 食用水果及坚果', en: '08 Edible Fruit & Nuts', chain: 'food_agri', group: 'grp:food_crop', section_zh: '谷物蔬果', section_en: 'Vegetable Crops' },
  { code: '09', zh: '09 咖啡、茶、马黛茶及调味香料', en: '09 Coffee, Tea & Spices', chain: 'food_agri', group: 'grp:food_crop', section_zh: '谷物蔬果', section_en: 'Vegetable Crops' },
  { code: '10', zh: '10 谷物', en: '10 Cereals', chain: 'food_agri', group: 'grp:food_crop', section_zh: '谷物蔬果', section_en: 'Vegetable Crops' },
  { code: '11', zh: '11 制粉工业产品、麦芽、淀粉', en: '11 Milling Products & Starch', chain: 'food_agri', group: 'grp:food_crop', section_zh: '谷物蔬果', section_en: 'Vegetable Crops' },
  { code: '12', zh: '12 含油子仁及果实、药用植物', en: '12 Oil Seeds & Oleaginous Fruits', chain: 'food_agri', group: 'grp:food_crop', section_zh: '谷物蔬果', section_en: 'Vegetable Crops' },
  { code: '13', zh: '13 虫胶、树胶、树脂及植物液汁', en: '13 Lac, Gums & Resins', chain: 'food_agri', group: 'grp:food_crop', section_zh: '谷物蔬果', section_en: 'Vegetable Crops' },
  { code: '14', zh: '14 编结用植物材料', en: '14 Vegetable Plaiting Materials', chain: 'food_agri', group: 'grp:food_crop', section_zh: '谷物蔬果', section_en: 'Vegetable Crops' },
  { code: '15', zh: '15 动植物油、脂及其分解产品', en: '15 Animal & Vegetable Fats/Oils', chain: 'food_agri', group: 'grp:food_proc', section_zh: '精深加工食品', section_en: 'Processed Food' },
  { code: '16', zh: '16 肉、鱼及水产制品', en: '16 Prepared Meat & Seafood', chain: 'food_agri', group: 'grp:food_proc', section_zh: '精深加工食品', section_en: 'Processed Food' },
  { code: '17', zh: '17 糖及糖食', en: '17 Sugars & Confectionery', chain: 'food_agri', group: 'grp:food_proc', section_zh: '精深加工食品', section_en: 'Processed Food' },
  { code: '18', zh: '18 可可及可可制品', en: '18 Cocoa & Preparations', chain: 'food_agri', group: 'grp:food_proc', section_zh: '精深加工食品', section_en: 'Processed Food' },
  { code: '19', zh: '19 谷物、粮食粉、乳制品及糕点', en: '19 Cereal & Pastry Preparations', chain: 'food_agri', group: 'grp:food_proc', section_zh: '精深加工食品', section_en: 'Processed Food' },
  { code: '20', zh: '20 蔬菜、水果、坚果制品', en: '20 Prepared Vegetables & Fruit', chain: 'food_agri', group: 'grp:food_proc', section_zh: '精深加工食品', section_en: 'Processed Food' },
  { code: '21', zh: '21 杂项食品（调味品/蛋白浓缩等）', en: '21 Miscellaneous Edible Preparations', chain: 'food_agri', group: 'grp:food_proc', section_zh: '精深加工食品', section_en: 'Processed Food' },
  { code: '22', zh: '22 饮料、酒及醋', en: '22 Beverages, Spirits & Vinegar', chain: 'food_agri', group: 'grp:food_proc', section_zh: '精深加工食品', section_en: 'Processed Food' },
  { code: '23', zh: '23 食品工业残渣及配制动物饲料', en: '23 Food Residues & Animal Feed', chain: 'food_agri', group: 'grp:food_proc', section_zh: '精深加工食品', section_en: 'Processed Food' },
  { code: '24', zh: '24 烟草及烟草代用品制品', en: '24 Tobacco & Substitutes', chain: 'food_agri', group: 'grp:food_proc', section_zh: '精深加工食品', section_en: 'Processed Food' },

  // ────────── MINERALS & NON-FERROUS (25–26, 71, 74–81) ──────────
  { code: '25', zh: '25 盐、硫磺、泥土、石料及水泥', en: '25 Salt, Sulfur, Earth & Cement', chain: 'minerals_metals', group: 'grp:min_ores', section_zh: '矿砂原料', section_en: 'Ores & Minerals' },
  { code: '26', zh: '26 矿砂、矿渣及矿灰（铁/铜/锂/钴）', en: '26 Metal Ores, Slag & Ash', chain: 'minerals_metals', group: 'grp:min_ores', section_zh: '矿砂原料', section_en: 'Ores & Minerals' },

  // ────────── CHEMICALS, PETROCHEMICALS & MATERIALS (27–29, 31–49, 68–70) ──────────
  { code: '27', zh: '27 矿物燃料、原油、成品油及天然气', en: '27 Mineral Fuels, Oil & Gas', chain: 'chemicals_petro', group: 'grp:chem_fuel', section_zh: '油气炼化', section_en: 'Fuels & Refining' },
  { code: '28', zh: '28 无机化学品及稀土/放射性化合物', en: '28 Inorganic Chemicals & Rare Earths', chain: 'chemicals_petro', group: 'grp:chem_basic', section_zh: '基础化工', section_en: 'Basic Chemicals' },
  { code: '29', zh: '29 有机化学品（乙烯/芳烃/中间体）', en: '29 Organic Chemicals', chain: 'chemicals_petro', group: 'grp:chem_basic', section_zh: '基础化工', section_en: 'Basic Chemicals' },

  // ────────── PHARMA & BIOTECH (30, 90) ──────────
  { code: '30', zh: '30 药品、疫苗及生物制剂', en: '30 Pharmaceutical Products', chain: 'pharma_biotech', group: 'grp:pharma_drug', section_zh: '原研与制剂', section_en: 'Pharmaceuticals' },

  // ────────── CHEMICALS CONTINUED (31–49) ──────────
  { code: '31', zh: '31 肥料', en: '31 Fertilizers', chain: 'chemicals_petro', group: 'grp:chem_spec', section_zh: '精细化工', section_en: 'Specialty Chem' },
  { code: '32', zh: '32 鞣料浸膏、染料、颜料及油漆', en: '32 Dyes, Pigments & Paints', chain: 'chemicals_petro', group: 'grp:chem_spec', section_zh: '精细化工', section_en: 'Specialty Chem' },
  { code: '33', zh: '33 精油、香膏及化妆品', en: '33 Essential Oils & Cosmetics', chain: 'chemicals_petro', group: 'grp:chem_spec', section_zh: '精细化工', section_en: 'Specialty Chem' },
  { code: '34', zh: '34 肥皂、表面活性剂及润滑剂', en: '34 Soaps, Surfactants & Waxes', chain: 'chemicals_petro', group: 'grp:chem_spec', section_zh: '精细化工', section_en: 'Specialty Chem' },
  { code: '35', zh: '35 蛋白类物质、改性淀粉、胶及酶', en: '35 Albuminoidal, Glues & Enzymes', chain: 'chemicals_petro', group: 'grp:chem_spec', section_zh: '精细化工', section_en: 'Specialty Chem' },
  { code: '36', zh: '36 炸药、烟火制品及易燃材料', en: '36 Explosives & Pyrotechnics', chain: 'chemicals_petro', group: 'grp:chem_spec', section_zh: '精细化工', section_en: 'Specialty Chem' },
  { code: '37', zh: '37 照相及电影用品（含光刻胶原料）', en: '37 Photographic & Cine Goods', chain: 'chemicals_petro', group: 'grp:chem_spec', section_zh: '精细化工', section_en: 'Specialty Chem' },
  { code: '38', zh: '38 杂项化学产品（催化剂/硅片辅料）', en: '38 Miscellaneous Chemical Products', chain: 'chemicals_petro', group: 'grp:chem_spec', section_zh: '精细化工', section_en: 'Specialty Chem' },
  { code: '39', zh: '39 塑料及其制品（合成树脂）', en: '39 Plastics & Polymer Resins', chain: 'chemicals_petro', group: 'grp:chem_poly', section_zh: '高分子与建材', section_en: 'Polymers & Mat.' },
  { code: '40', zh: '40 橡胶及其制品（含轮胎）', en: '40 Rubber & Tires', chain: 'chemicals_petro', group: 'grp:chem_poly', section_zh: '高分子与建材', section_en: 'Polymers & Mat.' },
  { code: '41', zh: '41 生皮及皮革', en: '41 Raw Hides, Skins & Leather', chain: 'textiles', group: 'grp:64-67', section_zh: '穿戴轻工', section_en: 'Leather & Footwear' },
  { code: '42', zh: '42 皮革制品、旅行箱包', en: '42 Leather Goods & Luggage', chain: 'textiles', group: 'grp:64-67', section_zh: '穿戴轻工', section_en: 'Leather & Footwear' },
  { code: '43', zh: '43 毛皮、人造毛皮及其制品', en: '43 Furskins & Artificial Fur', chain: 'textiles', group: 'grp:64-67', section_zh: '穿戴轻工', section_en: 'Leather & Footwear' },
  { code: '44', zh: '44 木及木制品、木炭', en: '44 Wood & Articles of Wood', chain: 'chemicals_petro', group: 'grp:chem_poly', section_zh: '高分子与建材', section_en: 'Polymers & Mat.' },
  { code: '45', zh: '45 软木及软木制品', en: '45 Cork & Articles of Cork', chain: 'chemicals_petro', group: 'grp:chem_poly', section_zh: '高分子与建材', section_en: 'Polymers & Mat.' },
  { code: '46', zh: '46 稻草、秸秆及编结制品', en: '46 Basketware & Wickerwork', chain: 'chemicals_petro', group: 'grp:chem_poly', section_zh: '高分子与建材', section_en: 'Polymers & Mat.' },
  { code: '47', zh: '47 木浆及其他纤维状纤维素浆', en: '47 Wood Pulp & Cellulose', chain: 'chemicals_petro', group: 'grp:chem_poly', section_zh: '高分子与建材', section_en: 'Polymers & Mat.' },
  { code: '48', zh: '48 纸及纸板、纸浆制品', en: '48 Paper & Paperboard', chain: 'chemicals_petro', group: 'grp:chem_poly', section_zh: '高分子与建材', section_en: 'Polymers & Mat.' },
  { code: '49', zh: '49 书籍、报纸及印刷品', en: '49 Printed Books & Media', chain: 'chemicals_petro', group: 'grp:chem_poly', section_zh: '高分子与建材', section_en: 'Polymers & Mat.' },

  // ────────── TEXTILES, APPAREL & FOOTWEAR (50–67) ──────────
  { code: '50', zh: '50 蚕丝', en: '50 Silk', chain: 'textiles', group: 'grp:50-55', section_zh: '上游纤维纱线', section_en: 'Fibers & Yarn' },
  { code: '51', zh: '51 羊毛及动物细毛纱线与机织物', en: '51 Wool & Fine Animal Hair', chain: 'textiles', group: 'grp:50-55', section_zh: '上游纤维纱线', section_en: 'Fibers & Yarn' },
  { code: '52', zh: '52 棉花、棉纱及棉机织物', en: '52 Cotton, Yarn & Woven Fabrics', chain: 'textiles', group: 'grp:50-55', section_zh: '上游纤维纱线', section_en: 'Fibers & Yarn' },
  { code: '53', zh: '53 其他植物纺织纤维与纸纱', en: '53 Vegetable Textile Fibers', chain: 'textiles', group: 'grp:50-55', section_zh: '上游纤维纱线', section_en: 'Fibers & Yarn' },
  { code: '54', zh: '54 化学纤维长丝', en: '54 Man-Made Filaments', chain: 'textiles', group: 'grp:50-55', section_zh: '上游纤维纱线', section_en: 'Fibers & Yarn' },
  { code: '55', zh: '55 化学纤维短纤', en: '55 Man-Made Staple Fibers', chain: 'textiles', group: 'grp:50-55', section_zh: '上游纤维纱线', section_en: 'Fibers & Yarn' },
  { code: '56', zh: '56 絮胎、毡呢、无纺织物及特种纱线', en: '56 Wadding, Felt & Nonwovens', chain: 'textiles', group: 'grp:56-60', section_zh: '中游织物面料', section_en: 'Fabrics & Knits' },
  { code: '57', zh: '57 地毯及纺织铺地制品', en: '57 Carpets & Floor Coverings', chain: 'textiles', group: 'grp:56-60', section_zh: '中游织物面料', section_en: 'Fabrics & Knits' },
  { code: '58', zh: '58 特种机织物、簇绒织物及刺绣品', en: '58 Special Woven Fabrics', chain: 'textiles', group: 'grp:56-60', section_zh: '中游织物面料', section_en: 'Fabrics & Knits' },
  { code: '59', zh: '59 浸渍/涂布织物及工业用纺织品', en: '59 Technical & Coated Textiles', chain: 'textiles', group: 'grp:56-60', section_zh: '中游织物面料', section_en: 'Fabrics & Knits' },
  { code: '60', zh: '60 针织物及钩编织物', en: '60 Knitted or Crocheted Fabrics', chain: 'textiles', group: 'grp:56-60', section_zh: '中游织物面料', section_en: 'Fabrics & Knits' },
  { code: '61', zh: '61 针织或钩编的服装及衣着附件', en: '61 Knitted Apparel & Clothing', chain: 'textiles', group: 'grp:61-63', section_zh: '下游成衣家纺', section_en: 'Apparel & Home' },
  { code: '62', zh: '62 非针织或非钩编的服装及衣着附件', en: '62 Woven Apparel & Clothing', chain: 'textiles', group: 'grp:61-63', section_zh: '下游成衣家纺', section_en: 'Apparel & Home' },
  { code: '63', zh: '63 其他纺织制成品及家纺', en: '63 Home Textiles & Made-up Goods', chain: 'textiles', group: 'grp:61-63', section_zh: '下游成衣家纺', section_en: 'Apparel & Home' },
  { code: '64', zh: '64 鞋靴、护腿及其零件', en: '64 Footwear & Parts', chain: 'textiles', group: 'grp:64-67', section_zh: '鞋帽穿戴', section_en: 'Footwear & Headgear' },
  { code: '65', zh: '65 帽类及其零件', en: '65 Headgear & Parts', chain: 'textiles', group: 'grp:64-67', section_zh: '鞋帽穿戴', section_en: 'Footwear & Headgear' },
  { code: '66', zh: '66 雨伞、阳伞、手杖及其零件', en: '66 Umbrellas & Walking-Sticks', chain: 'textiles', group: 'grp:64-67', section_zh: '鞋帽穿戴', section_en: 'Footwear & Headgear' },
  { code: '67', zh: '67 已加工羽毛羽绒、人造花及人发制品', en: '67 Prepared Feathers & Flowers', chain: 'textiles', group: 'grp:64-67', section_zh: '鞋帽穿戴', section_en: 'Footwear & Headgear' },

  // ────────── STONE, CERAMICS, GLASS (68–70) ──────────
  { code: '68', zh: '68 石料、石膏、水泥、石棉及云母制品', en: '68 Stone, Plaster & Cement Articles', chain: 'chemicals_petro', group: 'grp:chem_poly', section_zh: '高分子与建材', section_en: 'Polymers & Mat.' },
  { code: '69', zh: '69 陶瓷产品', en: '69 Ceramic Products', chain: 'chemicals_petro', group: 'grp:chem_poly', section_zh: '高分子与建材', section_en: 'Polymers & Mat.' },
  { code: '70', zh: '70 玻璃及其制品（含光伏/显示玻璃）', en: '70 Glass & Glassware', chain: 'chemicals_petro', group: 'grp:chem_poly', section_zh: '高分子与建材', section_en: 'Polymers & Mat.' },

  // ────────── PRECIOUS METALS, IRON/STEEL & NON-FERROUS (71–83) ──────────
  { code: '71', zh: '71 贵金属、珠宝、铂族及工业金刚石', en: '71 Precious Metals & Gems', chain: 'minerals_metals', group: 'grp:min_refined', section_zh: '有色精炼', section_en: 'Refined Metals' },
  { code: '72', zh: '72 钢铁', en: '72 Iron & Steel', chain: 'steel_ship', group: 'grp:steel_base', section_zh: '钢铁冶金', section_en: 'Iron & Steel' },
  { code: '73', zh: '73 钢铁制品（管材/结构件/紧固件）', en: '73 Articles of Iron or Steel', chain: 'steel_ship', group: 'grp:steel_base', section_zh: '钢铁冶金', section_en: 'Iron & Steel' },
  { code: '74', zh: '74 铜及其制品', en: '74 Copper & Articles Thereof', chain: 'minerals_metals', group: 'grp:min_refined', section_zh: '有色精炼', section_en: 'Refined Metals' },
  { code: '75', zh: '75 镍及其制品', en: '75 Nickel & Articles Thereof', chain: 'minerals_metals', group: 'grp:min_refined', section_zh: '有色精炼', section_en: 'Refined Metals' },
  { code: '76', zh: '76 铝及其制品', en: '76 Aluminium & Articles Thereof', chain: 'minerals_metals', group: 'grp:min_refined', section_zh: '有色精炼', section_en: 'Refined Metals' },
  { code: '78', zh: '78 铅及其制品', en: '78 Lead & Articles Thereof', chain: 'minerals_metals', group: 'grp:min_refined', section_zh: '有色精炼', section_en: 'Refined Metals' },
  { code: '79', zh: '79 锌及其制品', en: '79 Zinc & Articles Thereof', chain: 'minerals_metals', group: 'grp:min_refined', section_zh: '有色精炼', section_en: 'Refined Metals' },
  { code: '80', zh: '80 锡及其制品', en: '80 Tin & Articles Thereof', chain: 'minerals_metals', group: 'grp:min_refined', section_zh: '有色精炼', section_en: 'Refined Metals' },
  { code: '81', zh: '81 其他贱金属（钴/钨/钛/稀土金属）', en: '81 Other Base Metals (Co/W/Ti)', chain: 'minerals_metals', group: 'grp:min_refined', section_zh: '有色精炼', section_en: 'Refined Metals' },
  { code: '82', zh: '82 贱金属工具、器具及利口器', en: '82 Tools, Implements & Cutlery', chain: 'machinery_robotics', group: 'grp:mach_tools', section_zh: '工具与金属件', section_en: 'Tools & Hardware' },
  { code: '83', zh: '83 贱金属杂项制品', en: '83 Miscellaneous Base Metal Articles', chain: 'machinery_robotics', group: 'grp:mach_tools', section_zh: '工具与金属件', section_en: 'Tools & Hardware' },

  // ────────── MACHINERY, ELECTRONICS, SEMICONDUCTORS, CLEANTECH (84–85) ──────────
  { code: '84', zh: '84 核反应堆、工业机械、机床及机器人', en: '84 Industrial Machinery, CNC & Robotics', chain: 'machinery_robotics', group: 'grp:mach_core', section_zh: '工业母机装备', section_en: 'Core Machinery' },
  { code: '8471', zh: '8471 自动数据处理设备、计算机与AI服务器', en: '8471 Computers, Laptops & AI Servers', chain: 'electronics', group: 'grp:elec_core', section_zh: '终端与算力', section_en: 'Computers & Telecom' },
  { code: '85', zh: '85 电机、电气设备、视听及电子产品', en: '85 Electrical Machinery & Electronics', chain: 'electronics', group: 'grp:elec_core', section_zh: '终端与算力', section_en: 'Computers & Telecom' },
  { code: '8517', zh: '8517 智能手机、基站及通信网络设备', en: '8517 Smartphones & Telecom Gear', chain: 'electronics', group: 'grp:elec_core', section_zh: '终端与算力', section_en: 'Computers & Telecom' },
  { code: '8542', zh: '8542 集成电路与芯片（逻辑/存储/GPU）', en: '8542 Electronic Integrated Circuits', chain: 'semiconductors', group: 'grp:semi_ic', section_zh: '集成电路', section_en: 'Integrated Circuits' },
  { code: '8507', zh: '8507 蓄电池（锂离子动力与储能电池）', en: '8507 Electric Accumulators (Li-ion)', chain: 'cleantech_ai', group: 'grp:clean_batt', section_zh: '锂电储能', section_en: 'Batteries & Storage' },
  { code: '8541', zh: '8541 光伏电池组件与功率半导体器件', en: '8541 Solar PV Cells & Power Devices', chain: 'cleantech_ai', group: 'grp:clean_pv', section_zh: '光伏新能源', section_en: 'Solar PV' },

  // ────────── TRANSPORT: RAIL, AUTO, AEROSPACE, SHIPS (86–89) ──────────
  { code: '86', zh: '86 铁道及电车道机车、车辆及轨道装置', en: '86 Railway Locomotives & Rolling Stock', chain: 'steel_ship', group: 'grp:steel_ship', section_zh: '船舶与轨交', section_en: 'Ships & Rail' },
  { code: '87', zh: '87 车辆及其零附件（汽车/新能源整车）', en: '87 Vehicles & Auto Parts (ICE & EV)', chain: 'automotive', group: 'grp:auto_core', section_zh: '整车与零部件', section_en: 'Vehicles & Parts' },
  { code: '88', zh: '88 航空器、航天器及其零件', en: '88 Aircraft, Spacecraft & Parts', chain: 'aerospace_defense', group: 'grp:aero_core', section_zh: '航空航天', section_en: 'Aerospace' },
  { code: '89', zh: '89 船舶及浮动结构体（LNG/集装箱/海工）', en: '89 Ships, Boats & Marine Structures', chain: 'steel_ship', group: 'grp:steel_ship', section_zh: '船舶与轨交', section_en: 'Ships & Rail' },

  // ────────── INSTRUMENTS, ARMS, MISC MANUFACTURING (90–97) ──────────
  { code: '90', zh: '90 光学、照相、医疗外科及精密检测仪器', en: '90 Optical, Medical & Precision Instruments', chain: 'pharma_biotech', group: 'grp:pharma_med', section_zh: '医疗器械与仪器', section_en: 'MedTech & Optics' },
  { code: '9018', zh: '9018 医疗、外科及牙科精密仪器设备', en: '9018 Medical & Surgical Instruments', chain: 'pharma_biotech', group: 'grp:pharma_med', section_zh: '医疗器械与仪器', section_en: 'MedTech & Optics' },
  { code: '91', zh: '91 钟表及其零件', en: '91 Clocks, Watches & Parts', chain: 'electronics', group: 'grp:elec_prec', section_zh: '精密轻工', section_en: 'Precision Goods' },
  { code: '92', zh: '92 乐器及其零件', en: '92 Musical Instruments', chain: 'electronics', group: 'grp:elec_prec', section_zh: '精密轻工', section_en: 'Precision Goods' },
  { code: '93', zh: '93 武器、弹药及其零件（防务装备）', en: '93 Arms, Ammunition & Defense', chain: 'aerospace_defense', group: 'grp:aero_def', section_zh: '防务装备', section_en: 'Defense' },
  { code: '94', zh: '94 家具、寝具、灯具及活动房屋', en: '94 Furniture, Lighting & Prefab', chain: 'textiles', group: 'grp:64-67', section_zh: '家居轻工', section_en: 'Home & Light Mfg' },
  { code: '95', zh: '95 玩具、游戏品及运动用品', en: '95 Toys, Games & Sports Goods', chain: 'textiles', group: 'grp:64-67', section_zh: '家居轻工', section_en: 'Home & Light Mfg' },
  { code: '96', zh: '96 杂项制品（文具/拉链/日用轻工）', en: '96 Miscellaneous Manufactured Articles', chain: 'textiles', group: 'grp:64-67', section_zh: '家居轻工', section_en: 'Home & Light Mfg' },
  { code: '97', zh: '97 艺术品、收藏品及古物', en: '97 Works of Art & Antiques', chain: 'textiles', group: 'grp:64-67', section_zh: '家居轻工', section_en: 'Home & Light Mfg' },
];

export const CHAIN_HS_SUBGROUPS: Record<ChainId, HsSubGroup[]> = {
  textiles: [
    { id: 'grp:50-55', zh: '上游纤维纱线 (50-55)', en: 'Fibers & Yarn (50-55)', codes: ['50', '51', '52', '53', '54', '55'] },
    { id: 'grp:56-60', zh: '中游织物面料 (56-60)', en: 'Fabrics & Knits (56-60)', codes: ['56', '57', '58', '59', '60'] },
    { id: 'grp:61-63', zh: '下游成衣家纺 (61-63)', en: 'Apparel & Home (61-63)', codes: ['61', '62', '63'] },
    { id: 'grp:64-67', zh: '鞋帽箱包轻工 (64-67)', en: 'Footwear & Light (64-67)', codes: ['64', '65', '66', '67', '41', '42', '43', '94', '95', '96', '97'] },
  ],
  steel_ship: [
    { id: 'grp:steel_base', zh: '钢铁与制品 (72-73)', en: 'Iron & Steel (72-73)', codes: ['72', '73'] },
    { id: 'grp:steel_ship', zh: '船舶海工与轨交 (86,89)', en: 'Ships & Rail (86,89)', codes: ['86', '89'] },
  ],
  automotive: [
    { id: 'grp:auto_core', zh: '整车与核心零部件 (87)', en: 'Vehicles & Parts (87)', codes: ['87'] },
  ],
  electronics: [
    { id: 'grp:elec_core', zh: '通信与计算机 (8517,8471)', en: 'Phones & Computers', codes: ['8517', '8471', '85'] },
    { id: 'grp:elec_prec', zh: '钟表与声学 (91-92)', en: 'Watches & Audio', codes: ['91', '92'] },
  ],
  semiconductors: [
    { id: 'grp:semi_ic', zh: '集成电路与芯片 (8542)', en: 'IC & Chips (8542)', codes: ['8542'] },
  ],
  cleantech_ai: [
    { id: 'grp:clean_batt', zh: '锂离子动力储能电池 (8507)', en: 'Li-ion Batteries (8507)', codes: ['8507'] },
    { id: 'grp:clean_pv', zh: '光伏电池与组件 (8541)', en: 'Solar PV (8541)', codes: ['8541'] },
  ],
  chemicals_petro: [
    { id: 'grp:chem_basic', zh: '有机/无机基础化工 (28-29)', en: 'Basic Chemicals (28-29)', codes: ['28', '29'] },
    { id: 'grp:chem_poly', zh: '塑料橡胶与建材 (39-40,68-70)', en: 'Plastics & Materials', codes: ['39', '40', '44', '47', '48', '68', '69', '70'] },
    { id: 'grp:chem_fuel', zh: '油气与炼化 (27)', en: 'Fuels & Refining (27)', codes: ['27'] },
    { id: 'grp:chem_spec', zh: '精细化工与化肥 (31-38)', en: 'Specialty Chem (31-38)', codes: ['31', '32', '33', '34', '35', '36', '37', '38'] },
  ],
  machinery_robotics: [
    { id: 'grp:mach_core', zh: '工业机械、机床与机器人 (84)', en: 'Machinery & Robotics (84)', codes: ['84'] },
    { id: 'grp:mach_tools', zh: '工具与金属构件 (82-83)', en: 'Tools & Hardware (82-83)', codes: ['82', '83'] },
  ],
  aerospace_defense: [
    { id: 'grp:aero_core', zh: '航空航天器及部件 (88)', en: 'Aircraft & Space (88)', codes: ['88'] },
    { id: 'grp:aero_def', zh: '防务装备 (93)', en: 'Defense Systems (93)', codes: ['93'] },
  ],
  pharma_biotech: [
    { id: 'grp:pharma_drug', zh: '药品与生物制剂 (30)', en: 'Pharmaceuticals (30)', codes: ['30'] },
    { id: 'grp:pharma_med', zh: '医疗外科仪器 (9018/90)', en: 'MedTech & Optics (9018)', codes: ['9018', '90'] },
  ],
  food_agri: [
    { id: 'grp:food_raw', zh: '肉乳蛋与水产 (01-05)', en: 'Meat, Dairy & Seafood', codes: ['01', '02', '03', '04', '05'] },
    { id: 'grp:food_crop', zh: '谷物蔬果与油料 (06-14)', en: 'Grains, Fruit & Seeds', codes: ['06', '07', '08', '09', '10', '11', '12', '13', '14'] },
    { id: 'grp:food_proc', zh: '油脂与精深加工食品 (15-24)', en: 'Oils & Processed Food', codes: ['15', '16', '17', '18', '19', '20', '21', '22', '23', '24'] },
  ],
  minerals_metals: [
    { id: 'grp:min_ores', zh: '金属矿砂原料 (25-26)', en: 'Metal Ores (25-26)', codes: ['25', '26'] },
    { id: 'grp:min_refined', zh: '铜/铝/镍/钴/贵金属 (71,74-81)', en: 'Cu/Al/Ni/Co/Precious', codes: ['71', '74', '75', '76', '78', '79', '80', '81'] },
  ],
};

export function resolveHsFilterCodes(hsFilter: string): Set<string> | null {
  if (!hsFilter || hsFilter === 'all') return null;
  if (hsFilter.startsWith('grp:')) {
    for (const groups of Object.values(CHAIN_HS_SUBGROUPS)) {
      const found = groups.find((g) => g.id === hsFilter);
      if (found) return new Set(found.codes);
    }
    return null;
  }
  return new Set([hsFilter]);
}

export function getChaptersForChain(chainId: ChainId): FullHsChapter[] {
  return FULL_HS_CHAPTERS.filter((c) => c.chain === chainId);
}
