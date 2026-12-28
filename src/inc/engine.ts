import type { SeriesId } from '../game/types';
import { TOY_MAP } from '../game/data';
import {
  INC_SERIES, INC_SERIES_MAP, INC_COLORS, SHELF_UNIT, Q_SHELF_MULT,
  MEME_MAP_INC, ORDER_TIERS, CUSTOMER_POOL, fmtCN, decorFameSum,
} from './data';
import type { IncState, UpgradeKey, BoardToy, SpawnResult, PairResult, CustomerOrder, CustomerPreview, OrderSummary } from './types';

export const INC_SAVE_KEY = 'zhubo_incremental_save_v2';
const LEGACY_SAVE_KEY = 'zhubo_incremental_save_v1';
export const BOARD_SLOTS = 12;
export const ORDER_REST_MS = 4200; // 结单小票稳稳展示 4.2 秒供玩家欣赏核对（也可手动点立即下一单）
export const SETTLE_BUFFER_MS = 1800; // 最后一袋/最后一对落桌后留 1.8 秒缓冲再结单，看清公仔

export function createIncState(): IncState {
  const s: IncState = {
    version: 1,
    cash: 30,
    totalEarned: 0,
    lifetimeBags: 0,
    pairCount: 0,
    autoLv: 0,
    pairerLv: 0,
    profitLv: 0,
    shelfEffLv: 0,
    slotLv: 0,
    orderLv: 0,
    luckLv: 0,
    branches: 0,
    seriesId: 'forest',
    preferSeriesId: 'all',
    unlocked: ['forest'],
    toys: {},
    decorOwned: [],
    milestonesClaimed: [],
    board: Array(BOARD_SLOTS).fill(null),
    showcase: [],
    ordersDone: 0,
    currentOrder: null,
    nextQueue: [],
    lastOrderSummary: null,
    orderCooldownUntil: 0,
    pitySe: 0,
    nextUid: 1,
    lastSavedAt: Date.now(),
    stats: { seCount: 0, spCount: 0, memeCount: 0, star5Count: 0 },
    settings: { soundOn: true, showHiddenModal: false },
  };
  // 第 1 位顾客固定为标准套餐「拍 1 拆 8」并许愿一个直观的颜色，方便开局秒懂
  ensureQueueFilled(s);
  const first = s.nextQueue.shift()!;
  first.tierIdx = 1; // 8袋标准单
  s.nextQueue.unshift(first);
  ensureCurrentOrder(s, Date.now(), 1);
  return s;
}

export function loadIncState(): IncState {
  try {
    let raw = localStorage.getItem(INC_SAVE_KEY);
    if (!raw) {
      const legacyRaw = localStorage.getItem(LEGACY_SAVE_KEY);
      if (legacyRaw) {
        try {
          const lp = JSON.parse(legacyRaw);
          const fresh = createIncState();
          if (lp && lp.toys && typeof lp.toys === 'object') fresh.toys = lp.toys;
          if (lp && Array.isArray(lp.decorOwned)) fresh.decorOwned = lp.decorOwned;
          return fresh;
        } catch {}
      }
    }
    if (!raw) return createIncState();
    const p = JSON.parse(raw) as IncState;
    if (!p || p.version !== 1 || typeof p.cash !== 'number' || !p.toys) return createIncState();
    const init = createIncState();
    const isLegacy = !('currentOrder' in p) || typeof p.ordersDone !== 'number';
    const s: IncState = {
      ...init, ...p,
      settings: { ...init.settings, ...(p.settings || {}) },
      stats: { ...init.stats, ...(p.stats || {}) },
      orderLv: typeof p.orderLv === 'number' ? p.orderLv : 0,
      preferSeriesId: (p.preferSeriesId && (p.preferSeriesId === 'all' || (Array.isArray(p.unlocked) && p.unlocked.includes(p.preferSeriesId)))) ? p.preferSeriesId : 'all',
      ordersDone: typeof p.ordersDone === 'number' ? p.ordersDone : 0,
      nextQueue: Array.isArray(p.nextQueue) ? p.nextQueue.map((q) => ({ ...q, seriesId: q.seriesId || p.seriesId || 'forest' })) : [],
      currentOrder: !isLegacy && p.currentOrder ? p.currentOrder : null,
      board: Array.isArray(p.board) && p.board.length === BOARD_SLOTS ? p.board.map((b, i) => (b ? { ...b, slot: i } : null)) : Array(BOARD_SLOTS).fill(null),
      showcase: Array.isArray(p.showcase) ? p.showcase : [],
      lastOrderSummary: null,
      orderCooldownUntil: 0,
    };
    if (isLegacy) s.milestonesClaimed = [];
    ensureCurrentOrder(s, Date.now());
    return s;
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
// 自动拆袋速度：Lv1 0.6袋/秒，每级 +0.055，上限 1.6袋/秒（最快 0.625s 一袋，看清每只公仔）
// 自动拆袋速度：Lv1 0.5袋/秒（2.0秒一袋，配合碰对加拆节奏看得清），每级 +0.022，硬上限 0.9袋/秒
export function autoRate(s: IncState): number { return s.autoLv === 0 ? 0 : Math.min(0.9, 0.5 + (s.autoLv - 1) * 0.022); }
// 机械手碰对间隔：Lv1 2.0s/对，每级 x0.95，下限 0.4s
// 机械手碰对间隔：Lv1 2.6s/对（悠闲有节奏），每级 x0.95，下限 0.85s（最快也不到 1 秒一对）
export function pairerInterval(s: IncState): number { return s.pairerLv === 0 ? Infinity : Math.max(0.85, 2.6 * Math.pow(0.95, s.pairerLv - 1)); }
// 订单收入倍率（底金、配对提成、小费、散件折算共享）
export function profitMult(s: IncState): number { return (1 + s.profitLv * 0.08) * branchMult(s); }
export function shelfEffMult(s: IncState): number { return (1 + s.shelfEffLv * 0.1 + decorFameSum(s) * 0.002) * branchMult(s); }
export function slotCount(_s: IncState): number { return 12; } // 展柜展示位固定 12 格

// ================= 展柜收租 =================
export function itemShelfUnitRate(s: IncState, id: string, q: number): number {
  // 租金基数统一跟货盘袋价走：常规款用所属系列袋价，名场面/怪款用当前货盘袋价（杜绝 weird_1 豪车等旧基数导致的租金爆炸）
  const toy = TOY_MAP[id];
  const baseP = toy ? INC_SERIES_MAP[toy.series].packPrice : INC_SERIES_MAP[s.seriesId].packPrice;
  const r = toy ? toy.rarity : 'M';
  return baseP * (SHELF_UNIT[r] ?? 0.03) * (Q_SHELF_MULT[Math.max(0, Math.min(4, q))] || 1);
}

export interface ShelfSlotInfo { id: string; rate: number; q: number }
export function getShelfSlots(s: IncState): { items: ShelfSlotInfo[]; count: number; cap: number; synergy: number; synergyText: string } {
  const all: ShelfSlotInfo[] = [];
  for (const [id, r] of Object.entries(s.toys)) {
    if (r.copies <= 0) continue;
    all.push({ id, rate: itemShelfUnitRate(s, id, r.bestQ), q: r.bestQ });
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

// ================= 顾客排单与订单 =================
function tierWeights(orderLv: number): number[] {
  return [
    Math.max(10, 50 - orderLv * 3.5),
    42,
    8 + orderLv * 2.2,
    orderLv >= 2 ? (orderLv - 1) * 1.4 : 0,
    orderLv >= 5 ? (orderLv - 4) * 0.9 : 0,
  ];
}

export function generatePreview(s: IncState): CustomerPreview {
  // 新手前 3 单固定温柔套餐序列：8袋 -> 8袋 -> 6袋小单，避免第 2 单就撞 17 袋大单卡手
  const seqIdx = s.ordersDone + s.nextQueue.length + (s.currentOrder ? 1 : 0);
  const FIXED_NEWBIE_TIERS = [1, 1, 0]; // 按 seqIdx = 0,1,2 依次对应第 1,2,3 单
  const tierIdx = seqIdx < FIXED_NEWBIE_TIERS.length ? FIXED_NEWBIE_TIERS[seqIdx] : pickIdx(tierWeights(s.orderLv));
  const usedNames = new Set([s.currentOrder?.customerName, ...s.nextQueue.map((p) => p.name)].filter(Boolean));
  const pool = CUSTOMER_POOL.filter((c) => !usedNames.has(c.name));
  const c = (pool.length > 0 ? pool : CUSTOMER_POOL)[Math.floor(Math.random() * (pool.length > 0 ? pool.length : CUSTOMER_POOL.length))];
  const seriesId = pickSeriesForCustomer(s);
  return { name: c.name, avatar: c.avatar, tierIdx, seriesId };
}

/** 顾客点哪个系列：优先玩家手动指定（非'all'时），否则在已解锁系列中随机挑选 */
export function pickSeriesForCustomer(s: IncState): SeriesId {
  if (s.preferSeriesId && s.preferSeriesId !== 'all' && s.unlocked.includes(s.preferSeriesId)) return s.preferSeriesId;
  const pool = s.unlocked.length > 0 ? s.unlocked : ['forest'];
  return pool[Math.floor(Math.random() * pool.length)] as SeriesId;
}

function ensureQueueFilled(s: IncState): void {
  while (s.nextQueue.length < 3) s.nextQueue.push(generatePreview(s));
}

export function makeOrderFromPreview(s: IncState, prev: CustomerPreview, forceWish?: number): CustomerOrder {
  const tier = ORDER_TIERS[prev.tierIdx] || ORDER_TIERS[1];
  let wish = typeof forceWish === 'number' ? forceWish : Math.floor(Math.random() * INC_COLORS.length);
  if (forceWish === undefined && s.currentOrder && s.currentOrder.wishColor === wish && Math.random() < 0.6) {
    wish = (wish + 1 + Math.floor(Math.random() * (INC_COLORS.length - 1))) % INC_COLORS.length;
  }
  // 每单加拆总额度封顶：小单 generous 滚雪球（8袋最多加拆16袋->总24），大单收着点防一单拆5分钟
  const capByTier = [10, 16, 32, 45, 65];
  const bonusCap = capByTier[prev.tierIdx] ?? tier.bags * 2;
  return {
    customerName: prev.name,
    avatar: prev.avatar,
    tierIdx: prev.tierIdx,
    tierName: tier.name,
    packLabel: `拍 1 拆 ${tier.bags}`,
    seriesId: (prev.seriesId && INC_SERIES_MAP[prev.seriesId]) ? prev.seriesId : s.seriesId,
    packPrice: INC_SERIES_MAP[(prev.seriesId && INC_SERIES_MAP[prev.seriesId]) ? prev.seriesId : s.seriesId].packPrice,
    wishColor: wish,
    baseBags: tier.bags,
    queue: tier.bags,
    bonusCap,
    bonusLeft: bonusCap,
    opened: 0,
    lastClearOpened: 0,
    pairs: 0,
    pairCash: 0,
    tipBonus: 0,
    wishHits: 0,
    clearHits: 0,
    spInOrder: 0,
    seInOrder: 0,
    lastActionAt: Date.now(),
    rareRarities: [],
    rareIds: [],
  };
}

export function ensureCurrentOrder(s: IncState, now = Date.now(), forceFirstTier?: number): void {
  if (s.currentOrder) return;
  if (now < s.orderCooldownUntil) return;
  ensureQueueFilled(s);
  const prev = s.nextQueue.shift()!;
  ensureQueueFilled(s);
  if (forceFirstTier !== undefined) prev.tierIdx = forceFirstTier;
  s.currentOrder = makeOrderFromPreview(s, prev, s.ordersDone === 0 && prev.tierIdx === 1 ? 0 : undefined);
}

export function orderBaseFee(s: IncState, o: CustomerOrder): number {
  const tier = ORDER_TIERS[o.tierIdx] || ORDER_TIERS[1];
  return o.packPrice * o.baseBags * tier.feeMult * 0.52 * profitMult(s);
}
export function orderTip(s: IncState, o: CustomerOrder): number {
  const base = orderBaseFee(s, o);
  const rate = 0.25 + 0.025 * o.pairs + 0.012 * (o.bonusCap - o.bonusLeft) + o.tierIdx * 0.12 + o.tipBonus;
  return base * rate;
}
export function isShowcaseRarity(rarity: string): boolean {
  return rarity === 'SR' || rarity === 'SP' || rarity === 'SE' || rarity === 'M';
}
/** 镜头展示架上每件高货给本单带来的「高货展示服务费」（袋价倍数） */
export function showcaseUnitValue(rarity: string, packPrice: number): number {
  if (rarity === 'SE') return packPrice * 25;
  if (rarity === 'SP') return packPrice * 7;
  if (rarity === 'SR') return packPrice * 1.3;
  return packPrice * 1.2; // M 名场面
}
export function orderShowcaseBonus(s: IncState, o: CustomerOrder): number {
  let sum = 0;
  for (const r of (o.rareRarities || [])) sum += showcaseUnitValue(r, o.packPrice);
  return sum * profitMult(s);
}

export function orderLeftoverValue(s: IncState, o: CustomerOrder, boardCount: number): number {
  return boardCount * o.packPrice * 0.15 * profitMult(s);
}
/** 本单预计结单总收入（实时显示在订单小票上，随碰对/加拆/出货跳动上涨） */
export function orderEstimatedTotal(s: IncState): number {
  const o = s.currentOrder;
  if (!o) return 0;
  const bc = s.board.filter(Boolean).length;
  return orderBaseFee(s, o) + o.pairCash + orderTip(s, o) + orderLeftoverValue(s, o, bc) + orderShowcaseBonus(s, o);
}

/** 若满足结单条件（本单袋拆完 且 桌面无对可碰 且 过了缓冲期）则结单发货入账，返回结算小票 */
export function tryFinishOrder(s: IncState, now = Date.now()): OrderSummary | null {
  const o = s.currentOrder;
  if (!o || o.queue > 0) return null;
  if (now - o.lastActionAt < SETTLE_BUFFER_MS) return null;
  if (findPairOnBoard(s)) return null;

  const bc = s.board.filter(Boolean).length;
  const baseFee = orderBaseFee(s, o);
  const pairCash = o.pairCash;
  const tip = orderTip(s, o);
  const leftover = orderLeftoverValue(s, o, bc);
  const showcaseBonus = orderShowcaseBonus(s, o);
  const total = baseFee + pairCash + tip + leftover + showcaseBonus;

  s.cash += total;
  s.totalEarned += total;
  s.ordersDone++;
  s.lastOrderSummary = {
    customerName: o.customerName, avatar: o.avatar, packLabel: o.packLabel,
    baseFee, pairCash, tip, leftover, showcaseBonus,
    showcaseCount: (o.rareRarities || []).length, showcaseIds: (o.rareIds || []).slice(0, 12), total,
    bags: o.opened, pairs: o.pairs, wishHits: o.wishHits, clearHits: o.clearHits,
  };
  s.board = Array(BOARD_SLOTS).fill(null);
  s.showcase = []; // 全部开完发货后镜头展示架清空，下一单重新展示！
  s.currentOrder = null;
  s.orderCooldownUntil = now + ORDER_REST_MS;
  ensureQueueFilled(s);
  return s.lastOrderSummary;
}

// ================= 每秒进账估算（用于顶栏与离线） =================
export function estimatePairPerSec(s: IncState): number {
  if (s.autoLv <= 0) return 0;
  // 估算单均袋数与碰对数（按当前拉客等级权重）
  const ws = tierWeights(s.orderLv);
  const totW = ws.reduce((a, b) => a + b, 0);
  const avgBase = ORDER_TIERS.reduce((acc, t, i) => acc + t.bags * (ws[i] / totW), 0);
  const estBags = avgBase * 1.85;
  const estPairs = Math.max(1, (estBags - 3.1) / 2);
  const P = s.preferSeriesId && s.preferSeriesId !== 'all' ? INC_SERIES_MAP[s.preferSeriesId].packPrice : (s.unlocked.reduce((a, id) => a + INC_SERIES_MAP[id].packPrice, 0) / Math.max(1, s.unlocked.length));
  const avgFeeMult = ORDER_TIERS.reduce((acc, t, i) => acc + t.feeMult * (ws[i] / totW), 0);
  const avgFee = P * avgBase * avgFeeMult * 0.52 * profitMult(s);
  const estTip = avgFee * (0.25 + 0.025 * estPairs + 0.012 * (estBags - avgBase) + 0.15 + 0.04);
  const estOrderTotal = avgFee + estPairs * P * 0.92 * profitMult(s) + estTip + P * 0.5 * profitMult(s);
  // 拆袋与机械手并行工作，瓶颈取较慢者
  const workTime = Math.max(estBags / autoRate(s), estPairs * pairerInterval(s));
  const cycle = workTime + ORDER_REST_MS / 1000 + SETTLE_BUFFER_MS / 1000;
  return estOrderTotal / cycle;
}
export function bagIncomePerSec(s: IncState): number { return estimatePairPerSec(s); }
export function totalIncomePerSec(s: IncState): number { return estimatePairPerSec(s) + shelfIncomePerSec(s); }

// ================= 升级商店 =================
export const UPGRADE_DEFS: { key: UpgradeKey; name: string; icon: string; badge?: string }[] = [
  { key: 'pairer', name: '配对机械手', icon: '🧲', badge: '自动碰对' },
  { key: 'auto', name: '自动拆袋机', icon: '🤖', badge: '解放双手' },
  { key: 'profit', name: '议价与小费', icon: '💰' },
  { key: 'order', name: '套餐拉客', icon: '📢' },
  { key: 'shelfEff', name: '展柜装修', icon: '🖼️' },
  { key: 'luck', name: '欧气品控', icon: '🍀' },
];

export const UPGRADE_MAX_LV: Record<UpgradeKey, number> = { pairer: 20, auto: 22, profit: 30, order: 10, shelfEff: 50, luck: 30 };

export function levelOf(s: IncState, key: UpgradeKey): number {
  if (key === 'auto') return s.autoLv;
  if (key === 'pairer') return s.pairerLv;
  if (key === 'profit') return s.profitLv;
  if (key === 'order') return s.orderLv;
  if (key === 'shelfEff') return s.shelfEffLv;
  return s.luckLv;
}
function singleCost(_s: IncState, key: UpgradeKey, lv: number): number {
  if (key === 'pairer') return lv === 0 ? 260 : Math.round(260 * Math.pow(1.4, lv));
  if (key === 'auto') return lv === 0 ? 1500 : Math.round(1500 * Math.pow(1.36, lv));
  if (key === 'profit') return Math.round(320 * Math.pow(1.35, lv));
  if (key === 'order') return Math.round(400 * Math.pow(1.6, lv));
  if (key === 'shelfEff') return Math.round(300 * Math.pow(1.28, lv));
  return Math.round(300 * Math.pow(1.32, lv));
}

export function upgradeQuote(s: IncState, key: UpgradeKey, mode: 1 | 10 | 'max'): { count: number; cost: number; maxed?: boolean } {
  const lv = levelOf(s, key);
  const maxLv = UPGRADE_MAX_LV[key];
  if (lv >= maxLv) return { count: 0, cost: 0, maxed: true };
  const desired = mode === 1 ? 1 : mode === 10 ? 10 : 99999;
  let cost = 0, count = 0;
  const nextOne = singleCost(s, key, lv);
  for (let i = 0; i < desired && lv + i < maxLv; i++) {
    const c = singleCost(s, key, lv + i);
    if (cost + c > s.cash) break;
    cost += c; count++;
  }
  if (count === 0) {
    let shown = nextOne;
    if (mode === 10) { shown = 0; for (let i = 0; i < 10 && lv + i < maxLv; i++) shown += singleCost(s, key, lv + i); }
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
    else if (key === 'order') s.orderLv++;
    else if (key === 'shelfEff') s.shelfEffLv++;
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
  s.preferSeriesId = 'all'; // 新系列解锁后自动加入顾客随机点单池
  return true;
}
export function branchCost(branches: number): number { return Math.round(15000 * Math.pow(8, branches)); }
export function buyBranch(s: IncState): boolean {
  const c = branchCost(s.branches);
  if (s.cash < c) return false;
  s.cash -= c; s.branches++;
  return true;
}

// ================= 拆袋出货 & 衬卡配对 =================
function pickIdx(ws: number[]): number {
  const tot = ws.reduce((a, b) => a + b, 0);
  let r = Math.random() * tot;
  for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0) return i; }
  return ws.length - 1;
}
const SERIES_WEIGHTS: Record<string, number[]> = {
  forest: [68, 24, 8], ocean: [60, 28, 12], sweet: [62, 27, 11], magma: [55, 30, 15], astral: [50, 31, 19], cyber: [46, 32, 22],
};

function rollToy(s: IncState, sid: SeriesId): { id: string; name: string; isMeme: boolean; rarity: string; qIdx: number } {
  if (Math.random() < 0.05) {
    const memes = Object.values(MEME_MAP_INC);
    const m = memes[Math.floor(Math.random() * memes.length)];
    s.stats.memeCount++;
    return { id: m.id, name: m.name, isMeme: true, rarity: 'M', qIdx: 2 };
  }
  s.pitySe++;
  // 隐藏款基础概率调稀有：SP 0.6%、SE 0.15%，大隐藏 260 袋保底（160 袋后软保底缓升），luck 升级温和加成
  const seR = 0.0015 + s.luckLv * 0.00006;
  let isSE = Math.random() < seR;
  if (s.pitySe >= 260) isSE = true;
  else if (s.pitySe >= 160) isSE = Math.random() < 0.008 * (s.pitySe - 159);
  let rarity = 'N';
  if (isSE) { rarity = 'SE'; s.pitySe = 0; }
  else if (Math.random() < 0.006 + s.luckLv * 0.00015) rarity = 'SP';
  else {
    const base = SERIES_WEIGHTS[sid] || [68, 24, 8];
    rarity = (['N', 'R', 'SR'] as const)[pickIdx([base[0], base[1], base[2] * (1 + s.luckLv * 0.03)])];
  }
  const pool = (Object.values(TOY_MAP) as { id: string; name: string; series: SeriesId; rarity: string }[]).filter((t) => t.series === sid && t.rarity === rarity);
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  let qw = [10, 34, 32, 18, 6];
  const ls = s.luckLv * 0.5;
  qw = [Math.max(1, 10 - ls * 0.6), Math.max(8, 34 - ls * 0.5), 32 + ls * 0.3, 18 + ls * 0.5, 6 + ls * 0.35];
  if (rarity === 'SP') qw = [0, 8, 32, 42, 18];
  if (rarity === 'SE') qw = [0, 0, 15, 45, 40];
  const qIdx = pickIdx(qw);
  if (rarity === 'SP') s.stats.spCount++;
  if (rarity === 'SE') s.stats.seCount++;
  return { id: chosen.id, name: chosen.name, isMeme: false, rarity, qIdx };
}

const emptySpawn = (extra: Partial<SpawnResult>): SpawnResult => ({
  placed: false, slotIndex: -1, cashGain: 0, rarity: 'N', isNew: false, isMeme: false, id: '', name: '', color: 0, qIdx: 2, ...extra,
});

/** 从当前订单 queue 中拆 1 袋放到桌面（钱在结单发货时才入账，拆袋不给现金） */
export function spawnBag(s: IncState, forceColor?: number): SpawnResult {
  ensureCurrentOrder(s);
  const o = s.currentOrder;
  if (!o || o.queue <= 0) return emptySpawn({ outOfQueue: true });
  const emptySlots: number[] = [];
  for (let i = 0; i < BOARD_SLOTS; i++) if (!s.board[i]) emptySlots.push(i);
  if (emptySlots.length === 0) return emptySpawn({ boardFull: true });

  o.queue--;
  o.opened++;
  s.lifetimeBags++;
  o.lastActionAt = Date.now();

  const color = typeof forceColor === 'number' ? forceColor : Math.floor(Math.random() * INC_COLORS.length);
  let wishHit = false, bonusAdded = 0;
  if (color === o.wishColor) {
    wishHit = true;
    o.wishHits++;
    if (o.bonusLeft > 0) {
      o.queue += 1;
      o.bonusLeft -= 1;
      bonusAdded = 1;
    }
  }

  const t = rollToy(s, o.seriesId); // 按顾客点单的系列出货！
  const rec = s.toys[t.id] || (s.toys[t.id] = { copies: 0, star: 1, shards: 0, bestQ: t.qIdx });
  rec.copies++;
  if (!t.isMeme && t.qIdx > rec.bestQ) rec.bestQ = t.qIdx;
  const isNew = rec.copies === 1;
  if (t.rarity === 'SP') o.spInOrder++;
  if (t.rarity === 'SE') o.seInOrder++;

  // 高货（SR/SP/SE/名场面）不进对碰垫纸，直接摆上镜头展示架给直播间观众看！
  if (isShowcaseRarity(t.rarity)) {
    o.rareRarities.push(t.rarity);
    o.rareIds.push(t.id);
    const entry = { uid: s.nextUid++, id: t.id, name: t.name, color, rarity: t.rarity, qIdx: t.qIdx };
    const weight: Record<string, number> = { SE: 4, SP: 3, SR: 2, M: 1 };
    if (!s.showcase || s.showcase.length < 12) {
      s.showcase = [...(s.showcase || []), entry];
    } else {
      // 展示架满 12 件时保留价值最高的（其余照样计入 rareIds 拿展示奖励）
      let minIdx = 0;
      for (let i = 1; i < s.showcase.length; i++) {
        if ((weight[s.showcase[i].rarity] || 1) < (weight[s.showcase[minIdx].rarity] || 1)) minIdx = i;
      }
      if ((weight[entry.rarity] || 1) > (weight[s.showcase[minIdx].rarity] || 1)) {
        const next = [...s.showcase];
        next[minIdx] = entry;
        s.showcase = next;
      }
    }
    return {
      placed: false, slotIndex: -1, cashGain: 0, onShowcase: true,
      rarity: t.rarity, isNew, isMeme: t.isMeme, id: t.id, name: t.name, color, qIdx: t.qIdx,
      wishHit, bonusAdded,
    };
  }

  const slotIndex = emptySlots[0]; // 普通款按顺序摆上直播垫纸
  const item: BoardToy = { uid: s.nextUid++, slot: slotIndex, id: t.id, name: t.name, color, isMeme: t.isMeme, rarity: t.rarity, qIdx: t.qIdx, star: 1 };
  s.board[slotIndex] = item;

  let pairableSlot: number | undefined;
  for (let i = 0; i < BOARD_SLOTS; i++) {
    const b = s.board[i];
    if (b && b.color === color && b.slot !== slotIndex) { pairableSlot = i; break; }
  }

  return {
    placed: true, slotIndex, item, cashGain: 0, pairableSlot,
    rarity: t.rarity, isNew, isMeme: t.isMeme, id: t.id, name: t.name, color, qIdx: t.qIdx,
    wishHit, bonusAdded,
  };
}

// 新牌型奖励倍率（多给钱与小费，不加袋！）
export const SAME_REWARD_MULT = 1.8; // 同款碰提成倍率
export const TRIPLE_REWARD_MULT = 3.2; // 三连大满贯提成倍率（一次消3只，另加拆2袋）
export const TRIPLE_TIP_BONUS = 0.12; // 三连大满贯给本单小费加成

// 4×3 桌面共 14 条三连线路：横 6 条、竖 4 条、斜 4 条（均为连续 3 格）
export const BOARD_LINES: number[][] = (() => {
  const lines: number[][] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c <= 1; c++) lines.push([r * 4 + c, r * 4 + c + 1, r * 4 + c + 2]);
  for (let c = 0; c < 4; c++) lines.push([c, 4 + c, 8 + c]);
  for (let c = 0; c <= 1; c++) lines.push([c, 4 + c + 1, 8 + c + 2]); // 主斜 \
  for (let c = 2; c <= 3; c++) lines.push([c, 4 + c - 1, 8 + c - 2]); // 副斜 /
  return lines;
})();

/** 可配对铁律：只有「衬卡底色相同」才能碰！底色不同绝对不能互碰（若同底色且同款，结算时给 1.8 倍幸运奖） */
export function canPairItems(a: { id: string; color: number } | null, b: { id: string; color: number } | null): boolean {
  return !!(a && b && a.color === b.color);
}

/** 当前桌面上已成型（连续 3 格同底色）的三连线路列表 */
export function findTripleLines(s: IncState): number[][] {
  const out: number[][] = [];
  for (const line of BOARD_LINES) {
    const [a, b, c] = line;
    const ta = s.board[a], tb = s.board[b], tc = s.board[c];
    if (ta && tb && tc && ta.color === tb.color && tb.color === tc.color) out.push(line);
  }
  return out;
}

/** 机械手智能选招：优先三连大满贯 -> 其次同款碰(1.8x) -> 最后同色碰 */
export function findBestArmMove(s: IncState): [number, number] | null {
  const triples = findTripleLines(s);
  if (triples.length > 0) return [triples[0][0], triples[0][1]];
  // 找「同底色且同款」的好运对子（严禁异色，防止选中非法对子卡死机械手）
  const firstByColorAndId: Record<string, number> = {};
  for (let i = 0; i < BOARD_SLOTS; i++) {
    const b = s.board[i];
    if (!b) continue;
    const key = `${b.color}:${b.id}`;
    if (firstByColorAndId[key] !== undefined) return [firstByColorAndId[key], i];
    firstByColorAndId[key] = i;
  }
  // 普通同色
  const firstByColor: Record<number, number> = {};
  for (let i = 0; i < BOARD_SLOTS; i++) {
    const b = s.board[i];
    if (!b) continue;
    if (firstByColor[b.color] !== undefined) return [firstByColor[b.color], i];
    firstByColor[b.color] = i;
  }
  return null;
}

export function findPairOnBoard(s: IncState): [number, number] | null {
  // 只有同色才算可碰对子：异色同款不算对子，不会阻止结单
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
  if (!a || !b || slotA === slotB) return { ok: false, kind: 'pair', reason: '这两格不能配对', slotA, slotB, idA: '', idB: '', name: '', color: 0, reward: 0, combo };
  if (!canPairItems(a, b)) return { ok: false, kind: 'pair', reason: '衬卡底色不同不能碰！找相同底色的伙伴吧！', slotA, slotB, idA: a.id, idB: b.id, name: '', color: a.color, reward: 0, combo };

  // 判定是否触发「连线三连大满贯」：同色碰时，若这两格与第 3 格恰好构成一条同底色直线 -> 3 只一起消！
  let slotC: number | undefined;
  let idC: string | undefined;
  let kind: 'pair' | 'same' | 'triple' = a.id === b.id ? 'same' : 'pair';

  if (a.color === b.color) {
    for (const line of BOARD_LINES) {
      if (!line.includes(slotA) || !line.includes(slotB)) continue;
      const third = line.find((x) => x !== slotA && x !== slotB)!;
      const tc = s.board[third];
      if (tc && tc.color === a.color) {
        slotC = third;
        idC = tc.id;
        kind = 'triple';
        break;
      }
    }
  }

  const o = s.currentOrder;
  s.board[slotA] = null;
  s.board[slotB] = null;
  if (slotC !== undefined) s.board[slotC] = null;

  let reward = 0;
  let pairBagBonus = 0;
  let clearBonus = 0;
  if (o) {
    o.pairs++;
    s.pairCount++;
    const comboMult = 1 + Math.min(0.5, (o.pairs - 1) * 0.03);
    const base = o.packPrice * 0.85 * profitMult(s) * comboMult;
    if (kind === 'triple') {
      reward = base * TRIPLE_REWARD_MULT;
      o.tipBonus += TRIPLE_TIP_BONUS;
    } else if (kind === 'same') {
      reward = base * SAME_REWARD_MULT;
    } else {
      reward = base;
    }
    o.pairCash += reward; // 提成记小票，结单统一入账
    o.lastActionAt = Date.now();

    // 【核心循环】碰一对 -> 恭喜加拆 1 袋！三连大满贯 -> 加拆 2 袋！（加进待拆 queue，慢速拆上桌，受每单 bonusLeft 总额度封顶）
    if (o.bonusLeft > 0) {
      const wantAdd = kind === 'triple' ? 2 : 1;
      pairBagBonus = Math.min(wantAdd, o.bonusLeft);
      o.queue += pairBagBonus;
      o.bonusLeft -= pairBagBonus;
    }

    // 清台大奖：桌面碰光且距上次清台已拆 >=3 袋 -> 加拆 3 袋进队列（共用 bonusLeft 额度池）
    const boardNowEmpty = s.board.every((x) => !x);
    if (boardNowEmpty && o.opened - o.lastClearOpened >= 3 && o.bonusLeft > 0) {
      clearBonus = Math.min(3, o.bonusLeft);
      o.queue += clearBonus;
      o.bonusLeft -= clearBonus;
      o.lastClearOpened = o.opened;
      o.clearHits++;
    }
  } else {
    s.pairCount++;
  }

  return {
    ok: true, kind, slotA, slotB, slotC, idA: a.id, idB: b.id, idC, name: a.name, color: a.color,
    reward, combo: o ? o.pairs : combo + 1, pairBagBonus, clearBonus,
  };
}

export function autoPairOnce(s: IncState, combo = 0): PairResult | null {
  const found = findBestArmMove(s);
  if (!found) return null;
  return pairSlots(s, found[0], found[1], combo);
}


// ================= 经营目标链（兼做新手引导） =================
export interface MilestoneDef { id: string; title: string; reward: number; check: (s: IncState) => boolean; progress?: (s: IncState) => string }
export const INC_MILESTONES: MilestoneDef[] = [
  { id: 'm_order1', title: '完成第 1 单生意（结单发货）', reward: 40, check: (s) => s.ordersDone >= 1, progress: (s) => `${Math.min(1, s.ordersDone)}/1 单` },
  { id: 'm_pairer', title: '购置「配对机械手」帮你自动碰', reward: 80, check: (s) => s.pairerLv >= 1, progress: (s) => (s.pairerLv >= 1 ? '已购置' : '左栏解锁 ¥260') },
  { id: 'm_order3', title: '累计接待 3 位顾客', reward: 80, check: (s) => s.ordersDone >= 3, progress: (s) => `${s.ordersDone}/3 单` },
  { id: 'm_auto', title: '购置「自动拆袋机」自动拆袋', reward: 200, check: (s) => s.autoLv >= 1, progress: (s) => (s.autoLv >= 1 ? '自动营业中' : '左栏购置 ¥1500') },
  { id: 'm_order10', title: '累计完成 10 单生意', reward: 300, check: (s) => s.ordersDone >= 10, progress: (s) => `${s.ordersDone}/10 单` },
  { id: 'm_sp1', title: '拆出 1 只隐藏款（稀有惊喜！）', reward: 300, check: (s) => s.stats.spCount + s.stats.seCount >= 1, progress: (s) => `${s.stats.spCount + s.stats.seCount}/1` },
  { id: 'm_ocean', title: '解锁「深海果冻」新货盘', reward: 600, check: (s) => s.unlocked.includes('ocean'), progress: (s) => `授权金 ¥${fmtCN(Math.min(s.cash, INC_SERIES_MAP.ocean.unlockCost))}/${fmtCN(INC_SERIES_MAP.ocean.unlockCost)}` },
  { id: 'm_order50', title: '累计完成 50 单生意', reward: 6000, check: (s) => s.ordersDone >= 50, progress: (s) => `${s.ordersDone}/50 单` },
  { id: 'm_sweet', title: '解锁「甜心烘焙坊」货盘', reward: 3000, check: (s) => s.unlocked.includes('sweet'), progress: (s) => `授权金 ¥${fmtCN(Math.min(s.cash, INC_SERIES_MAP.sweet.unlockCost))}/${fmtCN(INC_SERIES_MAP.sweet.unlockCost)}` },
  { id: 'm_branch1', title: '开出第 1 家连锁分店（全场×2）', reward: 150000, check: (s) => s.branches >= 1, progress: (s) => `${s.branches}/1` },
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
  if (ps <= 0.01) return null;
  const gain = Math.floor(ps * capped * 0.85);
  s.cash += gain; s.totalEarned += gain;
  // 离线已按速率总结算，重置做了一半的当前单，防止本单提成重复发放
  s.board = Array(BOARD_SLOTS).fill(null);
  s.showcase = [];
  s.currentOrder = null;
  s.lastOrderSummary = null;
  s.orderCooldownUntil = 0;
  ensureCurrentOrder(s, now);
  s.lastSavedAt = now;
  return { seconds: capped, gain };
}
