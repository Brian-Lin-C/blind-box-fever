import type { GameState } from './types';

export type DecorSlot = 'showcase' | 'pedestal' | 'wallArt' | 'ceiling' | 'prop' | 'coating' | 'tablecloth' | 'cardSkin';
export type DecorTabKey = 'shelf' | 'wall' | 'table' | 'coating' | 'card';

export interface DecorItem {
  id: string;
  slot: DecorSlot;
  tab: DecorTabKey;
  name: string;
  desc: string;
  cost: number;
  fame: number; // 人气值（买断即永久累计）
  artKey?: string; // public/art/deco/<artKey>.webp
  cssVariant?: string; // CSS 样式变体标识
}

export const DECOR_TABS: { key: DecorTabKey; label: string }[] = [
  { key: 'shelf', label: '橱窗与底座' },
  { key: 'wall', label: '墙面灯饰' },
  { key: 'table', label: '摆件与桌垫' },
  { key: 'coating', label: '机器涂装' },
  { key: 'card', label: '公仔卡框' },
];

export function decoArtUrl(artKey: string): string {
  return `${import.meta.env.BASE_URL}art/deco/${artKey}.webp`;
}

export const DECOR_ITEMS: DecorItem[] = [
  // 1. 橱窗外观（6 款）
  { id: 'sc_wood', slot: 'showcase', tab: 'shelf', name: '经典原木隔板', desc: '最干净的原木两层陈列，公仔本色出演', cost: 0, fame: 0, cssVariant: 'sc_wood' },
  { id: 'sc_acrylic', slot: 'showcase', tab: 'shelf', name: '高透亚克力磁吸盒', desc: '透明展示罩与磁吸锁扣，防尘又通透', cost: 3000, fame: 10, cssVariant: 'sc_acrylic' },
  { id: 'sc_container', slot: 'showcase', tab: 'shelf', name: '集装箱磁吸潮盒', desc: '潮酷工业集装箱框体，街头玩家最爱', cost: 8000, fame: 20, cssVariant: 'sc_container' },
  { id: 'sc_lightwood', slot: 'showcase', tab: 'shelf', name: '暖光实木 LED 灯柜', desc: '深胡桃木框配顶部整根暖光 LED 灯带', cost: 22000, fame: 35, cssVariant: 'sc_lightwood' },
  { id: 'sc_sakura', slot: 'showcase', tab: 'shelf', name: '樱花甜心造景橱窗', desc: '奶油粉外框与樱花枝角饰，春日氛围拉满', cost: 42000, fame: 45, cssVariant: 'sc_sakura' },
  { id: 'sc_neon', slot: 'showcase', tab: 'shelf', name: '赛博霓虹橱窗', desc: '紫青双色霓虹灯管镶边，潮酷夜店风', cost: 58000, fame: 55, cssVariant: 'sc_neon' },

  // 2. 展示底座（6 款，统一穿戴在墙上公仔脚下，不自动分级）
  { id: 'pd_wood', slot: 'pedestal', tab: 'shelf', name: '原木小圆托', desc: '朴素原木小托台，所有公仔统一搭配', cost: 0, fame: 0, cssVariant: 'pd_wood' },
  { id: 'pd_marble', slot: 'pedestal', tab: 'shelf', name: '大理石纹圆台', desc: '细腻白色石纹，简洁高级', cost: 3000, fame: 8, cssVariant: 'pd_marble' },
  { id: 'pd_blackgold', slot: 'pedestal', tab: 'shelf', name: '黑金镜面底座', desc: '曜石黑配金边切面底座', cost: 8000, fame: 15, cssVariant: 'pd_blackgold' },
  { id: 'pd_cake', slot: 'pedestal', tab: 'shelf', name: '甜心奶油蛋糕托', desc: '粉白奶油花边托盘，萌度翻倍', cost: 16000, fame: 25, cssVariant: 'pd_cake' },
  { id: 'pd_hover', slot: 'pedestal', tab: 'shelf', name: '磁吸悬浮能量环', desc: '公仔悬浮在发光能量环上缓慢升降', cost: 36000, fame: 40, cssVariant: 'pd_hover' },
  { id: 'pd_crystal', slot: 'pedestal', tab: 'shelf', name: '星辉水晶底座', desc: '冰蓝紫晶切面托台，折射梦幻光泽', cost: 52000, fame: 55, cssVariant: 'pd_crystal' },

  // 3. 墙面海报（3 款，AI 艺术画芯，可挂左墙或右墙）
  { id: 'art_forest', slot: 'wallArt', tab: 'wall', name: '森林茶会 · 海报', desc: '森林茶话会原创插画海报，清新治愈', cost: 6000, fame: 12, artKey: 'poster_forest' },
  { id: 'art_sweet', slot: 'wallArt', tab: 'wall', name: '甜心烘焙 · 海报', desc: '草莓蛋糕店橱窗主题插画海报', cost: 12000, fame: 18, artKey: 'poster_sweet' },
  { id: 'art_gold', slot: 'wallArt', tab: 'wall', name: '金辉典藏 · 海报', desc: '金缎礼盒与琥珀光束奢华海报', cost: 32000, fame: 35, artKey: 'poster_gold' },

  // 4. 顶部灯饰（2 款，同槽二选一）
  { id: 'ceil_lights', slot: 'ceiling', tab: 'wall', name: '梦幻小彩灯串', desc: '檐角彩色小灯珠轻轻明灭闪烁', cost: 9000, fame: 15, cssVariant: 'ceil_lights' },
  { id: 'ceil_neon', slot: 'ceiling', tab: 'wall', name: '潮玩霓虹灯牌', desc: '紫青霓虹灯管招牌：左墙「潮玩馆」、右墙「OPEN」', cost: 28000, fame: 30, cssVariant: 'ceil_neon' },

  // 5. 小摆件（2 款，AI 搪胶立绘，可放左壁架或右壁架）
  { id: 'prop_plant', slot: 'prop', tab: 'table', name: '治愈小盆栽', desc: '圆滚滚多肉小陶盆，放在海报下方小搁板上', cost: 5000, fame: 10, artKey: 'prop_plant' },
  { id: 'prop_neko', slot: 'prop', tab: 'table', name: '招财猫摆件', desc: '举爪招财猫搪胶小摆件，开店好彩头', cost: 7000, fame: 12, artKey: 'prop_neko' },

  // 6. 桌垫（2 款 + 默认无桌垫）
  { id: 'tc_none', slot: 'tablecloth', tab: 'table', name: '原木桌面（无桌垫）', desc: '清爽原木桌面', cost: 0, fame: 0, cssVariant: 'tc_none' },
  { id: 'tc_green', slot: 'tablecloth', tab: 'table', name: '祖母绿丝绒桌垫', desc: '绿丝绒配金线包边，托在三盒下方', cost: 14000, fame: 18, cssVariant: 'tc_green' },
  { id: 'tc_red', slot: 'tablecloth', tab: 'table', name: '酒红丝绒桌垫', desc: '酒红丝绒配金线包边，复古华丽', cost: 14000, fame: 18, cssVariant: 'tc_red' },

  // 7. 开盒机涂装（默认 + 3 款）
  { id: 'ct_mint', slot: 'coating', tab: 'coating', name: '经典薄荷金涂装', desc: '原厂奶油薄荷与黄铜涂装', cost: 0, fame: 0, cssVariant: 'mint' },
  { id: 'ct_pink', slot: 'coating', tab: 'coating', name: '甜心草莓粉涂装', desc: '少女心粉金机身涂装', cost: 5000, fame: 10, cssVariant: 'pink' },
  { id: 'ct_blue', slot: 'coating', tab: 'coating', name: '深海宝石蓝涂装', desc: '清透深海蓝机身涂装', cost: 5000, fame: 10, cssVariant: 'blue' },
  { id: 'ct_darkgold', slot: 'coating', tab: 'coating', name: '暗夜紫金涂装', desc: '神秘紫黑与暗金重工涂装', cost: 15000, fame: 20, cssVariant: 'darkgold' },

  // 8. 公仔卡框（默认 + 2 款）
  { id: 'cs_classic', slot: 'cardSkin', tab: 'card', name: '奶油贴纸卡框', desc: '经典奶油纸卡框（默认）', cost: 0, fame: 0, cssVariant: 'classic' },
  { id: 'cs_gold', slot: 'cardSkin', tab: 'card', name: '烫金鎏金卡框', desc: '图鉴与展示卡全面换上鎏金厚框', cost: 18000, fame: 25, cssVariant: 'gold' },
  { id: 'cs_neon', slot: 'cardSkin', tab: 'card', name: '赛博霓虹卡框', desc: '紫青霓虹发光卡框与冷光内衬', cost: 18000, fame: 25, cssVariant: 'neon' },
];

export const DECOR_MAP: Record<string, DecorItem> = Object.fromEntries(DECOR_ITEMS.map((i) => [i.id, i]));

export const DEFAULT_DECOR_OWNED: string[] = ['sc_wood', 'pd_wood', 'ct_mint', 'tc_none', 'cs_classic'];

export const DEFAULT_DECOR_EQUIPPED: Record<string, string> = {
  showcase: 'sc_wood',
  pedestal: 'pd_wood',
  wallArtL: '',
  wallArtR: '',
  ceiling: '',
  propL: '',
  propR: '',
  coating: 'ct_mint',
  tablecloth: 'tc_none',
  cardSkin: 'cs_classic',
};

export function totalFame(s: GameState): number {
  const owned = s.decorOwned ?? DEFAULT_DECOR_OWNED;
  return owned.reduce((acc, id) => acc + (DECOR_MAP[id]?.fame ?? 0), 0);
}

/** 每 50 人气 +5% 货架挂机产金，上限 +60%（只影响展柜收租，不影响开盒概率/开盒返钱） */
export function fameShelfBonusPct(s: GameState): number {
  return Math.min(60, Math.floor(totalFame(s) / 50) * 5);
}

export function shopTitleByFame(s: GameState): { title: string; color: string } {
  const f = totalFame(s);
  if (f >= 450) return { title: '👑 潮玩圣地', color: '#b45309' };
  if (f >= 280) return { title: '🔥 网红打卡馆', color: '#dc2626' };
  if (f >= 130) return { title: '✨ 精致潮玩店', color: '#7c3aed' };
  if (f >= 40) return { title: '🌿 温馨潮店', color: '#059669' };
  return { title: '🏠 街边小铺', color: '#6b5543' };
}

export function machineCoatingFilter(s: GameState): string | undefined {
  const c = s.decorEquipped?.coating;
  if (c === 'ct_pink') return 'hue-rotate(180deg) saturate(1.15)'; // 薄荷(155°) -> 粉(335°)
  if (c === 'ct_blue') return 'hue-rotate(55deg) saturate(1.1)'; // 薄荷(155°) -> 蓝(210°)
  if (c === 'ct_darkgold') return 'hue-rotate(115deg) saturate(1.35) brightness(0.85)'; // 紫黑金
  return undefined;
}
