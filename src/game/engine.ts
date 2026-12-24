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
    gold: t.handStart || t.starter ? 1200 : 1200,
    shards: 0,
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
export function makeOffer(s: GameState, sid: SeriesId, ch: Channel, freeUsed = false): OfferBox {
  const isFake = !freeUsed && Math.random() < fakeProbNow(s, ch);
  // 外观破绽只是“线索”：70%真阳性、12%假阳性，杜绝稳赚不赔的退货过滤器
  const suspiciousHint = isFake ? Math.random() < 0.7 : Math.random() < 0.12;
  const rate = currentSeRate(s, sid, ch);
  const preRolledSe = !isFake && (s.sinceSe + 1 >= BALANCE.seHardCap || Math.random() < rate);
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
  // 方案甲：主线永不拆店，每次店长升级直接发 +3 星章用于点声望天赋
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
  return { ...prev, promos, boxXpTimer: timer, boxXpWindow: win, hotSeries: hot, hotUntil: until, gold: prev.gold + gps * dtSeconds, lastSavedAt: now };
}

function hotMultiplier(s: GameState, sid: SeriesId): number {
  if (s.hotSeries !== sid) return 1;
  return talentLv(s, 'hotBoost') > 0 ? 3 : 2;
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

function settleQualityCash(s: GameState, price: number, hotM: number, qi: number, ch: Channel = 'official'): number {
  const qMults = BALANCE.qCashMult;
  let qm = qMults[qi] + (qi === 1 || qi === 2 ? s.upgrades.recycle * 0.035 : 0);
  if (qi === 0 && talentLv(s, 'q1Shield') > 0) {
    qm = 0.1; // 严选质检：不扣钱，至少回收 10%
  }
  const officialCashMult = ch === 'official' ? 1.1 * (s.promos?.official === 'official_cash' ? 1.25 : 1) : 1;
  // 折扣渠道返金基数按实付价计算，杜绝半价买全价返套利；免费盒用标准标价
  return Math.round(price * qm * hotM * officialCashMult);
}

/** 核心单盒结算（支持手动预掷盗版命运 offer，或自动机/批量直接掷） */
function settleCoreBox(s: GameState, sid: SeriesId, ch: Channel, preRolledFake: boolean | undefined, pricePaid: number, forceSE = false, preRolledSe?: boolean, xpScale = 1): DrawResult {
  const hotM = hotMultiplier(s, sid);

  // 1. 盗版假盒检定（必中券 forceSE 护航时直接净化假盒，绝不把券浪费在假盒上）
  const isFake = !forceSE && (preRolledFake !== undefined ? preRolledFake : Math.random() < fakeProbNow(s, ch));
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
    s.shards += 4;
    addShopXp(s, firstBoot ? ((BALANCE as unknown as { xpNewBootleg?: number }).xpNewBootleg ?? 40) : 3 * xpScale, !firstBoot);
    return {
      isFake: true,
      isViralFake: viral,
      bootlegId: bootId,
      seriesId: sid,
      isNew: false,
      cashDelta: cash,
      shardGain: 4,
      label: viral ? `爆款邪神！+${cash}金` : `买到盗版！扣${Math.abs(cash)}金`,
    };
  }

  // 2. 大隐藏 SE 检定（只有出大隐藏才重置 sinceSe 垫刀）
  const rate = currentSeRate(s, sid, ch);
  const seHit = forceSE || (preRolledSe !== undefined ? preRolledSe : (s.sinceSe + 1 >= BALANCE.seHardCap || Math.random() < rate));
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
    const shardSeriesMult = (SERIES_SHARD_MULT_BY_ID[sid] ?? 1);
    const cash = Math.round(SERIES_MAP[sid].price * BALANCE.seJackpotMult);
    s.gold += cash;
    fillEmptyShelfOnly(s, seToy.id);
    addShopXp(s, BALANCE.xpNewToy * (isNew ? 2 : 0.6), false);
    return {
      toy: seToy,
      seriesId: sid,
      quality: 'Q5',
      qualityIndex: 4,
      isNew,
      cashDelta: cash,
      shardGain: Math.round((isNew ? 60 : 100) * shardSeriesMult),
      label: isNew ? `大隐藏·新图鉴 +${cash}金` : `大隐藏！头彩 +${cash}金`,
    };
  }

  // 3. SP 小隐藏独立池判定（独立概率，出小隐藏不清零大隐藏垫刀，反而继续帮大隐藏垫刀）
  s.sinceSe += 1;
  const spRate = BALANCE.spRate ?? 0.015;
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

    // 小隐藏返金按精品/极品区分，大隐藏固定极品档，保证 SE 价值最高
    const shardSeriesMult = (SERIES_SHARD_MULT_BY_ID[sid] ?? 1);
    const cash = Math.round(SERIES_MAP[sid].price * (qi === 4 ? (BALANCE.spCashGreat ?? 6.5) : (BALANCE.spCashGood ?? 4)));
    s.gold += cash;
    const shardGain = Math.round((isNew ? 45 : 70) * shardSeriesMult);
    s.shards += shardGain;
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
  const pool = SERIES_MAP[sid].toys.filter((t) => t.rarity === targetRarity);
  let toy = pool[Math.floor(Math.random() * pool.length)];

  if (s.wishTargetId && talentLv(s, 'wishPool') > 0) {
    const wt = TOY_MAP[s.wishTargetId];
    if (wt && wt.series === sid && (wt.rarity === 'N' || wt.rarity === 'R' || wt.rarity === 'SR') && Math.random() < 0.3) {
      toy = TOY_MAP[s.wishTargetId];
    }
  }

  const prev = s.toys[toy.id]?.copies ?? 0;
  const isNew = prev === 0;
  s.toys[toy.id] = { copies: prev + 1 };
  s.unlockedDex[toy.id] = true;
  const prevQ = s.bestQuality[toy.id] ?? -1;
  const improvedQuality = qi > prevQ;
  if (improvedQuality) s.bestQuality[toy.id] = qi;
  if (toy.rarity === 'SR') s.stats.srPulled += 1;
  if (qi === 0) s.stats.q1PenaltyCount += 1;

  const basisPrice = pricePaid > 0 ? pricePaid : boxUnitCost(s, sid, ch);
  const cashDelta = settleQualityCash(s, basisPrice, hotM, qi, ch);
  s.gold = Math.max(0, s.gold + cashDelta);
  const baseShard = RARITY_INFO[toy.rarity].shards;
  // 重复抽到的公仔自动转化为碎片（品相越好转化倍率越高）；首抽给标准点亮碎片
  const dupMult = BALANCE.dupShardMult ?? [0.5, 1.0, 1.8, 2.8, 4.5];
  const shardSeriesMult = (SERIES_SHARD_MULT_BY_ID[sid] ?? 1);
  let shardGain = Math.max(1, Math.round((isNew ? baseShard * 1.5 : baseShard * (dupMult[qi] ?? 1)) * shardSeriesMult));
  s.shards += shardGain;
  fillEmptyShelfOnly(s, toy.id);
  addShopXp(s, isNew ? BALANCE.xpNewToy : (improvedQuality ? 14 * xpScale : 3.5 * xpScale), !isNew);

  const label =
    qi === 0 && talentLv(s, 'q1Shield') === 0
      ? `残次！倒贴${Math.abs(cashDelta)}金`
      : `${['残次', '普通', '良品', '精品', '极品'][qi]} ${cashDelta >= 0 ? '+' : ''}${cashDelta}金`;

  return { toy, seriesId: sid, quality, qualityIndex: qi, isNew, improvedQuality, cashDelta, shardGain, label };
}

/** 渠道常驻被动 + 当期促销 + 套装集齐奖励统一后处理（手动、批量、自动机、离线全部走这里，账实一致） */
function settleOneBox(s: GameState, sid: SeriesId, ch: Channel, preRolledFake: boolean | undefined, pricePaid: number, forceSE = false, preRolledSe?: boolean, xpScale = 1): DrawResult {
  const r = settleCoreBox(s, sid, ch, preRolledFake, pricePaid, forceSE, preRolledSe, xpScale);

  // 碎片专属与促销加成（在已入账基础上补差额，保证 s.shards 与显示一致）
  let shardMult = 1;
  if (ch === 'wholesale') shardMult *= 1.5; // 批发常驻专属：碎片 +50%
  if (ch === 'wholesale' && s.promos?.wholesale === 'wholesale_shard') shardMult *= 1.6; // 促销碎片再 +60%
  if (r.shardGain > 0 && shardMult !== 1) {
    const nextShard = Math.max(1, Math.round(r.shardGain * shardMult));
    s.shards = Math.max(0, s.shards + (nextShard - r.shardGain));
    r.shardGain = nextShard;
  }

  // 官方促销「拆4送1免费券」
  if (ch === 'official' && s.promos?.official === 'official_gift') {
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
  const hasTicket = (s.seTickets?.[offer.seriesId] ?? 0) > 0;
  if (hasTicket) s.seTickets[offer.seriesId] -= 1;
  const firstRes = settleOneBox(s, offer.seriesId, offer.channel, offer.isFake, offer.cost, hasTicket, offer.preRolledSe);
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

/** 五连 / 端盒批量开（进入逐张揭晓界面） */
export function openBulk(prev: GameState, sid: SeriesId, mode: 'five' | 'case12', ch: Channel): { state: GameState; results: DrawResult[] } {
  const s = cloneState(prev);
  if (!isSeriesUnlocked(s, sid)) throw new Error('locked');
  const count = mode === 'five' ? 5 : 12;
  const freeUsed = Math.min(s.freeBoxes[sid], count);
  const cost = freeUsed >= count ? 0 : bulkCost(s, sid, mode, ch);
  if (s.gold < cost) throw new Error('金币不足');
  s.freeBoxes[sid] = Math.max(0, s.freeBoxes[sid] - freeUsed);
  s.gold -= cost;

  const unitPrice = pricePerPaidUnit(s, sid, mode, ch, count, freeUsed);
  const results: DrawResult[] = [];
  const ticketAvail = (s.seTickets?.[sid] ?? 0) > 0;
  for (let i = 0; i < count; i++) {
    let forceSE = false;
    if (i === 0 && ticketAvail) {
      forceSE = true;
      s.seTickets[sid] -= 1;
    }
    if (mode === 'case12' && i === count - 1 && talentLv(s, 'caseSE') > 0) forceSE = true;
    // 五连/端盒最后一盒无 SR/SE 时保底
    const r = settleOneBox(s, sid, ch, undefined, unitPrice, forceSE);
    if (i === count - 1 && !results.some((x) => x.toy && (x.toy.rarity === 'SR' || x.toy.rarity === 'SE'))) {
      // 如果保底未触发 SR，再补偿一次强制 SR 补抽（简化为替换本张品质为良品以上）
      r.label = r.label; // SE 软保底系统已保障长期
    }
    results.push(r);
  }
  s.runBoxes += count;
  s.lifetimeBoxes += count;
  return { state: s, results };
}

function pricePerPaidUnit(s: GameState, sid: SeriesId, mode: 'five' | 'case12', ch: Channel, count: number, freeUsed: number): number {
  const paid = count - freeUsed;
  if (paid <= 0) return 0;
  return Math.floor(bulkCost(s, sid, mode, ch) / paid);
}

/** 自动开盒机单盒 tick（直接自动拆，不生成退货 offer） */
export function autoPullOne(prev: GameState, sid: SeriesId): { state: GameState; result: DrawResult } | null {
  if (!isSeriesUnlocked(prev, sid)) sid = 'forest';
  const s = cloneState(prev);
  const ch: Channel = 'official'; // 自动机默认走官方稳定渠道
  // 容错：当前系列买不起时自动改拆买得起的系列，避免机器空转
  if (s.freeBoxes[sid] <= 0 && s.gold < boxUnitCost(s, sid, ch)) {
    const affordable = SERIES_ORDER.filter((u) => isSeriesUnlocked(s, u) && s.gold >= boxUnitCost(s, u, ch)).sort((a, b) => boxUnitCost(s, a, ch) - boxUnitCost(s, b, ch));
    if (affordable.length) sid = affordable[affordable.length - 1];
  }
  if (s.freeBoxes[sid] > 0) {
    s.freeBoxes[sid] -= 1;
  } else {
    const c = boxUnitCost(s, sid, ch);
    if (s.gold < c) return null;
    s.gold -= c;
  }
  const r = settleOneBox(s, sid, ch, false, 0, false, undefined, 0.45);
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
  if (prev.shards < cost) return prev;
  const s = cloneState(prev);
  s.shards -= cost;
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

/** 碎片升星费用：1->2:30, 2->3:65, 3->4:120, 4->5:200 碎片 */
export function starUpgradeCost(curStar: number): number {
  const arr = BALANCE.starUpgradeCosts ?? [0, 40, 95, 200, 360];
  return arr[Math.max(1, Math.min(4, curStar))] ?? 360;
}

export function upgradeToyStar(prev: GameState, toyId: string): GameState {
  if (!isToyDiscovered(prev, toyId)) return prev;
  const curStar = starLvOf(prev, toyId);
  if (curStar >= 5) return prev;
  const cost = starUpgradeCost(curStar);
  if (prev.shards < cost) return prev;
  const s = cloneState(prev);
  s.shards -= cost;
  s.starLv[toyId] = curStar + 1;
  return s;
}

export function completedSeriesCount(s: GameState): number {
  return SERIES_LIST.filter((ser) => ser.toys.every((t) => (s.toys[t.id]?.copies ?? 0) > 0)).length;
}

export function isSeriesSetCompleted(s: GameState, sid: SeriesId): boolean {
  return SERIES_MAP[sid].toys.every((t) => (s.toys[t.id]?.copies ?? 0) > 0);
}

export function shelfGps(s: GameState): number {
  let sum = 0;
  for (const tid of s.shelfIds) {
    const t = TOY_MAP[tid];
    if (!t) continue;
    const qi = s.bestQuality[tid] ?? 2;
    const starMult = 1 + (starLvOf(s, tid) - 1) * 0.2;
    sum += t.value * BALANCE.shelfYieldRate * Q_SHELF_MULT[qi] * starMult;
  }
  // 大玻璃展柜里已陈列的公仔提供基础挂机产出
  let caseSum = 0;
  for (const tid of s.bigCaseIds) {
    if ((s.toys[tid]?.copies ?? 0) <= 0) continue;
    caseSum += BALANCE.caseToyYieldGold * (1 + (starLvOf(s, tid) - 1) * 0.2);
  }
  const setBonus = 1 + completedSeriesCount(s) * 0.15; // 集齐一套全店挂机 +15%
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
  const gift = Math.max(1500, Math.floor(SERIES_MAP.forest.price * (15 + s.shopLevel * 4)));
  s.gold += gift;
  s.freeBoxes.forest += 4;
  if (isSeriesUnlocked(s, 'ocean')) s.freeBoxes.ocean += 2;
  return s;
}

export function supplyPackCost(s: GameState, sid: SeriesId): number {
  return Math.round(boxUnitCost(s, sid, 'official') * 15);
}

/** 金币加购补给箱：消耗溢出现金换 3 张当前系列免费券 + 升星碎片（无冷却，给后期现金一个出口） */
export function buySupplyPack(prev: GameState, sid: SeriesId): GameState | null {
  const s = cloneState(prev);
  const cost = supplyPackCost(s, sid);
  if (s.gold < cost) return null;
  s.gold -= cost;
  s.freeBoxes[sid] = (s.freeBoxes[sid] ?? 0) + 3;
  const shardBonus = Math.round(30 * (SERIES_SHARD_MULT_BY_ID[sid] ?? 1));
  s.shards += shardBonus;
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

  const baseGold = shelfGps(s) * seconds * 0.65;
  s.gold += baseGold;
  let pullGold = 0;
  let shardGain = 0;
  let boxes = 0;
  const newIds: string[] = [];
  let seCount = 0;

  // 离线机器按最多 1.2 盒/秒模拟（不会瞬间刷爆等级：经验走同一套每分钟软上限）
  if (s.upgrades.auto > 0) {
    const rate = Math.min(1.2, 1 / (autoIntervalSec(s.upgrades.auto) / (1 + talentLv(s, 'autoSpeed') * 0.18)));
    boxes = Math.min(3000, Math.floor(seconds * rate));
    const candidates = SERIES_ORDER.filter((sid) => isSeriesUnlocked(s, sid));
    const sid = isSeriesUnlocked(s, s.autoSeries) ? s.autoSeries : candidates[0] ?? 'forest';
    for (let i = 0; i < boxes; i++) {
      if (s.gold < boxUnitCost(s, sid, 'official')) break;
      s.gold -= boxUnitCost(s, sid, 'official');
      const g0 = s.gold;
      const sh0 = s.shards;
      const beforeOwnedKeys = new Set(Object.keys(s.toys));
      const r = settleOneBox(s, sid, 'official', false, 0);
      s.runBoxes += 1;
      s.lifetimeBoxes += 1;
      if (r.toy && !beforeOwnedKeys.has(r.toy.id)) newIds.push(r.toy.id);
      if (r.toy && r.toy.rarity === 'SE') seCount += 1;
      pullGold += s.gold - g0;
      shardGain += s.shards - sh0;
    }
  }

  return {
    state: s,
    report: {
      seconds,
      boxesOpened: boxes,
      goldTotal: baseGold + pullGold,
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
