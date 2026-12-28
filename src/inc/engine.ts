import type { SeriesId } from '../game/types';
import { TOY_MAP } from '../game/data';
import {
  INC_SERIES, INC_SERIES_MAP, INC_COLORS, SHELF_UNIT, Q_SHELF_MULT, STAR_CHARM_MULT,
  DUP_SHARDS, MEME_MAP_INC, nextIncStarNeed, fmtCN, decorFameSum,
} from './data';
import type { IncState, UpgradeKey, BoardToy, SpawnResult, PairResult } from './types';

export const INC_SAVE_KEY = 'zhubo_incremental_save_v1';
export const BOARD_SLOTS = 12; // 桌面 12 个大木格（4列×3行）

export function createIncState(): IncState {
  const s: IncState = {
    version: 1,
    cash: 80,
    totalEarned: 0,
    lifetimeBags: 0,
    pairCount: 0,
    autoLv: 0,
    pairerLv: 0,
    profitLv: 0,
    shelfEffLv: 0,
    slotLv: 0,
    luckLv: 0,
    branches: 0,
    seriesId: 'forest',
    unlocked: ['forest'],
    toys: {},
    decorOwned: [],
    milestonesClaimed: [],
    board: Array(BOARD_SLOTS).fill(null),
    pitySe: 0,
    nextUid: 1,
    lastSavedAt: Date.now(),
    stats: { seCount: 0, spCount: 0, memeCount: 0, star5Count: 0 },
    settings: { soundOn: true, showHiddenModal: false },
  };
  // 开局桌上预置两对同色公仔（2 红、2 蓝），玩家一眼就能拖配对上手！
  const demo = [
    { slot: 0, color: 3, id: 'ft_01', name: '四叶草小龙', rarity: 'N' },
    { slot: 2, color: 7, id: 'ft_02', name: '草莓团兔', rarity: 'N' },
    { slot: 5, color: 3, id: 'ft_09', name: '抹茶团子企鹅', rarity: 'R' },
    { slot: 7, color: 7, id: 'ft_08', name: '马卡龙猫', rarity: 'R' },
  ];
  demo.forEach((d) => {
    s.board[d.slot] = { uid: s.nextUid++, slot: d.slot, id: d.id, name: d.name, color: d.color, isMeme: false, rarity: d.rarity, qIdx: 2, star: 1 };
  });
  return s;
}

export function loadIncState(): IncState {
  try {
    const raw = localStorage.getItem(INC_SAVE_KEY);
    if (!raw) return createIncState();
    const p = JSON.parse(raw) as IncState;
    if (!p || p.version !== 1 || typeof p.cash !== 'number' || !p.toys || !Array.isArray(p.board) || p.board.length !== BOARD_SLOTS) {
      return createIncState();
    }
    const init = createIncState();
    return {
      ...init, ...p,
      settings: { ...init.settings, ...(p.settings || {}) },
      stats: { ...init.stats, ...(p.stats || {}) },
      board: p.board.map((b, i) => (b ? { ...b, slot: i } : null)),
    };
  } catch {
    return createIncState();
  }
}

export function saveIncState(s: IncState): void {
  s.lastSavedAt = Date.now();
  try { localStorage.setItem(INC_SAVE_KEY, JSON.stringify(s)); } catch {}
}

// ================= 速率与倍率 =================
export function branchMult(s: IncState): number { return Math.pow(2, s.branches); }
export function autoRate(s: IncState): number { return s.autoLv === 0 ? 0 : 0.35 + (s.autoLv - 1) * 0.14; } // 每秒往桌上放几个盲袋（台数）
export function pairerInterval(s: IncState): number { return s.pairerLv === 0 ? Infinity : Math.max(0.28, 2.2 * Math.pow(0.93, s.pairerLv - 1)); } // 机械手每多少秒配一对
export function profitMult(s: IncState): number { return (1 + s.profitLv * 0.09 + s.luckLv * 0.02) * branchMult(s); }
export function shelfEffMult(s: IncState): number { return (1 + s.shelfEffLv * 0.1 + decorFameSum(s) * 0.004) * branchMult(s); }
export function slotCount(s: IncState): number { return Math.min(60, 6 + s.slotLv * 3); }

export function spawnBaseIncome(s: IncState): number {
  return INC_SERIES_MAP[s.seriesId].packPrice * 0.12 * profitMult(s);
}
export function pairBaseReward(s: IncState, combo = 0): number {
  const comboMult = 1 + Math.min(0.6, combo * 0.08); // 连配小加成，最高 +60%
  return INC_SERIES_MAP[s.seriesId].packPrice * 1.35 * profitMult(s) * comboMult;
}
export function overflowSellIncome(s: IncState): number {
  return INC_SERIES_MAP[s.seriesId].packPrice * 0.25 * profitMult(s);
}

// 每秒理论平均收益（用于离线收益与「每秒进账」估算）：拆袋基础金 + 预计配对奖金 + 展柜租金
export function estimatePairPerSec(s: IncState): number {
  // 拆袋产出速率受机械手配对速率与拆袋速率中较慢者约束（桌面有 12 格缓冲，满载溢出按甩卖）
  const spawnR = autoRate(s);
  const pairR = pairerInterval(s) < Infinity ? 1 / pairerInterval(s) : 0; // 每秒可配对数
  // 每对消耗 2 只，配对消耗速率 = 2*pairR；与 spawnR 一起构成桌面进出平衡
  const pairsPerSec = Math.min(pairR, spawnR / 2);
  return pairsPerSec * pairBaseReward(s, 2) + spawnR * spawnBaseIncome(s);
}
export function bagIncomePerSec(s: IncState): number { return estimatePairPerSec(s); }

export function itemShelfUnitRate(s: IncState, id: string, star: number, q: number): number {
  let baseP = 120;
  const toy = TOY_MAP[id];
  if (toy) baseP = INC_SERIES_MAP[toy.series].packPrice;
  else if (MEME_MAP_INC[id]) {
    const m = MEME_MAP_INC[id];
    baseP = m.group === 0 ? 160 : m.group === 1 ? 130 : m.group === 2 ? 80 : id === 'weird_1' ? 9000 : 300;
  }
  const r = toy ? toy.rarity : 'M';
  return baseP * (SHELF_UNIT[r] ?? 0.02) * (STAR_CHARM_MULT[Math.max(0, Math.min(4, star - 1))] || 1) * (Q_SHELF_MULT[Math.max(0, Math.min(4, q))] || 1);
}

export interface ShelfSlotInfo { id: string; rate: number; star: number; q: number }
export function getShelfSlots(s: IncState): { items: ShelfSlotInfo[]; count: number; cap: number; synergy: number; synergyText: string } {
  const all: ShelfSlotInfo[] = [];
  for (const [id, r] of Object.entries(s.toys)) {
    if (r.copies <= 0) continue;
    all.push({ id, rate: itemShelfUnitRate(s, id, r.star, r.bestQ), star: r.star, q: r.bestQ });
  }
  all.sort((a, b) => b.rate - a.rate);
  const top = all.slice(0, slotCount(s));
  const bySeries: Record<string, number> = {};
  for (const it of top) {
    const ser = TOY_MAP[it.id]?.series;
    if (ser) bySeries[ser] = (bySeries[ser] || 0) + 1;
  }
  let synergy = 1, synergyText = '';
  for (const [ser, n] of Object.entries(bySeries)) {
    if (n >= 8 && synergy < 1.5) { synergy = 1.5; synergyText = `${INC_SERIES_MAP[ser as SeriesId].short}羁绊 ×1.5`; }
    else if (n >= 4 && synergy < 1.25) { synergy = 1.25; synergyText = `${INC_SERIES_MAP[ser as SeriesId].short}羁绊 ×1.25`; }
  }
  return { items: top, count: top.length, cap: slotCount(s), synergy, synergyText };
}

export function shelfIncomePerSec(s: IncState): number {
  const g = getShelfSlots(s);
  return g.items.reduce((a, b) => a + b.rate, 0) * shelfEffMult(s) * g.synergy;
}
export function totalIncomePerSec(s: IncState): number {
  return estimatePairPerSec(s) + shelfIncomePerSec(s);
}

// ================= 升级商店 =================
export const UPGRADE_DEFS: { key: UpgradeKey; name: string; icon: string; badge?: string }[] = [
  { key: 'pairer', name: '自动配对机械手', icon: '🦾', badge: '核心技能' },
  { key: 'auto', name: '自动拆盒机', icon: '🤖' },
  { key: 'profit', name: '回收议价', icon: '💰' },
  { key: 'shelfEff', name: '展厅装修', icon: '✨' },
  { key: 'slot', name: '展柜扩建', icon: '🗄️' },
  { key: 'luck', name: '欧气品控', icon: '🍀' },
];

export function levelOf(s: IncState, key: UpgradeKey): number {
  if (key === 'auto') return s.autoLv;
  if (key === 'pairer') return s.pairerLv;
  if (key === 'profit') return s.profitLv;
  if (key === 'shelfEff') return s.shelfEffLv;
  if (key === 'slot') return s.slotLv;
  return s.luckLv;
}
function singleCost(s: IncState, key: UpgradeKey, lv: number): number {
  if (key === 'auto') return lv === 0 ? 120 : Math.round(120 * Math.pow(1.2, lv));
  if (key === 'pairer') return lv === 0 ? 100 : Math.round(100 * Math.pow(1.26, lv));
  if (key === 'profit') return Math.round(120 * Math.pow(1.19, lv));
  if (key === 'shelfEff') return Math.round(200 * Math.pow(1.2, lv));
  if (key === 'slot') return Math.round(260 * Math.pow(1.65, lv));
  return Math.round(300 * Math.pow(1.23, lv));
}

export function upgradeQuote(s: IncState, key: UpgradeKey, mode: 1 | 10 | 'max'): { count: number; cost: number } {
  const lv = levelOf(s, key);
  const maxLv = key === 'slot' ? 18 : undefined;
  const desired = mode === 1 ? 1 : mode === 10 ? 10 : 99999;
  let cost = 0, count = 0, nextOne = singleCost(s, key, lv);
  for (let i = 0; i < desired; i++) {
    const curLv = lv + i;
    if (maxLv !== undefined && curLv >= maxLv) break;
    const c = singleCost(s, key, curLv);
    if (i === 0) nextOne = c;
    if (cost + c > s.cash) break;
    cost += c; count++;
  }
  if (count === 0) {
    let shown = nextOne;
    if (mode === 10) { shown = 0; for (let i = 0; i < 10 && (maxLv === undefined || lv + i < maxLv); i++) shown += singleCost(s, key, lv + i); }
    return { count: 0, cost: shown };
  }
  return { count, cost };
}

export function buyUpgrade(s: IncState, key: UpgradeKey, mode: 1 | 10 | 'max'): boolean {
  const q = upgradeQuote(s, key, mode);
  if (q.count <= 0 || s.cash < q.cost) return false;
  s.cash -= q.cost;
  for (let i = 0; i < q.count; i++) {
    if (key === 'auto') s.autoLv++;
    else if (key === 'pairer') s.pairerLv++;
    else if (key === 'profit') s.profitLv++;
    else if (key === 'shelfEff') s.shelfEffLv++;
    else if (key === 'slot') s.slotLv = Math.min(18, s.slotLv + 1);
    else s.luckLv++;
  }
  return true;
}

export function canUnlockSeries(s: IncState, sid: SeriesId): boolean {
  return !s.unlocked.includes(sid) && s.cash >= INC_SERIES_MAP[sid].unlockCost;
}
export function unlockSeries(s: IncState, sid: SeriesId): boolean {
  if (!canUnlockSeries(s, sid)) return false;
  s.cash -= INC_SERIES_MAP[sid].unlockCost;
  s.unlocked.push(sid);
  s.seriesId = sid;
  return true;
}
export function branchCost(branches: number): number { return Math.round(200000 * Math.pow(4.5, branches)); }
export function buyBranch(s: IncState): boolean {
  const c = branchCost(s.branches);
  if (s.cash < c) return false;
  s.cash -= c; s.branches++;
  return true;
}

// ================= 出货上桌 & 配对 =================
function pickIdx(ws: number[]): number {
  const tot = ws.reduce((a, b) => a + b, 0);
  let r = Math.random() * tot;
  for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0) return i; }
  return ws.length - 1;
}
const SERIES_WEIGHTS: Record<string, number[]> = {
  forest: [68, 24, 8], ocean: [60, 28, 12], sweet: [62, 27, 11], magma: [55, 30, 15], astral: [50, 31, 19], cyber: [46, 32, 22],
};

export function spawnBag(s: IncState, forceColor?: number): SpawnResult {
  const sid = s.seriesId;
  const P = INC_SERIES_MAP[sid].packPrice;
  const color = typeof forceColor === 'number' ? forceColor : Math.floor(Math.random() * INC_COLORS.length);

  let id = '', name = '', isMeme = false, rarity = 'N', qIdx = 2, shardBase = 2;
  if (Math.random() < 0.05) {
    const memes = Object.values(MEME_MAP_INC);
    const m = memes[Math.floor(Math.random() * memes.length)];
    id = m.id; name = m.name; isMeme = true; rarity = 'M'; qIdx = 2; shardBase = 8;
    s.stats.memeCount++;
  } else {
    s.pitySe++;
    const seR = 0.004 + s.luckLv * 0.0001;
    let isSE = Math.random() < seR;
    if (s.pitySe >= 140) isSE = true;
    else if (s.pitySe >= 90) isSE = Math.random() < 0.025 * (s.pitySe - 89);
    if (isSE) { rarity = 'SE'; s.pitySe = 0; }
    else if (Math.random() < 0.014 + s.luckLv * 0.0003) rarity = 'SP';
    else {
      const base = SERIES_WEIGHTS[sid] || [68, 24, 8];
      rarity = (['N', 'R', 'SR'] as const)[pickIdx([base[0], base[1], base[2] * (1 + s.luckLv * 0.025)])];
    }
    const pool = (Object.values(TOY_MAP) as { id: string; name: string; series: SeriesId; rarity: string }[]).filter((t) => t.series === sid && t.rarity === rarity);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    id = chosen.id; name = chosen.name;
    let qw = [12, 34, 30, 18, 6];
    const ls = s.luckLv * 0.5;
    qw = [Math.max(1, 12 - ls * 0.6), Math.max(8, 34 - ls * 0.5), 30 + ls * 0.3, 18 + ls * 0.5, 6 + ls * 0.35];
    if (rarity === 'SP') qw = [0, 8, 32, 42, 18];
    if (rarity === 'SE') qw = [0, 0, 15, 45, 40];
    qIdx = pickIdx(qw);
    shardBase = DUP_SHARDS[rarity] ?? 2;
    if (rarity === 'SR') s.stats.seCount += 0;
    if (rarity === 'SP') s.stats.spCount++;
    if (rarity === 'SE') s.stats.seCount++;
  }

  // 图鉴与碎片升星
  const rec = s.toys[id] || (s.toys[id] = { copies: 0, star: 1, shards: 0, bestQ: qIdx });
  rec.copies++;
  if (!isMeme && qIdx > rec.bestQ) rec.bestQ = qIdx;
  const isNew = rec.copies === 1;
  if (rec.star < 5) {
    rec.shards += shardBase;
    while (rec.star < 5) {
      const need = nextIncStarNeed(id, rec.star);
      if (rec.shards >= need) { rec.shards -= need; rec.star++; if (rec.star === 5) s.stats.star5Count++; } else break;
    }
  }

  s.lifetimeBags++;
  // 找空木格（随机空位，摊开更自然）
  const emptySlots: number[] = [];
  for (let i = 0; i < BOARD_SLOTS; i++) if (!s.board[i]) emptySlots.push(i);

  let cashGain = 0, placed = false, slotIndex = -1, item: BoardToy | undefined;
  if (emptySlots.length > 0) {
    slotIndex = emptySlots[Math.floor(Math.random() * emptySlots.length)];
    item = { uid: s.nextUid++, slot: slotIndex, id, name, color, isMeme, rarity, qIdx, star: rec.star };
    s.board[slotIndex] = item;
    cashGain = spawnBaseIncome(s);
    placed = true;
  } else {
    // 桌面满：溢出自动甩卖腾地方，保证挂机不卡死！
    cashGain = overflowSellIncome(s);
  }
  s.cash += cashGain;
  s.totalEarned += cashGain;

  // 找桌面上一只同色伙伴（给玩家提示「有可配对」）
  let pairableSlot: number | undefined;
  for (let i = 0; i < BOARD_SLOTS; i++) {
    const b = s.board[i];
    if (b && b.color === color && b.slot !== slotIndex) { pairableSlot = i; break; }
  }

  return { placed, slotIndex, item, cashGain, pairableSlot, rarity, isNew, isMeme, id, name, color, qIdx };
}

/** 桌面当前有多少对可配对（用于自动配对提示/AI） */
export function findPairOnBoard(s: IncState): [number, number] | null {
  const firstByColor: Record<number, number> = {};
  for (let i = 0; i < BOARD_SLOTS; i++) {
    const b = s.board[i];
    if (!b) continue;
    if (firstByColor[b.color] !== undefined) return [firstByColor[b.color], i];
    firstByColor[b.color] = i;
  }
  return null;
}

export function pairSlots(s: IncState, slotA: number, slotB: number, combo = 0): PairResult {
  const a = s.board[slotA], b = s.board[slotB];
  if (!a || !b || slotA === slotB) return { ok: false, reason: '这两格不能配对', slotA, slotB, idA: '', idB: '', name: '', color: 0, reward: 0, combo };
  if (a.color !== b.color) return { ok: false, reason: '颜色不一样，拖给同色伙伴吧！', slotA, slotB, idA: a.id, idB: b.id, name: '', color: a.color, reward: 0, combo };
  const reward = pairBaseReward(s, combo);
  s.board[slotA] = null;
  s.board[slotB] = null;
  s.cash += reward;
  s.totalEarned += reward;
  s.pairCount++;
  return { ok: true, slotA, slotB, idA: a.id, idB: b.id, name: a.name, color: a.color, reward, combo: combo + 1 };
}

/** 自动机械手找一个对子并配对（返回配对结果供 UI 播放机械手抓取移动动画） */
export function autoPairOnce(s: IncState, combo = 0): PairResult | null {
  const found = findPairOnBoard(s);
  if (!found) return null;
  return pairSlots(s, found[0], found[1], combo);
}

export function sellBoardSingles(s: IncState): { count: number; cash: number } {
  let count = 0;
  for (let i = 0; i < BOARD_SLOTS; i++) if (s.board[i]) { count++; s.board[i] = null; }
  const cash = count * INC_SERIES_MAP[s.seriesId].packPrice * 0.22 * profitMult(s);
  s.cash += cash; s.totalEarned += cash;
  return { count, cash };
}

// ================= 经营里程碑 =================
export interface MilestoneDef { id: string; title: string; reward: number; check: (s: IncState) => boolean; progress?: (s: IncState) => string }
export const INC_MILESTONES: MilestoneDef[] = [
  { id: 'm_pair1', title: '亲手完成第 1 次配对发货', reward: 60, check: (s) => s.pairCount >= 1, progress: (s) => `${Math.min(1, s.pairCount)}/1` },
  { id: 'm_auto', title: '购入第 1 台自动拆盒机', reward: 120, check: (s) => s.autoLv >= 1, progress: (s) => (s.autoLv >= 1 ? '已购置' : '点左栏购置 ¥120') },
  { id: 'm_pairer', title: '解锁技能「自动配对机械手」', reward: 150, check: (s) => s.pairerLv >= 1, progress: (s) => (s.pairerLv >= 1 ? '已解锁' : '点左栏解锁 ¥100') },
  { id: 'm_pair50', title: '累计配对发货 50 对', reward: 800, check: (s) => s.pairCount >= 50, progress: (s) => `${s.pairCount}/50` },
  { id: 'm_ocean', title: '解锁「深海果冻」货盘', reward: 500, check: (s) => s.unlocked.includes('ocean'), progress: (s) => (s.cash >= 500 ? '点左下角授权解锁！' : `授权金 ¥${fmtCN(s.cash)}/¥500`) },
  { id: 'm_branch1', title: '开出第 1 家连锁分店（全场×2）', reward: 15000, check: (s) => s.branches >= 1, progress: (s) => `${s.branches}/1` },
  { id: 'm_sweet', title: '解锁「甜心烘焙坊」货盘', reward: 8000, check: (s) => s.unlocked.includes('sweet'), progress: (s) => (s.cash >= 5000 ? '点左下角授权解锁！' : `授权金 ¥${fmtCN(s.cash)}/¥5千`) },
  { id: 'm_ps1w', title: '每秒进账突破 ¥1万', reward: 50000, check: (s) => totalIncomePerSec(s) >= 10000, progress: (s) => `${fmtCN(totalIncomePerSec(s))}/1万` },
  { id: 'm_branch3', title: '连锁扩张：开到第 3 家分店', reward: 500000, check: (s) => s.branches >= 3, progress: (s) => `${s.branches}/3` },
  { id: 'm_all6', title: '解锁全部 6 盘盲袋货盘', reward: 60000000, check: (s) => s.unlocked.length >= 6, progress: (s) => `${s.unlocked.length}/6` },
];

export function checkMilestones(s: IncState): MilestoneDef[] {
  const newly: MilestoneDef[] = [];
  for (const m of INC_MILESTONES) {
    if (!s.milestonesClaimed.includes(m.id) && m.check(s)) {
      s.milestonesClaimed.push(m.id);
      s.cash += m.reward;
      s.totalEarned += m.reward;
      newly.push(m);
    }
  }
  return newly;
}

export function applyOffline(s: IncState): { seconds: number; gain: number } | null {
  const now = Date.now();
  const sec = Math.max(0, (now - (s.lastSavedAt || now)) / 1000);
  if (sec < 30) return null;
  const capped = Math.min(sec, 8 * 3600);
  const ps = totalIncomePerSec(s);
  if (ps <= 0) return null;
  const gain = Math.floor(ps * capped * 0.6);
  s.cash += gain; s.totalEarned += gain;
  s.lastSavedAt = now;
  return { seconds: capped, gain };
}
