import type { IncState } from './types';

export type RoomDecorCat = 'wall' | 'mat' | 'rack' | 'bell';

export interface WallStyle {
  overlayTop: string;
  overlayBottom: string;
  swatch: string;
}

export interface MatStyle {
  bgImage: string;
  bgSize: string;
  innerBorder: string;
  tape: string;
  glowShadow?: string;
  swatch: string;
}

export interface RackStyle {
  border: string;
  bg: string;
  badgeBg: string;
  badgeText: string;
  innerBg: string;
  barColor: string;
  glowShadow?: string;
}

export interface BellStyle {
  d1: string;
  d2: string;
  d3: string;
  stroke: string;
  baseOuter: string;
  baseInner: string;
  btn: string;
  stem: string;
}

export interface RoomDecorItem {
  id: string;
  cat: RoomDecorCat;
  name: string;
  desc: string;
  cost: number; // 0 = 默认免费基础款
  wall?: WallStyle;
  mat?: MatStyle;
  rack?: RackStyle;
  bell?: BellStyle;
}

export const ROOM_DECOR_CATS: { key: RoomDecorCat; label: string; icon: string; hint: string }[] = [
  { key: 'wall', label: '背景氛围', icon: '🎬', hint: '换整个直播间的灯光色调氛围（只染背景，不影响公仔辨色）' },
  { key: 'mat', label: '绒面桌垫', icon: '🧶', hint: '换桌面大绒垫与四角胶带！内层直播垫纸保持纯白，绝不干扰衬卡底色判断' },
  { key: 'rack', label: '镜头展示架', icon: '🗄', hint: '换右侧/顶部高货展示架的外框、灯牌与层板质感' },
  { key: 'bell', label: '呼唤铃', icon: '🔔', hint: '换桌面上那只按铃的材质涂装，敲起来更带劲' },
];

export const BONUS_PER_ITEM_PCT = 3;

const DEFAULT_ACRYLIC_BG = 'linear-gradient(135deg, rgba(255,255,255,0.92) 0%, rgba(226,240,252,0.55) 45%, rgba(255,255,255,0.85) 50%, rgba(232,244,255,0.5) 100%)';

export const ROOM_DECOR_ITEMS: RoomDecorItem[] = [
  // ================= 背景氛围 =================
  {
    id: 'wall_default', cat: 'wall', name: '奶油阳光房', desc: '默认的暖奶油直播间，干净舒服。', cost: 0,
    wall: { overlayTop: 'rgba(252,248,240,0.45)', overlayBottom: 'rgba(252,244,226,0.35)', swatch: 'linear-gradient(135deg, #fcf8f0 0%, #f5e5cc 100%)' },
  },
  {
    id: 'wall_sakura', cat: 'wall', name: '樱花草莓屋', desc: '粉色樱花季限定氛围灯，少女心爆棚。', cost: 280,
    wall: { overlayTop: 'rgba(255,206,226,0.60)', overlayBottom: 'rgba(255,233,243,0.45)', swatch: 'linear-gradient(135deg, #ffd1e3 0%, #ffeef5 100%)' },
  },
  {
    id: 'wall_mint', cat: 'wall', name: '薄荷森林屋', desc: '清清凉凉的薄荷绿柔光，看久了也不累。', cost: 680,
    wall: { overlayTop: 'rgba(188,244,218,0.60)', overlayBottom: 'rgba(228,252,240,0.44)', swatch: 'linear-gradient(135deg, #bdf4da 0%, #e9fdf4 100%)' },
  },
  {
    id: 'wall_ocean', cat: 'wall', name: '海盐晴空屋', desc: '像海边玻璃房一样的天空蓝柔光。', cost: 2400,
    wall: { overlayTop: 'rgba(174,226,253,0.60)', overlayBottom: 'rgba(222,241,254,0.45)', swatch: 'linear-gradient(135deg, #aee2fd 0%, #e6f5fe 100%)' },
  },
  {
    id: 'wall_lavender', cat: 'wall', name: '香芋晚霞屋', desc: '温柔的浅香芋紫暮色灯光，梦幻但不刺眼。', cost: 9800,
    wall: { overlayTop: 'rgba(218,204,255,0.58)', overlayBottom: 'rgba(244,237,255,0.44)', swatch: 'linear-gradient(135deg, #daccff 0%, #f5eeff 100%)' },
  },
  {
    id: 'wall_gold', cat: 'wall', name: '鎏金庆典屋', desc: '香槟金庆典灯光，大佬直播间专属排面！', cost: 36000,
    wall: { overlayTop: 'rgba(255,220,115,0.56)', overlayBottom: 'rgba(255,244,204,0.42)', swatch: 'linear-gradient(135deg, #ffd873 0%, #fff4cc 100%)' },
  },

  // ================= 绒面桌垫 =================
  {
    id: 'mat_default', cat: 'mat', name: '原木奶油桌垫', desc: '经典原木桌面配米色胶带。', cost: 0,
    mat: { bgImage: 'linear-gradient(160deg, #f7e5c6 0%, #eed2a7 100%)', bgSize: 'cover', innerBorder: '#d8cbb8', tape: 'rgba(232,214,168,0.65)', swatch: 'linear-gradient(160deg, #f7e5c6, #eed2a7)' },
  },
  {
    id: 'mat_rose', cat: 'mat', name: '草莓牛奶绒垫', desc: '粉色波点短绒桌垫，配草莓奶霜胶带。', cost: 280,
    mat: { bgImage: 'radial-gradient(rgba(255,255,255,0.55) 1.6px, transparent 1.8px), linear-gradient(160deg, #ffdce8 0%, #ffc0d4 100%)', bgSize: '18px 18px, cover', innerBorder: '#f2a7c0', tape: 'rgba(255,182,206,0.85)', swatch: 'linear-gradient(160deg, #ffdce8, #ffc0d4)' },
  },
  {
    id: 'mat_mint', cat: 'mat', name: '薄荷苏打绒垫', desc: '薄荷波点短绒桌垫，清清爽爽。', cost: 680,
    mat: { bgImage: 'radial-gradient(rgba(255,255,255,0.58) 1.6px, transparent 1.8px), linear-gradient(160deg, #d5f7e7 0%, #b0eace 100%)', bgSize: '18px 18px, cover', innerBorder: '#86d4b2', tape: 'rgba(158,232,198,0.88)', swatch: 'linear-gradient(160deg, #d5f7e7, #b0eace)' },
  },
  {
    id: 'mat_sky', cat: 'mat', name: '晴空斜纹绒垫', desc: '海盐蓝斜纹编织桌垫，日系杂志风。', cost: 2400,
    mat: { bgImage: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.32) 0 8px, transparent 8px 18px), linear-gradient(160deg, #d8efff 0%, #b2dcff 100%)', bgSize: 'cover', innerBorder: '#8cc9f0', tape: 'rgba(168,219,255,0.88)', swatch: 'linear-gradient(160deg, #d8efff, #b2dcff)' },
  },
  {
    id: 'mat_lavender', cat: 'mat', name: '芋泥啵啵绒垫', desc: '香芋紫啵啵点绒垫，软糯可爱。', cost: 9800,
    mat: { bgImage: 'radial-gradient(rgba(255,255,255,0.55) 1.6px, transparent 1.8px), linear-gradient(160deg, #ece3ff 0%, #d3bdff 100%)', bgSize: '18px 18px, cover', innerBorder: '#b8a0eb', tape: 'rgba(210,190,255,0.88)', swatch: 'linear-gradient(160deg, #ece3ff, #d3bdff)' },
  },
  {
    id: 'mat_gold', cat: 'mat', name: '香槟星河绒垫', desc: '金线星河绒面配金丝描边，贵气拉满。', cost: 36000,
    mat: { bgImage: 'radial-gradient(rgba(255,255,255,0.75) 1.8px, transparent 2px), linear-gradient(160deg, #fff0bf 0%, #ffd264 100%)', bgSize: '20px 20px, cover', innerBorder: '#e5b94e', tape: 'rgba(255,230,140,0.92)', glowShadow: '0 0 0 3px rgba(234,179,8,0.25), 0 0 18px rgba(234,179,8,0.3), 5px 5px 0 #3b2a1e', swatch: 'linear-gradient(160deg, #fff0bf, #ffd264)' },
  },

  // ================= 镜头展示架 =================
  {
    id: 'rack_default', cat: 'rack', name: '简约亚克力架', desc: '通透白亚克力配经典鹅黄灯牌。', cost: 0,
    rack: { border: '#d8cbb8', bg: '#fbf7ef', badgeBg: '#ffd84d', badgeText: '#3b2a1e', innerBg: DEFAULT_ACRYLIC_BG, barColor: 'rgba(255,255,255,0.95)' },
  },
  {
    id: 'rack_candy', cat: 'rack', name: '草莓糖果展架', desc: '草莓粉边框配糖果灯牌，甜妹首选。', cost: 280,
    rack: { border: '#f49abb', bg: '#fff0f5', badgeBg: '#ff8fb3', badgeText: '#5b1a30', innerBg: 'linear-gradient(135deg, rgba(255,246,250,0.96), rgba(255,210,226,0.72))', barColor: '#ffb8d0' },
  },
  {
    id: 'rack_matcha', cat: 'rack', name: '抹茶生巧展架', desc: '抹茶绿烤漆边框配嫩芽绿灯牌。', cost: 680,
    rack: { border: '#5ea884', bg: '#effaf3', badgeBg: '#86efac', badgeText: '#14532d', innerBg: 'linear-gradient(135deg, rgba(246,255,249,0.96), rgba(194,240,216,0.72))', barColor: '#a7f3d0' },
  },
  {
    id: 'rack_wood', cat: 'rack', name: '胡桃实木展架', desc: '深胡桃实木阶梯架，像博物馆陈列柜。', cost: 2400,
    rack: { border: '#8a5a33', bg: '#f4e2c8', badgeBg: '#9c6636', badgeText: '#fffaf0', innerBg: 'linear-gradient(135deg, #f3dfc2 0%, #e4c596 100%)', barColor: '#d4a970' },
  },
  {
    id: 'rack_gold', cat: 'rack', name: '鎏金皇冠展架', desc: '鎏金包边配金色灯牌与微光描边，高货专属王座。', cost: 9800,
    rack: { border: '#d97706', bg: '#fff8dc', badgeBg: '#eab308', badgeText: '#3b2a1e', innerBg: 'linear-gradient(135deg, #fffbeb 0%, #fde68a 55%, #fffbeb 100%)', barColor: '#fbbf24', glowShadow: '0 0 14px rgba(234,179,8,0.35), 3px 3px 0 #3b2a1e' },
  },
  {
    id: 'rack_aurora', cat: 'rack', name: '极光幻彩展架', desc: '粉蓝金极光渐变架身，梦幻收藏品展台。', cost: 36000,
    rack: { border: '#a78bfa', bg: 'linear-gradient(135deg, #ffe4f0 0%, #e0f2fe 50%, #fef3c7 100%)', badgeBg: '#c084fc', badgeText: '#ffffff', innerBg: 'linear-gradient(135deg, rgba(255,228,240,0.92), rgba(224,242,254,0.92), rgba(254,243,199,0.92))', barColor: '#e879f9', glowShadow: '0 0 16px rgba(192,132,252,0.35), 3px 3px 0 #3b2a1e' },
  },

  // ================= 呼唤铃 =================
  {
    id: 'bell_default', cat: 'bell', name: '经典不锈钢铃', desc: '红按钮银色铃身，清脆响亮。', cost: 0,
    bell: { d1: '#ffffff', d2: '#e2e8f0', d3: '#94a3b8', stroke: '#334155', baseOuter: '#334155', baseInner: '#64748b', btn: '#e8503a', stem: '#475569' },
  },
  {
    id: 'bell_pink', cat: 'bell', name: '草莓奶油铃', desc: '粉嫩珠光铃身配奶油黄按钮。', cost: 280,
    bell: { d1: '#fff5f8', d2: '#fbcfe8', d3: '#f472b6', stroke: '#9d2c54', baseOuter: '#be446e', baseInner: '#f472b6', btn: '#fff4cc', stem: '#be446e' },
  },
  {
    id: 'bell_mint', cat: 'bell', name: '薄荷珐琅铃', desc: '薄荷绿珐琅质感，配鹅黄顶钮。', cost: 680,
    bell: { d1: '#f2fffa', d2: '#a7f3d0', d3: '#34d399', stroke: '#1f6f52', baseOuter: '#1f6f52', baseInner: '#4ade80', btn: '#ffd84d', stem: '#1f6f52' },
  },
  {
    id: 'bell_brass', cat: 'bell', name: '复古黄铜铃', desc: '老派茶餐厅黄铜铃，醇厚有分量。', cost: 2400,
    bell: { d1: '#fff4cc', d2: '#e3b45b', d3: '#9c6b23', stroke: '#4a2f12', baseOuter: '#3b2610', baseInner: '#7c5223', btn: '#7c2d12', stem: '#6b4420' },
  },
  {
    id: 'bell_gold', cat: 'bell', name: '24K 纯金招财铃', desc: '金灿灿的纯金铃身，招财进宝！', cost: 9800,
    bell: { d1: '#fffbe6', d2: '#fcd34d', d3: '#d97706', stroke: '#78350f', baseOuter: '#78350f', baseInner: '#b45309', btn: '#dc2626', stem: '#92400e' },
  },
  {
    id: 'bell_crystal', cat: 'bell', name: '极光水晶铃', desc: '冰蓝与粉紫折射的水晶铃，颜值天花板。', cost: 36000,
    bell: { d1: '#ffffff', d2: '#a5f3fc', d3: '#f0abfc', stroke: '#5b21b6', baseOuter: '#6d28d9', baseInner: '#a78bfa', btn: '#22d3ee', stem: '#5b21b6' },
  },
];

export const ROOM_DECOR_MAP: Record<string, RoomDecorItem> = Object.fromEntries(ROOM_DECOR_ITEMS.map((i) => [i.id, i]));

export const DEFAULT_ROOM_DECOR_EQUIPPED: Record<string, string> = {
  wall: 'wall_default',
  mat: 'mat_default',
  rack: 'rack_default',
  bell: 'bell_default',
};

export function isRoomDecorOwned(s: { decorOwned: string[] }, id: string): boolean {
  const d = ROOM_DECOR_MAP[id];
  if (!d) return false;
  return d.cost === 0 || (Array.isArray(s.decorOwned) && s.decorOwned.includes(id));
}

/** 装修永久收益加成百分比：每拥有 1 件付费装修 +3%（只看拥有、不看穿戴，换装不掉加成） */
export function roomDecorBonusPct(s: { decorOwned: string[] }): number {
  if (!Array.isArray(s.decorOwned)) return 0;
  let n = 0;
  for (const id of s.decorOwned) {
    const d = ROOM_DECOR_MAP[id];
    if (d && d.cost > 0) n++;
  }
  return n * BONUS_PER_ITEM_PCT;
}

export function roomDecorMult(s: { decorOwned: string[] }): number {
  return 1 + roomDecorBonusPct(s) / 100;
}

export function ownedPaidDecorCount(s: { decorOwned: string[] }): number {
  return roomDecorBonusPct(s) / BONUS_PER_ITEM_PCT;
}

export function buyRoomDecor(s: IncState, id: string): boolean {
  const d = ROOM_DECOR_MAP[id];
  if (!d || d.cost <= 0) return false;
  if (!Array.isArray(s.decorOwned)) s.decorOwned = [];
  if (s.decorOwned.includes(id)) return equipRoomDecor(s, id);
  if (!Number.isFinite(s.cash) || s.cash < d.cost) return false;
  s.cash -= d.cost;
  s.decorOwned = [...s.decorOwned, id];
  s.decorEquipped = { ...DEFAULT_ROOM_DECOR_EQUIPPED, ...(s.decorEquipped || {}), [d.cat]: d.id };
  return true;
}

export function equipRoomDecor(s: IncState, id: string): boolean {
  const d = ROOM_DECOR_MAP[id];
  if (!d || !isRoomDecorOwned(s, id)) return false;
  s.decorEquipped = { ...DEFAULT_ROOM_DECOR_EQUIPPED, ...(s.decorEquipped || {}), [d.cat]: d.id };
  return true;
}

export interface EquippedDecorStyles {
  wall: WallStyle;
  mat: MatStyle;
  rack: RackStyle;
  bell: BellStyle;
  wallId: string;
  matId: string;
  rackId: string;
  bellId: string;
}

export function equippedRoomDecor(s: { decorEquipped?: Record<string, string> }): EquippedDecorStyles {
  const eq = s.decorEquipped || {};
  const pick = (cat: RoomDecorCat, fallbackId: string) => {
    const cur = eq[cat] ? ROOM_DECOR_MAP[eq[cat]] : undefined;
    return cur && cur.cat === cat ? cur : ROOM_DECOR_MAP[fallbackId];
  };
  const wallItem = pick('wall', 'wall_default');
  const matItem = pick('mat', 'mat_default');
  const rackItem = pick('rack', 'rack_default');
  const bellItem = pick('bell', 'bell_default');
  return {
    wall: wallItem.wall!,
    mat: matItem.mat!,
    rack: rackItem.rack!,
    bell: bellItem.bell!,
    wallId: wallItem.id,
    matId: matItem.id,
    rackId: rackItem.id,
    bellId: bellItem.id,
  };
}
