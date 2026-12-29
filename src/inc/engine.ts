import type { SeriesId } from '../game/types';
import { TOY_MAP } from '../game/data';
import {
  INC_SERIES, INC_SERIES_MAP, INC_COLORS, SHELF_UNIT, Q_SHELF_MULT,
  MEME_MAP_INC, ORDER_TIERS, CUSTOMER_POOL, fmtCN, decorFameSum, FAME_TIERS,
} from './data';
import type { FameTier } from './data';
import type { IncState, UpgradeKey, BoardToy, SpawnResult, PairResult, CustomerOrder, CustomerPreview, OrderSummary } from './types';
import { DEFAULT_ROOM_DECOR_EQUIPPED, roomDecorMult, ROOM_DECOR_MAP } from './roomDecor';

export const INC_SAVE_KEY = 'zhubo_incremental_save_v2';
const LEGACY_SAVE_KEY = 'zhubo_incremental_save_v1';
export const BOARD_SLOTS = 12;
export const ORDER_REST_MS = 5000; // 基础结单交接 5 秒（小票同步完整展示 5 秒；人气升高后交接更快，最低也保证 3.2 秒看清小票）
export const SETTLE_BUFFER_MS = 1500; // 最后一袋/最后一对落桌后留 1.8 秒缓冲再结单，看清公仔

export function createIncState(): IncState {
  const s: IncState = {
    version: 1,
    cash: 30,
    fame: 0,
    energy: 100, // 初始满桶（create 内对齐 maxEnergy）
    lastEnergyAt: Date.now(),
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
    batteryLv: 0,
    rechargeLv: 0,
    branches: 0,
    seriesId: 'forest',
    preferSeriesId: 'all',
    managerLevel: 1,
    totalUpgradesBought: 0,
    unlocked: ['forest'],
    toys: {},
    decorOwned: [],
    decorEquipped: { ...DEFAULT_ROOM_DECOR_EQUIPPED },
    milestonesClaimed: [],
    board: Array(BOARD_SLOTS).fill(null),
    showcase: [],
    ordersDone: 0,
    currentOrder: null,
    nextQueue: [],
    lastOrderSummary: null,
    orderCooldownUntil: 0,
    pitySe: 70, // 初始垫刀 70：开局拆 30~45 袋进入软保底高概率区，前几分钟迎来第一只大隐藏回血
    nextUid: 1,
    lastSavedAt: Date.now(),
    stats: { seCount: 0, spCount: 0, memeCount: 0, star5Count: 0 },
    tutorialDone: false,
    settings: { soundOn: true, showHiddenModal: false },
  };
  s.energy = maxEnergy(s); // 初始满桶
  s.lastEnergyAt = Date.now();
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
      decorOwned: Array.isArray(p.decorOwned) ? p.decorOwned.filter((x) => typeof x === 'string') : [],
      decorEquipped: (() => {
        const merged = { ...DEFAULT_ROOM_DECOR_EQUIPPED, ...((p as unknown as { decorEquipped?: Record<string, string> }).decorEquipped || {}) };
        for (const cat of ['wall', 'mat', 'rack', 'bell']) {
          const id = merged[cat];
          const d = ROOM_DECOR_MAP[id];
          const ownedOk = d && (d.cost === 0 || (Array.isArray(p.decorOwned) && p.decorOwned.includes(id)));
          if (!ownedOk || d!.cat !== cat) merged[cat] = DEFAULT_ROOM_DECOR_EQUIPPED[cat];
        }
        return merged;
      })(),
      settings: { ...init.settings, ...(p.settings || {}) },
      // 老存档若已有进度，默认视为已完成引导（不突然糊脸）；可通过右上角 ? 按钮随时重看
      tutorialDone: typeof p.tutorialDone === 'boolean' ? p.tutorialDone : ((p.ordersDone || 0) > 0 || (p.lifetimeBags || 0) > 3 || (p.pairerLv || 0) > 0),
      stats: { ...init.stats, ...(p.stats || {}) },
      orderLv: typeof p.orderLv === 'number' ? p.orderLv : 0,
      preferSeriesId: (p.preferSeriesId && (p.preferSeriesId === 'all' || (Array.isArray(p.unlocked) && p.unlocked.includes(p.preferSeriesId)))) ? p.preferSeriesId : 'all',
      managerLevel: typeof p.managerLevel === 'number' && p.managerLevel >= 1 ? p.managerLevel : 1,
      totalUpgradesBought: typeof p.totalUpgradesBought === 'number' ? p.totalUpgradesBought : 0,
      ordersDone: typeof p.ordersDone === 'number' ? p.ordersDone : 0,
      batteryLv: typeof (p as unknown as { batteryLv?: number }).batteryLv === 'number' ? (p as unknown as { batteryLv?: number }).batteryLv! : 0,
      rechargeLv: typeof (p as unknown as { rechargeLv?: number }).rechargeLv === 'number' ? (p as unknown as { rechargeLv?: number }).rechargeLv! : 0,
      fame: typeof (p as unknown as { fame?: number }).fame === 'number' && Number.isFinite((p as unknown as { fame?: number }).fame) ? Math.max(0, (p as unknown as { fame?: number }).fame!) : 0,
      energy: typeof (p as unknown as { energy?: number }).energy === 'number' && Number.isFinite((p as unknown as { energy?: number }).energy) ? Math.max(0, (p as unknown as { energy?: number }).energy!) : 100,
      lastEnergyAt: typeof (p as unknown as { lastEnergyAt?: number }).lastEnergyAt === 'number' ? (p as unknown as { lastEnergyAt?: number }).lastEnergyAt! : (typeof p.lastSavedAt === 'number' ? p.lastSavedAt : Date.now()),
      nextQueue: Array.isArray(p.nextQueue) ? p.nextQueue.map((q) => ({ ...q, seriesId: q.seriesId || p.seriesId || 'forest', heat: typeof q.heat === 'number' ? q.heat : 1 })) : [],
      currentOrder: !isLegacy && p.currentOrder ? p.currentOrder : null,
      board: Array.isArray(p.board) && p.board.length === BOARD_SLOTS ? p.board.map((b, i) => (b ? { ...b, slot: i } : null)) : Array(BOARD_SLOTS).fill(null),
      showcase: Array.isArray(p.showcase) ? p.showcase : [],
      lastOrderSummary: null,
      orderCooldownUntil: 0,
    };
    if (isLegacy) s.milestonesClaimed = [];
    if (s.currentOrder && typeof s.currentOrder.fameGainedInOrder !== 'number') s.currentOrder.fameGainedInOrder = 0;
    regenEnergy(s, Date.now());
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

// ================= 人气值与直播热度 =================
export const FAME_PER_RARITY: Record<string, number> = { SR: 3, M: 2, SP: 32, SE: 180 };
export function fameForRarity(rarity: string): number { return FAME_PER_RARITY[rarity] || 0; }
export function fameTierIndex(s: { fame?: number }): number {
  const f = typeof s.fame === 'number' && Number.isFinite(s.fame) ? Math.max(0, s.fame) : 0;
  let idx = 0;
  for (let i = 0; i < FAME_TIERS.length; i++) if (f >= FAME_TIERS[i].need) idx = i;
  return idx;
}
export function fameTierInfo(s: { fame?: number }): FameTier { return FAME_TIERS[fameTierIndex(s)]; }
export function fameProgress(s: { fame?: number }) {
  const idx = fameTierIndex(s);
  const cur = typeof s.fame === 'number' && Number.isFinite(s.fame) ? Math.max(0, s.fame) : 0;
  const tier = FAME_TIERS[idx];
  const next = FAME_TIERS[idx + 1] || null;
  return {
    idx, cur, tier, next,
    into: Math.max(0, cur - tier.need),
    span: next ? Math.max(1, next.need - tier.need) : 1,
    pct: next ? Math.max(0, Math.min(100, ((cur - tier.need) / (next.need - tier.need)) * 100)) : 100,
  };
}
export function orderRestMs(s: IncState): number { return fameTierInfo(s).restMs; }

// ================= 活力值核心经济（围绕活力做增量：桶容量 × 回复速度 × 单袋能耗 × 大隐藏超充） =================
export const ENERGY_COST_PER_BAG = 2; // 基础每袋能耗 2 活力（电池升级可降，最低 1 点）
/** 单袋能耗：电池扩容 Lv.5/10/15/20 四档省电质变（2 → 1.8 → 1.5 → 1.2 → 1.0） */
export function energyCostPerBag(s: { batteryLv?: number }): number {
  const lv = s.batteryLv || 0;
  if (lv >= 20) return 1.0;
  if (lv >= 15) return 1.2;
  if (lv >= 10) return 1.5;
  if (lv >= 5) return 1.8;
  return 2.0;
}
/** 活力上限：开局仅 40（小桶！满桶只够连拆 20 袋），靠电池升级 +12/级扩容，人气档与主播等级辅助加成 */
export function maxEnergy(s: { managerLevel: number; fame?: number; batteryLv?: number }): number {
  return 40 + (s.batteryLv || 0) * 10 + fameTierIndex(s) * 8 + (s.managerLevel - 1) * 4;
}
/** 自然时间回能速度：基础 0.45/s（初始能耗下约 13.5 袋/分），主要靠极速快充升级 (+0.08/级) 拉高 */
export function energyRegenPerSec(s: { managerLevel: number; fame?: number; rechargeLv?: number }): number {
  return 0.45 + (s.rechargeLv || 0) * 0.06 + fameTierIndex(s) * 0.04 + (s.managerLevel - 1) * 0.015;
}
/** 大隐藏固定回复活力（可超充），固定值保证收敛不永动 */
export function seEnergyRecover(_s?: { managerLevel?: number }): number { return 50; }
/** 按真实时间流逝补充活力：仅在低于上限时回复至上限，超充部分不会自动消耗 */
export function regenEnergy(s: IncState, now = Date.now()): boolean {
  const cap = maxEnergy(s);
  if (typeof s.energy !== 'number' || !Number.isFinite(s.energy)) s.energy = cap;
  const last = typeof s.lastEnergyAt === 'number' && Number.isFinite(s.lastEnergyAt) ? s.lastEnergyAt : now;
  const dt = Math.max(0, (now - last) / 1000);
  s.lastEnergyAt = now;
  if (dt <= 0 || s.energy >= cap) return false;
  const next = Math.min(cap, s.energy + energyRegenPerSec(s) * dt);
  const changed = next - s.energy > 1e-7;
  s.energy = next;
  return changed;
}
export function queuePreviewCap(s: IncState): number { return fameTierInfo(s).queueCap; }

// ================= 速率与倍率 =================
// 分店加成改为线性：每家分店全店收益 +80%（不再 ×2 指数叠加，防财富自由）
export function branchMult(s: IncState): number { return 1 + s.branches * 0.8; }
// 自动拆袋速度：Lv1 0.6袋/秒，每级 +0.055，上限 1.6袋/秒（最快 0.625s 一袋，看清每只公仔）
// 自动拆袋速度：Lv1 0.5袋/秒（2.0秒一袋，配合碰对加拆节奏看得清），每级 +0.022，硬上限 0.9袋/秒
// 自动拆袋动作频率（次/秒）：Lv1 0.6次/秒，每级+0.035，上限1.4次/秒；配合双管/三管一次拆多袋！
export function autoRate(s: IncState): number { return s.autoLv === 0 ? 0 : Math.min(1.4, 0.6 + (s.autoLv - 1) * 0.035); }
// 质变节点：自动拆袋机 Lv.3 双管一次拆2袋、Lv.6 三管一次拆3袋！
export function autoBagsPerAction(s: IncState): number { return s.autoLv >= 6 ? 3 : s.autoLv >= 3 ? 2 : 1; }
// 机械手质变节点：Lv.5 起双爪每次动作处理2步！
export function mechanicalActionsPerTurn(s: IncState): number { return s.pairerLv >= 10 ? 2 : 1; }
// 机械手碰对间隔：Lv1 2.0s/对，每级 x0.95，下限 0.4s
// 机械手碰对间隔：Lv1 2.6s/对（悠闲有节奏），每级 x0.95，下限 0.85s（最快也不到 1 秒一对）
export function pairerInterval(s: IncState): number { return s.pairerLv === 0 ? Infinity : Math.max(1.8, 4.0 * Math.pow(0.93, s.pairerLv - 1)); }
// 订单收入倍率（底金、配对提成、小费、散件折算共享）
export function managerMult(s: IncState): number { return 1 + (s.managerLevel - 1) * 0.15; } // 主播每级全场收益+15%（稳健爬升）
export function profitMult(s: IncState): number { return (1 + s.profitLv * 0.10) * branchMult(s) * managerMult(s) * roomDecorMult(s); }
export function shelfEffMult(s: IncState): number { return (1 + s.shelfEffLv * 0.15 + decorFameSum(s) * 0.002) * branchMult(s) * managerMult(s); }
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
function tierWeights(s: IncState): number[] {
  // 套餐档位完全由「人气值档位」决定（原「大单来袭」升级已删除，改为人气驱动）
  return [...fameTierInfo(s).weights];
}

export function generatePreview(s: IncState): CustomerPreview {
  // 新手前 3 单固定温柔套餐序列：8袋 -> 8袋 -> 6袋小单，避免第 2 单就撞 17 袋大单卡手
  const seqIdx = s.ordersDone + s.nextQueue.length + (s.currentOrder ? 1 : 0);
  const FIXED_NEWBIE_TIERS = [1, 1, 0]; // 按 seqIdx = 0,1,2 依次对应第 1,2,3 单
  const tierIdx = seqIdx < FIXED_NEWBIE_TIERS.length ? FIXED_NEWBIE_TIERS[seqIdx] : pickIdx(tierWeights(s));
  const usedNames = new Set([s.currentOrder?.customerName, ...s.nextQueue.map((p) => p.name)].filter(Boolean));
  const pool = CUSTOMER_POOL.filter((c) => !usedNames.has(c.name));
  const c = (pool.length > 0 ? pool : CUSTOMER_POOL)[Math.floor(Math.random() * (pool.length > 0 ? pool.length : CUSTOMER_POOL.length))];
  const seriesId = pickSeriesForCustomer(s);
  return { name: c.name, avatar: c.avatar, tierIdx, seriesId, heat: 1 };
}

/** 顾客点哪个系列：优先玩家手动指定（非'all'时），否则在已解锁系列中随机挑选 */
export function pickSeriesForCustomer(s: IncState): SeriesId {
  if (s.preferSeriesId && s.preferSeriesId !== 'all' && s.unlocked.includes(s.preferSeriesId)) return s.preferSeriesId;
  const pool = s.unlocked.length > 0 ? s.unlocked : ['forest'];
  return pool[Math.floor(Math.random() * pool.length)] as SeriesId;
}

function ensureQueueFilled(s: IncState): void {
  const cap = queuePreviewCap(s);
  while (s.nextQueue.length < cap) s.nextQueue.push(generatePreview(s));
  if (s.nextQueue.length > cap) s.nextQueue.length = cap;
}

export function makeOrderFromPreview(s: IncState, prev: CustomerPreview, forceWish?: number): CustomerOrder {
  const tier = ORDER_TIERS[prev.tierIdx] || ORDER_TIERS[1];
  let wish = typeof forceWish === 'number' ? forceWish : Math.floor(Math.random() * INC_COLORS.length);
  if (forceWish === undefined && s.currentOrder && s.currentOrder.wishColor === wish && Math.random() < 0.6) {
    wish = (wish + 1 + Math.floor(Math.random() * (INC_COLORS.length - 1))) % INC_COLORS.length;
  }
  // 每单加拆总额度封顶：小单 generous 滚雪球（8袋最多加拆16袋->总24），大单收着点防一单拆5分钟
  const capByTier = [10, 16, 32, 45, 65];
  const baseCap = capByTier[prev.tierIdx] ?? tier.bags * 2;
  const bonusCap = Math.round(baseCap * fameTierInfo(s).capMult);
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
    heatAtStart: typeof prev.heat === 'number' ? prev.heat : 1,
    wishHits: 0,
    clearHits: 0,
    spInOrder: 0,
    seInOrder: 0,
    lastActionAt: Date.now(),
    rareRarities: [],
    rareIds: [],
    fameGainedInOrder: 0,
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

// 每 tick（dt 秒）让排队靠后的顾客热度缓慢下降（第1位即将做的顾客不降温，最低50%保底，绝不跑单！）
export function tickQueueHeat(s: IncState, dt: number): boolean {
  let changed = false;
  for (let i = 0; i < s.nextQueue.length; i++) {
    if (i === 0) continue; // 下一个就轮到做的顾客保持热乎
    const q = s.nextQueue[i];
    const cur = typeof q.heat === 'number' ? q.heat : 1;
    if (cur > 0.5) {
      q.heat = Math.max(0.5, cur - dt * 0.0055); // 约90秒从100%降到50%，温和不急迫
      changed = true;
    }
  }
  return changed;
}

// 主播晋升规则：累计购买升级次数达到门槛即晋升下一级！
export function upgradeCountForNextManagerLevel(managerLevel: number): number {
  const table: Record<number, number> = { 1: 5, 2: 14, 3: 28, 4: 48, 5: 75, 6: 110, 7: 155 };
  return table[managerLevel] ?? (155 + (managerLevel - 7) * 50);
}
export function managerProgressToNext(s: IncState): { cur: number; need: number; totalNeed: number } {
  const totalNeed = upgradeCountForNextManagerLevel(s.managerLevel);
  const prevNeed = s.managerLevel <= 1 ? 0 : upgradeCountForNextManagerLevel(s.managerLevel - 1);
  return { cur: s.totalUpgradesBought - prevNeed, need: totalNeed - prevNeed, totalNeed };
}
export function promotionCashGift(s: IncState, nextManagerLevel: number): number {
  const pMax = Math.max(...s.unlocked.map((id) => INC_SERIES_MAP[id]?.packPrice || 10));
  return Math.round(pMax * (5 + nextManagerLevel * 2));
}
/** 检查并执行主播晋升（购买升级后或主循环调用），返回晋升事件列表 */
export function checkManagerPromotions(s: IncState): { level: number; gift: number; unlockedNames: string[] }[] {
  const out: { level: number; gift: number; unlockedNames: string[] }[] = [];
  for (let guard = 0; guard < 20; guard++) {
    if (s.managerLevel >= 15) break;
    const needTotal = upgradeCountForNextManagerLevel(s.managerLevel);
    if (s.totalUpgradesBought < needTotal) break;
    const nextLv = s.managerLevel + 1;
    const gift = promotionCashGift(s, nextLv);
    const beforeDefs = new Set(UPGRADE_DEFS.filter((u) => UPGRADE_UNLOCK_MANAGER_LV[u.key] <= s.managerLevel).map((u) => u.name));
    s.managerLevel = nextLv;
    s.cash += gift;
    s.totalEarned += gift;
    const afterNew = UPGRADE_DEFS.filter((u) => UPGRADE_UNLOCK_MANAGER_LV[u.key] === nextLv).map((u) => u.name).filter((n) => !beforeDefs.has(n));
    out.push({ level: nextLv, gift, unlockedNames: afterNew });
  }
  return out;
}

export function orderBaseFee(s: IncState, o: CustomerOrder): number {
  const tier = ORDER_TIERS[o.tierIdx] || ORDER_TIERS[1];
  return o.packPrice * o.baseBags * tier.feeMult * 0.45 * profitMult(s);
}
export function orderTip(s: IncState, o: CustomerOrder): number {
  const base = orderBaseFee(s, o);
  const heatBonus = Math.max(0, ((typeof o.heatAtStart === 'number' ? o.heatAtStart : 1) - 0.5)) * 0.8; // 热乎100%时小费额外+40%！
  const rate = 0.2 + 0.02 * o.pairs + 0.008 * (o.bonusCap - o.bonusLeft) + o.tierIdx * 0.08 + heatBonus + o.tipBonus + fameTierInfo(s).tipAdd;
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
/** 新机制：高货不再直接发现金「展示服务费」（避免隐藏越多直接印钞的疑惑），高货 100% 转化为直播间人气，带动后续大单贵单 */
export function orderShowcaseBonus(_s: IncState, _o: CustomerOrder): number {
  return 0;
}

export function orderLeftoverValue(s: IncState, o: CustomerOrder, boardCount: number): number {
  return boardCount * o.packPrice * 0.1 * profitMult(s);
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
  const preCrit = baseFee + pairCash + tip + leftover + showcaseBonus;
  const { rate: critRate, mult: critMultVal } = critInfo(s);
  const isCrit = critRate > 0 && Math.random() < critRate;
  const critMult = isCrit ? critMultVal : 1;
  const total = preCrit * critMult;

  s.cash += total;
  s.totalEarned += total;
  s.ordersDone++;
  s.lastOrderSummary = {
    customerName: o.customerName, avatar: o.avatar, packLabel: o.packLabel,
    baseFee, pairCash, tip, leftover, showcaseBonus, fameGained: o.fameGainedInOrder || 0, critMult,
    showcaseCount: (o.rareRarities || []).length, showcaseIds: (o.rareIds || []).slice(0, 12), total,
    bags: o.opened, pairs: o.pairs, wishHits: o.wishHits, clearHits: o.clearHits,
  };
  s.board = Array(BOARD_SLOTS).fill(null);
  s.showcase = []; // 全部开完发货后镜头展示架清空，下一单重新展示！
  s.currentOrder = null;
  s.orderCooldownUntil = now + orderRestMs(s);
  ensureQueueFilled(s);
  return s.lastOrderSummary;
}

// ================= 每秒进账估算（用于顶栏与离线） =================
export function estimatePairPerSec(s: IncState): number {
  if (s.autoLv <= 0) return 0;
  // 估算单均袋数与碰对数（按当前拉客等级权重）
  const ws = tierWeights(s);
  const totW = ws.reduce((a, b) => a + b, 0);
  const avgBase = ORDER_TIERS.reduce((acc, t, i) => acc + t.bags * (ws[i] / totW), 0);
  const estBags = avgBase * 1.85;
  const estPairs = Math.max(1, (estBags - 3.1) / 2);
  const P = s.preferSeriesId && s.preferSeriesId !== 'all' ? INC_SERIES_MAP[s.preferSeriesId].packPrice : (s.unlocked.reduce((a, id) => a + INC_SERIES_MAP[id].packPrice, 0) / Math.max(1, s.unlocked.length));
  const avgFeeMult = ORDER_TIERS.reduce((acc, t, i) => acc + t.feeMult * (ws[i] / totW), 0);
  const avgFee = P * avgBase * avgFeeMult * 0.45 * profitMult(s);
  const avgTierTip = ORDER_TIERS.reduce((acc, _t, i) => acc + i * 0.08 * (ws[i] / totW), 0);
  const estTip = avgFee * (0.2 + 0.02 * estPairs + 0.008 * (estBags - avgBase) + avgTierTip + 0.2 + fameTierInfo(s).tipAdd);
  const estOrderTotal = avgFee + estPairs * P * 0.55 * profitMult(s) + estTip + P * 0.2 * profitMult(s);
  // 拆袋与机械手并行工作，同时受「活力可持续回复速度 + 大隐藏平均回血」约束（防止离线与挂机无视体力超速印钞）
  const sePityCycleApprox = 110; // 含软保底的实测平均每只大隐藏间隔（袋，模拟实测约 105~115）
  const seEnergyPerBag = seEnergyRecover(s) / sePityCycleApprox;
  const netEnergyPerBag = Math.max(0.2, energyCostPerBag(s) - seEnergyPerBag);
  const sustainableBagsPerSec = energyRegenPerSec(s) / netEnergyPerBag;
  const machineBagsPerSec = s.autoLv > 0 ? autoRate(s) * autoBagsPerAction(s) : 0;
  const effectiveBagsPerSec = Math.max(0.05, Math.min(machineBagsPerSec, sustainableBagsPerSec));
  const workTime = Math.max(estBags / effectiveBagsPerSec, estPairs * pairerInterval(s) / mechanicalActionsPerTurn(s));
  const cycle = workTime + orderRestMs(s) / 1000 + SETTLE_BUFFER_MS / 1000;
  return estOrderTotal / cycle;
}
export function bagIncomePerSec(s: IncState): number { return estimatePairPerSec(s); }
export function totalIncomePerSec(s: IncState): number { return estimatePairPerSec(s) + shelfIncomePerSec(s); }

// ================= 升级商店（质变节点 + 主播晋升解锁新系统） =================
export const UPGRADE_DEFS: { key: UpgradeKey; name: string; icon: string; badge?: string }[] = [
  { key: 'battery', name: '电池扩容', icon: '🔋', badge: '活力核心' },
  { key: 'pairer', name: '配对机械手', icon: '🦾', badge: '耗活力' },
  { key: 'auto', name: '自动拆袋机', icon: '🤖', badge: '耗活力' },
  { key: 'recharge', name: '极速快充', icon: '⚡', badge: '活力核心' },
  { key: 'profit', name: '金主打赏', icon: '💰', badge: '收益' },
  { key: 'luck', name: '欧气品控', icon: '🍀', badge: '回血联动' },
];

export const UPGRADE_UNLOCK_MANAGER_LV: Record<UpgradeKey, number> = {
  battery: 1, pairer: 1, auto: 1, recharge: 2, profit: 2, luck: 3, order: 99, shelfEff: 99, // order/shelfEff 下架兼容字段
};
export function isUpgradeUnlocked(s: IncState, key: UpgradeKey): boolean {
  return s.managerLevel >= UPGRADE_UNLOCK_MANAGER_LV[key];
}

export const UPGRADE_MAX_LV: Record<UpgradeKey, number> = { battery: 20, pairer: 16, auto: 16, recharge: 30, profit: 24, luck: 30, order: 10, shelfEff: 40 };

export function levelOf(s: IncState, key: UpgradeKey): number {
  if (key === 'battery') return s.batteryLv;
  if (key === 'recharge') return s.rechargeLv;
  if (key === 'auto') return s.autoLv;
  if (key === 'pairer') return s.pairerLv;
  if (key === 'profit') return s.profitLv;
  if (key === 'order') return s.orderLv;
  if (key === 'shelfEff') return s.shelfEffLv;
  return s.luckLv;
}
function singleCost(_s: IncState, key: UpgradeKey, lv: number): number {
  // 升级价格曲线变陡：前期 Lv1~3 依然轻松买得起，后期升级需要新货盘的资金支撑，不再 10 分钟全满
  if (key === 'pairer') return lv === 0 ? 160 : lv <= 6 ? Math.round(160 * Math.pow(1.45, lv)) : Math.round(160 * Math.pow(1.45, 6) * Math.pow(1.6, lv - 6));
  if (key === 'auto') return lv === 0 ? 320 : lv <= 6 ? Math.round(320 * Math.pow(1.44, lv)) : Math.round(320 * Math.pow(1.44, 6) * Math.pow(1.58, lv - 6));
  if (key === 'battery') return Math.round(150 * Math.pow(1.52, lv));
  if (key === 'recharge') return Math.round(220 * Math.pow(1.46, lv));
  if (key === 'order') return Math.round(300 * Math.pow(1.45, lv));
  if (key === 'profit') return Math.round(260 * Math.pow(1.36, lv));
  if (key === 'shelfEff') return Math.round(240 * Math.pow(1.3, lv));
  return Math.round(280 * Math.pow(1.38, lv));
}

export function critInfo(s: IncState): { rate: number; mult: number } {
  if (s.profitLv <= 0) return { rate: 0, mult: 1 };
  const rate = Math.min(0.6, 0.1 + (s.profitLv - 1) * 0.025);
  const mult = s.profitLv >= 10 ? 3 : s.profitLv >= 4 ? 2 : 1.5;
  return { rate, mult };
}

/** 每个升级的说明文案与「下一质变节点」提示（写给玩家一眼看懂，制造非升不可的目标感） */
export function upgradeEffectInfo(s: IncState, key: UpgradeKey): { effect: string; nextUnlockText: string; highlight: boolean } {
  const lv = levelOf(s, key);
  if (key === 'auto') {
    const eff = lv === 0 ? '解锁后自动拆袋（每次 1 袋）' : `自动拆袋：每 ${(1 / autoRate(s)).toFixed(1)} 秒动作一次 × 每次 ${autoBagsPerAction(s)} 袋`;
    if (lv < 3) return { effect: eff, nextUnlockText: `🎯 Lv.3 双管拆袋：一次拆 2 袋（还差 ${3 - lv} 级）`, highlight: true };
    if (lv < 6) return { effect: eff, nextUnlockText: `🎯 Lv.6 三管狂拆：一次拆 3 袋（还差 ${6 - lv} 级）`, highlight: true };
    return { effect: eff, nextUnlockText: '⚡ 已解锁三管狂拆！继续升级提速', highlight: false };
  }
  if (key === 'pairer') {
    const eff = lv === 0 ? '解锁后自动帮你碰同色加袋' : `每 ${pairerInterval(s).toFixed(2)} 秒动作（每次处理 ${mechanicalActionsPerTurn(s)} 步）`;
    if (lv < 3) return { effect: eff, nextUnlockText: `🎯 Lv.3 智能摆阵：自动挪公仔凑三连！（还差 ${3 - lv} 级）`, highlight: true };
    if (lv < 10) return { effect: eff, nextUnlockText: `🎯 Lv.10 双爪齐碰：一次处理两步（还差 ${10 - lv} 级）`, highlight: false };
    return { effect: eff, nextUnlockText: '⚡ 智能摆阵+双爪已解锁！继续提速', highlight: false };
  }
  if (key === 'battery') {
    const cost = energyCostPerBag(s);
    const eff = `桶容量 +10/级（当前上限 ${maxEnergy(s)}）· 单袋耗活力 ${cost}`;
    if (lv < 5) return { effect: eff, nextUnlockText: `🎯 Lv.5 省电I：单袋能耗 2→1.8（还差 ${5 - lv} 级）`, highlight: true };
    if (lv < 10) return { effect: eff, nextUnlockText: `🎯 Lv.10 省电II：单袋能耗→1.5（还差 ${10 - lv} 级）`, highlight: true };
    if (lv < 15) return { effect: eff, nextUnlockText: `🎯 Lv.15 省电III：单袋能耗→1.2（还差 ${15 - lv} 级）`, highlight: false };
    if (lv < 20) return { effect: eff, nextUnlockText: `🎯 Lv.20 完美省电：单袋仅耗 1 活力（还差 ${20 - lv} 级）`, highlight: false };
    return { effect: eff, nextUnlockText: '⚡ 完美省电已满！每袋仅需 1 点活力', highlight: false };
  }
  if (key === 'recharge') {
    const cur = energyRegenPerSec(s);
    const eff = `每秒回能 +${cur.toFixed(2)}（升 1 级 +0.06/秒）`;
    return { effect: eff, nextUnlockText: `⚡ 回能越快机器转得越快！升 5 级达 ${(cur + 0.3).toFixed(2)}/s`, highlight: true };
  }
  if (key === 'order') {
    const eff = lv === 0 ? '当前只有 6/8 袋小套餐' : lv === 1 ? '已解锁 17 袋套餐' : lv < 4 ? '已淘汰 6 袋小穷单！最低 8 袋起' : lv < 6 ? '已解锁 30 袋豪横大单！' : '已解锁 45 袋端箱帝王单！';
    const nxt = lv < 1 ? '🎯 Lv.1 解锁 17 袋加量套餐（升 1 级！）' : lv < 2 ? '🎯 Lv.2 淘汰 6 袋小穷单！（升 1 级）' : lv < 4 ? `🎯 Lv.4 解锁 30 袋豪单（还差 ${4 - lv} 级）` : lv < 6 ? `🎯 Lv.6 解锁 45 袋帝王单（还差 ${6 - lv} 级）` : '⚡ 大单结构已拉满，高单占比提升中';
    return { effect: eff, nextUnlockText: nxt, highlight: lv < 2 };
  }
  if (key === 'profit') {
    const { rate, mult } = critInfo(s);
    const eff = lv === 0 ? '升级提升全场收入（金主暂未打赏）' : `收入+${lv * 10}% · 结单 ${Math.round(rate * 100)}% 概率暴击 ×${mult}`;
    const nxt = lv < 4 ? `🎯 Lv.4 暴击倍率升至 ×2（还差 ${4 - lv} 级）` : lv < 10 ? `🎯 Lv.10 暴击倍率升至 ×3（还差 ${10 - lv} 级）` : '⚡ 三倍暴击已解锁！继续提暴击率';
    return { effect: eff, nextUnlockText: nxt, highlight: lv < 4 };
  }
  if (key === 'luck') {
    const eff = `隐藏款与 SR 高货概率提升 Lv.${lv}`;
    const nxt = lv < 3 ? `🎯 Lv.3 每单保底至少 1 件高货上展示架！（还差 ${3 - lv} 级）` : '✅ 已解锁每单保底高货上展示架';
    return { effect: eff, nextUnlockText: nxt, highlight: lv < 3 };
  }
  const eff = `展柜租金 +${Math.round(s.shelfEffLv * 15)}%（永久收租）`;
  return { effect: eff, nextUnlockText: '持续升级放大私藏展柜收益', highlight: false };
}

export function upgradeQuote(s: IncState, key: UpgradeKey, mode: 1 | 10 | 'max'): { count: number; cost: number; maxed?: boolean; locked?: boolean } {
  if (!isUpgradeUnlocked(s, key)) return { count: 0, cost: singleCost(s, key, levelOf(s, key)), locked: true };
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
  if (q.locked || q.count <= 0 || s.cash < q.cost) return false;
  s.cash -= q.cost;
  s.totalUpgradesBought += q.count; // 累计升级次数：主播晋升的硬通货！
  for (let i = 0; i < q.count; i++) {
    if (key === 'battery') s.batteryLv++;
    else if (key === 'recharge') s.rechargeLv++;
    else if (key === 'auto') s.autoLv++;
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
  const seR = 0.0022 + s.luckLv * 0.00007;
  let isSE = Math.random() < seR;
  if (s.pitySe >= 190) isSE = true;
  else if (s.pitySe >= 110) isSE = Math.random() < 0.01 * (s.pitySe - 109);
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
export function energyReserveForMachine(s: { managerLevel: number; fame?: number }): number { return Math.round(maxEnergy(s) * 0.25); }
export function spawnBag(s: IncState, forceColor?: number, isAuto = false): SpawnResult {
  ensureCurrentOrder(s);
  const o = s.currentOrder;
  if (!o || o.queue <= 0) return emptySpawn({ outOfQueue: true });
  const emptySlots: number[] = [];
  for (let i = 0; i < BOARD_SLOTS; i++) if (!s.board[i]) emptySlots.push(i);
  if (emptySlots.length === 0) return emptySpawn({ boardFull: true });
  regenEnergy(s, Date.now());
  const eCost = energyCostPerBag(s);
  if (s.energy + 1e-9 < eCost) return emptySpawn({ noEnergy: true });
  // 自动拆袋机省电保护：拆完这袋若会跌破储备线（上限 25%）则歇工省电，把储备留给玩家手动拆
  if (isAuto && s.energy - eCost < energyReserveForMachine(s) - 1e-9) return emptySpawn({ noEnergy: true });

  s.energy = Math.max(0, Math.round((s.energy - eCost) * 1000) / 1000);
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

  let t = rollToy(s, o.seriesId); // 按顾客点单的系列出货！
  // 欧气品控 Lv.3 质变：每单保底至少 1 件高货摆上展示架（前 4 袋没出高货第 5 袋必补 SR）！
  if (s.luckLv >= 3 && o.rareRarities.length === 0 && o.opened >= 5 && t.rarity !== 'SP' && t.rarity !== 'SE' && t.rarity !== 'SR' && t.rarity !== 'M') {
    const srPool = (Object.values(TOY_MAP) as { id: string; name: string; series: SeriesId; rarity: string }[]).filter((x) => x.series === o.seriesId && x.rarity === 'SR');
    if (srPool.length > 0) {
      const pick = srPool[Math.floor(Math.random() * srPool.length)];
      t = { id: pick.id, name: pick.name, isMeme: false, rarity: 'SR', qIdx: 2 };
    }
  }
  const rec = s.toys[t.id] || (s.toys[t.id] = { copies: 0, star: 1, shards: 0, bestQ: t.qIdx });
  rec.copies++;
  if (!t.isMeme && t.qIdx > rec.bestQ) rec.bestQ = t.qIdx;
  const isNew = rec.copies === 1;
  if (t.rarity === 'SP') o.spInOrder++;
  if (t.rarity === 'SE') o.seInOrder++;

  // 高货（SR/SP/SE/名场面）不进对碰垫纸，直接摆上镜头展示架给直播间观众看！观众围观直接带来人气值！
  let energyGain = 0;
  if (isShowcaseRarity(t.rarity)) {
    if (t.rarity === 'SE') {
      energyGain = seEnergyRecover(s);
      s.energy = Math.round((s.energy + energyGain) * 100) / 100; // 直接注入活力，允许超充超过上限
      s.lastEnergyAt = Date.now();
    }
    const prevFameTier = fameTierIndex(s);
    const fameGain = fameForRarity(t.rarity);
    s.fame = (typeof s.fame === 'number' && Number.isFinite(s.fame) ? s.fame : 0) + fameGain;
    o.fameGainedInOrder = (o.fameGainedInOrder || 0) + fameGain;
    const newFameTier = fameTierIndex(s);
    const fameTierUpTitle = newFameTier > prevFameTier ? FAME_TIERS[newFameTier].title : undefined;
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
      wishHit, bonusAdded, fameGain, fameTierUpTitle, energyGain,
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
export const SAME_REWARD_MULT = 1.6; // 同款碰提成倍率
export const TRIPLE_REWARD_MULT = 2.8; // 三连大满贯提成倍率（一次消3只，另加拆2袋）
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
    const base = o.packPrice * 0.45 * profitMult(s) * comboMult;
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

/** 机械手单步智能动作：有对可碰优先碰（三连>同款>同色）；无对可碰且机械手 Lv.3+ 时自动「摆阵」挪同色公仔到听牌空位凑三连！ */
export function armSmartStep(s: IncState, combo = 0): { type: 'pair'; res: PairResult } | { type: 'move'; fromSlot: number; toSlot: number } | null {
  // 1) 桌面上已有成型三连：优先碰三连大满贯！
  const triples = findTripleLines(s);
  if (triples.length > 0) {
    const r = pairSlots(s, triples[0][0], triples[0][1], combo);
    if (r.ok) return { type: 'pair', res: r };
  }

  // 2) Lv.3+ 智能摆阵：宁可先忍住不碰普通对子，把第 3 只同色挪到听牌空位凑三连大满贯！
  if (s.pairerLv >= 3) {
    for (const line of BOARD_LINES) {
      const items = line.map((sl) => s.board[sl]);
      const emptyIdx = items.findIndex((x) => !x);
      if (emptyIdx < 0) continue;
      const others = items.filter(Boolean) as NonNullable<typeof items[number]>[];
      if (others.length !== 2 || others[0].color !== others[1].color) continue;
      const needColor = others[0].color;
      const targetSlot = line[emptyIdx];
      for (let fromSlot = 0; fromSlot < BOARD_SLOTS; fromSlot++) {
        if (line.includes(fromSlot)) continue;
        const cand = s.board[fromSlot];
        if (cand && cand.color === needColor) {
          const o = s.currentOrder;
          s.board[targetSlot] = { ...cand, slot: targetSlot };
          s.board[fromSlot] = null;
          if (o) o.lastActionAt = Date.now();
          return { type: 'move', fromSlot, toSlot: targetSlot };
        }
      }
    }
  }

  // 3) 无三连可碰/可摆：按普通优先级碰（同色同款 1.8x > 普通同色）
  const firstByColorId: Record<string, number> = {};
  const firstByColor: Record<number, number> = {};
  for (let i = 0; i < BOARD_SLOTS; i++) {
    const b = s.board[i];
    if (!b) continue;
    const key = `${b.color}:${b.id}`;
    if (firstByColorId[key] !== undefined) {
      const r = pairSlots(s, firstByColorId[key], i, combo);
      if (r.ok) return { type: 'pair', res: r };
    }
    if (firstByColor[b.color] !== undefined) {
      const r = pairSlots(s, firstByColor[b.color], i, combo);
      if (r.ok) return { type: 'pair', res: r };
    }
    if (firstByColorId[key] === undefined) firstByColorId[key] = i;
    if (firstByColor[b.color] === undefined) firstByColor[b.color] = i;
  }
  return null;
}

export interface MilestoneDef { id: string; title: string; reward: number; check: (s: IncState) => boolean; progress?: (s: IncState) => string }
export const INC_MILESTONES: MilestoneDef[] = [
  { id: 'm_order1', title: '完成第 1 单生意（结单发货）', reward: 40, check: (s) => s.ordersDone >= 1, progress: (s) => `${Math.min(1, s.ordersDone)}/1 单` },
  { id: 'm_pairer', title: '左栏购置「配对机械手」Lv.1', reward: 80, check: (s) => s.pairerLv >= 1, progress: (s) => (s.pairerLv >= 1 ? '已购置' : '点左栏 ¥160 购置') },
  { id: 'm_mg2', title: '累计升级 5 次，晋升主播 Lv.2', reward: 150, check: (s) => s.managerLevel >= 2, progress: (s) => `已升级 ${s.totalUpgradesBought}/5 次` },
  { id: 'm_auto', title: '购置「自动拆袋机」Lv.1', reward: 150, check: (s) => s.autoLv >= 1, progress: (s) => (s.autoLv >= 1 ? '已购置' : '点左栏 ¥320 购置') },
  { id: 'm_bat5', title: '电池扩容升 Lv.5（省电I：每袋 2→1.8 活力）', reward: 200, check: (s) => (s.batteryLv || 0) >= 5, progress: (s) => `电池 Lv.${s.batteryLv || 0}/5` },
  { id: 'm_pairer3', title: '机械手升 Lv.3 解锁「智能摆阵」', reward: 260, check: (s) => s.pairerLv >= 3, progress: (s) => `机械手 Lv.${s.pairerLv}/3` },
  { id: 'm_ocean', title: '授权解锁「深海果冻」新货盘', reward: 500, check: (s) => s.unlocked.includes('ocean'), progress: (s) => `授权金 ¥${fmtCN(Math.min(s.cash, INC_SERIES_MAP.ocean.unlockCost))}/${fmtCN(INC_SERIES_MAP.ocean.unlockCost)}` },
  { id: 'm_mg3', title: '累计升级 14 次，晋升主播 Lv.3', reward: 800, check: (s) => s.managerLevel >= 3, progress: (s) => `已升级 ${s.totalUpgradesBought}/14 次` },
  { id: 'm_fame_2', title: '人气值达到 650（淘汰 6 袋小单）', reward: 800, check: (s) => (s.fame || 0) >= 650, progress: (s) => `人气 ${Math.floor(s.fame || 0)}/650` },
  { id: 'm_mg5', title: '晋升主播 Lv.5（全场收益加成）', reward: 3000, check: (s) => s.managerLevel >= 5, progress: (s) => `主播 Lv.${s.managerLevel}/5` },
  { id: 'm_branch1', title: '开出第 1 家连锁分店（全场收益+80%）', reward: 8000, check: (s) => s.branches >= 1, progress: (s) => `${s.branches}/1` },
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
  s.energy = maxEnergy(s);
  s.lastEnergyAt = now;
  return { seconds: capped, gain };
}
