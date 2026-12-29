import type { SeriesId } from '../game/types';
import { TOY_MAP, SERIES_MAP, toyImgUrl, boxImgUrl, bootlegImgUrl } from '../game/data';
import { DECOR_MAP } from '../game/decor';
import type { IncState } from './types';

// 衬卡色 = 盲盒内垫的彩色内衬卡纸颜色（直接作为公仔卡片整张背景色）
export const INC_COLORS = [
  { id: 0, name: '草莓粉', bg: '#ffd6e5', border: '#e06b96', ink: '#a82856' },
  { id: 1, name: '薄荷绿', bg: '#c7f2da', border: '#48b783', ink: '#166b46' },
  { id: 2, name: '鹅蛋黄', bg: '#ffecb5', border: '#dfa938', ink: '#8a5a08' },
  { id: 3, name: '天空蓝', bg: '#cce9ff', border: '#5aa9e6', ink: '#1c5d91' },
  { id: 4, name: '薰衣草紫', bg: '#e5d8ff', border: '#a184e8', ink: '#55329e' },
  { id: 5, name: '蜜橘橙', bg: '#ffdcc2', border: '#e89252', ink: '#9c4912' },
  { id: 6, name: '奶茶棕', bg: '#e6d2bd', border: '#a67c52', ink: '#5e3d1e' },
  { id: 7, name: '珊瑚红', bg: '#ffc4b8', border: '#e06048', ink: '#8f2917' },
];

export interface IncSeriesMeta {
  id: SeriesId;
  name: string;
  short: string;
  packPrice: number; // 袋价基准
  unlockCost: number; // 买断授权解锁费
  accent: string;
  tagline: string;
}

export const INC_SERIES: IncSeriesMeta[] = [
  { id: 'forest', name: '森林茶会', short: '森林', packPrice: 10, unlockCost: 0, accent: '#34d399', tagline: '奶油薄荷 · 软萌下午茶' },
  { id: 'ocean', name: '深海果冻', short: '深海', packPrice: 40, unlockCost: 3500, accent: '#38bdf8', tagline: '半透果冻珠光 · Q弹海灵' },
  { id: 'sweet', name: '甜心烘焙坊', short: '甜心', packPrice: 160, unlockCost: 80000, accent: '#f472b6', tagline: '草莓糖霜 · 甜心烘焙' },
  { id: 'magma', name: '暗黑机甲', short: '机甲', packPrice: 700, unlockCost: 900000, accent: '#f43f5e', tagline: '黑金装甲 · 硬核帅萌' },
  { id: 'astral', name: '星界神话', short: '星界', packPrice: 3000, unlockCost: 20000000, accent: '#c084fc', tagline: '紫金水晶 · 神话星辉' },
  { id: 'cyber', name: '赛博霓虹', short: '赛博', packPrice: 15000, unlockCost: 1000000000, accent: '#22d3ee', tagline: '霓虹夜光 · 赛博潮玩' },
];
export const INC_SERIES_MAP: Record<SeriesId, IncSeriesMeta> = Object.fromEntries(INC_SERIES.map((s) => [s.id, s])) as Record<SeriesId, IncSeriesMeta>;

export const INC_RARITY = {
  N: { label: '常规', short: 'N', color: '#e2e8f0' },
  R: { label: '珠光', short: 'R', color: '#7dd3fc' },
  SR: { label: '典藏', short: 'SR', color: '#d8b4fe' },
  SP: { label: '小隐藏', short: 'SP', color: '#f9a8d4' },
  SE: { label: '大隐藏', short: 'SE', color: '#fde047' },
  M: { label: '离谱款', short: '怪', color: '#e879f9' },
} as Record<string, { label: string; short: string; color: string }>;

export const INC_QUALITY = [
  { label: '残次', full: '残次品相', color: '#cbd5e1', bg: '#475569', mult: 0.6 },
  { label: '普通', full: '普通品相', color: '#1e293b', bg: '#e2e8f0', mult: 0.85 },
  { label: '良品', full: '良品品相', color: '#065f46', bg: '#6ee7b7', mult: 1.0 },
  { label: '精品', full: '精品品相', color: '#ffffff', bg: '#3b82f6', mult: 1.3 },
  { label: '极品', full: '极品品相', color: '#451a03', bg: '#fbbf24', mult: 1.9 },
];

export const SELL_RARITY_MULT: Record<string, number> = { N: 0.42, R: 0.95, SR: 3.2, SP: 11, SE: 38 };
export const STAR_CHARM_MULT = [1, 1.25, 1.55, 1.9, 2.4];

// 展柜每秒租金基准 = 所属系列袋价 * shelfUnit * starMult * qualityShelfMult
export const SHELF_UNIT: Record<string, number> = { N: 0.0006, R: 0.0016, SR: 0.005, SP: 0.018, SE: 0.055, M: 0.0024 };
export const Q_SHELF_MULT = [0.7, 0.85, 1.0, 1.2, 1.45];

export const DUP_SHARDS: Record<string, number> = { N: 2, R: 3, SR: 6, SP: 15, SE: 30 };
export const STAR_COSTS: Record<string, number[]> = {
  N: [0, 8, 24, 60, 140], R: [0, 10, 30, 80, 180], SR: [0, 15, 45, 110, 260], SP: [0, 35, 100, 240, 500], SE: [0, 60, 180, 450, 1000],
};
export const M_SHARD_COSTS = [0, 18, 50, 120, 260];

export const MEME_ITEMS: { id: string; name: string; group: number; line: string }[] = [
  { id: 'meme_1', name: '周一想死猫', group: 0, line: '在演下周早上的你' },
  { id: 'meme_2', name: '鳄了么骑手', group: 0, line: '您的外卖正在狂奔' },
  { id: 'meme_3', name: '老板画的饼', group: 0, line: '又大又圆全是空气' },
  { id: 'meme_4', name: '工资去哪儿了', group: 0, line: '钱包飞出飞蛾' },
  { id: 'meme_5', name: '在吗借点', group: 0, line: '眼里只有你的余额' },
  { id: 'meme_6', name: '脆皮年轻人', group: 0, line: '朋克养生代言人' },
  { id: 'ugly_1', name: '痴呆卡皮巴拉', group: 1, line: '脑干缺失的呆萌' },
  { id: 'ugly_2', name: '歪嘴小鲨鱼', group: 1, line: '凶不起来的憨憨' },
  { id: 'ugly_3', name: '斗鸡眼恐龙', group: 1, line: '研究自己的尾巴' },
  { id: 'ugly_4', name: '蒜头成精猫', group: 1, line: '提神醒脑神器' },
  { id: 'ugly_5', name: '发芽土豆熊', group: 1, line: '头顶长出绿芽' },
  { id: 'ugly_6', name: '牛油果核怪', group: 1, line: '一脸嫌弃披风' },
  { id: 'boot_1', name: '歪眼翻版龙', group: 2, line: '胶水没干就出厂' },
  { id: 'boot_2', name: '融脸水母怪', group: 2, line: '仓库太热融化了' },
  { id: 'boot_5', name: '塌顶蛋糕怪', group: 2, line: '蛋糕塌了心还在' },
  { id: 'boot_3', name: '错件拼装侠', group: 2, line: '左臂装成右腿' },
  { id: 'boot_4', name: '断角独角兽', group: 2, line: '断角也倔强' },
  { id: 'boot_6', name: '短路假机仔', group: 2, line: '漏电禁止上手' },
  { id: 'weird_1', name: '老板的宾利', group: 3, line: '老板后备箱跑出来的' },
  { id: 'weird_2', name: '神秘欠条', group: 3, line: '是白条还是真金？' },
  { id: 'weird_3', name: '免单金券', group: 3, line: '开出直接送现金！' },
  { id: 'weird_4', name: '洗衣液补充装', group: 3, line: '走错片场的日用品' },
  { id: 'weird_5', name: '金螺丝钉', group: 3, line: '五金潮玩两开花' },
  { id: 'weird_6', name: '西瓜皮头盔', group: 3, line: '回头率百分百' },
];
export const MEME_MAP_INC: Record<string, (typeof MEME_ITEMS)[number]> = Object.fromEntries(MEME_ITEMS.map((m) => [m.id, m]));

export function incImgUrl(id: string): string {
  if (id.startsWith('boot_')) return bootlegImgUrl(id);
  if (id.startsWith('meme_') || id.startsWith('ugly_') || id.startsWith('weird_')) return `${import.meta.env.BASE_URL}art/memes/${id}.webp`;
  return toyImgUrl(id);
}
export function incBoxUrl(sid: SeriesId): string { return boxImgUrl(sid); }
/** 小图标专用 256px 缩略图（垫纸/展示架/图鉴格子用，下载量与解码内存省约 2/3）；大图详情请用 incImgUrl 原图 */
export function incThumbUrl(id: string): string {
  return `${import.meta.env.BASE_URL}art/thumbs/${id}.webp`;
}

export function nextIncStarNeed(id: string, star: number): number {
  if (star >= 5) return 0;
  if (MEME_MAP_INC[id]) return M_SHARD_COSTS[star] ?? 100;
  const r = TOY_MAP[id] ? TOY_MAP[id].rarity : 'N';
  return STAR_COSTS[r]?.[star] ?? 20;
}

/** 中文大数字格式化：万 / 亿 / 万亿 / 亿亿 */
export function fmtCN(n: number, decimals = 2): string {
  if (!Number.isFinite(n)) return '∞';
  const neg = n < 0 ? '-' : '';
  n = Math.abs(n);
  if (n < 1000) return neg + (n < 10 ? (Math.round(n * 10) / 10).toString() : Math.floor(n).toString());
  if (n < 1e4) return neg + Math.floor(n).toLocaleString('en-US');
  const trim = (v: number, digits: number) => parseFloat(v.toFixed(digits)).toString();
  if (n < 1e8) return neg + trim(n / 1e4, n < 1e6 ? 2 : 1) + '万';
  if (n < 1e12) return neg + trim(n / 1e8, n < 1e10 ? 2 : 1) + '亿';
  if (n < 1e16) return neg + trim(n / 1e12, 2) + '万亿';
  return neg + trim(n / 1e16, 2) + '亿亿';
}

export function decorFameSum(s: { decorOwned: string[] }): number {
  return s.decorOwned.reduce((a, id) => a + (DECOR_MAP[id]?.fame ?? 0), 0);
}

export const machineImg = () => `${import.meta.env.BASE_URL}art/misc/auto_machine.webp`;

export const ORDER_TIERS = [
  { name: '尝鲜小单', bags: 6, feeMult: 0.9 },
  { name: '标准套餐', bags: 8, feeMult: 1.08 },
  { name: '加量套餐', bags: 17, feeMult: 1.26 },
  { name: '豪横大单', bags: 30, feeMult: 1.44 },
  { name: '端箱大单', bags: 45, feeMult: 1.62 },
];

/** 人气档位：拆出隐藏/高货涨人气 → 人气决定单量（交接速度/排队人数/加购额度）与单的质量（套餐档次权重 + 小费加成） */
export interface FameTier {
  tier: number;
  title: string;
  need: number; // 累计人气门槛
  restMs: number; // 结单交接等待（同时也是小票完整展示时间，>=3.2s 保证看得清）
  queueCap: number; // 排队顾客预览人数上限（单量直观体现）
  capMult: number; // 每单加袋额度倍率
  tipAdd: number; // 人气小费比例加成
  orderMult: number; // 平台人气订单分成（乘在所有订单收入上：人气越高单越值钱，真实拉动收益！）
  weights: number[]; // [6袋, 8袋, 17袋, 30袋, 45袋] 套餐权重
  unlockText: string; // 本档核心变化说明
}

export const FAME_TIERS: FameTier[] = [
  { tier: 0, title: '冷启动直播间', need: 0, restMs: 5000, queueCap: 3, capMult: 1.0, tipAdd: 0, orderMult: 1.0, weights: [35, 65, 0, 0, 0], unlockText: '拆高货涨人气，人气越高订单分成越多' },
  { tier: 1, title: '小有名气', need: 80, restMs: 4600, queueCap: 4, capMult: 1.05, tipAdd: 0.02, orderMult: 1.06, weights: [25, 65, 10, 0, 0], unlockText: '订单分成 ×1.06 · 排队 4 人' },
  { tier: 2, title: '初露锋芒', need: 260, restMs: 4200, queueCap: 4, capMult: 1.1, tipAdd: 0.03, orderMult: 1.14, weights: [15, 55, 30, 0, 0], unlockText: '解锁 17 袋加量套餐 · 订单分成 ×1.14' },
  { tier: 3, title: '人气主播', need: 650, restMs: 3900, queueCap: 5, capMult: 1.15, tipAdd: 0.045, orderMult: 1.24, weights: [0, 55, 45, 0, 0], unlockText: '淘汰 6 袋小单 · 订单分成 ×1.24' },
  { tier: 4, title: '热门推荐', need: 1500, restMs: 3700, queueCap: 5, capMult: 1.2, tipAdd: 0.06, orderMult: 1.36, weights: [0, 40, 45, 15, 0], unlockText: '解锁 30 袋豪横大单 · 订单分成 ×1.36' },
  { tier: 5, title: '榜单常客', need: 3200, restMs: 3500, queueCap: 5, capMult: 1.25, tipAdd: 0.08, orderMult: 1.5, weights: [0, 25, 45, 27, 3], unlockText: '订单分成 ×1.5 · 大单占比提升' },
  { tier: 6, title: '全站爆款', need: 6500, restMs: 3400, queueCap: 6, capMult: 1.3, tipAdd: 0.1, orderMult: 1.66, weights: [0, 12, 40, 34, 14], unlockText: '解锁 45 袋端箱 · 订单分成 ×1.66' },
  { tier: 7, title: '顶流直播间', need: 13500, restMs: 3300, queueCap: 6, capMult: 1.35, tipAdd: 0.12, orderMult: 1.85, weights: [0, 0, 30, 45, 25], unlockText: '淘汰 8 袋小单 · 订单分成 ×1.85' },
  { tier: 8, title: '传奇带货王', need: 26000, restMs: 3200, queueCap: 6, capMult: 1.4, tipAdd: 0.14, orderMult: 2.08, weights: [0, 0, 14, 44, 42], unlockText: '订单分成 ×2.08 · 豪华订单结构' },
  { tier: 9, title: '超人气直播间', need: 42000, restMs: 3150, queueCap: 6, capMult: 1.45, tipAdd: 0.16, orderMult: 2.35, weights: [0, 0, 10, 42, 48], unlockText: '端箱占比提升 · 订单分成 ×2.35' },
  { tier: 10, title: '现象级主播', need: 65000, restMs: 3100, queueCap: 6, capMult: 1.5, tipAdd: 0.18, orderMult: 2.68, weights: [0, 0, 8, 40, 52], unlockText: '交接提速 · 订单分成 ×2.68' },
  { tier: 11, title: '全网顶流', need: 95000, restMs: 3000, queueCap: 6, capMult: 1.55, tipAdd: 0.2, orderMult: 3.08, weights: [0, 0, 6, 38, 56], unlockText: '几乎全端箱 · 订单分成 ×3.08' },
  { tier: 12, title: '传奇带货之神', need: 140000, restMs: 3000, queueCap: 6, capMult: 1.6, tipAdd: 0.22, orderMult: 3.6, weights: [0, 0, 5, 35, 60], unlockText: '人气之巅 · 订单分成 ×3.6' },
];

export const CUSTOMER_POOL: { name: string; avatar: string }[] = [
  { name: '草莓奶冻', avatar: '🍓' },
  { name: '想要隐藏の喵', avatar: '🐱' },
  { name: '奶糖小兔', avatar: '🐰' },
  { name: '欧气满满的桃', avatar: '🍑' },
  { name: '加班打工人', avatar: '💼' },
  { name: '熬夜冠军熊', avatar: '🐻' },
  { name: '拆盒上头中', avatar: '🔥' },
  { name: '甜心小饼干', avatar: '🍪' },
  { name: '奶茶续命中', avatar: '🧋' },
  { name: '柠檬精本精', avatar: '🍋' },
  { name: '云朵收藏家', avatar: '☁️' },
  { name: '芝士就是力量', avatar: '🧀' },
  { name: '快乐修勾', avatar: '🐶' },
  { name: '抱着锦鲤许愿', avatar: '🎏' },
  { name: '晚风刚刚好', avatar: '🌙' },
  { name: '好运连连看', avatar: '🍀' },
];
