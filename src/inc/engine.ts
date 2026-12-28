import type { SeriesId } from '../game/types';
import { TOY_MAP } from '../game/data';
import {
  INC_SERIES, INC_SERIES_MAP, INC_COLORS, INC_QUALITY, SELL_RARITY_MULT, SHELF_UNIT, Q_SHELF_MULT,
  STAR_CHARM_MULT, DUP_SHARDS, STAR_COSTS, M_SHARD_COSTS, nextIncStarNeed, fmtCN, decorFameSum, MEME_MAP_INC,
} from './data';
import type { IncState, RipOutcome, UpgradeKey } from './types';

export const INC_SAVE_KEY = 'zhubo_incremental_save_v1';

export function createIncState(): IncState {
  return {
    version: 1,
    cash: 60,
    totalEarned: 0,
    lifetimeBags: 0,
    autoLv: 0,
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
    board: [],
    pitySe: 0,
    nextUid: 1,
    lastSavedAt: Date.now(),
    stats: { srCount: 0, seCount: 0, spCount: 0, memeCount: 0, pairCount: 0, star5Count: 0 },
    settings: { soundOn: true, showHiddenModal: false },
  };
}

export function loadIncState(): IncState {
  try {
    const raw = localStorage.getItem(INC_SAVE_KEY);
    if (!raw) return createIncState();
    const p = JSON.parse(raw) as IncState;
    if (!p || p.version !== 1 || typeof p.cash !== 'number' || !p.toys) return createIncState();
    const init = createIncState();
    return {
      ...init, ...p,
      settings: { ...init.settings, ...(p.settings || {}) },
      stats: { ...init.stats, ...(p.stats || {}) },
      board: Array.isArray(p.board) ? p.board : [],
    };
  } catch {
    return createIncState();
  }
}

export function saveIncState(s: IncState): void {
  s.lastSavedAt = Date.now();
  try { localStorage.setItem(INC_SAVE_KEY, JSON.stringify(s)); } catch {}
}

// ================= 核心倍率与速率（单线线性 × 分店独立 ×2，不套娃） =================
export function branchMult(s: IncState): number { return Math.pow(2, s.branches); }
export function autoRate(s: IncState): number { return s.autoLv === 0 ? 0 : 0.4 + (s.autoLv - 1) * 0.18; } // 袋/秒
export function profitMult(s: IncState): number { return (1 + s.profitLv * 0.09 + s.luckLv * 0.02) * branchMult(s); }
export function shelfEffMult(s: IncState): number { return (1 + s.shelfEffLv * 0.1 + decorFameSum(s) * 0.004) * branchMult(s); }
export function slotCount(s: IncState): number { return Math.min(60, 6 + s.slotLv * 3); }

export function bagNetIncome(s: IncState): number {
  return INC_SERIES_MAP[s.seriesId].packPrice * 0.26 * profitMult(s);
}
export function bagIncomePerSec(s: IncState): number {
  return autoRate(s) * bagNetIncome(s);
}

export function itemShelfUnitRate(s: IncState, id: string, star: number, q: number): number {
  let baseP = 120;
  const toy = TOY_MAP[id];
  if (toy) {
    baseP = INC_SERIES_MAP[toy.series].packPrice;
  } else if (MEME_MAP_INC[id]) {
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
  const cap = slotCount(s);
  const top = all.slice(0, cap);
  // 套系羁绊：展柜里同一系列 >=4 只全柜 ×1.25，>=8 只 ×1.5（取最高一档）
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
  return { items: top, count: top.length, cap, synergy, synergyText };
}

export function shelfIncomePerSec(s: IncState): number {
  const g = getShelfSlots(s);
  const sum = g.items.reduce((a, b) => a + b.rate, 0);
  return sum * shelfEffMult(s) * g.synergy;
}

export function totalIncomePerSec(s: IncState): number {
  return bagIncomePerSec(s) + shelfIncomePerSec(s);
}

// ================= 升级商店 =================
export const UPGRADE_DEFS: { key: UpgradeKey; name: string; icon: string; desc: string; maxLv?: number }[] = [
  { key: 'auto', name: '自动拆盒机', icon: '🤖', desc: '自动持续帮你拆袋出货' },
  { key: 'profit', name: '回收议价', icon: '💰', desc: '每袋出货净利 +9%/级' },
  { key: 'shelfEff', name: '展厅装修', icon: '✨', desc: '展柜每秒租金 +10%/级' },
  { key: 'slot', name: '展柜扩建', icon: '🗄️', desc: '展柜容量 +3 格', maxLv: 18 },
  { key: 'luck', name: '欧气品控', icon: '🍀', desc: '提升稀有爆率与极品品相' },
];

export function levelOf(s: IncState, key: UpgradeKey): number {
  if (key === 'auto') return s.autoLv;
  if (key === 'profit') return s.profitLv;
  if (key === 'shelfEff') return s.shelfEffLv;
  if (key === 'slot') return s.slotLv;
  return s.luckLv;
}

function singleCost(s: IncState, key: UpgradeKey, lv: number): number {
  if (key === 'auto') return lv === 0 ? 150 : Math.round(150 * Math.pow(1.21, lv));
  if (key === 'profit') return Math.round(120 * Math.pow(1.19, lv));
  if (key === 'shelfEff') return Math.round(200 * Math.pow(1.2, lv));
  if (key === 'slot') return Math.round(260 * Math.pow(1.65, lv));
  return Math.round(300 * Math.pow(1.23, lv));
}

export function upgradeQuote(s: IncState, key: UpgradeKey, mode: 1 | 10 | 'max'): { count: number; cost: number; nextCost: number } {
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
    cost += c;
    count++;
  }
  if (count === 0) {
    // 一级也买不起时，把目标级的价格返回供按钮展示
    const shownCost = mode === 1 || mode === 'max' ? nextOne : (maxLv !== undefined ? sumCosts(s, key, lv, Math.min(desired, maxLv - lv)) : sumCosts(s, key, lv, 10));
    return { count: 0, cost: shownCost, nextCost: nextOne };
  }
  return { count, cost, nextCost: nextOne };
}
function sumCosts(s: IncState, key: UpgradeKey, lv: number, n: number): number {
  let sum = 0;
  for (let i = 0; i < n; i++) sum += singleCost(s, key, lv + i);
  return sum;
}

export function buyUpgrade(s: IncState, key: UpgradeKey, mode: 1 | 10 | 'max'): boolean {
  const q = upgradeQuote(s, key, mode);
  if (q.count <= 0 || s.cash < q.cost) return false;
  s.cash -= q.cost;
  for (let i = 0; i < q.count; i++) {
    if (key === 'auto') s.autoLv++;
    else if (key === 'profit') s.profitLv++;
    else if (key === 'shelfEff') s.shelfEffLv++;
    else if (key === 'slot') s.slotLv = Math.min(18, s.slotLv + 1);
    else s.luckLv++;
  }
  return true;
}

// ================= 解锁货盘 & 分店 =================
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

export function branchCost(branches: number): number {
  return Math.round(200000 * Math.pow(4.5, branches));
}
export function buyBranch(s: IncState): boolean {
  const c = branchCost(s.branches);
  if (s.cash < c) return false;
  s.cash -= c;
  s.branches++;
  return true;
}

// ================= 拆袋核心 =================
function pickIdx(ws: number[]): number {
  const tot = ws.reduce((a, b) => a + b, 0);
  let r = Math.random() * tot;
  for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0) return i; }
  return ws.length - 1;
}

export function ripBag(s: IncState): RipOutcome {
  const sid = s.seriesId;
  const P = INC_SERIES_MAP[sid].packPrice;
  const color = Math.floor(Math.random() * INC_COLORS.length);

  // 1. 决定出货内容
  let id = '', name = '', isMeme = false, memeGroup: number | undefined, rarity: RipOutcome['rarity'] = 'N', qIdx = 2, shardBase = 2;

  const isM = Math.random() < 0.05;
  if (isM) {
    const memes = Object.values(MEME_MAP_INC);
    const m = memes[Math.floor(Math.random() * memes.length)];
    id = m.id; name = m.name; isMeme = true; memeGroup = m.group; rarity = 'M'; qIdx = 2;
    shardBase = 8;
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
      const w = SERIES_RARITY_WEIGHTS_SAFE(sid, s.luckLv);
      rarity = (['N', 'R', 'SR'] as const)[pickIdx(w)];
    }
    const pool = (Object.values(TOY_MAP) as { id: string; name: string; series: SeriesId; rarity: string }[]).filter((t) => t.series === sid && t.rarity === rarity);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    id = chosen.id; name = chosen.name;
    let qw = [12, 34, 30, 18, 6];
    // 欧气品控让高品相权重增加
    const ls = s.luckLv * 0.5;
    qw = [Math.max(1, 12 - ls * 0.6), Math.max(8, 34 - ls * 0.5), 30 + ls * 0.3, 18 + ls * 0.5, 6 + ls * 0.35];
    if (rarity === 'SP') qw = [0, 8, 32, 42, 18];
    if (rarity === 'SE') qw = [0, 0, 15, 45, 40];
    qIdx = pickIdx(qw);
    shardBase = DUP_SHARDS[rarity] ?? 2;
    if (rarity === 'SR') s.stats.srCount++;
    if (rarity === 'SP') s.stats.spCount++;
    if (rarity === 'SE') s.stats.seCount++;
  }

  // 2. 九宮格展示盘面与对碰（碰掉只给额外彩金，不再加新袋！）
  let pairBonus = 0;
  const pairWith: { uid: number; cellIndex: number; id: string }[] = [];
  const same = s.board.filter((b) => b.color === color);
  if (same.length >= 1) {
    // 和盘上第一只同色碰！
    const partner = same[0];
    const idxOnBoard = s.board.findIndex((b) => b.uid === partner.uid);
    if (idxOnBoard !== -1) {
      pairWith.push({ uid: partner.uid, cellIndex: idxOnBoard, id: partner.id });
      s.board.splice(idxOnBoard, 1);
    }
    pairBonus = P * 0.14 * profitMult(s);
    s.stats.pairCount++;
  }
  s.board.push({ uid: s.nextUid++, id, name, color, isMeme, rarity, qIdx });
  if (s.board.length > 9) s.board.shift(); // 盘满收走最旧的一只展示，收益早已结算不丢失

  // 3. 基础净利结算
  const baseIncome = bagNetIncome(s);
  const totalGain = baseIncome + pairBonus;
  s.cash += totalGain;
  s.totalEarned += totalGain;
  s.lifetimeBags++;

  // 4. 图鉴、碎片、升星
  const rec = s.toys[id] || (s.toys[id] = { copies: 0, star: 1, shards: 0, bestQ: qIdx });
  rec.copies++;
  if (!isMeme && qIdx > rec.bestQ) rec.bestQ = qIdx;
  const isNew = rec.copies === 1;
  let shardGain = 0, starUp = false;
  if (rec.star < 5) {
    shardGain = shardBase;
    rec.shards += shardGain;
    while (rec.star < 5) {
      const need = nextIncStarNeed(id, rec.star);
      if (rec.shards >= need) {
        rec.shards -= need; rec.star++; starUp = true;
        if (rec.star === 5) s.stats.star5Count++;
      } else break;
    }
  }

  return {
    id, name, color, isMeme, memeGroup, rarity, qIdx,
    pairWith, pairBonus, baseIncome, totalGain, shardGain, starUp, isNew,
  };
}

function SERIES_RARITY_WEIGHTS_SAFE(sid: SeriesId, luckLv: number): number[] {
  const base = SERIES_WEIGHTS[sid] || [68, 24, 8];
  const boost = 1 + luckLv * 0.025; // 欧气品控提升 SR 相对权重
  return [base[0], base[1], base[2] * boost];
}
const SERIES_WEIGHTS: Record<string, number[]> = {
  forest: [68, 24, 8], ocean: [60, 28, 12], sweet: [62, 27, 11], magma: [55, 30, 15], astral: [50, 31, 19], cyber: [46, 32, 22],
};

// ================= 经营里程碑（柔性小目标，自动发奖不卡人） =================
export interface MilestoneDef { id: string; title: string; reward: number; check: (s: IncState) => boolean; progress?: (s: IncState) => string }
export const INC_MILESTONES: MilestoneDef[] = [
  { id: 'm_auto', title: '购入第 1 台自动拆盒机', reward: 100, check: (s) => s.autoLv >= 1, progress: (s) => (s.autoLv >= 1 ? '1/1' : '0/1') },
  { id: 'm_ps50', title: '每秒进账达到 ¥50', reward: 250, check: (s) => totalIncomePerSec(s) >= 50, progress: (s) => `${fmtCN(totalIncomePerSec(s))}/50` },
  { id: 'm_ocean', title: '解锁「深海果冻」货盘', reward: 400, check: (s) => s.unlocked.includes('ocean'), progress: (s) => (s.cash >= 500 ? '授权金已够！点左下角解锁' : `授权金 ¥${fmtCN(s.cash)} / ¥500`) },
  { id: 'm_shelf80', title: '展柜每秒租金达到 ¥80', reward: 800, check: (s) => shelfIncomePerSec(s) >= 80, progress: (s) => `${fmtCN(shelfIncomePerSec(s))}/80` },
  { id: 'm_branch1', title: '开出第 1 家连锁分店（全场×2）', reward: 15000, check: (s) => s.branches >= 1, progress: (s) => `${s.branches}/1` },
  { id: 'm_sweet', title: '解锁「甜心烘焙坊」货盘', reward: 6000, check: (s) => s.unlocked.includes('sweet'), progress: (s) => (s.cash >= 5000 ? '授权金已够！点左下角解锁' : `授权金 ¥${fmtCN(s.cash)} / ¥5千`) },
  { id: 'm_ps1w', title: '每秒进账突破 ¥1万', reward: 40000, check: (s) => totalIncomePerSec(s) >= 10000, progress: (s) => `${fmtCN(totalIncomePerSec(s))}/1万` },
  { id: 'm_branch3', title: '连锁扩张：开到第 3 家分店', reward: 500000, check: (s) => s.branches >= 3, progress: (s) => `${s.branches}/3` },
  { id: 'm_all6', title: '解锁全部 6 盘盲袋货盘', reward: 50000000, check: (s) => s.unlocked.length >= 6, progress: (s) => `${s.unlocked.length}/6` },
  { id: 'm_branch6', title: '商业帝国：开出第 6 家分店', reward: 200000000, check: (s) => s.branches >= 6, progress: (s) => `${s.branches}/6` },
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
  s.cash += gain;
  s.totalEarned += gain;
  s.lastSavedAt = now;
  return { seconds: capped, gain };
}
