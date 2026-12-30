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
    settings: { soundOn: true, showHiddenModal: false, hapticsOn: true },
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
    if (s.currentOrder && typeof (s.currentOrder as unknown as { bagFee?: number }).bagFee !== 'number') s.currentOrder.bagFee = 0;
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
export const ENERGY_COST_PER_BAG = 2; // 基础每袋能耗 2 活力（电池升级每级平滑 -0.04，最低 1 点）
/** 单袋能耗：电池扩容每一级都实打实省电 -0.04（2.0 → Lv.5=1.8 → Lv.10=1.6 → Lv.15=1.4 → Lv.20=1.2 → Lv.25=1.0） */
/** 单袋能耗：电池扩容每一级省电 0.03（最低 0.8） */
export function energyCostPerBag(s: { batteryLv?: number }): number {
  const lv = s.batteryLv || 0;
  return Math.max(0.8, Math.round((2.0 - lv * 0.03) * 100) / 100);
}
/** 活力上限：开局仅 40（小桶），电池每级 +10，人气档与主播等级辅助加成 */
export function maxEnergy(s: { managerLevel: number; fame?: number; batteryLv?: number }): number {
  return 40 + (s.batteryLv || 0) * 10 + fameTierIndex(s) * 8 + (s.managerLevel - 1) * 4;
}
/** 自然时间回能速度：基础 0.35/s，极速快充每级 +0.042/s */
export function energyRegenPerSec(s: { managerLevel: number; fame?: number; rechargeLv?: number }): number {
  return Math.round((0.35 + (s.rechargeLv || 0) * 0.04 + fameTierIndex(s) * 0.015 + (s.managerLevel - 1) * 0.01) * 1000) / 1000;
}
/** 大隐藏回复活力（可超充注入）：随电池扩容提升 */
export function seEnergyRecover(s?: { batteryLv?: number }): number { return Math.round(14 + ((s && s.batteryLv) || 0) * 0.9); }
/** 自动拆袋机单袋能耗：Lv.6 节能电机 -10%，Lv.10 精密传动累计 -20% */
export function autoEnergyCost(s: { batteryLv?: number; autoLv?: number }): number {
  const mult = (s.autoLv || 0) >= 10 ? 0.8 : (s.autoLv || 0) >= 6 ? 0.9 : 1;
  return Math.round(energyCostPerBag(s) * mult * 1000) / 1000;
}
/** 按真实时间流逝补充活力：仅在低于桶上限时回复至桶上限；超充只由大隐藏/离线补充注入，避免时间回能灌满超充导致快充失效 */
export function regenEnergy(s: IncState, now = Date.now()): boolean {
  const cap = maxEnergy(s);
  const regenCap = cap;
  if (typeof s.energy !== 'number' || !Number.isFinite(s.energy)) s.energy = cap;
  const last = typeof s.lastEnergyAt === 'number' && Number.isFinite(s.lastEnergyAt) ? s.lastEnergyAt : now;
  const dt = Math.max(0, (now - last) / 1000);
  s.lastEnergyAt = now;
  if (dt <= 0 || s.energy >= regenCap - 1e-9) return false;
  const next = Math.min(regenCap, s.energy + energyRegenPerSec(s) * dt);
  const changed = next - s.energy > 1e-7;
  s.energy = next;
  return changed;
}
/**
 * 活力状态收益倍率（全程线性无平台期：活力占桶容比例 r → 效率 = 0.5 + 0.5r，最高 2.0）：
 * 空电 50% / 半桶 75% / 满桶 100% / 超充 150% 桶容 = 125% / 200% 桶容超充 = 150%……上不封顶早，活力每多 10% 收益效率就多 5%！
 */
export function stateYieldMult(s: IncState): number {
  const cap = maxEnergy(s);
  const r = Math.min(2.0, Math.max(0, s.energy / cap)); // 超充最多按 200% 桶容计入状态效率
  return Math.round((0.5 + 0.5 * r) * 1000) / 1000; // 空电 50% · 半桶 75% · 满桶 100% · 两倍超充 150%，窄带稳定
}
// ================= 手动回血：喊麦整活节奏小游戏 & 呼唤铃微回能（只回普通桶不灌超充，纯挂机/离线不受影响） =================
export const RHYTHM_COOLDOWN_MS = 450;
export const RHYTHM_ZONES = { perfectStart: 0.42, perfectEnd: 0.58, goodStart: 0.28, goodEnd: 0.72 } as const;

/** 整活各档基础回能预览（小桶前期回能占比高解决硬等；大桶后期占比低不抢电池/快充升级价值） */
export function rhythmGoodGain(s: IncState): number { return Math.round((1.2 + maxEnergy(s) * 0.02) * 10) / 10; }
export function rhythmPerfectGain(s: IncState, combo = 0): number { return Math.round((rhythmGoodGain(s) * 1.7 + Math.min(2, combo * 0.3)) * 10) / 10; }
export function rhythmGainPreview(s: IncState): { perfect: number; good: number; miss: number } {
  const good = rhythmGoodGain(s);
  const perfect = rhythmPerfectGain(s, 0);
  const miss = Math.max(0.8, Math.round(good * 0.4 * 10) / 10);
  return { perfect, good, miss };
}

export type RhythmGrade = 'perfect' | 'good' | 'miss' | 'cooldown' | 'full';
export function evaluateRhythmGrade(pos: number): 'perfect' | 'good' | 'miss' {
  const p = Math.max(0, Math.min(1, pos));
  if (p >= RHYTHM_ZONES.perfectStart && p <= RHYTHM_ZONES.perfectEnd) return 'perfect';
  if (p >= RHYTHM_ZONES.goodStart && p <= RHYTHM_ZONES.goodEnd) return 'good';
  return 'miss';
}

/** 喊麦整活点击回能：Perfect 攒连击加成、Good 保持连击、偏出清零但仍有保底回能 */
export function tryRhythmHit(s: IncState, pos: number, now = Date.now(), combo = 0): { ok: boolean; gain: number; grade: RhythmGrade; combo: number } {
  regenEnergy(s, now);
  const grade = evaluateRhythmGrade(pos);
  if (now - (s.lastRhythmAt || 0) < RHYTHM_COOLDOWN_MS - 1e-6) return { ok: false, gain: 0, grade: 'cooldown', combo };
  const cap = maxEnergy(s);
  if (s.energy >= cap - 0.01) return { ok: false, gain: 0, grade: 'full', combo };
  s.lastRhythmAt = now;
  const prev = rhythmGainPreview(s);
  let gain = prev.miss, nextCombo = 0;
  if (grade === 'perfect') { gain = rhythmPerfectGain(s, combo); nextCombo = combo + 1; }
  else if (grade === 'good') { gain = prev.good; nextCombo = combo; }
  const before = s.energy;
  s.energy = Math.round(Math.min(cap, s.energy + gain) * 100) / 100; // 不超过桶容，超充留给大隐藏
  s.lastEnergyAt = now; // 对齐自然回能基准时间，防止重复结算
  return { ok: true, gain: Math.round((s.energy - before) * 100) / 100, grade, combo: nextCombo };
}

export const BELL_CHAIN_WINDOW_MS = 3000; // 拍铃窗与续碰窗各 3 秒
export const BELL_CHAIN_GAIN_1 = 3; // 碰后 3 秒内拍铃回 +3 体力
export const BELL_CHAIN_GAIN_2 = 6; // 拍后继续手动碰升档后拍铃回 +6 体力（+6 封顶）

/** 当前碰后拍铃连携快照（纯读取，超时视为未激活） */
export function bellChainInfo(s: IncState, now = Date.now()): { active: boolean; ready: boolean; tier: 1 | 2; remainMs: number; gainIfRing: number } {
  const active = !!(s.bellChainUntil && now <= s.bellChainUntil);
  const tier: 1 | 2 = (s.bellChainTier || 1) >= 2 ? 2 : 1;
  return {
    active,
    ready: active && !!s.bellChainReady,
    tier,
    remainMs: active ? Math.max(0, (s.bellChainUntil || 0) - now) : 0,
    gainIfRing: tier === 2 ? BELL_CHAIN_GAIN_2 : BELL_CHAIN_GAIN_1,
  };
}

/** 玩家手动碰对成功时推进连携（机械手自动碰 byArm=true 不调用，保证挂机不刷拍铃体力） */
/** 玩家手动碰对成功时推进连携（仅手动碰触发！窗口内再碰才延时；拍铃本身绝不延时） */
export function advanceBellChainOnPair(s: IncState, now = Date.now()): void {
  const st = bellChainInfo(s, now);
  if (!st.active) {
    s.bellChainTier = 1; // 无窗口或超时断链：从 +3 档重新开启 3 秒窗
  } else if (!st.ready) {
    s.bellChainTier = 2; // 本窗已拍过铃且仍在原窗内再手动碰：才延时并升 +6（已 +6 保持 +6）
  }
  s.bellChainReady = true;
  s.bellChainUntil = now + BELL_CHAIN_WINDOW_MS;
}

/** 呼唤铃连携拍铃：只在窗口内且本窗未拍过时回体力（+3 或 +6，只回普通桶）；拍后不延时（bellChainUntil 保持不变） */
export function tryBellEnergy(s: IncState, now = Date.now()): { ok: boolean; gain: number; tier: number } {
  regenEnergy(s, now);
  const st = bellChainInfo(s, now);
  if (!st.ready) return { ok: false, gain: 0, tier: 0 };
  const gain = st.gainIfRing;
  const cap = maxEnergy(s);
  const before = s.energy;
  s.energy = Math.round(Math.min(cap, s.energy + gain) * 100) / 100;
  s.lastEnergyAt = now;
  // 关键规则：拍铃后只标记本窗已拍，绝不修改 bellChainUntil（不再延时）
  s.bellChainReady = false;
  s.bellChainLastGainAt = now;
  return { ok: true, gain: Math.round((s.energy - before) * 100) / 100, tier: gain };
}

// ================= 机械手自动拍铃（pairer Lv.5 解锁）：碰对后自动拍铃回 +3 普通桶 =================
export const AUTO_BELL_UNLOCK_LV = 5;
export const AUTO_BELL_COOLDOWN_MS = 5000; // 内置最短拍铃间隔：双爪连碰最多每 5s 拍一次，理论回能上限 +0.6/s，给快充与手动连携留空间
export const AUTO_BELL_GAIN = 3;

/**
 * 机械手自动拍铃：仅在 pairerLv ≥ 5、冷却已结束、且活力未充满（满桶不空拍不耗冷却）时触发。
 * 只回普通桶（不灌超充），完全不读写 bellChain* 字段——不抢占也不改写玩家的手动黄绿条连携窗口。
 */
export function tryArmAutoBell(s: IncState, now = Date.now()): { ok: boolean; gain: number } {
  if ((s.pairerLv || 0) < AUTO_BELL_UNLOCK_LV) return { ok: false, gain: 0 };
  if (now - (s.lastAutoBellAt || 0) < AUTO_BELL_COOLDOWN_MS) return { ok: false, gain: 0 };
  regenEnergy(s, now);
  const cap = maxEnergy(s);
  if (s.energy >= cap - 0.05) return { ok: false, gain: 0 }; // 满桶不空拍、不更新冷却
  const before = s.energy;
  s.energy = Math.round(Math.min(cap, s.energy + AUTO_BELL_GAIN) * 100) / 100;
  s.lastEnergyAt = now;
  s.lastAutoBellAt = now;
  return { ok: true, gain: Math.round((s.energy - before) * 100) / 100 };
}

/** 新手引导拍铃练习专用：若当前铃未处于可拍状态则点亮一个满 3 秒 +3 练习窗，保证新手不因手慢错过窗口而卡死引导 */
export function ensureBellChainForTutorial(s: IncState, now = Date.now()): void {
  if (!bellChainInfo(s, now).ready) {
    s.bellChainTier = 1;
    s.bellChainReady = true;
    s.bellChainUntil = now + BELL_CHAIN_WINDOW_MS;
  }
}

export function queuePreviewCap(s: IncState): number { return fameTierInfo(s).queueCap; }

// ================= 速率与倍率 =================
// 分店加成：每家分店全店收益 +20%（加算：1 + 0.2×分店数，共享基础收益池，不滚雪球失控）
export const MAX_BRANCHES = 8;
export function branchMult(s: IncState): number { return 1 + (s.branches || 0) * 0.2; }
// 自动拆袋速度（袋/秒）：每次动作稳定拆 1 袋，Lv1 0.36袋/秒（2.8秒一袋看得清），每级线性 +0.06 袋/秒，Lv16 1.26袋/秒，永不撞顶
export function autoRate(s: IncState): number { return s.autoLv === 0 ? 0 : Math.round((0.3 + s.autoLv * 0.042) * 1000) / 1000; }
export function autoBagsPerAction(_s: IncState): number { return 1; }
// 机械手质变节点：Lv.10 起双爪每次动作处理 2 步！
export function mechanicalActionsPerTurn(s: IncState): number { return s.pairerLv >= 10 ? 2 : 1; }
// 机械手碰对间隔：Lv1 4.6s/次，每级 ×0.98 平缓提速，下限 2.2s（双爪最密每步也 ≥1.1s，全程看得清动作与配对特效）
export function pairerInterval(s: IncState): number { return s.pairerLv === 0 ? Infinity : Math.max(2.2, Math.round(4.6 * Math.pow(0.98, s.pairerLv - 1) * 100) / 100); }
// 订单收入倍率（底金、配对提成、小费、散件折算共享）
export function managerMult(s: IncState): number { return 1 + (s.managerLevel - 1) * 0.15; } // 主播每级全场收益+15%（稳健爬升）
/** 常驻全店收益基础池：金主、电池、快充的确定性收益统一加在这里，订单各分项与店租同比例放大，收入结构永不崩坏 */
export function baseIncomeMult(s: IncState): number { return 1 + s.profitLv * 0.018 + (s.batteryLv || 0) * 0.022 + (s.rechargeLv || 0) * 0.02 + (s.luckLv || 0) * 0.016; }
export function fameOrderMult(s: IncState): number { return fameTierInfo(s).orderMult || 1; } // 人气平台订单分成（只作用于订单，店租走独立收租线）
export function profitMult(s: IncState): number { return baseIncomeMult(s) * fameOrderMult(s) * branchMult(s) * managerMult(s) * roomDecorMult(s); }
export function shelfEffMult(s: IncState): number { return (1 + s.shelfEffLv * 0.15 + decorFameSum(s) * 0.002) * baseIncomeMult(s) * fameOrderMult(s) * branchMult(s) * managerMult(s); } // 店租共享人气曝光加成，不随订单膨胀被稀释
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
type ShelfGroup = { items: ShelfSlotInfo[]; count: number; cap: number; synergy: number; synergyText: string; ratePerSec: number };
type ShelfCacheEntry = { ver: number; multKey: string; group: ShelfGroup };
export function getShelfSlots(s: IncState): ShelfGroup {
  const st = s as IncState & { __toysVer?: number; __shelfCache?: ShelfCacheEntry };
  const ver = st.__toysVer || 0;
  const multKey = `${s.shelfEffLv}|${s.branches || 0}|${s.managerLevel}|${decorFameSum(s)}`;
  if (st.__shelfCache && st.__shelfCache.ver === ver && st.__shelfCache.multKey === multKey) return st.__shelfCache.group;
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
  const ratePerSec = top.reduce((a, b) => a + b.rate, 0) * shelfEffMult(s) * synergy;
  const group: ShelfGroup = { items: top, count: top.length, cap: slotCount(s), synergy, synergyText, ratePerSec };
  Object.defineProperty(st, '__shelfCache', { value: { ver, multKey, group }, writable: true, configurable: true, enumerable: false });
  return group;
}

export function shelfIncomePerSec(s: IncState): number {
  return getShelfSlots(s).ratePerSec;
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
    bagFee: 0,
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

// 主播晋升规则：主播经验制（买 1 次升级 = 5 经验，结 1 单 = 2 经验）——升级全满也可靠结单继续晋升，彻底杜绝死锁
export function promotionXp(s: { totalUpgradesBought: number; ordersDone: number; xpBonus?: number }): number {
  return (s.totalUpgradesBought || 0) * 5 + (s.ordersDone || 0) * 2 + (s.xpBonus || 0);
}
/** 结单额外主播经验（在基础 +2/单 之外记入 xpBonus）：开更高级货盘、更大盘的单给更多经验，消除后期开大单与开小单经验一样的卡级墙 */
export function orderBonusXp(baseBags: number, packPrice: number): number {
  return Math.max(0, Math.round(2 + 0.5 * Math.max(0, baseBags) + 0.8 * Math.sqrt(Math.max(0, packPrice))));
}
export function upgradeCountForNextManagerLevel(managerLevel: number): number {
  // 返回「从该等级晋升到下一级」所需累计主播经验阈值：平滑缓增，约 2.5～3 小时纯在线可满级 Lv.15
  const table: Record<number, number> = { 1: 50, 2: 130, 3: 245, 4: 370, 5: 600, 6: 900, 7: 1350, 8: 1900, 9: 2550, 10: 3350, 11: 4400, 12: 5200, 13: 6100, 14: 7300 };
  return table[managerLevel] ?? 7300;
}
export function managerProgressToNext(s: IncState): { cur: number; need: number; totalNeed: number } {
  const totalNeed = upgradeCountForNextManagerLevel(s.managerLevel);
  const prevNeed = s.managerLevel <= 1 ? 0 : upgradeCountForNextManagerLevel(s.managerLevel - 1);
  const xp = promotionXp(s);
  return { cur: Math.max(0, xp - prevNeed), need: Math.max(1, totalNeed - prevNeed), totalNeed };
}
export function promotionCashGift(s: IncState, nextManagerLevel: number): number {
  const pMax = Math.max(...s.unlocked.map((id) => INC_SERIES_MAP[id]?.packPrice || 10));
  return Math.round(pMax * (12 + nextManagerLevel * 5)); // 晋升红包更实在：拿下来通常能再买 1～3 级升级
}
/** 检查并执行主播晋升（购买升级后或主循环调用），返回晋升事件列表 */
export function checkManagerPromotions(s: IncState): { level: number; gift: number; unlockedNames: string[] }[] {
  const out: { level: number; gift: number; unlockedNames: string[] }[] = [];
  for (let guard = 0; guard < 20; guard++) {
    if (s.managerLevel >= 15) break;
    const needTotal = upgradeCountForNextManagerLevel(s.managerLevel);
    if (promotionXp(s) < needTotal) break;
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

export function orderPlatformSubsidyMult(s: IncState): number { return s.preferSeriesId === 'all' ? 2 : 1; } // 随机点单享平台推流：订单税前结算整体 ×2
export function orderFameMult(s: IncState): number { return s.preferSeriesId === 'all' ? 1.35 : 1; } // 随机点单享平台推流：人气获取 +35%
export function orderBaseFee(s: IncState, o: CustomerOrder): number {
  const tier = ORDER_TIERS[o.tierIdx] || ORDER_TIERS[1];
  return o.packPrice * o.baseBags * tier.feeMult * 0.45 * profitMult(s) * orderPlatformSubsidyMult(s);
}
export function orderTip(s: IncState, o: CustomerOrder): number {
  const base = orderBaseFee(s, o);
  const heatBonus = Math.max(0, ((typeof o.heatAtStart === 'number' ? o.heatAtStart : 1) - 0.5)) * 0.16;
  const rate = 0.16 + 0.006 * o.pairs + 0.0025 * (o.bonusCap - o.bonusLeft) + o.tierIdx * 0.03 + heatBonus + o.tipBonus + fameTierInfo(s).tipAdd;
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
  return boardCount * o.packPrice * 0.1 * profitMult(s) * orderPlatformSubsidyMult(s);
}
/** 本单预计结单总收入（实时显示在订单小票上，随碰对/加拆/出货跳动上涨） */
export function orderEstimatedTotal(s: IncState): number {
  const o = s.currentOrder;
  if (!o) return 0;
  const bc = s.board.filter(Boolean).length;
  return orderBaseFee(s, o) + (o.bagFee || 0) + o.pairCash + orderTip(s, o) + orderLeftoverValue(s, o, bc) + orderShowcaseBonus(s, o);
}

/** 若满足结单条件（本单袋拆完 且 桌面无对可碰 且 过了缓冲期）则结单发货入账，返回结算小票 */
export function tryFinishOrder(s: IncState, now = Date.now()): OrderSummary | null {
  const o = s.currentOrder;
  if (!o || o.queue > 0) return null;
  if (now - o.lastActionAt < SETTLE_BUFFER_MS) return null;
  if (findPairOnBoard(s)) return null;

  const bc = s.board.filter(Boolean).length;
  const baseFee = orderBaseFee(s, o);
  const bagFee = o.bagFee || 0;
  const pairCash = o.pairCash;
  const tip = orderTip(s, o);
  const leftover = orderLeftoverValue(s, o, bc);
  const showcaseBonus = orderShowcaseBonus(s, o);
  const preCrit = baseFee + bagFee + pairCash + tip + leftover + showcaseBonus;
  const { rate: critRate, mult: critMultVal } = critInfo(s);
  const isCrit = critRate > 0 && Math.random() < critRate;
  const critMult = isCrit ? critMultVal : 1;
  const total = preCrit * critMult;

  s.cash += total;
  s.totalEarned += total;
  s.ordersDone++;
  s.xpBonus = (s.xpBonus || 0) + orderBonusXp(o.baseBags, o.packPrice); // 按本单档次与货盘包价额外加主播经验
  s.lastOrderSummary = {
    customerName: o.customerName, avatar: o.avatar, packLabel: o.packLabel,
    baseFee, bagFee, pairCash, tip, leftover, showcaseBonus, fameGained: o.fameGainedInOrder || 0, critMult,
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
// ================= 每秒进账估算：沙盒克隆体真引擎快进模拟 =================
// 不用脆弱的经验公式硬凑：直接在深拷贝状态上用固定种子同步快进真实引擎，自动涵盖活力效率、加拆、摆阵、满桌、人气权重、提成倍率等全部机制。
// 暴击用「税前小票均值 × 期望暴击倍率」消除抽样方差；同步 try/finally 恢复 Date.now 与 Math.random，不污染玩家存档与全局随机流。

export const OFFLINE_EFFICIENCY = 0.87; // 离线收益按同等挂机效率的 85% 发放

function mulberry32Engine(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 构造正交分层顾客序列（M=60 单，60 可被 1~6 任意货盘数整除）：
 * 1) 每个货盘恰好出现 60/pool.length 次（消除整数名额偏差）；
 * 2) 在每个货盘内部单独按人气档权重分层分配套餐并打乱（消除「贵袋价搭配大套餐」的相关性偏差）；
 * 3) 同系列内袋价恒定，所有收入项对 packPrice 严格线性，因此 60 单均值即长期期望无偏估计。 */
const SIM_TARGET_ORDERS = 60;
function buildOrthogonalRoster(s: IncState): { tierIdx: number; seriesId: SeriesId; wishColor: number }[] {
  const ws = tierWeights(s);
  const totW = ws.reduce((a, b) => a + b, 0) || 1;
  const specified = s.preferSeriesId && s.preferSeriesId !== 'all' && s.unlocked.includes(s.preferSeriesId);
  const pool = (specified ? [s.preferSeriesId as SeriesId] : (s.unlocked && s.unlocked.length ? s.unlocked : ['forest'])) as SeriesId[];
  const prng = mulberry32Engine(4242007);
  const shuffle = <T,>(arr: T[]): T[] => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(prng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  };
  // 按「组」排列：每组 pool.length 个位置分给不同系列，先排系列位再填各系列专属分层档位队列
  const perSeriesCount = SIM_TARGET_ORDERS / pool.length; // 整数
  const tierQueues: Record<string, number[]> = {};
  for (const sid of pool) {
    const tiersForS: number[] = [];
    let acc = 0, idx = 0;
    for (let k = 0; k < perSeriesCount; k++) {
      const target = ((k + 0.5) / perSeriesCount) * totW;
      while (idx < ORDER_TIERS.length - 1 && acc + ws[idx] < target) { acc += ws[idx]; idx++; }
      tiersForS.push(ws[idx] > 0 ? idx : Math.max(0, ws.findIndex((w) => w > 0)));
    }
    tierQueues[sid] = shuffle(tiersForS);
  }
  const out: { tierIdx: number; seriesId: SeriesId; wishColor: number }[] = [];
  // 组间顺序也打散，避免时间上先全是某系列
  const groupOrder: number[] = [];
  for (let g = 0; g < perSeriesCount; g++) groupOrder.push(g);
  const shuffledGroups = shuffle(groupOrder);
  for (const g of shuffledGroups) {
    const block: { tierIdx: number; seriesId: SeriesId; wishColor: number }[] = pool.map((sid, si) => ({
      tierIdx: tierQueues[sid].pop()!,
      seriesId: sid,
      wishColor: (g * 3 + si) % INC_COLORS.length,
    }));
    out.push(...shuffle(block));
  }
  return out;
}

export function simulateIdleIncome(s: IncState, _simSecondsHint = 0, seed = 20261229): { orderPS: number; shelfPS: number; totalPS: number } {
  if (s.autoLv <= 0) return { orderPS: 0, shelfPS: shelfIncomePerSec(s), totalPS: shelfIncomePerSec(s) };
  const clone: IncState = JSON.parse(JSON.stringify(s));
  const origNow = Date.now;
  const origRandom = Math.random;
  let simNow = 1_800_000_000_000;
  Date.now = () => simNow;
  Math.random = mulberry32Engine(seed);
  try {
    clone.lastEnergyAt = simNow;
    const roster = buildOrthogonalRoster(clone);
    let rosterIdx = 0;
    clone.nextQueue = [];
    clone.orderCooldownUntil = 0;
    clone.currentOrder = null;
    const startNextDetOrder = () => {
      const r = roster[rosterIdx++ % roster.length];
      const tier = ORDER_TIERS[r.tierIdx] || ORDER_TIERS[1];
      const nextP = makeOrderFromPreview(clone, { name: '预估', avatar: '📦', tierIdx: r.tierIdx, seriesId: r.seriesId, heat: 1 }, r.wishColor);
      void tier;
      clone.currentOrder = nextP;
    };
    startNextDetOrder();
    const fixedFame = clone.fame || 0; // 锁定当前人气档：与离线只结算现金不涨人气的口径完全一致
    let shelfSamples = shelfIncomePerSec(clone), shelfSampleCount = 1;
    const dt = 0.25;
    const maxSteps = Math.round(14400 / dt); // 安全上限 4 小时模拟时长，防极端异常卡死
    let autoAcc = 0, pairAcc = 0, preCritSum = 0, doneOrders = 0, elapsedSec = 0;
    const cr = critInfo(clone);
    for (let i = 0; i < maxSteps; i++) {
      simNow += dt * 1000;
      elapsedSec += dt;
      const nowMs = simNow;
      regenEnergy(clone, nowMs);
      clone.fame = fixedFame;
      if (!clone.currentOrder && nowMs >= clone.orderCooldownUntil) startNextDetOrder();

      if (clone.currentOrder) {
        if (clone.autoLv > 0) {
          autoAcc += autoRate(clone) * dt;
          let turns = 0;
          while (autoAcc >= 1 && turns < 4) {
            autoAcc -= 1; turns++;
            let did = false;
            const perTurn = autoBagsPerAction(clone);
            for (let k = 0; k < perTurn; k++) {
              const res = spawnBag(clone, undefined, true);
              if (res.placed || res.onShowcase) did = true; else break;
            }
            if (!did) { autoAcc = 0; break; }
          }
        }
        if (clone.pairerLv > 0) {
          pairAcc += dt;
          const interval = pairerInterval(clone);
          if (pairAcc >= interval) {
            const turns = mechanicalActionsPerTurn(clone);
            let acted = false;
            for (let t = 0; t < turns; t++) {
              const step = armSmartStep(clone, clone.currentOrder.pairs);
              if (!step) break;
              acted = true;
            }
            pairAcc = acted ? 0 : interval * 0.5;
          }
        }
        tickQueueHeat(clone, dt);
        if ((i + 1) % 600 === 0) { shelfSamples += shelfIncomePerSec(clone); shelfSampleCount++; }
        const sum = tryFinishOrder(clone, nowMs);
        if (sum) { preCritSum += sum.critMult > 0 ? sum.total / sum.critMult : sum.total; doneOrders++; }
      }
      if (doneOrders >= SIM_TARGET_ORDERS) break;
    }
    const expCritMult = 1 + cr.rate * (cr.mult - 1);
    const orderPS = (preCritSum / Math.max(1, elapsedSec)) * expCritMult;
    shelfSamples += shelfIncomePerSec(clone); shelfSampleCount++;
    const shelfPS = shelfSamples / shelfSampleCount;
    return { orderPS, shelfPS, totalPS: orderPS + shelfPS };
  } finally {
    Date.now = origNow;
    Math.random = origRandom;
  }
}

let estCache: { realAt: number; sig: string; orderPS: number; shelfPS: number; totalPS: number } | null = null;
function estimateSignature(s: IncState): string {
  return [
    s.autoLv, s.pairerLv, s.batteryLv || 0, s.rechargeLv || 0, s.profitLv, s.luckLv, s.managerLevel, s.branches || 0,
    s.preferSeriesId || 'all', s.seriesId, (s.unlocked || []).join(','), fameTierIndex(s), levelOf(s, 'shelfEff') || 0,
    (s.decorOwned || []).length,
  ].join('|');
}

/** 订单每秒进账估算（用于顶栏展示与离线收益：SWR 缓存模式，有缓存立即返回、后台异步重算，绝不阻塞渲染帧） */
function refreshEstimateAsync(s: IncState, sig: string): void {
  if (estRefreshing) return;
  estRefreshing = true;
  const snapshot = JSON.parse(JSON.stringify(s)) as IncState;
  setTimeout(() => {
    try {
      const r = simulateIdleIncome(snapshot, 0, 20261229);
      estCache = { realAt: Date.now(), sig, ...r };
    } finally {
      estRefreshing = false;
    }
  }, 0);
}
let estRefreshing = false;

export function estimatePairPerSec(s: IncState): number {
  if (s.autoLv <= 0) return 0;
  const sig = estimateSignature(s);
  const realNow = Date.now();
  if (!estCache) {
    const r = simulateIdleIncome(s, 0, 20261229);
    estCache = { realAt: realNow, sig, ...r };
    return estCache.orderPS;
  }
  if (estCache.sig !== sig || realNow - estCache.realAt > 5000) refreshEstimateAsync(s, sig);
  return estCache.orderPS;
}
export function bagIncomePerSec(s: IncState): number { return estimatePairPerSec(s); }
export function totalIncomePerSec(s: IncState): number {
  if (s.autoLv <= 0) return shelfIncomePerSec(s);
  const orderPS = estimatePairPerSec(s); // SWR 缓存
  const sig = estimateSignature(s);
  if (estCache && estCache.sig === sig) return estCache.totalPS;
  return orderPS + shelfIncomePerSec(s);
}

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

export const UPGRADE_MAX_LV: Record<UpgradeKey, number> = { battery: 40, pairer: 28, auto: 28, recharge: 50, profit: 40, luck: 50, order: 10, shelfEff: 40 };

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
  if (key === 'pairer') return lv === 0 ? 160 : Math.round(160 * Math.pow(1.78, lv));
  if (key === 'auto') return lv === 0 ? 320 : Math.round(320 * Math.pow(1.62, lv));
  if (key === 'battery') return Math.round(150 * Math.pow(1.58, lv));
  if (key === 'recharge') return Math.round(180 * Math.pow(1.58, lv));
  if (key === 'order') return Math.round(300 * Math.pow(1.45, lv));
  if (key === 'profit') return Math.round(260 * Math.pow(1.58, lv));
  if (key === 'shelfEff') return Math.round(240 * Math.pow(1.3, lv));
  return Math.round(280 * Math.pow(1.55, lv));
}

export function critInfo(s: IncState): { rate: number; mult: number } {
  if (s.profitLv <= 0) return { rate: 0, mult: 1 };
  const rate = Math.min(0.3, Math.round((0.05 + (s.profitLv - 1) * 0.01) * 1000) / 1000);
  const mult = s.profitLv >= 10 ? 2 : s.profitLv >= 4 ? 1.8 : 1.5;
  return { rate, mult };
}

/** 每个升级的说明文案与「下一质变节点」提示（写给玩家一眼看懂，制造非升不可的目标感） */
export function upgradeEffectInfo(s: IncState, key: UpgradeKey): { effect: string; nextUnlockText: string; highlight: boolean } {
  const lv = levelOf(s, key);
  if (key === 'auto') {
    const eff = lv === 0 ? '解锁后自动拆袋（约每 2.9s 拆 1 袋）' : `每 ${(1 / autoRate(s)).toFixed(1)}s 自动拆 1 袋 · 单袋耗 ${autoEnergyCost(s).toFixed(2)} 电`;
    if (lv < 6) return { effect: eff, nextUnlockText: `🎯 Lv.6 节能电机：自动能耗 -10%（还差 ${6 - lv} 级）`, highlight: true };
    if (lv < 10) return { effect: eff, nextUnlockText: `🎯 Lv.10 精密传动：自动能耗累计 -20%（还差 ${10 - lv} 级）`, highlight: true };
    return { effect: eff, nextUnlockText: lv >= UPGRADE_MAX_LV.auto ? '⚡ 已满级' : '⚡ 节能与精密传动已解锁，持续提速', highlight: false };
  }
  if (key === 'pairer') {
    const bellTag = lv >= AUTO_BELL_UNLOCK_LV ? ' · 自动拍铃+3⚡' : '';
    const eff = lv === 0 ? '解锁自动碰对，机械手提成倍率可累积' : `每 ${pairerInterval(s).toFixed(2)}s 碰 ${mechanicalActionsPerTurn(s)} 步 · 提成 ×${Math.pow(1.065, lv).toFixed(2)}${bellTag}`;
    if (lv < 3) return { effect: eff, nextUnlockText: `🎯 Lv.3 智能摆阵：自动挪公仔凑三连！（还差 ${3 - lv} 级）`, highlight: true };
    if (lv < AUTO_BELL_UNLOCK_LV) return { effect: eff, nextUnlockText: `🎯 Lv.${AUTO_BELL_UNLOCK_LV} 自动拍铃：机械手碰对后自动拍铃回体力！（还差 ${AUTO_BELL_UNLOCK_LV - lv} 级）`, highlight: true };
    if (lv < 10) return { effect: eff, nextUnlockText: `🎯 Lv.10 双爪齐碰：一次处理 2 步（还差 ${10 - lv} 级）`, highlight: true };
    return { effect: eff, nextUnlockText: lv >= UPGRADE_MAX_LV.pairer ? '⚡ 已满级' : '⚡ 自动拍铃已解锁 · 每级提成独立 ×1.065 继续提速', highlight: false };
  }
  if (key === 'battery') {
    const eff = `全店收益 +${(lv * 2.2).toFixed(1)}% · 桶容 ${maxEnergy(s)} · 单袋省电 · 回血提升`;
    return { effect: eff, nextUnlockText: `🔋 每级全店收益 +2.2%，同时扩桶、省电、大隐藏多回血`, highlight: true };
  }
  if (key === 'recharge') {
    const eff = `全店收益 +${(lv * 2.0).toFixed(1)}% · 每秒回能 +${energyRegenPerSec(s).toFixed(2)}`;
    return { effect: eff, nextUnlockText: `⚡ 每级全店收益 +2.0%，回能更快活力更满、状态效率更高`, highlight: true };
  }
  if (key === 'profit') {
    const { rate, mult } = critInfo(s);
    const eff = lv === 0 ? '升级提升全场收入（金主暂未打赏）' : `全店收益+${(lv * 1.8).toFixed(1)}% · 结单 ${Math.round(rate * 100)}% 暴击 ×${mult}`;
    const nxt = lv < 4 ? `🎯 Lv.4 暴击倍率升至 ×1.8（还差 ${4 - lv} 级）` : lv < 10 ? `🎯 Lv.10 暴击倍率升至 ×2（还差 ${10 - lv} 级）` : '⚡ 双倍暴击已解锁！继续提升收入与暴击率';
    return { effect: eff, nextUnlockText: nxt, highlight: lv < 4 };
  }
  if (key === 'luck') {
    const softStart = Math.max(20, Math.round(105 - lv * 2.2));
    const eff = `全店+1.6% · 人气+8% · 软保底${softStart}袋`;
    const nxt = lv < 3 ? `🎯 Lv.3 每单保底高货上展示架（还差 ${3 - lv} 级）` : lv < 30 ? `🍀 欧气越高大隐藏越多，回血与活力效率越猛` : `🍀 大隐藏高频炸场中！`;
    return { effect: eff, nextUnlockText: nxt, highlight: lv < 3 };
  }
  return { effect: '', nextUnlockText: '', highlight: false };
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
export function branchCost(branches: number): number { return Math.round(80000 * Math.pow(2.6, branches)); }
export function buyBranch(s: IncState): boolean {
  if ((s.branches || 0) >= MAX_BRANCHES) return false;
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

const TOY_POOL_CACHE: Record<string, { id: string; name: string }[]> = {};
function getToyPool(sid: SeriesId, rarity: string): { id: string; name: string }[] {
  const key = `${sid}:${rarity}`;
  let pool = TOY_POOL_CACHE[key];
  if (!pool) {
    pool = (Object.values(TOY_MAP) as { id: string; name: string; series: SeriesId; rarity: string }[]).filter((t) => t.series === sid && t.rarity === rarity);
    TOY_POOL_CACHE[key] = pool;
  }
  return pool;
}

function rollToy(s: IncState, sid: SeriesId): { id: string; name: string; isMeme: boolean; rarity: string; qIdx: number } {
  if (Math.random() < 0.05) {
    const memes = Object.values(MEME_MAP_INC);
    const m = memes[Math.floor(Math.random() * memes.length)];
    s.stats.memeCount++;
    return { id: m.id, name: m.name, isMeme: true, rarity: 'M', qIdx: 2 };
  }
  s.pitySe++;
  // 欧气品控核心联动：提升 SE 自然概率 + 大幅提前软/硬保底起点与斜率！低欧气约 125 袋一只 SE，满欧气约 55 袋一只（翻倍以上）！
  // 同时 SR 权重只温和 +1%/级，避免把普通配对公仔过度抽走导致垫纸没对可碰（杜绝「越欧越赚越少」的悖论）。
  const seR = 0.0025 + s.luckLv * 0.00012;
  const softStart = Math.max(20, Math.round(105 - s.luckLv * 2.2));
  const hardCap = Math.max(65, Math.round(185 - s.luckLv * 3.2));
  const softSlope = 0.016 + s.luckLv * 0.00035;
  let isSE = Math.random() < seR;
  if (s.pitySe >= hardCap) isSE = true;
  else if (s.pitySe >= softStart) isSE = Math.random() < softSlope * (s.pitySe - softStart + 1);
  let rarity = 'N';
  if (isSE) { rarity = 'SE'; s.pitySe = 0; }
  else if (Math.random() < 0.006 + s.luckLv * 0.00018) rarity = 'SP';
  else {
    const base = SERIES_WEIGHTS[sid] || [68, 24, 8];
    rarity = (['N', 'R', 'SR'] as const)[pickIdx([base[0], base[1], base[2] * (1 + s.luckLv * 0.01)])];
  }
  const pool = getToyPool(sid, rarity);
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
/** 半桶充沛线（活力达到桶容 50% 时收益效率接近满值） */
export function energyReserveForMachine(s: { managerLevel: number; fame?: number; autoLv?: number }): number {
  return Math.round(maxEnergy(s) * 0.5);
}
export function spawnBag(s: IncState, forceColor?: number, isAuto = false): SpawnResult {
  ensureCurrentOrder(s);
  const o = s.currentOrder;
  if (!o || o.queue <= 0) return emptySpawn({ outOfQueue: true });
  const emptySlots: number[] = [];
  for (let i = 0; i < BOARD_SLOTS; i++) if (!s.board[i]) emptySlots.push(i);
  if (emptySlots.length === 0) return emptySpawn({ boardFull: true });
  regenEnergy(s, Date.now());
  const eCost = isAuto ? autoEnergyCost(s) : energyCostPerBag(s);
  // 软活力经济：电量扣到 0 为止但绝不硬卡拆袋，活力高低只决定本袋出货金与碰对提成的状态效率
  s.energy = Math.max(0, Math.round((s.energy - eCost) * 1000) / 1000);
  o.queue--;
  o.opened++;
  s.lifetimeBags++;
  o.lastActionAt = Date.now();
  o.bagFee = (typeof o.bagFee === 'number' ? o.bagFee : 0) + o.packPrice * 0.5 * profitMult(s) * stateYieldMult(s) * orderPlatformSubsidyMult(s);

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
    const srPool = getToyPool(o.seriesId, 'SR');
    if (srPool.length > 0) {
      const pick = srPool[Math.floor(Math.random() * srPool.length)];
      t = { id: pick.id, name: pick.name, isMeme: false, rarity: 'SR', qIdx: 2 };
    }
  }
  const rec = s.toys[t.id] || (s.toys[t.id] = { copies: 0, star: 1, shards: 0, bestQ: t.qIdx });
  rec.copies++;
  if (!t.isMeme && t.qIdx > rec.bestQ) rec.bestQ = t.qIdx;
  const stVer = s as IncState & { __toysVer?: number };
  if (!Object.prototype.hasOwnProperty.call(stVer, '__toysVer')) Object.defineProperty(stVer, '__toysVer', { value: 1, writable: true, configurable: true, enumerable: false });
  else stVer.__toysVer = (stVer.__toysVer || 0) + 1;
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
    const fameGain = Math.round(fameForRarity(t.rarity) * orderFameMult(s) * (1 + (s.luckLv || 0) * 0.08) * 100) / 100;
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
export const SAME_REWARD_MULT = 1.5; // 同款碰提成倍率
export const TRIPLE_REWARD_MULT = 2.5; // 三连大满贯提成倍率（一次消3只，另加拆2袋）
export const TRIPLE_TIP_BONUS = 0.04; // 三连大满贯给本单小费加成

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

export function pairSlots(s: IncState, slotA: number, slotB: number, combo = 0, byArm = false): PairResult {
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
    const comboMult = 1 + Math.min(0.6, (o.pairs - 1) * 0.025);
    const armBonus = byArm ? Math.pow(1.065, s.pairerLv) : 1; // 机械手专属提成独立倍率：每级 ×1.065（稳定成长且保持小票收入结构均衡）
    const base = o.packPrice * 0.55 * profitMult(s) * comboMult * armBonus * stateYieldMult(s) * orderPlatformSubsidyMult(s);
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

    // 清台大奖：桌面碰光且距上次清台已拆 >=3 袋 -> 加拆 2 袋进队列（共用 bonusLeft 额度池）
    const boardNowEmpty = s.board.every((x) => !x);
    if (boardNowEmpty && o.opened - o.lastClearOpened >= 3 && o.bonusLeft > 0) {
      clearBonus = Math.min(2, o.bonusLeft);
      o.queue += clearBonus;
      o.bonusLeft -= clearBonus;
      o.lastClearOpened = o.opened;
      o.clearHits++;
    }
  } else {
    s.pairCount++;
  }

  if (!byArm) advanceBellChainOnPair(s, Date.now()); // 手动碰对触发碰后拍铃连携（机械手不触发）

  return {
    ok: true, kind, slotA, slotB, slotC, idA: a.id, idB: b.id, idC, name: a.name, color: a.color,
    reward, combo: o ? o.pairs : combo + 1, pairBagBonus, clearBonus,
  };
}

export function autoPairOnce(s: IncState, combo = 0): PairResult | null {
  const found = findBestArmMove(s);
  if (!found) return null;
  return pairSlots(s, found[0], found[1], combo, true);
}

/** 机械手单步智能动作：有对可碰优先碰（三连>同款>同色）；无对可碰且机械手 Lv.3+ 时自动「摆阵」挪同色公仔到听牌空位凑三连！ */
export function armSmartStep(s: IncState, combo = 0): { type: 'pair'; res: PairResult } | { type: 'move'; fromSlot: number; toSlot: number } | null {
  // 1) 桌面上已有成型三连：优先碰三连大满贯！
  for (let li = 0; li < BOARD_LINES.length; li++) {
    const line = BOARD_LINES[li];
    const ta = s.board[line[0]], tb = s.board[line[1]], tc = s.board[line[2]];
    if (ta && tb && tc && ta.color === tb.color && tb.color === tc.color) {
      const r = pairSlots(s, line[0], line[1], combo, true);
      if (r.ok) return { type: 'pair', res: r };
    }
  }

  // 2) Lv.3+ 智能摆阵：桌面较空（<=8 件）时优先把第 3 只同色挪到听牌空位凑三连；桌面拥挤时优先直接碰对清桌防堵死！
  let boardCount = 0;
  for (let i = 0; i < BOARD_SLOTS; i++) if (s.board[i]) boardCount++;
  if (s.pairerLv >= 3 && boardCount <= 8) {
    for (let li = 0; li < BOARD_LINES.length; li++) {
      const line = BOARD_LINES[li];
      const b0 = s.board[line[0]], b1 = s.board[line[1]], b2 = s.board[line[2]];
      let needColor = -1, targetSlot = -1;
      if (b0 && b1 && !b2 && b0.color === b1.color) { needColor = b0.color; targetSlot = line[2]; }
      else if (b0 && b2 && !b1 && b0.color === b2.color) { needColor = b0.color; targetSlot = line[1]; }
      else if (b1 && b2 && !b0 && b1.color === b2.color) { needColor = b1.color; targetSlot = line[0]; }
      if (needColor < 0 || targetSlot < 0) continue;
      for (let fromSlot = 0; fromSlot < BOARD_SLOTS; fromSlot++) {
        if (fromSlot === line[0] || fromSlot === line[1] || fromSlot === line[2]) continue;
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

  // 3) 无三连可碰/可摆：按普通优先级碰（同色同款 1.5x > 普通同色）
  const firstByColorId: Record<string, number> = {};
  const firstByColor: Record<number, number> = {};
  for (let i = 0; i < BOARD_SLOTS; i++) {
    const b = s.board[i];
    if (!b) continue;
    const key = `${b.color}:${b.id}`;
    if (firstByColorId[key] !== undefined) {
      const r = pairSlots(s, firstByColorId[key], i, combo, true);
      if (r.ok) return { type: 'pair', res: r };
    }
    if (firstByColor[b.color] !== undefined) {
      const r = pairSlots(s, firstByColor[b.color], i, combo, true);
      if (r.ok) return { type: 'pair', res: r };
    }
    if (firstByColorId[key] === undefined) firstByColorId[key] = i;
    if (firstByColor[b.color] === undefined) firstByColor[b.color] = i;
  }
  return null;
}

export interface MilestoneDef { id: string; title: string; reward: number; check: (s: IncState) => boolean; progress?: (s: IncState) => string }
export const INC_MILESTONES: MilestoneDef[] = [
  // 主线引导链：按「新手基础 → 新货盘授权 / 主播晋升 → 全货盘开齐 → 人气分店与主播满级」排序；老存档已领取的 id 不会重复发奖
  { id: 'm_order1', title: '完成第 1 单生意（结单发货）', reward: 40, check: (s) => s.ordersDone >= 1, progress: (s) => `${Math.min(1, s.ordersDone)}/1 单` },
  { id: 'm_pairer', title: '左栏购置「配对机械手」Lv.1', reward: 80, check: (s) => s.pairerLv >= 1, progress: (s) => (s.pairerLv >= 1 ? '已购置' : '点左栏 ¥160 购置') },
  { id: 'm_auto', title: '购置「自动拆袋机」Lv.1', reward: 150, check: (s) => s.autoLv >= 1, progress: (s) => (s.autoLv >= 1 ? '已购置' : '点左栏 ¥320 购置') },
  { id: 'm_mg2', title: `主播晋升 Lv.2（需主播经验 ${upgradeCountForNextManagerLevel(1)}）`, reward: 150, check: (s) => s.managerLevel >= 2, progress: (s) => `主播经验 ${Math.min(upgradeCountForNextManagerLevel(1), Math.floor(promotionXp(s)))}/${upgradeCountForNextManagerLevel(1)}` },
  { id: 'm_ocean', title: '授权解锁「深海果冻」新货盘', reward: 500, check: (s) => s.unlocked.includes('ocean'), progress: (s) => `授权金 ¥${fmtCN(Math.min(s.cash, INC_SERIES_MAP.ocean.unlockCost))}/${fmtCN(INC_SERIES_MAP.ocean.unlockCost)}` },
  { id: 'm_pairer3', title: '机械手升 Lv.3 解锁「智能摆阵」', reward: 260, check: (s) => s.pairerLv >= 3, progress: (s) => `机械手 Lv.${s.pairerLv}/3` },
  { id: 'm_mg3', title: `主播晋升 Lv.3（需主播经验 ${upgradeCountForNextManagerLevel(2)}）`, reward: 800, check: (s) => s.managerLevel >= 3, progress: (s) => `主播经验 ${Math.min(upgradeCountForNextManagerLevel(2), Math.floor(promotionXp(s)))}/${upgradeCountForNextManagerLevel(2)}` },
  { id: 'm_sweet', title: '授权解锁「甜心烘焙坊」新货盘', reward: 2000, check: (s) => s.unlocked.includes('sweet'), progress: (s) => `授权金 ¥${fmtCN(Math.min(s.cash, INC_SERIES_MAP.sweet.unlockCost))}/${fmtCN(INC_SERIES_MAP.sweet.unlockCost)}` },
  { id: 'm_bat5', title: '电池扩容升 Lv.5（省电扩桶加收益）', reward: 200, check: (s) => (s.batteryLv || 0) >= 5, progress: (s) => `电池 Lv.${s.batteryLv || 0}/5` },
  { id: 'm_pairer5', title: '机械手升 Lv.5 解锁「自动拍铃」', reward: 380, check: (s) => s.pairerLv >= AUTO_BELL_UNLOCK_LV, progress: (s) => `机械手 Lv.${s.pairerLv}/5` },
  { id: 'm_mg5', title: '晋升主播 Lv.5（全场收益加成）', reward: 3000, check: (s) => s.managerLevel >= 5, progress: (s) => `主播 Lv.${s.managerLevel}/5` },
  { id: 'm_magma', title: '授权解锁「暗黑机甲」新货盘', reward: 8000, check: (s) => s.unlocked.includes('magma'), progress: (s) => `授权金 ¥${fmtCN(Math.min(s.cash, INC_SERIES_MAP.magma.unlockCost))}/${fmtCN(INC_SERIES_MAP.magma.unlockCost)}` },
  { id: 'm_mg6', title: '主播晋升 Lv.6（全店收益再 +15%）', reward: 12000, check: (s) => s.managerLevel >= 6, progress: (s) => `主播 Lv.${s.managerLevel}/6` },
  { id: 'm_astral', title: '授权解锁「星界神话」新货盘', reward: 30000, check: (s) => s.unlocked.includes('astral'), progress: (s) => `授权金 ¥${fmtCN(Math.min(s.cash, INC_SERIES_MAP.astral.unlockCost))}/${fmtCN(INC_SERIES_MAP.astral.unlockCost)}` },
  { id: 'm_mg8', title: '主播晋升 Lv.8（资深带货主播）', reward: 60000, check: (s) => s.managerLevel >= 8, progress: (s) => `主播 Lv.${s.managerLevel}/8` },
  { id: 'm_cyber', title: '授权解锁「赛博霓虹」集齐 6 大货盘', reward: 150000, check: (s) => s.unlocked.includes('cyber'), progress: (s) => `授权金 ¥${fmtCN(Math.min(s.cash, INC_SERIES_MAP.cyber.unlockCost))}/${fmtCN(INC_SERIES_MAP.cyber.unlockCost)}` },
  { id: 'm_mg10', title: '主播晋升 Lv.10（人气名主播）', reward: 200000, check: (s) => s.managerLevel >= 10, progress: (s) => `主播 Lv.${s.managerLevel}/10` },
  { id: 'm_fame_2', title: '人气值达到 650（淘汰 6 袋小单）', reward: 800, check: (s) => (s.fame || 0) >= 650, progress: (s) => `人气 ${Math.floor(s.fame || 0)}/650` },
  { id: 'm_branch1', title: '开出第 1 家连锁分店（全店收益 +20%）', reward: 20000, check: (s) => s.branches >= 1, progress: (s) => `${s.branches}/1` },
  { id: 'm_mg15', title: '主播晋升满级 Lv.15（传奇主播毕业）', reward: 500000, check: (s) => s.managerLevel >= 15, progress: (s) => `主播 Lv.${s.managerLevel}/15` },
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
  const r1 = simulateIdleIncome(s, 0, 20261229);
  const r2 = simulateIdleIncome(s, 0, 555777);
  const ps = (r1.totalPS + r2.totalPS) / 2;
  if (ps <= 0.01) return null;
  // 离线按 30 分钟前瞻平均速率线性折算时长（避免超长离线把人气滚雪球复利算进去导致离线反超在线）
  const gain = Math.floor(ps * capped * OFFLINE_EFFICIENCY);
  s.cash += gain; s.totalEarned += gain;
  // 离线已按速率总结算，重置做了一半的当前单，防止本单提成重复发放
  s.board = Array(BOARD_SLOTS).fill(null);
  s.showcase = [];
  s.currentOrder = null;
  s.lastOrderSummary = null;
  s.orderCooldownUntil = 0;
  ensureCurrentOrder(s, now);
  s.lastSavedAt = now;
  s.energy = Math.max(s.energy, maxEnergy(s));
  s.lastEnergyAt = now;
  // 离线主播经验补偿：离线不只给钱，按离线有效时长（沿用 8 小时上限）折算一份基础主播经验，让放置玩家主播也不停滞
  const pMaxOff = Math.max(...s.unlocked.map((id) => INC_SERIES_MAP[id]?.packPrice || 10));
  const perOrderXpOff = 2 + orderBonusXp(17, pMaxOff);
  s.xpBonus = (s.xpBonus || 0) + Math.round((capped / 60) * perOrderXpOff * 0.15);
  checkManagerPromotions(s); // 离线经验足够晋升时直接一并晋升并发放礼金
  return { seconds: capped, gain };
}
