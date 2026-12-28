import type { SeriesId, Rarity } from '../game/types';
import { SERIES_MAP, TOY_MAP, toyImgUrl, boxImgUrl, bootlegImgUrl, BOOTLEGS, formatNum } from '../game/data';
import { DECOR_MAP } from '../game/decor';
import type { MemeDef, MemeGroup, LiveGameState } from './types';

export interface ColorDef {
  id: number;
  name: string;
  short: string;
  hex: string;
  dark: string;
  glow: string;
}

export const COLORS: ColorDef[] = [
  { id: 0, name: '烈焰红', short: '红', hex: '#fb7185', dark: '#9f1239', glow: 'rgba(251,113,133,0.75)' },
  { id: 1, name: '元气橙', short: '橙', hex: '#fb923c', dark: '#9a3412', glow: 'rgba(251,146,60,0.75)' },
  { id: 2, name: '柠檬黄', short: '黄', hex: '#facc15', dark: '#854d0e', glow: 'rgba(250,204,21,0.75)' },
  { id: 3, name: '森系绿', short: '绿', hex: '#4ade80', dark: '#166534', glow: 'rgba(74,222,128,0.75)' },
  { id: 4, name: '冰川青', short: '青', hex: '#2dd4bf', dark: '#115e59', glow: 'rgba(45,212,191,0.75)' },
  { id: 5, name: '深海蓝', short: '蓝', hex: '#60a5fa', dark: '#1e40af', glow: 'rgba(96,165,250,0.75)' },
  { id: 6, name: '星云紫', short: '紫', hex: '#c084fc', dark: '#6b21a8', glow: 'rgba(192,132,252,0.75)' },
  { id: 7, name: '蜜桃粉', short: '粉', hex: '#f472b6', dark: '#9d174d', glow: 'rgba(244,114,182,0.75)' },
];

export interface LiveSeriesMeta {
  id: SeriesId;
  name: string;
  short: string;
  packPrice: number; // 每袋进货价（金币）
  unlockAt: number; // 需要的生涯关卡数（careerStage >= unlockAt 即解锁）
  accent: string;
  tagline: string;
  bagStyle: string; // 包装袋渐变 CSS
}

export const SERIES_META: LiveSeriesMeta[] = [
  { id: 'forest', name: '森林茶会', short: '森林', packPrice: 10, unlockAt: 0, accent: '#34d399', tagline: '奶油薄荷 · 软萌下午茶公仔', bagStyle: 'linear-gradient(145deg,#6ee7b7,#059669)' },
  { id: 'ocean', name: '深海果冻', short: '深海', packPrice: 25, unlockAt: 0, accent: '#38bdf8', tagline: '半透果冻珠光 · Q弹海灵', bagStyle: 'linear-gradient(145deg,#7dd3fc,#0284c7)' },
  { id: 'sweet', name: '甜心烘焙坊', short: '甜心', packPrice: 60, unlockAt: 1, accent: '#f472b6', tagline: '草莓奶油糖霜 · 甜到犯规', bagStyle: 'linear-gradient(145deg,#f9a8d4,#db2777)' },
  { id: 'magma', name: '暗黑机甲', short: '机甲', packPrice: 160, unlockAt: 2, accent: '#f43f5e', tagline: '黑金装甲涂装 · 硬核帅萌', bagStyle: 'linear-gradient(145deg,#475569,#0f172a)' },
  { id: 'astral', name: '星界神话', short: '星界', packPrice: 420, unlockAt: 3, accent: '#c084fc', tagline: '紫金水晶星辉 · 神话神祇', bagStyle: 'linear-gradient(145deg,#c084fc,#7e22ce)' },
  { id: 'cyber', name: '赛博霓虹', short: '赛博', packPrice: 1000, unlockAt: 4, accent: '#22d3ee', tagline: '霓虹夜光涂装 · 街头电玩', bagStyle: 'linear-gradient(145deg,#22d3ee,#4f46e5)' },
];

export const LIVE_SERIES_MAP: Record<SeriesId, LiveSeriesMeta> = Object.fromEntries(SERIES_META.map((s) => [s.id, s])) as Record<SeriesId, LiveSeriesMeta>;

export function isSeriesUnlocked(s: LiveGameState, sid: SeriesId): boolean {
  return Array.isArray(s.unlockedSeries) ? s.unlockedSeries.includes(sid) : s.careerStage >= LIVE_SERIES_MAP[sid].unlockAt;
}

// 主播生涯关卡：每关单一明确目标，做完领奖并解锁新货盘
export interface CareerStageDef {
  title: string;
  shortTitle: string;
  metric: 'orders' | 'dex' | 'se';
  target: number;
  rewardCash: number;
  spTickets?: number;
  seTickets?: number;
  unlockSeriesId?: SeriesId;
  unlockSeriesName?: string;
}

export const CAREER_STAGES: CareerStageDef[] = [
  { title: '第 1 站 · 新人首播', shortTitle: '新人首播', metric: 'orders', target: 5, rewardCash: 300, unlockSeriesId: 'sweet', unlockSeriesName: '甜心烘焙坊' },
  { title: '第 2 站 · 小有名气', shortTitle: '小有名气', metric: 'dex', target: 10, rewardCash: 800, unlockSeriesId: 'magma', unlockSeriesName: '暗黑机甲' },
  { title: '第 3 站 · 心愿收割机', shortTitle: '心愿收割机', metric: 'orders', target: 40, rewardCash: 2500, spTickets: 1, unlockSeriesId: 'astral', unlockSeriesName: '星界神话' },
  { title: '第 4 站 · 金牌大主播', shortTitle: '金牌大主播', metric: 'dex', target: 65, rewardCash: 12000, seTickets: 1, unlockSeriesId: 'cyber', unlockSeriesName: '赛博霓虹' },
  { title: '终章 · 决战年度盛典', shortTitle: '决战大隐藏', metric: 'se', target: 1, rewardCash: 50000 },
];

export function uniqueDexCountOf(s: LiveGameState): number {
  return Object.values(s.toys).filter((r) => r.copies > 0).length;
}

export function hasOwnedSE(s: LiveGameState): boolean {
  return Object.keys(s.toys).some((id) => (TOY_MAP[id]?.rarity === 'SE') && s.toys[id].copies > 0);
}

export function careerProgress(s: LiveGameState): { current: number; target: number; goalText: string } {
  if (s.careerStage >= CAREER_STAGES.length) return { current: 1, target: 1, goalText: '👑 年度金麦主播 · 自由收集全图鉴与满星！' };
  const def = CAREER_STAGES[s.careerStage];
  if (def.metric === 'orders') return { current: Math.min(def.target, s.ordersDone), target: def.target, goalText: `累计完成 ${def.target} 张观众心愿单` };
  if (def.metric === 'dex') return { current: Math.min(def.target, uniqueDexCountOf(s)), target: def.target, goalText: `图鉴点亮 ${def.target} 款不同公仔` };
  return { current: hasOwnedSE(s) || s.stats.seCount > 0 ? 1 : 0, target: 1, goalText: '拆出任意 1 只大隐藏 SE（用必中券或凭欧气！）' };
}

/** 某系列常规 12 款收集进度 & 小隐藏收集进度 */
export function seriesCollectionProgress(s: LiveGameState, sid: SeriesId): { baseOwned: number; baseTotal: number; spOwned: number; spTotal: number; setBonusClaimed: boolean; spBonusClaimed: boolean } {
  const list = (Object.values(TOY_MAP) as { id: string; series: SeriesId; rarity: string }[]).filter((t) => t.series === sid);
  const bases = list.filter((t) => t.rarity !== 'SP' && t.rarity !== 'SE');
  const sps = list.filter((t) => t.rarity === 'SP');
  return {
    baseOwned: bases.filter((t) => (s.toys[t.id]?.copies ?? 0) > 0).length,
    baseTotal: bases.length,
    spOwned: sps.filter((t) => (s.toys[t.id]?.copies ?? 0) > 0).length,
    spTotal: sps.length,
    setBonusClaimed: s.claimedSeriesSetBonus.includes(sid),
    spBonusClaimed: s.claimedSpSetBonus.includes(sid),
  };
}

export const RARITY_INFO_LIVE: Record<Rarity, { label: string; short: string; color: string; bg: string; border: string }> = {
  N: { label: '常规款', short: 'N', color: '#e2e8f0', bg: 'rgba(148,163,184,0.16)', border: '#64748b' },
  R: { label: '珠光款', short: 'R', color: '#7dd3fc', bg: 'rgba(56,189,248,0.18)', border: '#38bdf8' },
  SR: { label: '典藏款', short: 'SR', color: '#e9d5ff', bg: 'rgba(168,85,247,0.22)', border: '#a855f7' },
  SP: { label: '小隐藏', short: 'SP', color: '#fbcfe8', bg: 'rgba(236,72,153,0.24)', border: '#ec4899' },
  SE: { label: '大隐藏', short: 'SE', color: '#fef08a', bg: 'rgba(234,179,8,0.24)', border: '#eab308' },
};

export const QUALITY_LIVE = [
  { label: '残次', full: '残次品相', color: '#cbd5e1', bg: '#475569', mult: 0.6 },
  { label: '普通', full: '普通品相', color: '#1e293b', bg: '#e2e8f0', mult: 0.85 },
  { label: '良品', full: '良品品相', color: '#065f46', bg: '#6ee7b7', mult: 1.0 },
  { label: '精品', full: '精品品相', color: '#ffffff', bg: '#3b82f6', mult: 1.3 },
  { label: '极品', full: '极品品相', color: '#451a03', bg: '#fbbf24', mult: 1.9 },
];

export const RARITY_SELL_MULT: Record<string, number> = { N: 0.055, R: 0.15, SR: 0.62, SP: 1.5, SE: 4.5 };
export const DUP_SHARDS: Record<string, number> = { N: 2, R: 3, SR: 6, SP: 16, SE: 32 };
export const STAR_COSTS: Record<string, number[]> = {
  N: [0, 10, 30, 80, 180],
  R: [0, 12, 38, 95, 210],
  SR: [0, 18, 55, 135, 300],
  SP: [0, 40, 120, 280, 600],
  SE: [0, 80, 240, 540, 1200],
};
export const M_SHARD_COSTS = [0, 20, 55, 130, 280]; // 阴间款升星碎片需求

export const BASE_CHARM: Record<string, number> = { N: 2, R: 5, SR: 12, SP: 30, SE: 65, M: 10 };

export const SERIES_RARITY_WEIGHTS: Record<SeriesId, { N: number; R: number; SR: number }> = Object.fromEntries(
  (Object.keys(SERIES_MAP) as SeriesId[]).map((k) => [k, SERIES_MAP[k].baseWeights]),
) as Record<SeriesId, { N: number; R: number; SR: number }>;

export const SE_BASE_RATE: Record<SeriesId, number> = {
  forest: 0.005, ocean: 0.0055, sweet: 0.006, magma: 0.0065, astral: 0.007, cyber: 0.008,
};

// ================= 阴间图鉴 24 款 =================
export const MEME_GROUP_INFO: { group: MemeGroup; name: string; short: string; color: string; bg: string }[] = [
  { group: 0, name: '网络热梗组', short: '热梗', color: '#fda4af', bg: 'rgba(244,63,94,0.2)' },
  { group: 1, name: '丑萌魔性组', short: '丑萌', color: '#86efac', bg: 'rgba(34,197,94,0.18)' },
  { group: 2, name: '暗黑瑕疵组', short: '邪神', color: '#d8b4fe', bg: 'rgba(168,85,247,0.2)' },
  { group: 3, name: '离谱乱入组', short: '乱入', color: '#fde047', bg: 'rgba(234,179,8,0.2)' },
];

const memeNew = (id: string, group: MemeGroup, name: string, tag: string, joke: string): MemeDef => ({ id, name, group, tag, joke });

export const MEME_LIST: MemeDef[] = [
  memeNew('meme_1', 0, '周一想死猫', '精神状态领先', '别看它这样，它只是在演下周一早上的你。'),
  memeNew('meme_2', 0, '鳄了么骑手', '您的餐在狂奔', '您的外卖正在拼命狂奔，骑手的汗比汤还多。'),
  memeNew('meme_3', 0, '老板画的饼', '又大又圆', '看着又大又香，咬一口全是空气，保质期：永远。'),
  memeNew('meme_4', 0, '工资去哪儿了', '余额清零', '刚发的工资还没捂热，飞蛾都从钱包里飞出来了。'),
  memeNew('meme_5', 0, '在吗借点', '眼冒金星', '它的眼里没有光，只有你的微信余额。'),
  memeNew('meme_6', 0, '脆皮年轻人', '朋克养生', '一手保温杯一手拄拐，脸上贴着退热贴还要比耶。'),

  memeNew('ugly_1', 1, '痴呆卡皮巴拉', '脑干缺失萌', '头顶鸭子都懒得管，脑子主打一个空白peace。'),
  memeNew('ugly_2', 1, '歪嘴小鲨鱼', '凶不起来', '牙长得歪歪扭扭，想凶一下结果像个憨憨。'),
  memeNew('ugly_3', 1, '斗鸡眼恐龙', '研究自己', '盯着自己的肚子看了半天，咬起了尾巴。'),
  memeNew('ugly_4', 1, '蒜头成精猫', '提神醒脑', '凑近闻一下神清气爽，吸血鬼连夜绕道。'),
  memeNew('ugly_5', 1, '发芽土豆熊', '土里长出来的', '在土里埋太久了，头顶冒出两根小绿芽。'),
  memeNew('ugly_6', 1, '牛油果核怪', '一脸嫌弃', '披着牛油果披风，一脸看不起全宇宙的表情。'),

  ...BOOTLEGS.map((b): MemeDef => {
    const jokes: Record<string, string> = {
      boot_1: '出厂胶水还没干就塞进袋子了，看谁都歪歪的。',
      boot_2: '仓库夏天忘了开空调，融化了也还是蛮可爱的。',
      boot_5: '蛋糕顶塌了，但甜心没塌！（大概吧）',
      boot_3: '左臂装成右腿，照样有一颗当英雄的心。',
      boot_4: '角断了一截，仙气没断，瑕疵品里的倔强。',
      boot_6: '一摸就手麻，赛博漏电，直播间禁止直接上手。',
    };
    return { id: b.id, name: b.name, group: 2, tag: '工厂翻车限定', joke: jokes[b.id] ?? '独特的出厂印记，歪打正着的艺术。' };
  }),

  memeNew('weird_1', 3, '老板的宾利', '价值连城！', '老板落在仓库里的车模，谁拆到谁今晚加鸡腿！'),
  memeNew('weird_2', 3, '神秘欠条', '拆盲变拆签', '揉得皱巴巴的纸条，可能是富豪亲笔欠条，也可能只是废纸！'),
  memeNew('weird_3', 3, '免单金券', '当场加送3袋', '金闪闪的幸运金券——开出当场白送 3 个新盲袋继续拆！'),
  memeNew('weird_4', 3, '洗衣液补充装', '走错片场', '兄弟你是生活用品区跑过来的吧？……不过还能卖掉。'),
  memeNew('weird_5', 3, '金螺丝钉', '五金潮玩', '纯金大螺丝还长了双大眼睛，五金店看了直呼内行。'),
  memeNew('weird_6', 3, '西瓜皮头盔', '夏日限定', '防御力为 0，回头率 100%，戴上就是整条街最靓的仔。'),
];

export const MEME_MAP: Record<string, MemeDef> = Object.fromEntries(MEME_LIST.map((m) => [m.id, m]));

export function itemName(id: string): string {
  if (TOY_MAP[id]) return TOY_MAP[id].name;
  if (MEME_MAP[id]) return MEME_MAP[id].name;
  return id;
}

export function itemImageUrl(id: string): string {
  if (id.startsWith('boot_')) return bootlegImgUrl(id);
  if (id.startsWith('meme_') || id.startsWith('ugly_') || id.startsWith('weird_')) {
    return `${import.meta.env.BASE_URL}art/memes/${id}.webp`;
  }
  return toyImgUrl(id);
}

export function boxArtUrl(sid: SeriesId): string {
  return boxImgUrl(sid);
}

export function nextStarNeed(id: string, star: number): number {
  if (star >= 5) return 0;
  if (MEME_MAP[id]) return M_SHARD_COSTS[star] ?? 100;
  const r: string = TOY_MAP[id] ? TOY_MAP[id].rarity : 'N';
  return STAR_COSTS[r]?.[star] ?? 20;
}

export function charmOfOne(id: string, star: number, bestQ: number): number {
  const r: string = TOY_MAP[id] ? TOY_MAP[id].rarity : 'M';
  const base = BASE_CHARM[r] ?? 10;
  const starMult = [1, 1.22, 1.5, 1.85, 2.3][Math.max(0, Math.min(4, star - 1))];
  const qMult = r === 'M' ? 1 : [0.6, 0.85, 1, 1.2, 1.4][Math.max(0, Math.min(4, bestQ))];
  return base * starMult * qMult;
}

export function totalCharm(s: LiveGameState): number {
  const list = Object.entries(s.toys)
    .filter(([, r]) => r.copies > 0)
    .map(([id, r]) => charmOfOne(id, r.star, r.bestQ))
    .sort((a, b) => b - a)
    .slice(0, 12);
  const decCharm = s.decorOwned.reduce((acc, id) => acc + (DECOR_MAP[id]?.fame ?? 0), 0) * 0.8;
  return Math.round(list.reduce((a, b) => a + b, 0) + decCharm);
}

/** 背景墙自动陈列：展示你手上综合价值最高的 8 只宝贝 */
export function autoShowcaseIds(s: { toys: Record<string, { copies: number; star: number; bestQ: number }> }): { id: string; star: number; q: number }[] {
  return Object.entries(s.toys)
    .filter(([, r]) => r.copies > 0)
    .map(([id, r]) => {
      const rar: string = TOY_MAP[id] ? TOY_MAP[id].rarity : 'M';
      const w = rar === 'SE' ? 100000 : rar === 'SP' ? 30000 : rar === 'SR' ? 4000 : rar === 'R' ? 800 : rar === 'M' ? 500 : 200;
      const score = w * (1 + r.bestQ * 0.5) * (1 + r.star * 0.2);
      return { id, star: r.star, q: r.bestQ, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(({ id, star, q }) => ({ id, star, q }));
}

export function formatGold(n: number): string {
  if (n < 0) return '-' + formatNum(Math.abs(n));
  return formatNum(n);
}

export { formatNum };
