import rawSeries from './toys.json';
import rawBalance from './balance.json';
import type { Channel, Quality, Rarity, SeriesDef, SeriesId, UpgradeId } from './types';

export interface BalanceShape {
  qWeights: number[];
  qCashMult: number[];
  seBase: number[];
  seSoftStart: number;
  seSoftStep: number;
  seHardCap: number;
  seJackpotMult: number;
  shelfYieldRate: number;
  caseToyYieldGold: number;
  handBaseInterval: number;
  handStepFactor: number;
  autoUnlockCost: number;
  autoBaseInterval: number;
  autoStepFactor: number;
  newToyDiscoverMult: number;
  unlockLevels: Record<string, number>;
  spRate?: number;
  starUpgradeCosts?: number[];
  starCostByRarity?: Record<string, number[]>;
  shelfBaseBySeries?: Record<string, number>;
  autoCashBonus?: number;
  maxStarRecyclePct?: number;
  idleXpPerSec?: number;
  dupShardMult?: number[];
  seriesShardMult?: number[];
  xpPerLevelBase: number;
  xpLevelGrowth: number;
  xpNewToy: number;
  xpBoxSoftCapPerMin: number;
  xpLinearAfterLv?: number;
  xpLinearStep?: number;
  xpNeedTable?: number[];
  spCashGood?: number;
  spCashGreat?: number;
  shadyStarDropRate?: number;
  shadyStarPromoRate?: number;
  xpUpgradeDone: number;
  xpNewBootleg?: number;
  xpImprovedQuality?: number;
  channel: Record<Channel, { priceMult: number; fakeProb: number; seMult: number; qShift: number }>;
}

export const BALANCE: BalanceShape = rawBalance as unknown as BalanceShape;

export const SERIES_LIST = (rawSeries as unknown as SeriesDef[]).map((s) => ({
  ...s,
  // 系列解锁改为店长等级门槛（与模拟器 unlockLevels 完全对齐）
  unlockBoxes: 0,
}));
export const SERIES_MAP: Record<SeriesId, SeriesDef> = Object.fromEntries(
  SERIES_LIST.map((s) => [s.id, s]),
) as unknown as Record<SeriesId, SeriesDef>;

export const SERIES_ORDER: SeriesId[] = SERIES_LIST.map((s) => s.id as SeriesId);

export const SE_BASE_BY_ID: Record<SeriesId, number> = {
  forest: 0.005,
  ocean: 0.0052,
  sweet: 0.0054,
  magma: 0.0056,
  astral: 0.0058,
  cyber: 0.006,
};

export const SERIES_SHARD_MULT_BY_ID: Record<SeriesId, number> = {
  forest: 1.0,
  ocean: 1.6,
  sweet: 2.4,
  magma: 3.5,
  astral: 5.0,
  cyber: 8.0,
};

export function seriesUnlockLv(sid: SeriesId): number {
  return BALANCE.unlockLevels[sid] ?? 1;
}

export const ALL_TOYS: (SeriesDef['toys'][number] & { series: SeriesId; indexNo: string })[] = SERIES_LIST.flatMap((s) => {
  // 每系列从 1 开始连续编号：01..12 常规/典藏，13..14 小隐藏 SP，15 大隐藏 SE
  const base = s.toys.filter((t) => t.rarity !== 'SE' && t.rarity !== 'SP');
  const sps = s.toys.filter((t) => t.rarity === 'SP');
  const se = s.toys.filter((t) => t.rarity === 'SE');
  return [...base, ...sps, ...se].map((t, i) => ({ ...t, series: s.id, indexNo: String(i + 1).padStart(2, '0') }));
});

export const TOY_MAP: Record<string, SeriesDef['toys'][number] & { series: SeriesId; indexNo: string }> =
  Object.fromEntries(ALL_TOYS.map((t) => [t.id, t]));

export const RARITY_INFO: Record<Rarity, { label: string; color: string; shards: number }> = {
  N: { label: '常规款', color: '#e2e8f0', shards: 2 },
  R: { label: '珠光款', color: '#7dd3fc', shards: 4 },
  SR: { label: '典藏款', color: '#d8b4fe', shards: 8 },
  SP: { label: '小隐藏', color: '#f9a8d4', shards: 25 },
  SE: { label: '大隐藏', color: '#fcd34d', shards: 50 },
};

export const QUALITY_LIST: Quality[] = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'];
export const QUALITY_INFO: Record<Quality, { label: string; color: string; bg: string }> = {
  Q1: { label: '残次品相', color: '#ffffff', bg: '#64748b' },
  Q2: { label: '普通品相', color: '#3b2a1e', bg: '#e2e8f0' },
  Q3: { label: '良品品相', color: '#065f46', bg: '#a7f3d0' },
  Q4: { label: '精品品相', color: '#ffffff', bg: '#3b82f6' },
  Q5: { label: '极品品相', color: '#7c2d12', bg: '#fcd34d' },
};

export const SERIES_STYLE: Record<SeriesId, { short: string; badge: string; border: string; bg: string; panelBg: string; desc: string }> = {
  forest: { short: '森林', badge: '🌿', border: '#3b9e64', bg: 'linear-gradient(165deg, #f3fbf5 0%, #dcf3e4 100%)', panelBg: 'linear-gradient(150deg, #f0fbf3 0%, #d9f2e2 100%)', desc: '绿野森系专区' },
  ocean: { short: '深海', badge: '🌊', border: '#3297d4', bg: 'linear-gradient(165deg, #f2faff 0%, #d8effd 100%)', panelBg: 'linear-gradient(150deg, #eef9ff 0%, #d6eefc 100%)', desc: '蔚蓝水族专区' },
  magma: { short: '机甲', badge: '⚙️', border: '#d45b3e', bg: 'linear-gradient(165deg, #fff5f0 0%, #f8e3da 100%)', panelBg: 'linear-gradient(150deg, #fff4ef 0%, #f8e2d8 100%)', desc: '重装机甲专区' },
  astral: { short: '星界', badge: '✨', border: '#9b6bda', bg: 'linear-gradient(165deg, #f8f3ff 0%, #ebe0fd 100%)', panelBg: 'linear-gradient(150deg, #f7f2ff 0%, #eae0fd 100%)', desc: '星穹幻梦专区' },
  sweet: { short: '甜心', badge: '🍰', border: '#ec4899', bg: 'linear-gradient(165deg, #fff4fa 0%, #fce3f0 100%)', panelBg: 'linear-gradient(150deg, #fff3fa 0%, #fce1ef 100%)', desc: '甜心烘焙专区' },
  cyber: { short: '赛博', badge: '⚡', border: '#06b6d4', bg: 'linear-gradient(165deg, #effcff 0%, #d8f6fd 100%)', panelBg: 'linear-gradient(150deg, #eefbff 0%, #d4f3fd 100%)', desc: '霓虹电玩专区' },
};
export const Q_SHELF_MULT = [0.6, 0.85, 1.0, 1.2, 1.5];


export interface ChannelPromo {
  id: string;
  tag: string; // 简短招牌文字（放在盒卡上）
  desc: string; // 说明
}

export const CHANNEL_PROMOS: Record<Channel, ChannelPromo[]> = {
  official: [
    { id: 'official_gift', tag: '拆4送1券', desc: '每拆满 4 个付费官方盒送 1 张免费券（免费券盒本身不凑数、不返品质现金）' },
    { id: 'official_cash', tag: '返金+25%', desc: '本期官方盒品级返金 +25%（与常驻+10%、热搜加性相加）' },
    { id: 'official_qUp', tag: '极品权重UP', desc: '本期官方盒精品/极品品相权重 +50%' },
  ],
  wholesale: [
    { id: 'wholesale_cheap', tag: '再让价12%', desc: '本期批发盒价格在 8 折基础上再减 12%' },
    { id: 'wholesale_shard', tag: '碎片再+60%', desc: '本期批发盒升星碎片在常驻+50%基础上再多 +60%' },
    { id: 'wholesale_clean', tag: '严批假减半', desc: '本期批发盒盗版率减半，且好品相权重提升' },
  ],
  shady: [
    { id: 'shady_cheap', tag: '再砍15%', desc: '本期尾货盒价格在半价基础上再砍 15%' },
    { id: 'shady_qHigh', tag: '极品爆冷', desc: '本期尾货盒精品/极品品相权重直接翻倍' },
    { id: 'shady_star', tag: '星章雨UP', desc: '本期尾货盒额外掉星章概率从 2% 提升至 5%' },
  ],
};

export const PROMO_MAP: Record<string, ChannelPromo> = Object.fromEntries(
  Object.values(CHANNEL_PROMOS).flat().map((p) => [p.id, p]),
);

export function randomChannelPromos(): Record<Channel, string> {
  const pick = (list: ChannelPromo[]) => list[Math.floor(Math.random() * list.length)].id;
  return {
    official: pick(CHANNEL_PROMOS.official),
    wholesale: pick(CHANNEL_PROMOS.wholesale),
    shady: pick(CHANNEL_PROMOS.shady),
  };
}

export const CHANNEL_INFO: Record<Channel, { name: string; short: string; desc: string }> = {
  official: { name: '官方旗舰', short: '官方', desc: '原价 · 0%盗版 · 大隐藏概率+20% · 品级返金+10%' },
  wholesale: { name: '折扣批发', short: '批发', desc: '8折 · 4%假 · 碎片+50%' },
  shady: { name: '路边奸商', short: '奸商', desc: '5折 · 高假 · 2%掉星章+猎奇邪神' },
};

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  maxLv: number;
  effectText: (lv: number) => string;
  nextText: (lv: number) => string;
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'hand',
    name: '灵巧双手（手拆速度）',
    maxLv: 8,
    effectText: (lv) => `手动摇拆节奏 ${handIntervalSec(lv).toFixed(2)} 秒/盒`,
    nextText: (lv) => `下一级：${handIntervalSec(lv + 1).toFixed(2)} 秒/盒`,
  },
  {
    id: 'auto',
    name: '自动开盒流水线',
    maxLv: 14,
    effectText: (lv) => (lv === 0 ? '未解锁 · 解锁后桌上出现实体自动开盒机' : `自动机 ${autoIntervalSec(lv).toFixed(2)} 秒/盒（${(1 / autoIntervalSec(lv)).toFixed(2)} 盒/秒）`),
    nextText: (lv) => (lv === 0 ? `解锁 ${autoIntervalSec(1).toFixed(1)} 秒/盒` : `下一级：${autoIntervalSec(lv + 1).toFixed(2)} 秒/盒`),
  },
  {
    id: 'recycle',
    name: '黄金回收炉',
    maxLv: 10,
    effectText: (lv) => `普通/良品返金额外 +${Number((lv * 1.2).toFixed(1))}% 盒价`,
    nextText: (lv) => `下一级：额外 +${Number(((lv + 1) * 1.2).toFixed(1))}% 盒价`,
  },
  {
    id: 'luck',
    name: '欧皇光环',
    maxLv: 10,
    effectText: (lv) => `大隐藏基础概率加成 +${lv * 5}%（相对）`,
    nextText: (lv) => `下一级：+${(lv + 1) * 5}%`,
  },
  {
    id: 'shelf',
    name: '阶梯橱窗扩容',
    maxLv: 5,
    effectText: (lv) => `墙上阶梯展位 ${Math.min(27, 12 + lv * 3)} 个（可三层叠放）`,
    nextText: (lv) => `下一级：${Math.min(27, 15 + lv * 3)} 个橱窗展位`,
  },
];

export function upgradeCost(id: UpgradeId, lv: number): number {
  if (id === 'hand') return Math.floor(180 * Math.pow(1.72, lv));
  if (id === 'auto') return lv === 0 ? BALANCE.autoUnlockCost : Math.floor(260 * Math.pow(1.62, lv - 1));
  if (id === 'recycle') return Math.floor(160 * Math.pow(1.55, lv));
  if (id === 'luck') return Math.floor(210 * Math.pow(1.6, lv));
  return 320 + lv * 280; // shelf 阶梯橱窗扩容
}

export function handIntervalSec(lv: number): number {
  return Math.max(0.14, BALANCE.handBaseInterval * Math.pow(BALANCE.handStepFactor, lv));
}

export function autoIntervalSec(lv: number): number {
  if (lv <= 0) return BALANCE.autoBaseInterval;
  return Math.max(0.5, BALANCE.autoBaseInterval * Math.pow(BALANCE.autoStepFactor, lv - 1));
}

export const MAX_SHOP_LEVEL = 99;

export function shopXpNeeded(lv: number): number {
  const t = BALANCE.xpNeedTable;
  if (t && t.length > 0) {
    if (lv - 1 < t.length) return t[lv - 1];
    return t[t.length - 1] + (lv - t.length) * 60;
  }
  return BALANCE.xpPerLevelBase * Math.pow(BALANCE.xpLevelGrowth, lv - 1);
}

export interface TalentNode {
  id: string;
  branch: 'speed' | 'luck' | 'shop' | 'risk';
  tier: number; // 0..4
  name: string;
  desc: string;
  cost: number;
  maxLv: number;
  reqId?: string;
}

export const BRANCH_INFO = {
  speed: { name: '手速流水线', color: '#d97706' },
  luck: { name: '欧气收藏', color: '#9333ea' },
  shop: { name: '展柜帝国', color: '#059669' },
  risk: { name: '豪赌风云', color: '#dc2626' },
} as const;

export const TALENT_NODES: TalentNode[] = [
  // speed
  { id: 'chainStart', branch: 'speed', tier: 0, name: '肌肉记忆', desc: `开局即解锁按住空格自动连拆（无需等店长${BALANCE.unlockLevels.chain}级）`, cost: 8, maxLv: 1 },
  { id: 'handStart', branch: 'speed', tier: 1, name: '快手底子', desc: '自选重开新局时自带灵巧双手等级 +2', cost: 10, maxLv: 3 },
  { id: 'startMachine', branch: 'speed', tier: 2, name: '自带机器', desc: '自选重开新局时自带 1 级实体自动开盒机', cost: 16, maxLv: 1 },
  { id: 'secondMachine', branch: 'speed', tier: 3, name: '双机协同', desc: '解锁第 2 台实体自动开盒机同时狂转！', cost: 30, maxLv: 1, reqId: 'startMachine' },
  { id: 'multiShake', branch: 'speed', tier: 4, name: '双手齐拆', desc: '每次手动拆盒动作额外 +1 只公仔同时爆出', cost: 34, maxLv: 2, reqId: 'secondMachine' },
  // luck
  { id: 'seBoost', branch: 'luck', tier: 0, name: '天生欧皇', desc: '大隐藏基础概率永久 +12%（相对）', cost: 10, maxLv: 3 },
  { id: 'pityKeep', branch: 'luck', tier: 1, name: '垫刀继承', desc: '挑战重开后，软保底垫盒进度保留 50%', cost: 12, maxLv: 1 },
  { id: 'wishPool', branch: 'luck', tier: 2, name: '许愿池', desc: '解锁图鉴许愿功能：指定公仔出货权重大幅提高', cost: 20, maxLv: 1, reqId: 'pityKeep' },
  { id: 'goldOmen', branch: 'luck', tier: 3, name: '金光预兆', desc: '桌上自然补货的盲盒若被预定为大隐藏会发金光必出（退货换出的新盒不触发）', cost: 26, maxLv: 1, reqId: 'wishPool' },
  { id: 'caseSE', branch: 'luck', tier: 4, name: '端盒保典', desc: '端盒 12 连最后一盒必出 SR 典藏及以上，且该盒小隐藏概率 ×3', cost: 22, maxLv: 1, reqId: 'goldOmen' },
  // shop
  { id: 'startSlots', branch: 'shop', tier: 0, name: '黄金门面', desc: '墙上橱窗展位永久 +4 格（最多三层叠放）', cost: 8, maxLv: 2 },
  { id: 'caseCapacity', branch: 'shop', tier: 1, name: '巨型展柜', desc: '玻璃大展柜有效收租展位 +24 格（更多陈列公仔参与收金）', cost: 10, maxLv: 2 },
  { id: 'vipIncome', branch: 'shop', tier: 2, name: '网红打卡店', desc: '展架与大展柜全部挂机产金 +25%（每级）', cost: 15, maxLv: 3 },
  { id: 'hotBoost', branch: 'shop', tier: 3, name: '热搜买榜', desc: '热搜系列品质返金加成从 +12% 提至 +20%，且小隐藏概率 +20%', cost: 22, maxLv: 1, reqId: 'vipIncome' },
  { id: 'autoSpeed', branch: 'shop', tier: 4, name: '超频齿轮', desc: '所有自动开盒机速度永久 +8%（每级）', cost: 30, maxLv: 3, reqId: 'hotBoost' },
  // risk
  { id: 'fakeShield', branch: 'risk', tier: 0, name: '火眼金睛', desc: '非官方渠道的盗版盒概率直接减半', cost: 10, maxLv: 1 },
  { id: 'refundSave', branch: 'risk', tier: 1, name: '砍价退款', desc: '退货止损手续费从 35% 降到 15%', cost: 12, maxLv: 1 },
  { id: 'q1Shield', branch: 'risk', tier: 2, name: '严选质检', desc: '残次品相概率减半，且残次小回收从 8% 提升至 20% 盒价', cost: 20, maxLv: 1, reqId: 'refundSave' },
  { id: 'bootJackpot', branch: 'risk', tier: 3, name: '邪神猎奇', desc: '开出盗版邪神时，爆款丑邪神概率从 5% 提升到 22%', cost: 24, maxLv: 1, reqId: 'q1Shield' },
  { id: 'bulkDiscount', branch: 'risk', tier: 4, name: '批发议价', desc: '五连与端盒折扣价额外再打 95 折', cost: 26, maxLv: 2, reqId: 'bootJackpot' },
];

export function toyImgUrl(id: string): string {
  return `${import.meta.env.BASE_URL}art/toys/${id}.webp`;
}
export function boxImgUrl(sid: SeriesId): string {
  // 注意机甲系列包装文件名兼容 box_magma.webp（已补齐）
  return `${import.meta.env.BASE_URL}art/boxes/box_${sid}.webp`;
}
export function machineImgUrl(): string {
  return `${import.meta.env.BASE_URL}art/misc/auto_machine.webp`;
}
export function logoUrl(): string {
  return `${import.meta.env.BASE_URL}art/misc/logo_crest.webp`;
}
export function sceneImgUrl(): string {
  return `${import.meta.env.BASE_URL}art/misc/toy_shop_scene.webp`;
}
export function iconUrl(name: string): string {
  return `${import.meta.env.BASE_URL}art/icons/icon_${name}.webp`;
}
export function bootlegImgUrl(bootlegId: string): string {
  return `${import.meta.env.BASE_URL}art/boots/${bootlegId}.webp`;
}

export interface BootlegDef {
  id: string;
  name: string;
  title: string;
  series: SeriesId;
}

export const BOOTLEGS: BootlegDef[] = [
  { id: 'boot_1', name: '歪眼翻版龙', title: '奸商仿制·歪脖邪神', series: 'forest' },
  { id: 'boot_2', name: '融脸水母怪', title: '奸商仿制·掉漆水母', series: 'ocean' },
  { id: 'boot_5', name: '塌顶蛋糕怪', title: '奸商仿制·甜心翻车蛋糕', series: 'sweet' },
  { id: 'boot_3', name: '错件拼装侠', title: '奸商仿制·歪甲机甲', series: 'magma' },
  { id: 'boot_4', name: '断角独角兽', title: '奸商仿制·掉漆小马', series: 'astral' },
  { id: 'boot_6', name: '短路假机仔', title: '奸商仿制·漏电霓虹假机', series: 'cyber' },
];
export const BOOTLEG_MAP: Record<string, BootlegDef> = Object.fromEntries(BOOTLEGS.map((b) => [b.id, b]));

export function formatNum(n: number): string {
  if (n < 10) return (Math.round(n * 10) / 10).toString();
  if (n < 1000) return Math.floor(n).toString();
  if (n < 1_000_000) return (n / 1000).toFixed(n < 10_000 ? 1 : 0) + 'K';
  if (n < 1_000_000_000) return (n / 1_000_000).toFixed(n < 10_000 ? 2 : 1) + 'M';
  if (n < 1_000_000_000_000) return (n / 1_000_000_000).toFixed(2) + 'B';
  return (n / 1_000_000_000_000).toFixed(2) + 'T';
}
