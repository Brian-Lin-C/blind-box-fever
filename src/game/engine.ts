import {
  BALANCE,
  BOOTLEGS,
  RARITY_INFO,
  SERIES_LIST,
  SERIES_MAP,
  SERIES_ORDER,
  randomChannelPromos,
  SE_BASE_BY_ID,
  SERIES_SHARD_MULT_BY_ID,
  TALENT_NODES,
  TOY_MAP,
  Q_SHELF_MULT,
  QUALITY_LIST,
  autoIntervalSec,
  handIntervalSec,
  shopXpNeeded,
  MAX_SHOP_LEVEL,
  seriesUnlockLv,
  upgradeCost,
} from './data';
import { DEFAULT_DECOR_OWNED, DEFAULT_DECOR_EQUIPPED, DECOR_MAP, fameShelfBonusPct } from './decor';
import type {
  Channel,
  DrawResult,
  GameState,
  OfferBox,
  OfflineReport,
  Quality,
  SeriesId,
  UpgradeId,
} from './types';

export const SAVE_KEY = 'blind-box-fever-save-v3';
export const MAX_COAT_LV = 5;

let nextOfferUid = 1;

export function createInitialState(fromTalents?: Record<string, number>, prev?: GameState): GameState {
  const t = fromTalents ?? {};
  const handStartLv = (t.handStart ?? 0) * 2;
  const upgrades: Record<UpgradeId, number> = {
    hand: handStartLv,
    auto: t.startMachine ? 1 : 0,
    recycle: 0,
    luck: 0,
    shelf: 0,
  };
  const wallCap = 4 + (t.startSlots ?? 0) * 2;
  const sinceSe = prev && t.pityKeep ? Math.floor(prev.sinceSe * 0.5) : 0;
  return {
    claimedMilestones: [],
    version: 3,
    gold: 1200,
    shards: 0,
    toyShards: {},
    autoRecycleDup: true,
    prestige: prev ? prev.prestige : 0,
    prestigeCount: prev ? prev.prestigeCount : 0,
    runBoxes: 0,
    runSe: 0,
    lifetimeBoxes: prev ? prev.lifetimeBoxes : 0,
    shopLevel: 1,
    shopXp: 0,
    boxXpWindow: 0,
    boxXpTimer: 0,
    channel: 'official',
    promos: randomChannelPromos(),
    promoCounter: 0,
    autoSeries: 'forest',
    autoEnabled: Boolean(t.startMachine),
    autoSeries2: 'ocean',
    autoEnabled2: Boolean(t.startMachine && t.secondMachine),
    sinceSe,
    toys: {},
    unlockedDex: prev ? { ...prev.unlockedDex } : {},
    bestQuality: {},
    starLv: {},
    shelfIds: [],
    bigCaseIds: [],
    lockedIds: [],
    bootlegs: {},
    bootShowcaseIds: [],
    autoFillEmpty: false,
    seTickets: {},
    seTicketClaimed: [],
    decorOwned: [...DEFAULT_DECOR_OWNED],
    decorEquipped: { ...DEFAULT_DECOR_EQUIPPED },
    wishTargetId: null,
    hotSeries: 'forest',
    upgrades,
    talents: t,
    freeBoxes: { forest: 4, ocean: 0, sweet: 0, magma: 0, astral: 0, cyber: 0 },
    hotUntil: Date.now() + 180000,
    lastSavedAt: Date.now(),
    supplyClaimAt: 0,
    stats: { sePulled: 0, srPulled: 0, fakeOpened: 0, refundsDone: 0, q1PenaltyCount: 0 },
    // 开局摆两只展示公仔在墙上架（初始不带数值黑箱，只是货架装饰底座产出）
  };
}

export function cloneState(s: GameState): GameState {
  return {
    ...s,
    toys: { ...s.toys },
    unlockedDex: { ...(s.unlockedDex ?? {}) },
    bestQuality: { ...s.bestQuality },
    starLv: { ...(s.starLv ?? {}) },
    toyShards: { ...(s.toyShards ?? {}) },
    shelfIds: [...s.shelfIds],
    bigCaseIds: [...s.bigCaseIds],
    lockedIds: [...s.lockedIds],
    bootlegs: { ...s.bootlegs },
    bootShowcaseIds: [...s.bootShowcaseIds],
    upgrades: { ...s.upgrades },
    talents: { ...s.talents },
    freeBoxes: { ...s.freeBoxes },
    promos: { ...(s.promos ?? { official: 'official_gift', wholesale: 'wholesale_cheap', shady: 'shady_star' }) },
    claimedMilestones: [...(s.claimedMilestones ?? [])],
    seTickets: { ...(s.seTickets ?? {}) },
    seTicketClaimed: [...(s.seTicketClaimed ?? [])],
    decorOwned: [...(s.decorOwned ?? DEFAULT_DECOR_OWNED)],
    decorEquipped: { ...DEFAULT_DECOR_EQUIPPED, ...(s.decorEquipped ?? {}) },
    stats: { ...s.stats },
  };
}

export function talentLv(s: GameState, id: string): number {
  return s.talents[id] ?? 0;
}

export function wallCapacity(s: GameState): number {
  // 墙上金字塔阶梯橱窗：基础 12 格，升级最高 27 格，天赋再加最多 8 格 = 35 格
  return Math.min(27, 12 + s.upgrades.shelf * 3) + talentLv(s, 'startSlots') * 4;
}

export function caseCapacity(s: GameState): number {
  return 24 + talentLv(s, 'caseCapacity') * 24;
}

export function isSeriesUnlocked(s: GameState, sid: SeriesId): boolean {
  return s.shopLevel >= seriesUnlockLv(sid);
}

export function handInterval(s: GameState): number {
  return handIntervalSec(s.upgrades.hand);
}

export function canChainHoldSpace(s: GameState): boolean {
  return s.shopLevel >= BALANCE.unlockLevels.chain || talentLv(s, 'chainStart') > 0;
}

export function boxUnitCost(s: GameState, sid: SeriesId, ch: Channel): number {
  let mult = BALANCE.channel[ch].priceMult;
  if (ch === 'wholesale' && s.promos?.wholesale === 'wholesale_cheap') mult *= 0.88;
  if (ch === 'shady' && s.promos?.shady === 'shady_cheap') mult *= 0.85;
  return Math.round(SERIES_MAP[sid].price * mult);
}

export function bulkCost(s: GameState, sid: SeriesId, mode: 'five' | 'case12', ch: Channel): number {
  const unit = boxUnitCost(s, sid, ch);
  const base = mode === 'five' ? Math.floor(unit * 5 * 0.9) : Math.floor(unit * 12 * 0.9);
  const extraDisc = Math.pow(0.95, talentLv(s, 'bulkDiscount'));
  return Math.floor(base * extraDisc);
}

export function currentSeRate(s: GameState, sid: SeriesId, ch: Channel): number {
  const luckUpgradeMult = 1 + s.upgrades.luck * 0.05;
  const talentMult = 1 + talentLv(s, 'seBoost') * 0.12;
  const rawBase = SE_BASE_BY_ID[sid] ?? 0.006;
  const base = rawBase * BALANCE.channel[ch].seMult * luckUpgradeMult * talentMult;
  const pity = s.sinceSe;
  let rate = base;
  if (pity >= BALANCE.seSoftStart) {
    rate += (pity - BALANCE.seSoftStart + 1) * BALANCE.seSoftStep;
  }
  const out = Math.min(1, rate);
  return Number.isFinite(out) ? out : 0.006;
}

export function fakeProbNow(s: GameState, ch: Channel): number {
  let p = BALANCE.channel[ch].fakeProb;
  if (ch !== 'official' && talentLv(s, 'fakeShield') > 0) p *= 0.5;
  if (ch === 'wholesale' && s.promos?.wholesale === 'wholesale_clean') p *= 0.5;
  return p;
}

export function refundFeeRate(s: GameState): number {
  return talentLv(s, 'refundSave') > 0 ? 0.15 : 0.35;
}

export function refundFeeAmount(s: GameState, offer: OfferBox): number {
  if (offer.freeUsed || offer.cost <= 0) return 0;
  return Math.max(1, Math.ceil(offer.cost * refundFeeRate(s)));
}

/** 退货前预估手续费（UI 固定位置展示用） */
export function refundFeePreview(s: GameState, cost: number, freeUsed: boolean): number {
  if (freeUsed || cost <= 0) return 0;
  return Math.max(1, Math.ceil(cost * refundFeeRate(s)));
}

/** 生成桌面上待拆的新盲盒（预掷盗版命运，外观上留下细微线索） */
export function makeOffer(s: GameState, sid: SeriesId, ch: Channel, freeUsed = false, fromRefund = false): OfferBox {
  const isFake = !freeUsed && Math.random() < fakeProbNow(s, ch);
  const rate = currentSeRate(s, sid, ch);
  // 只有自然上架的桌盒才预掷金光命运；退货换出的新盒一律不预掷（杜绝原地退款刷金光）
  const preRolledSe = fromRefund ? undefined : (!isFake && (s.sinceSe + 1 >= BALANCE.seHardCap || Math.random() < rate));
  // 金光盒封口完美（绝不贴“封口歪”误导玩家退掉必中盒）；普通外观线索：70%真阳性、12%假阳性
  const suspiciousHint = preRolledSe === true ? false : (isFake ? Math.random() < 0.7 : Math.random() < 0.12);
  const cost = freeUsed ? 0 : boxUnitCost(s, sid, ch);
  return { uid: nextOfferUid++, seriesId: sid, channel: ch, isFake, suspiciousHint, cost, freeUsed, preRolledSe };
}

export function makeInitialOffer(s: GameState): OfferBox {
  const sid = isSeriesUnlocked(s, s.channel === 'shady' ? 'forest' : 'forest') ? 'forest' : 'forest';
  return makeOffer(s, sid, s.channel, s.freeBoxes[sid] > 0);
}

export function addShopXp(s: GameState, amount: number, fromBox: boolean, bypassCap = false): { s: GameState; levelsGained: number } {
  let xpGain = amount;
  if (fromBox && !bypassCap) {
    const room = Math.max(0, BALANCE.xpBoxSoftCapPerMin - s.boxXpWindow);
    xpGain = Math.min(xpGain, room);
    s.boxXpWindow += xpGain;
  }
  s.shopXp += xpGain;
  let levelsGained = 0;
  while (s.shopLevel < MAX_SHOP_LEVEL && s.shopXp >= shopXpNeeded(s.shopLevel)) {
    s.shopXp -= shopXpNeeded(s.shopLevel);
    s.shopLevel += 1;
    levelsGained += 1;
  }
  // 方案甲：主线永不拆店，每次店长升级直接发 +4 星章用于点声望天赋
  if (levelsGained > 0) s.prestige += levelsGained * 4; // 升级每级 +4 星章（主线不重开也能稳定攒星）
  return { s, levelsGained };
}

export function tickTimers(prev: GameState, dtSeconds: number, now = Date.now()): GameState {
  let timer = prev.boxXpTimer + dtSeconds;
  let win = prev.boxXpWindow;
  if (timer >= 60) { timer = 0; win = 0; }
  let hot = prev.hotSeries;
  let until = prev.hotUntil;
  let promos = prev.promos;
  if (now >= until) {
    hot = SERIES_ORDER[(SERIES_ORDER.indexOf(hot) + 1) % SERIES_ORDER.length];
    until = now + 180000;
    promos = randomChannelPromos(); // 风向更换时，三货源促销招牌同步换新
  }
  const gps = shelfGps(prev);
  const next: GameState = { ...prev, promos, boxXpTimer: timer, boxXpWindow: win, hotSeries: hot, hotUntil: until, gold: prev.gold + gps * dtSeconds, lastSavedAt: now };
  addShopXp(next, (BALANCE.idleXpPerSec ?? 2.5) * dtSeconds, false); // 展柜营业持续产出店长经验（不吃开盒软上限）
  return next;
}

function hotMultiplier(s: GameState, sid: SeriesId): number {
  // 热搜不再翻倍乘现金（防正收益印钞），改为温和的返金加成；小隐藏概率加成在 SP 检定处处理
  if (s.hotSeries !== sid) return 1;
  return talentLv(s, 'hotBoost') > 0 ? 1.2 : 1.12; // 代表 +12% / +20% 加性返金
}

/** 专属碎片入账：优先记入该公仔自己的专属碎片，满星后溢出部分 1:1 自动转为通用碎片 */
function addToyShards(s: GameState, toyId: string, amount: number): number {
  if (amount <= 0) return 0;
  if (!s.toyShards) s.toyShards = {};
  if (starLvOf(s, toyId) >= 5) return 0; // 满星后不再产专属碎片，改走现金回收（防碎片内循环）
  s.toyShards[toyId] = (s.toyShards[toyId] ?? 0) + amount;
  return amount;
}

/** 给某公仔支付培养碎片费用：先扣专属碎片，差额自动用通用碎片补齐；不足则不扣并返回 false */
function spendToyShards(s: GameState, toyId: string, cost: number): boolean {
  const own = s.toyShards?.[toyId] ?? 0;
  if (own + s.shards < cost) return false;
  if (!s.toyShards) s.toyShards = {};
  const useOwn = Math.min(own, cost);
  s.toyShards[toyId] = own - useOwn;
  s.shards -= (cost - useOwn);
  return true;
}

function fillEmptyShelfOnly(s: GameState, toyId: string): void {
  // 新展柜规则：所有抽到的实物公仔自动进入大玻璃展柜对应系列专区陈列，永不因为“上墙”而从展柜消失
  if (!s.bigCaseIds.includes(toyId)) s.bigCaseIds.push(toyId);
  // 墙上 C 位只放最喜欢的：只有开启“自动补墙”时才把新公仔补进墙上空位
  if (s.autoFillEmpty && !s.shelfIds.includes(toyId) && s.shelfIds.length < wallCapacity(s)) {
    s.shelfIds.push(toyId);
  }
}

export function qualityWeightsNow(s: GameState, ch: Channel): number[] {
  const chDef = BALANCE.channel[ch];
  let q1w = BALANCE.qWeights[0] + chDef.qShift;
  if (talentLv(s, 'q1Shield') > 0) q1w *= 0.5;
  const q3w = Math.max(4, BALANCE.qWeights[2] - chDef.qShift * 0.8 + (talentLv(s, 'q1Shield') > 0 ? 4 : 0));
  let q4w = Math.max(5, BALANCE.qWeights[3] - chDef.qShift * 0.6);
  let q5w = BALANCE.qWeights[4];
  const pr = s.promos ?? ({} as Record<Channel, string>);
  if (ch === 'official' && pr.official === 'official_qUp') { q4w *= 1.5; q5w *= 1.5; }
  if (ch === 'wholesale' && pr.wholesale === 'wholesale_clean') { q4w *= 1.25; q5w *= 1.25; }
  if (ch === 'shady' && pr.shady === 'shady_qHigh') { q4w *= 2; q5w *= 2; }
  return [q1w, BALANCE.qWeights[1], q3w, q4w, q5w];
}

function rollQualityIndex(s: GameState, ch: Channel): number {
  const ws = qualityWeightsNow(s, ch);
  const r = Math.random() * ws.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (let i = 0; i < 5; i++) {
    acc += ws[i];
    if (r <= acc) return i;
  }
  return 1;
}

function settleQualityCash(s: GameState, price: number, hotM: number, qi: number, ch: Channel = 'official', autoMode = false, freeTicket = false): number {
  if (freeTicket) return 0; // 免费券盒白拿公仔/碎片/经验，不再返品质现金防套娃
  // 所有返金加成统一加性合并；自动机享「流水线集采返金」加性加成（数值见 BALANCE.autoCashBonus，0 表示全渠道同规则）
  const qmBase = BALANCE.qCashMult[qi];
  let qm = qi === 0 && talentLv(s, 'q1Shield') > 0 ? 0.2 : qmBase; // 严选质检天赋：残次回收从 8% 提至 20%，均不扣钱
  let bonusPct = 0;
  if (ch === 'official') bonusPct += 0.10;
  if (ch === 'official' && s.promos?.official === 'official_cash') bonusPct += 0.25;
  if (hotM > 1) bonusPct += (hotM - 1);
  if (autoMode) bonusPct += (BALANCE.autoCashBonus ?? 0.4); // 自动开盒机集采回收加成（数值在 balance.json 调校）
  const baseCash = price * qm * (1 + bonusPct);
  const recycleCash = (qi === 1 || qi === 2) ? price * s.upgrades.recycle * 0.008 : 0;
  return Math.round(baseCash + recycleCash);
}

/** 核心单盒结算（支持手动预掷盗版命运 offer，或自动机/批量直接掷） */
function settleCoreBox(s: GameState, sid: SeriesId, ch: Channel, preRolledFake: boolean | undefined, pricePaid: number, forceSE = false, preRolledSe?: boolean, xpScale = 1, srFloor = false, shardMult = 1, freeTicket = false): DrawResult {
  const hotM = hotMultiplier(s, sid);

  // 1. 盗版假盒检定（必中券 forceSE 护航时直接净化假盒，绝不把券浪费在假盒上）
  const isFake = !forceSE && !srFloor && (preRolledFake !== undefined ? preRolledFake : Math.random() < fakeProbNow(s, ch));
  if (isFake) {
    s.sinceSe += 1; // 假盒没出大隐藏，大隐藏垫刀照样累加
    s.stats.fakeOpened += 1;
    const bootDef = BOOTLEGS.find((b) => b.series === sid) ?? BOOTLEGS[0];
    const bootId = bootDef.id;
    const firstBoot = (s.bootlegs[bootId] ?? 0) === 0;
    s.bootlegs[bootId] = (s.bootlegs[bootId] ?? 0) + 1;
    const viralChance = talentLv(s, 'bootJackpot') > 0 ? 0.22 : 0.05;
    const viral = Math.random() < viralChance;
    const baseCost = pricePaid > 0 ? pricePaid : boxUnitCost(s, sid, ch);
    const cash = viral ? Math.round(baseCost * 4) : -Math.max(1, Math.round(baseCost * 0.28));
    s.gold = Math.max(0, s.gold + cash);
    const fShards = Math.max(1, Math.round(4 * shardMult));
    s.shards += fShards; // 假盒给通用碎片（邪神不可升星）
    addShopXp(s, firstBoot ? ((BALANCE as unknown as { xpNewBootleg?: number }).xpNewBootleg ?? 40) : 3 * xpScale, !firstBoot);
    return {
      isFake: true,
      isViralFake: viral,
      bootlegId: bootId,
      seriesId: sid,
      isNew: false,
      cashDelta: cash,
      shardGain: fShards,
      label: viral ? `爆款邪神！+${cash}金` : `买到盗版！扣${Math.abs(cash)}金`,
    };
  }

  // 2. 大隐藏 SE 检定：实时硬保底永远优先（旧桌盒绝不吞保底）；自然桌盒预掷金光为 true 必出；其余按实时概率
  const rate = currentSeRate(s, sid, ch);
  const seHit = forceSE || (s.sinceSe + 1 >= BALANCE.seHardCap) || (preRolledSe === true) || (preRolledSe !== false && Math.random() < rate);
  if (seHit) {
    s.sinceSe = 0;
    s.runSe += 1;
    s.stats.sePulled += 1;
    const seToy = SERIES_MAP[sid].toys.find((t) => t.rarity === 'SE')!;
    const prev = s.toys[seToy.id]?.copies ?? 0;
    const isNew = prev === 0;
    s.toys[seToy.id] = { copies: prev + 1 };
    s.unlockedDex[seToy.id] = true;
    s.bestQuality[seToy.id] = 4;
    const cash = Math.round(SERIES_MAP[sid].price * BALANCE.seJackpotMult);
    s.gold += cash;
    const gGainRaw = Math.max(1, Math.round((isNew ? 25 : 50) * shardMult));
    const credited = addToyShards(s, seToy.id, gGainRaw);
    let cashTotal = cash;
    if (credited === 0) { const rc = Math.round(SERIES_MAP[sid].price * (BALANCE.maxStarRecyclePct ?? 0.5)); s.gold += rc; cashTotal += rc; }
    fillEmptyShelfOnly(s, seToy.id);
    addShopXp(s, BALANCE.xpNewToy * (isNew ? 2 : 0.6), false);
    return {
      toy: seToy,
      seriesId: sid,
      quality: 'Q5',
      qualityIndex: 4,
      isNew,
      cashDelta: cashTotal,
      shardGain: credited,
      label: credited > 0 ? (isNew ? `大隐藏·新图鉴 +${cash}金` : `大隐藏！头彩 +${cash}金`) : `满星大隐藏回收 +${cashTotal}金`,
    };
  }

  // 3. SP 小隐藏独立池判定（独立概率，出小隐藏不清零大隐藏垫刀，反而继续帮大隐藏垫刀）
  s.sinceSe += 1;
  const spRate = (BALANCE.spRate ?? 0.015) * (s.hotSeries === sid ? (talentLv(s, 'hotBoost') > 0 ? 1.2 : 1.1) : 1) * (srFloor ? 3 : 1);
  if (Math.random() < spRate) {
    const pool = SERIES_MAP[sid].toys.filter((t) => t.rarity === 'SP');
    const toy = pool[Math.floor(Math.random() * pool.length)];
    const qi = Math.random() < 0.45 ? 4 : 3; // 隐藏款品相只给最高的两档：精品 或 极品
    const quality = QUALITY_LIST[qi];
    const prev = s.toys[toy.id]?.copies ?? 0;
    const isNew = prev === 0;
    s.toys[toy.id] = { copies: prev + 1 };
    s.unlockedDex[toy.id] = true;
    const prevQ = s.bestQuality[toy.id] ?? -1;
    const improvedQuality = qi > prevQ;
    if (improvedQuality) s.bestQuality[toy.id] = qi;
    fillEmptyShelfOnly(s, toy.id);

    const cash = Math.round(SERIES_MAP[sid].price * (qi === 4 ? (BALANCE.spCashGreat ?? 6.5) : (BALANCE.spCashGood ?? 4)));
    s.gold += cash;
    const shardRaw = Math.max(1, Math.round(20 * shardMult));
    const shardGain = addToyShards(s, toy.id, shardRaw);
    let cashTotal = cash;
    if (shardGain === 0) { const rc = Math.round(SERIES_MAP[sid].price * (BALANCE.maxStarRecyclePct ?? 0.5)); s.gold += rc; cashTotal += rc; }
    addShopXp(s, isNew ? BALANCE.xpNewToy : 5 * xpScale, !isNew);

    // 方案 C：该系列 2 只小隐藏全部点亮（图鉴永久点亮算数），终身赠送 1 张该系列大隐藏必中券
    let awarded = false;
    const sps = SERIES_MAP[sid].toys.filter((t) => t.rarity === 'SP');
    const claimed = s.seTicketClaimed ?? [];
    if (sps.length > 0 && sps.every((sp) => s.unlockedDex[sp.id]) && !claimed.includes(sid)) {
      if (!s.seTickets) s.seTickets = {};
      s.seTickets[sid] = (s.seTickets[sid] ?? 0) + 1;
      s.seTicketClaimed = [...claimed, sid];
      awarded = true;
    }

    return {
      toy,
      seriesId: sid,
      quality,
      qualityIndex: qi,
      isSmallHidden: true,
      isNew,
      improvedQuality,
      cashDelta: cash,
      shardGain,
      spAwardedTicket: awarded,
      label: awarded ? `小隐藏降临·集齐送大隐藏必中券！` : `小隐藏！星梦典藏 +${cash}金`,
    };
  }

  // 4. 常规/珠光/典藏 + 五档星级品相检定
  const qi = rollQualityIndex(s, ch);
  const quality = QUALITY_LIST[qi];
  let targetRarity: 'N' | 'R' | 'SR';
  const bw = SERIES_MAP[sid].baseWeights;
  const rr = Math.random() * (bw.N + bw.R + bw.SR);
  targetRarity = rr < bw.N ? 'N' : rr < bw.N + bw.R ? 'R' : 'SR';
  if (srFloor && targetRarity !== 'SR') targetRarity = 'SR'; // 端盒保典 / 整组 SR 保底
  const pool = SERIES_MAP[sid].toys.filter((t) => t.rarity === targetRarity);
  let toy = pool[Math.floor(Math.random() * pool.length)];

  if (s.wishTargetId && talentLv(s, 'wishPool') > 0) {
    const wt = TOY_MAP[s.wishTargetId];
    if (wt && wt.series === sid && (wt.rarity === 'N' || wt.rarity === 'R' || wt.rarity === 'SR') && Math.random() < 0.3) {
      toy = TOY_MAP[s.wishTargetId];
    }
  }

  const prev = s.toys[toy.id]?.copies ?? 0;
  // 以永久图鉴是否已点亮判定「首只奖励」，重开/回收后也不会重复刷首抽专属碎片与经验
  const isNew = !s.unlockedDex[toy.id];
  // 普通重复实物自动回收（默认开启）：第 1 只入藏留库，多余重复只给回收金与碎片、不虚增 copies；关闭开关则照常累加实物
  const autoRec = s.autoRecycleDup !== false;
  s.toys[toy.id] = { copies: autoRec && prev >= 1 ? prev : prev + 1 };
  s.unlockedDex[toy.id] = true;
  const prevQ = s.bestQuality[toy.id] ?? -1;
  const improvedQuality = qi > prevQ;
  if (improvedQuality) s.bestQuality[toy.id] = qi;
  if (toy.rarity === 'SR') s.stats.srPulled += 1;
  if (qi === 0) s.stats.q1PenaltyCount += 1; // 记录残次出现次数（仅统计，不再扣钱）

  const basisPrice = pricePaid > 0 ? pricePaid : boxUnitCost(s, sid, ch);
  const cashDelta = settleQualityCash(s, basisPrice, hotM, qi, ch, false, freeTicket);
  s.gold = Math.max(0, s.gold + cashDelta);
  // 专属碎片：首抽点亮给足基础专属碎片（立即有进度），重复按品相倍率
  const baseShard = RARITY_INFO[toy.rarity].shards;
  const dupMult = BALANCE.dupShardMult ?? [0.5, 1.0, 1.5, 2.0, 3.0];
  const shardRaw = Math.max(1, Math.round((isNew ? baseShard : baseShard * (dupMult[qi] ?? 1)) * shardMult));
  const shardGain = addToyShards(s, toy.id, shardRaw);
  let cashDeltaFinal = cashDelta;
  if (shardGain === 0) { const rc = Math.round(SERIES_MAP[sid].price * (BALANCE.maxStarRecyclePct ?? 0.5)); s.gold = Math.max(0, s.gold + rc); cashDeltaFinal += rc; }
  fillEmptyShelfOnly(s, toy.id);
  addShopXp(s, isNew ? BALANCE.xpNewToy : (improvedQuality ? 14 * xpScale : 3.5 * xpScale), !isNew);

  const label = freeTicket
    ? `${['残次', '普通', '良品', '精品', '极品'][qi]}品相 · 免费盒开出`
    : qi === 0
      ? `残次小回收 +${cashDeltaFinal}金`
      : `${['残次', '普通', '良品', '精品', '极品'][qi]}回收 +${cashDeltaFinal}金`;

  return { toy, seriesId: sid, quality, qualityIndex: qi, isNew, improvedQuality, cashDelta: cashDeltaFinal, shardGain, label: shardGain === 0 ? `满星回收 +${cashDeltaFinal}金` : label };
}

/** 渠道常驻被动 + 当期促销 + 套装集齐奖励统一后处理（手动、批量、自动机、离线全部走这里，账实一致） */
function settleOneBox(s: GameState, sid: SeriesId, ch: Channel, preRolledFake: boolean | undefined, pricePaid: number, forceSE = false, preRolledSe?: boolean, xpScale = 1, srFloor = false, freeTicket = false): DrawResult {
  // 批发专属：专属碎片 +50%（促销再 +60%），直接算入入账碎片，保证 r.shardGain 与实收一致
  let shardMult = 1;
  if (ch === 'wholesale') shardMult *= 1.5;
  if (ch === 'wholesale' && s.promos?.wholesale === 'wholesale_shard') shardMult *= 1.6;
  const r = settleCoreBox(s, sid, ch, preRolledFake, pricePaid, forceSE, preRolledSe, xpScale, srFloor, shardMult, freeTicket);

  // 官方促销「拆4送1免费券」：只计付费盒，免费券盒本身不凑数（严格付4送1）
  if (ch === 'official' && s.promos?.official === 'official_gift' && !freeTicket) {
    s.promoCounter = (s.promoCounter ?? 0) + 1;
    if (s.promoCounter >= 4) {
      s.promoCounter = 0;
      s.freeBoxes[sid] = (s.freeBoxes[sid] ?? 0) + 1;
      r.channelBonusText = '拆4赠1免费券';
    }
  }

  // 尾货星章调味掉落（2%，星章雨促销时 5%）——作为惊喜调味而非刷星主渠道
  if (ch === 'shady') {
    const starProb = s.promos?.shady === 'shady_star' ? (BALANCE.shadyStarPromoRate ?? 0.05) : (BALANCE.shadyStarDropRate ?? 0.02);
    if (Math.random() < starProb) {
      s.prestige += 1;
      r.starDropped = (r.starDropped ?? 0) + 1;
      r.channelBonusText = r.channelBonusText ? `${r.channelBonusText} · +1星章` : '尾货掉落 +1星章';
    }
  }

  // 套装集齐奖励（不需要重开也能拿星章！）：某系列15款实物首次集齐自动送 20 星章
  if (!s.claimedMilestones) s.claimedMilestones = [];
  for (const ser of SERIES_LIST) {
    const key = 'setbonus_' + ser.id;
    if (!s.claimedMilestones.includes(key) && isSeriesSetCompleted(s, ser.id as SeriesId)) {
      s.claimedMilestones = [...s.claimedMilestones, key];
      s.prestige += 20;
      r.starDropped = (r.starDropped ?? 0) + 20;
      r.channelBonusText = `套装集齐奖 +20星章`;
    }
  }

  return r;
}

/** 手动单盒（用桌面上的 offer 结算，之后立刻生成同系列下一只新盒） */
export function openManualSingle(prev: GameState, offer: OfferBox): { state: GameState; results: DrawResult[]; levelsUp: number; nextOffer: OfferBox } {
  const s = cloneState(prev);
  if (!isSeriesUnlocked(s, offer.seriesId)) throw new Error('locked');
  if (offer.freeUsed) {
    s.freeBoxes[offer.seriesId] = Math.max(0, s.freeBoxes[offer.seriesId] - 1);
  } else {
    const pay = boxUnitCost(s, offer.seriesId, offer.channel);
    if (s.gold < pay) throw new Error('金币不足');
    s.gold -= pay;
  }
  const lvBefore = s.shopLevel;
  const results: DrawResult[] = [];
  // 必中券防误吞：已到硬保底、或垫刀 >= softStart+35（115）高软保底、或本盒本身金光必出时，自动保留券不消耗
  const ticketPityProtected = s.sinceSe >= BALANCE.seSoftStart || s.sinceSe + 1 >= BALANCE.seHardCap || offer.preRolledSe === true;
  const hasTicket = (s.seTickets?.[offer.seriesId] ?? 0) > 0 && !ticketPityProtected;
  if (hasTicket) s.seTickets[offer.seriesId] -= 1;
  const firstRes = settleOneBox(s, offer.seriesId, offer.channel, offer.isFake, offer.cost, hasTicket, offer.preRolledSe, 1, false, offer.freeUsed);
  if (hasTicket) firstRes.ticketUsed = true;
  results.push(firstRes);
  s.runBoxes += 1;
  s.lifetimeBoxes += 1;
  // 双手齐拆天赋：额外免费爆出公仔（不占额外盒价，每份独立品质）
  const extraPulls = talentLv(s, 'multiShake');
  for (let k = 0; k < extraPulls; k++) {
    results.push(settleOneBox(s, offer.seriesId, offer.channel, undefined, offer.cost));
    s.runBoxes += 1;
    s.lifetimeBoxes += 1;
  }
  const levelsUp = s.shopLevel - lvBefore;
  const nextSid = isSeriesUnlocked(s, prevAutoOrCurrent(s, offer.seriesId)) ? offer.seriesId : 'forest';
  const nextOffer = makeOffer(s, nextSid, s.channel, s.freeBoxes[nextSid] > 0);
  return { state: s, results, levelsUp, nextOffer };
}

function prevAutoOrCurrent(s: GameState, sid: SeriesId): SeriesId {
  return isSeriesUnlocked(s, sid) ? sid : 'forest';
}

/** 五连 / 端盒批量开（进入逐张揭晓界面）：免费券按实付盒数精确扣款，绝不虚高返金基数 */
export function openBulk(prev: GameState, sid: SeriesId, mode: 'five' | 'case12', ch: Channel): { state: GameState; results: DrawResult[] } {
  const s = cloneState(prev);
  if (!isSeriesUnlocked(s, sid)) throw new Error('locked');
  const count = mode === 'five' ? 5 : 12;
  const freeUsed = Math.min(s.freeBoxes[sid], count);
  const paid = count - freeUsed;
  const fullGroupCost = bulkCost(s, sid, mode, ch);
  const cost = paid <= 0 ? 0 : Math.floor(fullGroupCost * paid / count);
  if (s.gold < cost) throw new Error('金币不足');
  s.freeBoxes[sid] = Math.max(0, s.freeBoxes[sid] - freeUsed);
  s.gold -= cost;

  const paidUnitPrice = paid > 0 ? cost / paid : 0; // 所有付费盒的 pricePaid 之和恰好等于玩家实付 cost
  const results: DrawResult[] = [];
  for (let i = 0; i < count; i++) {
    let forceSE = false;
    const ticketProtected = s.sinceSe >= BALANCE.seSoftStart || s.sinceSe + 1 >= BALANCE.seHardCap;
    if (i === 0 && (s.seTickets?.[sid] ?? 0) > 0 && !ticketProtected) {
      forceSE = true;
      s.seTickets[sid] -= 1;
    }
    const isLast = i === count - 1;
    const hasHighSoFar = results.some((x) => x.isSmallHidden || x.toy?.rarity === 'SR' || x.toy?.rarity === 'SE');
    // 真 SR 保底：端盒带「端盒保典」天赋时最后一盒必 SR+；普通整组若前面无 SR/SP/SE 最后一盒也补 SR
    const srFloor = isLast && ((mode === 'case12' && talentLv(s, 'caseSE') > 0) || !hasHighSoFar);
    const priceBasis = i < freeUsed ? 0 : paidUnitPrice;
    const r = settleOneBox(s, sid, ch, undefined, priceBasis, forceSE, undefined, 1, srFloor, i < freeUsed);
    results.push(r);
  }
  s.runBoxes += count;
  s.lifetimeBoxes += count;
  return { state: s, results };
}

/** 自动开盒机单盒 tick（直接自动拆，不生成退货 offer） */
export function autoPullOne(prev: GameState, sid: SeriesId): { state: GameState; result: DrawResult } | null {
  if (!isSeriesUnlocked(prev, sid)) sid = 'forest';
  const s = cloneState(prev);
  const ch: Channel = 'official'; // 自动机默认走官方稳定渠道
  // 容错：当前系列买不起时自动改拆买得起的系列，避免机器空转
  if (s.freeBoxes[sid] <= 0 && s.gold < boxUnitCost(s, sid, ch)) {
    const affordable = SERIES_ORDER.filter((u) => isSeriesUnlocked(s, u) && s.gold >= boxUnitCost(s, u, ch)).sort((a, b) => boxUnitCost(s, a, ch) - boxUnitCost(s, b, ch));
    if (affordable.length) sid = affordable[0]; // 现金吃紧时改拆最便宜系列回血，不把钱包抽空到 0
  }
  const usedFree = s.freeBoxes[sid] > 0;
  const c = boxUnitCost(s, sid, ch);
  if (usedFree) {
    s.freeBoxes[sid] -= 1;
  } else {
    if (s.gold < c) return null;
    s.gold -= c;
  }
  const r = settleOneBox(s, sid, ch, usedFree ? false : undefined, usedFree ? 0 : c, false, undefined, 1, false, usedFree);
  s.runBoxes += 1;
  s.lifetimeBoxes += 1;
  return { state: s, result: r };
}

export function refundOffer(prev: GameState, offer: OfferBox): GameState {
  const s = cloneState(prev);
  // 本金尚未支付：退货只扣手续费（金币最低为 0，绝不倒欠），免费盒退回免费次数
  const fee = refundFeeAmount(s, offer);
  s.gold = Math.max(0, s.gold - fee);
  s.stats.refundsDone += 1;
  return s;
}

export function swapBigCaseSlots(prev: GameState, a: number, b: number): GameState {
  if (a === b || a < 0 || b < 0 || a >= caseCapacity(prev) || b >= caseCapacity(prev)) return prev;
  const s = cloneState(prev);
  const next = [...s.bigCaseIds];
  while (next.length < caseCapacity(s)) next.push('');
  const tmp = next[a];
  next[a] = next[b];
  next[b] = tmp;
  s.bigCaseIds = next.filter(Boolean);
  return s;
}

export function polishCost(curQualityIndex: number): number {
  return [25, 45, 80, 140][Math.max(0, Math.min(3, curQualityIndex))] ?? 999;
}

export function polishBestQuality(prev: GameState, toyId: string): GameState {
  const curQ = prev.bestQuality[toyId] ?? 2;
  if (curQ >= 4) return prev;
  const cost = polishCost(curQ);
  const s = cloneState(prev);
  if (!spendToyShards(s, toyId, cost)) return prev;
  s.bestQuality[toyId] = curQ + 1;
  return s;
}

export function isMilestoneClaimed(s: GameState, sid: SeriesId): boolean {
  return (s.claimedMilestones ?? []).includes(sid);
}

export function claimMilestone(prev: GameState, sid: SeriesId): GameState {
  if (isMilestoneClaimed(prev, sid) || discoveredBaseCount(prev, sid) < 12) return prev;
  const s = cloneState(prev);
  s.claimedMilestones = [...(s.claimedMilestones ?? []), sid];
  s.prestige += 10;
  s.freeBoxes[sid] += 5;
  return s;
}

export function buyUpgrade(prev: GameState, id: UpgradeId): GameState {
  const lv = prev.upgrades[id];
  const maxLv = { hand: 8, auto: 14, recycle: 10, luck: 10, shelf: 5 }[id];
  if (lv >= maxLv) return prev;
  const cost = upgradeCost(id, lv);
  if (prev.gold < cost) return prev;
  const s = cloneState(prev);
  s.gold -= cost;
  s.upgrades[id] = lv + 1;
  if (id === 'auto' && lv === 0) s.autoEnabled = true; // 解锁自动机默认直接开工，不再默认暂停
  addShopXp(s, BALANCE.xpUpgradeDone, false);
  return s;
}

export function buyTalent(prev: GameState, nodeId: string): GameState {
  const def = TALENT_NODES.find((n) => n.id === nodeId);
  if (!def) return prev;
  const cur = talentLv(prev, nodeId);
  if (cur >= def.maxLv) return prev;
  if (def.reqId && talentLv(prev, def.reqId) === 0) return prev;
  const cost = def.cost;
  if (prev.prestige < cost) return prev;
  const s = cloneState(prev);
  s.prestige -= cost;
  s.talents[nodeId] = cur + 1;
  return s;
}

export function canBuyTalent(s: GameState, nodeId: string): boolean {
  const def = TALENT_NODES.find((n) => n.id === nodeId);
  if (!def) return false;
  if (talentLv(s, nodeId) >= def.maxLv) return false;
  if (def.reqId && talentLv(s, def.reqId) === 0) return false;
  return s.prestige >= def.cost;
}

/** 巡展转生预览：可获得的星章 */
export function previewPrestigeStars(s: GameState): { total: number; fromLv: number; fromSe: number; fromBoxes: number } {
  const fromLv = s.shopLevel * 2;
  const fromSe = s.runSe * 12;
  const fromBoxes = Math.floor(s.runBoxes / 100) * 5;
  return { total: fromLv + fromSe + fromBoxes, fromLv, fromSe, fromBoxes };
}

/** 执行巡展：保留图鉴点亮(toys已解锁记录)但收回实物公仔（折算为星章已含），重置本轮数值 */
export function doPrestige(prev: GameState): GameState {
  const stars = previewPrestigeStars(prev).total;
  // 保留图鉴“点亮徽章”（用一个永久集合记录在 bestQuality 之外的字段？我们用 toys.copies 保留为1表示点亮但实物清空？
  // 更干净做法：另用 state 字段存永久点亮图鉴。这里简单处理：图鉴永久点亮保存在 bestQuality>=0 的 key 集合中 -> 新建 unlockedDex）
  const dex: Record<string, boolean> = { ...(prev.unlockedDex ?? {}) };
  for (const id of Object.keys(prev.toys)) if (prev.toys[id].copies > 0) dex[id] = true;
  const t = { ...prev.talents };
  const ns = createInitialState(t, prev);
  ns.unlockedDex = dex;
  ns.seTickets = { ...(prev.seTickets ?? {}) };
  ns.seTicketClaimed = [...(prev.seTicketClaimed ?? [])];
  ns.starLv = { ...(prev.starLv ?? {}) }; // 满星升星永久保留，重开也不没收心血
  ns.toyShards = { ...(prev.toyShards ?? {}) }; // 每款专属碎片同样保留
  ns.bestQuality = { ...(prev.bestQuality ?? {}) }; // 历史最佳品级也永久保留
  ns.decorOwned = [...(prev.decorOwned ?? DEFAULT_DECOR_OWNED)];
  ns.decorEquipped = { ...DEFAULT_DECOR_EQUIPPED, ...(prev.decorEquipped ?? {}) };
  ns.shards = prev.shards; // 碎片也永久保留
  // 挑战周目重开不重复赠送星章（防止保留升星/碎片后反复重开刷星章）；星章通过正常升级、套装与尾货获得
  ns.prestige = prev.prestige;
  ns.prestigeCount = prev.prestigeCount + 1;
  ns.bootlegs = {}; // 邪神库存重开（黑历史图鉴计数用 dex 或累计统计保留？保留黑历史计数更友好）
  ns.bootlegs = { ...prev.bootlegs };
  ns.lifetimeBoxes = prev.lifetimeBoxes;
  // 声望树开局公仔赠品：自带机器不影响图鉴
  return ns;
}

/** 图鉴是否点亮（支持巡展后永久保留点亮记录） */
export function isToyDiscovered(s: GameState, toyId: string): boolean {
  if (s.unlockedDex && s.unlockedDex[toyId]) return true;
  return (s.toys[toyId]?.copies ?? 0) > 0;
}

export function discoveredBaseCount(s: GameState, sid: SeriesId): number {
  return SERIES_MAP[sid].toys.filter((t) => t.rarity !== 'SE' && t.rarity !== 'SP' && isToyDiscovered(s, t.id)).length;
}

export function totalDiscoveredCount(s: GameState): number {
  return SERIES_ORDER.reduce((acc, sid) => acc + discoveredBaseCount(s, sid), 0);
}

export function totalAllDiscoveredCount(s: GameState): number {
  return SERIES_LIST.reduce((acc, ser) => acc + ser.toys.filter((t) => isToyDiscovered(s, t.id)).length, 0);
}

export function seDiscoveredCount(s: GameState): number {
  return SERIES_ORDER.filter((sid) => SERIES_MAP[sid].toys.some((t) => t.rarity === 'SE' && isToyDiscovered(s, t.id))).length;
}

export function starLvOf(s: GameState, toyId: string): number {
  return s.starLv?.[toyId] ?? 1;
}

/** 碎片升星费用（按稀有度区分：普通卡好升，隐藏高追求）：不足时自动用通用碎片补差 */
export function starUpgradeCost(curStar: number, rarity: string = 'N'): number {
  const byR = BALANCE.starCostByRarity;
  const arr = (byR && byR[rarity]) || BALANCE.starUpgradeCosts || [0, 15, 35, 75, 140];
  return arr[Math.max(1, Math.min(4, curStar))] ?? 140;
}

export function upgradeToyStar(prev: GameState, toyId: string): GameState {
  if (!isToyDiscovered(prev, toyId)) return prev;
  const curStar = starLvOf(prev, toyId);
  if (curStar >= 5) return prev;
  const rarity = TOY_MAP[toyId]?.rarity ?? 'N';
  const cost = starUpgradeCost(curStar, rarity);
  const s = cloneState(prev);
  if (!spendToyShards(s, toyId, cost)) return prev;
  s.starLv[toyId] = curStar + 1;
  return s;
}

/** 图鉴/展柜展示用：某公仔专属碎片进度 xxx/xxx（以及通用碎片可抵扣数） */
export function toyShardInfo(s: GameState, toyId: string): { own: number; universal: number; need: number; curStar: number; maxStar: boolean; canUpgrade: boolean } {
  const curStar = starLvOf(s, toyId);
  const maxStar = curStar >= 5;
  const own = s.toyShards?.[toyId] ?? 0;
  const rarity = TOY_MAP[toyId]?.rarity ?? 'N';
  const need = maxStar ? 0 : starUpgradeCost(curStar, rarity);
  return { own, universal: s.shards, need, curStar, maxStar, canUpgrade: !maxStar && own + s.shards >= need };
}

export function completedSeriesCount(s: GameState): number {
  return SERIES_LIST.filter((ser) => ser.toys.every((t) => isToyDiscovered(s, t.id))).length;
}

export function isSeriesSetCompleted(s: GameState, sid: SeriesId): boolean {
  return SERIES_MAP[sid].toys.every((t) => isToyDiscovered(s, t.id));
}

// 展柜收租参数：按系列盒价与稀有度系数计算（与失控的 t.value 解耦，防后期核裂变）
export const RARITY_YIELD_MULT: Record<string, number> = { N: 1, R: 1.3, SR: 1.8, SP: 3.0, SE: 5.0 };
export const WALL_YIELD_RATE = 1; // 兼容测试引用（分段基数直接存于 balance.shelfBaseBySeries）

export function shelfGps(s: GameState): number {
  const baseMap = BALANCE.shelfBaseBySeries || { forest: 0.6, ocean: 0.95, sweet: 1.4, magma: 2.0, astral: 2.8, cyber: 3.8 };
  let sum = 0;
  for (const tid of s.shelfIds) {
    const t = TOY_MAP[tid];
    if (!t || !t.series) continue;
    const qi = s.bestQuality[tid] ?? 2;
    const starMult = 1 + (starLvOf(s, tid) - 1) * 0.12; // 每升 1 星展柜产金 +12%
    const base = baseMap[t.series] ?? 1;
    sum += base * (RARITY_YIELD_MULT[t.rarity] ?? 1) * Q_SHELF_MULT[qi] * starMult;
  }
  // 大玻璃展柜：仅有效收租展位（caseCapacity）内的陈列提供底座租金（约为墙上的 30%）
  let caseSum = 0;
  let paidSlots = 0;
  const cap = caseCapacity(s);
  for (const tid of s.bigCaseIds) {
    if (paidSlots >= cap) break;
    if ((s.toys[tid]?.copies ?? 0) <= 0) continue;
    const t = TOY_MAP[tid];
    if (!t || !t.series) continue;
    paidSlots++;
    const starM = 1 + (starLvOf(s, tid) - 1) * 0.12;
    caseSum += (baseMap[t.series] ?? 1) * 0.3 * (RARITY_YIELD_MULT[t.rarity] ?? 1) * starM;
  }
  const setBonus = 1 + completedSeriesCount(s) * 0.15; // 图鉴集齐一套全店挂机 +15%
  const vipMult = 1 + talentLv(s, 'vipIncome') * 0.25;
  const bootSum = s.bootShowcaseIds.length * 5;
  const fameMult = 1 + fameShelfBonusPct(s) / 100; // 装修人气只加展柜挂机收金
  const base = (sum + caseSum) * setBonus * vipMult * fameMult + bootSum;
  return Math.max(1.5, base);
}

export function setShelfToggle(prev: GameState, toyId: string): GameState {
  // 墙上 C 位与大玻璃展柜互不抢位置：上墙只是把这只公仔额外摆到墙上，撤下墙也不影响它在展柜里陈列
  const s = cloneState(prev);
  if (!s.bigCaseIds.includes(toyId) && (s.toys[toyId]?.copies ?? 0) > 0) s.bigCaseIds.push(toyId);
  if (s.shelfIds.includes(toyId)) {
    s.shelfIds = s.shelfIds.filter((x) => x !== toyId);
  } else {
    if (s.shelfIds.length >= wallCapacity(s)) return prev;
    s.shelfIds.push(toyId);
  }
  return s;
}

export function moveBetweenShelves(prev: GameState, toyId: string): GameState {
  return setShelfToggle(prev, toyId);
}

export function removeFromShelves(prev: GameState, toyId: string): GameState {
  const s = cloneState(prev);
  s.shelfIds = s.shelfIds.filter((x) => x !== toyId);
  return s;
}

export function toggleLock(prev: GameState, toyId: string): GameState {
  const s = cloneState(prev);
  s.lockedIds = s.lockedIds.includes(toyId) ? s.lockedIds.filter((x) => x !== toyId) : [...s.lockedIds, toyId];
  return s;
}

export function autoFillAllEmpty(prev: GameState): GameState {
  const s = cloneState(prev);
  for (const t of SERIES_LIST.flatMap((x) => x.toys)) {
    if (!isToyDiscovered(s, t.id)) continue;
    if (!s.toys[t.id] || s.toys[t.id].copies <= 0) continue; // 只有库存里有实物才能摆（巡展后需重新抽实物）
    if (s.shelfIds.includes(t.id) || s.bigCaseIds.includes(t.id)) continue;
    if (s.shelfIds.length < wallCapacity(s)) s.shelfIds.push(t.id);
    else if (s.bigCaseIds.length < caseCapacity(s)) s.bigCaseIds.push(t.id);
  }
  return s;
}

export function claimSupply(prev: GameState): GameState {
  const now = Date.now();
  if (now - prev.supplyClaimAt < 60000) return prev;
  const s = cloneState(prev);
  s.supplyClaimAt = now;
  const gift = Math.max(160, Math.round(120 + s.shopLevel * 45));
  s.gold += gift;
  s.freeBoxes.forest += 2;
  if (isSeriesUnlocked(s, 'ocean')) s.freeBoxes.ocean += 1;
  return s;
}

export function supplyPackCost(s: GameState, sid: SeriesId): number {
  return Math.round(boxUnitCost(s, sid, 'official') * 8);
}

/** 金币加购补给箱：消耗现金换 3 张当前系列免费券 + 50 通用碎片（给现金与通用碎片互换一个健康出口） */
export function buySupplyPack(prev: GameState, sid: SeriesId): GameState | null {
  const s = cloneState(prev);
  const cost = supplyPackCost(s, sid);
  if (s.gold < cost) return null;
  s.gold -= cost;
  s.freeBoxes[sid] = (s.freeBoxes[sid] ?? 0) + 3;
  s.shards += 60;
  return s;
}

export function buyDecor(prev: GameState, itemId: string, equipSlotKey?: string): GameState {
  const item = DECOR_MAP[itemId];
  if (!item) return prev;
  if ((prev.decorOwned ?? []).includes(itemId)) return equipDecor(prev, itemId, equipSlotKey);
  if (prev.gold < item.cost) return prev;
  const s = cloneState(prev);
  s.gold -= item.cost;
  s.decorOwned = [...(s.decorOwned ?? []), itemId];
  return equipDecor(s, itemId, equipSlotKey);
}

export function equipDecor(prev: GameState, itemId: string, subTarget?: string): GameState {
  const item = DECOR_MAP[itemId];
  if (!item) return prev;
  if (!(prev.decorOwned ?? []).includes(itemId)) return prev;
  const s = cloneState(prev);
  let key: string = item.slot;
  if (item.slot === 'wallArt') key = subTarget === 'wallArtR' ? 'wallArtR' : subTarget === 'wallArtL' ? 'wallArtL' : (!s.decorEquipped.wallArtL ? 'wallArtL' : 'wallArtR');
  else if (item.slot === 'prop') key = subTarget === 'propR' ? 'propR' : subTarget === 'propL' ? 'propL' : (!s.decorEquipped.propL ? 'propL' : 'propR');
  // 若这件物品已经挂在另一个同类槽，先摘下旧槽避免一件两挂
  if (item.slot === 'wallArt') {
    if (s.decorEquipped.wallArtL === itemId && key !== 'wallArtL') s.decorEquipped.wallArtL = '';
    if (s.decorEquipped.wallArtR === itemId && key !== 'wallArtR') s.decorEquipped.wallArtR = '';
  }
  if (item.slot === 'prop') {
    if (s.decorEquipped.propL === itemId && key !== 'propL') s.decorEquipped.propL = '';
    if (s.decorEquipped.propR === itemId && key !== 'propR') s.decorEquipped.propR = '';
  }
  s.decorEquipped[key] = itemId;
  return s;
}

export function unequipDecor(prev: GameState, slotKey: string): GameState {
  const s = cloneState(prev);
  const defaults = DEFAULT_DECOR_EQUIPPED[slotKey] ?? '';
  if (slotKey === 'showcase' || slotKey === 'pedestal' || slotKey === 'coating' || slotKey === 'tablecloth' || slotKey === 'cardSkin') {
    s.decorEquipped[slotKey] = defaults;
  } else {
    s.decorEquipped[slotKey] = '';
  }
  return s;
}

export function applyOffline(prev: GameState, now = Date.now()): { state: GameState; report: OfflineReport | null } {
  const seconds = Math.min(8 * 3600, Math.max(0, (now - prev.lastSavedAt) / 1000));
  const s = cloneState(prev);
  s.lastSavedAt = now;
  if (seconds < 60) return { state: s, report: null };

  const goldStart = s.gold;
  let machineBudget = 0;
  let actualBoxes = 0;
  let shardGain = 0;
  const newIds: string[] = [];
  const seenBefore = new Set(Object.keys(s.toys).filter((id) => (s.toys[id]?.copies ?? 0) > 0));
  let seCount = 0;

  type MUnit = { series: SeriesId; interval: number; acc: number };
  const machines: MUnit[] = [];
  const speedMult = 1 + talentLv(s, 'autoSpeed') * 0.08;
  const intSec = autoIntervalSec(s.upgrades.auto) / speedMult;
  if (s.upgrades.auto > 0 && s.autoEnabled) machines.push({ series: s.autoSeries, interval: intSec, acc: 0 });
  if (s.upgrades.auto > 0 && talentLv(s, 'secondMachine') > 0 && s.autoEnabled2) machines.push({ series: s.autoSeries2, interval: intSec, acc: 0 });

  let gps = shelfGps(s);
  for (let sec = 1; sec <= Math.floor(seconds); sec++) {
    s.gold += gps * 0.55;
    machineBudget += gps * 0.45;
    addShopXp(s, BALANCE.idleXpPerSec ?? 2.5, false);
    s.boxXpTimer += 1;
    if (s.boxXpTimer >= 60) {
      s.boxXpTimer = 0;
      s.boxXpWindow = 0;
      gps = shelfGps(s);
    }
    if (sec % 180 === 0) {
      s.hotSeries = SERIES_ORDER[(SERIES_ORDER.indexOf(s.hotSeries) + 1) % SERIES_ORDER.length];
      s.promos = randomChannelPromos();
    }

    for (const m of machines) {
      m.acc += 1;
      let guard = 0;
      while (m.acc >= m.interval && guard < 30) {
        m.acc -= m.interval;
        guard++;
        let sid = m.series;
        const candidates = SERIES_ORDER.filter((u) => isSeriesUnlocked(s, u));
        if (!isSeriesUnlocked(s, sid)) sid = candidates[candidates.length - 1] ?? 'forest';
        let unitCost = boxUnitCost(s, sid, 'official');
        const initialFree = s.freeBoxes[sid] > 0;
        if (!initialFree && machineBudget < unitCost) {
          const affordable = candidates.filter((u) => machineBudget >= boxUnitCost(s, u, 'official')).sort((a, b) => boxUnitCost(s, a, 'official') - boxUnitCost(s, b, 'official'));
          if (affordable.length) { sid = affordable[affordable.length - 1]; unitCost = boxUnitCost(s, sid, 'official'); }
          else { m.acc = 0; break; }
        }
        const finalUseFree = s.freeBoxes[sid] > 0;
        if (finalUseFree) s.freeBoxes[sid] -= 1;
        else machineBudget -= unitCost;
        const gB = s.gold;
        const r = settleOneBox(s, sid, 'official', finalUseFree ? false : undefined, finalUseFree ? 0 : unitCost, false, undefined, 1, false, finalUseFree);
        const dG = s.gold - gB;
        machineBudget += dG;
        s.gold = gB;
        s.runBoxes += 1;
        s.lifetimeBoxes += 1;
        actualBoxes += 1;
        shardGain += r.shardGain;
        if (r.toy) {
          if (!seenBefore.has(r.toy.id)) { newIds.push(r.toy.id); seenBefore.add(r.toy.id); }
          if (r.toy.rarity === 'SE') seCount += 1;
        }
      }
      if (m.acc > m.interval * 3) m.acc = 0;
    }
  }
  s.gold += machineBudget;
  s.hotUntil = now + 180000;

  return {
    state: s,
    report: {
      seconds,
      boxesOpened: actualBoxes,
      goldTotal: Math.round(s.gold - goldStart),
      shardsTotal: shardGain,
      newToys: newIds.slice(0, 6).map((id) => TOY_MAP[id]?.name ?? id),
      seCount,
    },
  };
}

export function saveState(s: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...s, lastSavedAt: Date.now() }));
  } catch {
    // ignore
  }
}

export function freshNewGame(): GameState {
  const s = createInitialState();
  // 开店即摆出 4 只橱窗样品，让新手第一眼就有「潮玩店」的感觉
  s.toys = { ft_01: { copies: 1 }, ft_02: { copies: 1 }, ft_03: { copies: 1 }, ft_04: { copies: 1 } };
  s.bestQuality = { ft_01: 2, ft_02: 2, ft_03: 2, ft_04: 2 };
  s.unlockedDex = { ft_01: true, ft_02: true, ft_03: true, ft_04: true };
  s.shelfIds = ['ft_01', 'ft_02', 'ft_03', 'ft_04'];
  return s;
}

export function loadState(): { state: GameState; report: OfflineReport | null } {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { state: freshNewGame(), report: null };
    const p = JSON.parse(raw) as GameState;
    if (p.version !== 3 || typeof p.gold !== 'number') throw new Error('version');
    const base = createInitialState();
    const merged: GameState = {
      ...base,
      ...p,
      upgrades: { ...base.upgrades, ...p.upgrades },
      freeBoxes: { ...base.freeBoxes, ...p.freeBoxes },
      talents: { ...(p.talents ?? {}) },
      unlockedDex: { ...(p.unlockedDex ?? {}) },
      starLv: { ...(p.starLv ?? {}) },
      toyShards: { ...(p.toyShards ?? {}) },
      autoRecycleDup: p.autoRecycleDup !== false,
      promos: { ...randomChannelPromos(), ...(p.promos ?? {}) },
      promoCounter: typeof p.promoCounter === 'number' ? p.promoCounter : 0,
      decorOwned: Array.isArray(p.decorOwned) ? Array.from(new Set([...DEFAULT_DECOR_OWNED, ...p.decorOwned])) : [...DEFAULT_DECOR_OWNED],
      decorEquipped: { ...DEFAULT_DECOR_EQUIPPED, ...(p.decorEquipped ?? {}) },
      seTickets: { ...(p.seTickets ?? {}) },
      seTicketClaimed: Array.isArray(p.seTicketClaimed) ? p.seTicketClaimed : [],
      claimedMilestones: Array.isArray(p.claimedMilestones) ? p.claimedMilestones : [],
    };
    return applyOffline(merged, Date.now());
  } catch {
    return { state: freshNewGame(), report: null };
  }
}

export function exportSave(s: GameState): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify({ ...s, lastSavedAt: Date.now() }))));
}

export function importSave(code: string): GameState {
  const p = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (typeof p.gold !== 'number' || p.version !== 3) throw new Error('bad');
  return p;
}

export const MAX_BEST_Q = 4;


export function toggleBootShowcase(prev: GameState, bootId: string): GameState {
  const s = cloneState(prev);
  if (s.bootShowcaseIds.includes(bootId)) {
    s.bootShowcaseIds = s.bootShowcaseIds.filter((x) => x !== bootId);
  } else if (s.bootShowcaseIds.length < 2) {
    s.bootShowcaseIds.push(bootId);
  } else {
    s.bootShowcaseIds = [s.bootShowcaseIds[1], bootId];
  }
  return s;
}
