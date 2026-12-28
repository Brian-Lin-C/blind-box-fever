import type { SeriesId } from '../game/types';
import { TOY_MAP } from '../game/data';
import { DECOR_MAP, DEFAULT_DECOR_OWNED } from '../game/decor';
import {
  COLORS, SERIES_META, LIVE_SERIES_MAP, RARITY_SELL_MULT, DUP_SHARDS, QUALITY_LIVE,
  SERIES_RARITY_WEIGHTS, SE_BASE_RATE, MEME_MAP, MEME_LIST, nextStarNeed,
  CAREER_STAGES, uniqueDexCountOf, hasOwnedSE, seriesCollectionProgress, isSeriesUnlocked,
} from './data';
import type { ActiveBet, CellItem, DropItem, LiveGameState, MemeGroup, RipEvent, WishOrder } from './types';

export const SAVE_KEY = 'zhubo_bie_shangtou_live_v1';
export const RENT_EVERY_PAID = 40; // 每累计买 40 个付费袋结算一次温和坑位费

export function currentRentAmount(s: LiveGameState): number {
  // 线性缓增 + 硬封顶：基数跟已解锁的最高货盘袋价走，永不指数爆炸或溢出 Infinity
  let maxP = 10;
  for (const sid of Object.keys(LIVE_SERIES_MAP) as SeriesId[]) {
    const m = LIVE_SERIES_MAP[sid];
    if (s.careerStage >= m.unlockAt) maxP = Math.max(maxP, m.packPrice);
  }
  const mult = Math.min(60, 5 + s.rentIdx * 0.35);
  return Math.round(maxP * mult);
}

export function createInitialState(): LiveGameState {
  const init: LiveGameState = {
    version: 1,
    cash: 500,
    debt: 0,
    seriesId: 'forest',
    wishColor: 3, // 默认许愿绿
    queue: 10, // 开局送 10 袋在桌上，点开就拆！
    board: Array(9).fill(null),
    streak: 0,
    wavePaid: 10,
    waveOpened: 0,
    wavePairs: 0,
    waveHidden: false,
    waveSECount: 0,
    activeBet: null,
    wishOrder: null,
    ordersDone: 0,
    fans: 128,
    careerStage: 0,
    spTickets: 0,
    seTickets: 0,
    claimedSeriesSetBonus: [],
    claimedSpSetBonus: [],
    lifetimeOpened: 0,
    lifetimePaid: 10,
    rentProgress: 0,
    rentIdx: 0,
    pitySe: 0,
    toys: {},
    decorOwned: [...DEFAULT_DECOR_OWNED],
    nextUid: 1,
    settings: {
      noInterrupt: false,
      memeParty: false,
      autoRefill: true,
      soundOn: true,
    },
    stats: { srCount: 0, spCount: 0, seCount: 0, memeCount: 0, maxWaveItems: 0, totalEarned: 0 },
  };
  init.wishOrder = makeWishOrder(init);
  return init;
}

export function makeWishOrder(s: LiveGameState): WishOrder {
  const P = LIVE_SERIES_MAP[s.seriesId].packPrice;
  const id = s.nextUid++;
  // 第一单固定为当前许愿色，30 秒教学闭环
  if (s.ordersDone === 0 && s.careerStage === 0 && s.lifetimeOpened < 30) {
    const c = s.wishColor;
    return { id, type: 'color', color: c, need: 2, progress: 0, reward: Math.round(P * 6.5), fans: 100, title: `拆出 2 只「${COLORS[c].name}」公仔` };
  }
  const r = Math.random();
  if (r < 0.75) {
    const c = Math.random() < 0.65 ? s.wishColor : Math.floor(Math.random() * COLORS.length);
    const need = Math.random() < 0.6 ? 3 : 4;
    return { id, type: 'color', color: c, need, progress: 0, reward: Math.round(P * (3 * need + 2)), fans: 50 * need + 40, title: `拆出 ${need} 只「${COLORS[c].name}」公仔` };
  } else if (r < 0.86) {
    const unlockedList = SERIES_META.filter((m) => isSeriesUnlocked(s, m.id));
    const pickCur = Math.random() < 0.55 || unlockedList.length <= 1;
    const m = pickCur ? LIVE_SERIES_MAP[s.seriesId] : unlockedList[Math.floor(Math.random() * unlockedList.length)];
    const need = pickCur ? 8 : 3;
    const reward = Math.round(P * (pickCur ? 14 : 16));
    return { id, type: 'series', seriesId: m.id, need, progress: 0, reward, fans: 180, title: `拆出 ${need} 只「${m.name}」盲袋公仔` };
  } else if (r < 0.94) {
    return { id, type: 'rare', need: 1, progress: 0, reward: Math.round(P * 10), fans: 220, title: '拆出 1 只 SR 典藏及以上稀有款' };
  } else {
    const need = s.settings.memeParty ? 2 : 1;
    return { id, type: 'meme', need, progress: 0, reward: Math.round(P * (need === 2 ? 9 : 6)), fans: 170, title: `拆出 ${need} 只阴间离谱款` };
  }
}

export function loadLiveState(): LiveGameState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as LiveGameState;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.board) || parsed.board.length !== 9) return createInitialState();
    const init = createInitialState();
    const merged: LiveGameState = {
      ...init,
      ...parsed,
      settings: { ...init.settings, ...parsed.settings },
      stats: { ...init.stats, ...parsed.stats },
      activeBet: parsed.activeBet ?? null,
      waveHidden: parsed.waveHidden ?? false,
      waveSECount: parsed.waveSECount ?? 0,
      claimedSeriesSetBonus: Array.isArray(parsed.claimedSeriesSetBonus) ? parsed.claimedSeriesSetBonus : [],
      claimedSpSetBonus: Array.isArray(parsed.claimedSpSetBonus) ? parsed.claimedSpSetBonus : [],
    };
    // 老存档兼容：若还没有生涯字段，按原累计拆袋量映射对应关卡，避免已解锁货盘被锁回去
    if (typeof parsed.careerStage !== 'number') {
      const o = parsed.lifetimeOpened || 0;
      merged.careerStage = o >= 1600 ? 4 : o >= 850 ? 3 : o >= 360 ? 2 : o >= 120 ? 1 : 0;
      merged.ordersDone = merged.careerStage === 1 ? 0 : merged.careerStage === 2 ? 5 : merged.careerStage === 3 ? 40 : 0;
    }
    if (!merged.wishOrder) merged.wishOrder = makeWishOrder(merged);
    return merged;
  } catch {
    return createInitialState();
  }
}

export function saveLiveState(s: LiveGameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    // 忽略存储配额异常
  }
}

function pickWeightedIndices(weights: number[]): number {
  const tot = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * tot;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

function makeBagDrop(s: LiveGameState): DropItem {
  const sid = s.seriesId;
  const P = LIVE_SERIES_MAP[sid].packPrice;

  // 必中券最优先：使用券则本袋必出对应隐藏（不被阴间截胡）
  const forcedTicket: 'se' | 'sp' | null = s.seTickets > 0 ? 'se' : s.spTickets > 0 ? 'sp' : null;
  if (forcedTicket === 'se') s.seTickets--;
  if (forcedTicket === 'sp') s.spTickets--;

  // 1. 阴间离谱款乱入判定（使用必中券时不触发）
  const memeProb = s.settings.memeParty ? 0.30 : 0.05;
  if (!forcedTicket && Math.random() < memeProb) {
    const group = Math.floor(Math.random() * 4) as MemeGroup;
    const pool = MEME_LIST.filter((m) => m.group === group);
    const def = pool[Math.floor(Math.random() * pool.length)];
    let baseSell = P * 0.25;
    let specialNote: string | undefined;
    let bonusBagsSelf = 0;
    if (group === 0) baseSell = P * 0.42;
    else if (group === 1) baseSell = P * 0.28;
    else if (group === 2) baseSell = P * 0.14;
    else {
      // 乱入组：方差爆炸，各有节目效果
      if (def.id === 'weird_1') { baseSell = P * 3.2; specialNote = '开出老板豪车！全场轰动！'; }
      else if (def.id === 'weird_2') {
        if (Math.random() < 0.5) { baseSell = P * 1.6; specialNote = '富豪亲笔真欠条！兑现金！'; }
        else { baseSell = P * 0.06; specialNote = '是张空头白条……'; }
      } else if (def.id === 'weird_3') { baseSell = P * 0.15; bonusBagsSelf = 3; specialNote = '免单金券：当场白送 3 袋！'; }
      else if (def.id === 'weird_4') baseSell = P * 0.24;
      else if (def.id === 'weird_5') baseSell = P * 0.38;
      else baseSell = P * 0.12;
    }
    return {
      id: def.id,
      name: def.name,
      isMeme: true,
      memeGroup: group,
      color: Math.floor(Math.random() * COLORS.length),
      rarity: 'M',
      qIdx: 2,
      baseSell,
      shardBase: 5 + group * 2,
      bonusBagsSelf,
      specialNote,
    };
  }

  // 2. 正常系列公仔：SE / SP / 常规
  s.pitySe++;
  let isSE = forcedTicket === 'se' || Math.random() < SE_BASE_RATE[sid];
  if (!forcedTicket) {
    if (s.pitySe >= 140) isSE = true;
    else if (s.pitySe >= 90) isSE = Math.random() < 0.03 * (s.pitySe - 89);
  }
  let rarity: 'N' | 'R' | 'SR' | 'SP' | 'SE';
  if (isSE) {
    rarity = 'SE';
    s.pitySe = 0;
  } else if (forcedTicket === 'sp' || Math.random() < 0.014) {
    rarity = 'SP';
  } else {
    const w = SERIES_RARITY_WEIGHTS[sid];
    rarity = (['N', 'R', 'SR'] as const)[pickWeightedIndices([w.N, w.R, w.SR])];
  }

  const toys = (Object.values(TOY_MAP) as { id: string; name: string; series: SeriesId; rarity: string }[]).filter(
    (t) => t.series === sid && t.rarity === rarity,
  );
  const chosen = toys[Math.floor(Math.random() * toys.length)] ?? Object.values(TOY_MAP)[0];

  let qWeights = [15, 38, 28, 15, 4];
  if (rarity === 'SP') qWeights = [0, 10, 35, 40, 15];
  if (rarity === 'SE') qWeights = [0, 0, 20, 45, 35];
  const qIdx = pickWeightedIndices(qWeights);

  return {
    id: chosen.id,
    name: chosen.name,
    isMeme: false,
    seriesId: sid,
    color: -1, // 占位，调用处统一赋颜色
    rarity,
    qIdx,
    baseSell: P * (RARITY_SELL_MULT[rarity] ?? 0.055) * QUALITY_LIVE[qIdx].mult,
    shardBase: DUP_SHARDS[rarity] ?? 2,
    ticketUsed: forcedTicket ?? undefined,
  };
}

export function placeBetPackage(s: LiveGameState, id: ActiveBet['id']): { ok: boolean; msg: string; rentEvents?: { rent: number; debtAdded: number }[] } {
  if (s.queue > 0) return { ok: false, msg: `先把桌上这 ${s.queue} 袋拆完（或点一键全拆），下一波押一把！` };
  const P = LIVE_SERIES_MAP[s.seriesId].packPrice;
  const stake = P * 10; // 纯赌注；货款 20*P 另算，赢的话公仔照拿、彩金另给
  const goods = P * 20;
  const total = stake + goods;
  if (s.cash < total) return { ok: false, msg: `现金不足（需 ¥${total}，含 20 袋货款 + 押注）` };
  s.cash -= total;
  s.board = Array(9).fill(null);
  s.wavePaid = 20; s.waveOpened = 0; s.wavePairs = 0; s.waveHidden = false; s.waveSECount = 0;
  s.queue = 20;
  s.lifetimePaid += 20;
  s.rentProgress += 20;
  const defs: Record<ActiveBet['id'], { label: string; mult: number }> = {
    pairs: { label: '20袋对碰 ≥ 23 对', mult: 2.4 },
    hidden: { label: '20袋出小隐藏或大隐藏', mult: 1.5 },
    jackpot: { label: '20袋直接出大隐藏', mult: 4.2 },
  };
  s.activeBet = { id, label: defs[id].label, stake, mult: defs[id].mult };
  const rentEvents = chargeRent(s);
  return { ok: true, msg: `豪赌开局！已放好 20 袋，按住空格看这 20 袋给不给力！`, rentEvents };
}

function chargeRent(s: LiveGameState): { rent: number; debtAdded: number }[] {
  const out: { rent: number; debtAdded: number }[] = [];
  while (s.rentProgress >= RENT_EVERY_PAID) {
    s.rentProgress -= RENT_EVERY_PAID;
    const rent = currentRentAmount(s);
    s.rentIdx++;
    if (s.cash >= rent) {
      s.cash -= rent;
      out.push({ rent, debtAdded: 0 });
    } else {
      const add = rent - Math.max(0, s.cash);
      s.debt += add;
      s.cash = 0;
      out.push({ rent, debtAdded: add });
    }
  }
  return out;
}

export function buyBags(s: LiveGameState, count: number): { ok: boolean; bought: number; cost: number; rentEvents: { rent: number; debtAdded: number }[]; msg?: string } {
  const P = LIVE_SERIES_MAP[s.seriesId].packPrice;
  // 开新一波前如果旧波队列已空，把桌上残留公仔收起（它们早已结算进仓库，这里只是清盘视觉）并重置波次统计
  if (s.queue === 0) {
    s.board = Array(9).fill(null);
    s.wavePaid = 0;
    s.waveOpened = 0;
    s.wavePairs = 0;
    s.waveHidden = false;
    s.waveSECount = 0;
  }
  let canBuy = Math.min(count, Math.floor(s.cash / P));
  // 欠款时限制单批购买，防止负数滚债
  if (s.debt > 0) canBuy = Math.min(canBuy, 20);
  if (canBuy <= 0) return { ok: false, bought: 0, cost: 0, rentEvents: [], msg: s.debt > 0 ? '欠着公会钱呢，先拆免费救济袋或慢慢还债！' : '现金不够买盲袋啦，拆袋卖货回血先！' };
  const cost = canBuy * P;
  s.cash -= cost;
  s.queue += canBuy;
  s.wavePaid += canBuy;
  s.lifetimePaid += canBuy;
  s.rentProgress += canBuy;
  const rentEvents = chargeRent(s);
  return { ok: true, bought: canBuy, cost, rentEvents };
}

/** 救济金机制：现金连 1 袋都买不起且没有待拆袋时，可领免费试播袋（永不卡死） */
export function claimReliefBags(s: LiveGameState): number {
  const P = LIVE_SERIES_MAP[s.seriesId].packPrice;
  if (s.cash >= P && s.queue === 0) return 0;
  const give = 6;
  s.queue += give;
  if (s.queue === give) { s.wavePaid = 0; s.waveOpened = 0; s.wavePairs = 0; s.waveHidden = false; s.waveSECount = 0; s.board = Array(9).fill(null); }
  return give;
}

export function ripOneBag(s: LiveGameState, wavePaidOverride?: number): RipEvent {
  const emptyEvent = (reason: string): RipEvent => ({
    ok: false, reason, pairIdxs: [], pairGhosts: [], pairItemUids: [], wishHit: false, evCombo: false,
    comboCash: 0, saleCash: 0, shardGain: 0, starUps: 0, kept: false, bonusBags: 0, newBagsFromSpecial: 0,
    giftCashTotal: 0, rentEvents: [], orderHit: false, orderCompleted: null, milestones: [], trophyUnlocked: false, ticketUsed: null,
  });
  if (s.queue <= 0) return emptyEvent('待拆袋空了，点「买盲袋」继续！');

  // 1. 取袋、掷颜色、落盘
  s.queue--;
  s.waveOpened++;
  const color = Math.floor(Math.random() * COLORS.length);
  let cellIndex = s.board.findIndex((c) => c === null);
  if (cellIndex === -1) {
    // 兜底（理论上不会满，因为两碰即消最多占8色）
    s.board = Array(9).fill(null);
    cellIndex = 0;
  }

  const drop = makeBagDrop(s);
  drop.color = color;
  const item: CellItem = { uid: s.nextUid++, drop };
  s.board[cellIndex] = item;
  s.lifetimeOpened++;

  let bonusBags = 0;
  let newBagsFromSpecial = drop.bonusBagsSelf ?? 0;
  bonusBags += newBagsFromSpecial;
  if (drop.bonusBagsSelf) s.queue += drop.bonusBagsSelf;

  // 2. 许愿色判定
  const wishHit = color === s.wishColor;
  if (wishHit) { bonusBags += 1; s.queue += 1; }

  // 3. 两碰判定（移除同色两只）
  let evPair = false;
  const pairIdxs: number[] = [];
  const pairGhosts: { cellIndex: number; item: CellItem }[] = [];
  const pairItemUids: number[] = [];
  let pairName: string | undefined;

  const sameIdxs: number[] = [];
  for (let i = 0; i < 9; i++) if (s.board[i] && s.board[i]!.drop.color === color) sameIdxs.push(i);
  if (sameIdxs.length >= 2) {
    evPair = true;
    for (const i of sameIdxs.slice(0, 2)) {
      const cell = s.board[i]!;
      pairIdxs.push(i);
      pairGhosts.push({ cellIndex: i, item: cell });
      pairItemUids.push(cell.uid);
      s.board[i] = null;
    }
    pairName = pairGhosts[0].item.drop.name;
    bonusBags += 1;
    s.queue += 1;
    s.wavePairs++;
  }

  // 4. 连击与连爆赏金（不加袋，直接爆礼物现金，链条倍率永远恒定！）
  let evCombo = false;
  let comboCash = 0;
  if (wishHit || evPair) s.streak++;
  else s.streak = 0;
  if (s.streak > 0 && s.streak % 3 === 0) {
    evCombo = true;
  }

  // 5. 图鉴入库、小黄车卖重复、专属碎片与自动升星
  const rec = s.toys[drop.id] || (s.toys[drop.id] = { copies: 0, star: 1, shards: 0, bestQ: 0 });
  rec.copies++;
  if (!drop.isMeme && drop.qIdx > rec.bestQ) rec.bestQ = drop.qIdx;
  const kept = rec.copies === 1;
  let saleCash = 0;
  let shardGain = 0;
  let starUps = 0;

  // 魅力对礼物/小黄车的轻量加成（全游戏只有一个简单加成系数）
  const charmGiftMult = getGiftMultiplier(s);

  if (kept) {
    // 第 1 只留作图鉴收藏，也触发一笔「新品首秀小礼物」
    const debutGift = LIVE_SERIES_MAP[s.seriesId].packPrice * 0.06 * charmGiftMult;
    s.cash += debutGift;
    s.stats.totalEarned += debutGift;
  } else {
    saleCash = drop.baseSell * (1 + (rec.star - 1) * 0.08) * (1 + Math.min(0.3, (charmGiftMult - 1) * 0.5));
    shardGain = drop.shardBase;
    s.cash += saleCash;
    s.stats.totalEarned += saleCash;
    rec.shards += shardGain;
    while (rec.star < 5) {
      const need = nextStarNeed(drop.id, rec.star);
      if (rec.shards >= need) {
        rec.shards -= need;
        rec.star++;
        starUps++;
      } else break;
    }
  }
  drop.kept = kept;

  // 观众打赏礼物（对碰小心心、连爆赏、稀有出货大礼、阴间爆笑礼）
  const P = LIVE_SERIES_MAP[s.seriesId].packPrice;
  let giftCash = 0;
  if (evPair && Math.random() < 0.5) giftCash += P * 0.05 * charmGiftMult;
  if (evCombo) {
    comboCash = P * 0.9 * charmGiftMult;
    giftCash += comboCash;
  }
  if (!drop.isMeme) {
    if (drop.rarity === 'SR') { giftCash += P * 0.65 * charmGiftMult; s.stats.srCount++; }
    if (drop.rarity === 'SP') { giftCash += P * 4.5 * charmGiftMult; s.stats.spCount++; s.waveHidden = true; }
    if (drop.rarity === 'SE') { giftCash += P * 16 * charmGiftMult; s.stats.seCount++; s.waveHidden = true; s.waveSECount++; }
  } else {
    // 离谱款弹幕笑疯刷礼物
    giftCash += P * 0.55 * charmGiftMult;
    s.stats.memeCount++;
  }
  s.cash += giftCash;
  s.stats.totalEarned += giftCash;

  // 有欠债时顺手从本袋总收入扣 20% 还债
  const bagTotalIncome = saleCash + giftCash;
  if (s.debt > 0 && bagTotalIncome > 0) {
    const repay = Math.min(s.debt, bagTotalIncome * 0.2);
    s.debt -= repay;
    s.cash -= repay;
  }

  if (s.waveOpened > s.stats.maxWaveItems) s.stats.maxWaveItems = s.waveOpened;

  const milestones: string[] = [];
  let trophyUnlocked = false;

  // 观众心愿悬赏（纯增量奖励，不影响图鉴/卖钱/碎片）
  if (!s.wishOrder) s.wishOrder = makeWishOrder(s);
  const wo = s.wishOrder;
  let matched = false;
  if (wo.type === 'color' && wo.color === drop.color) matched = true;
  if (wo.type === 'series' && !drop.isMeme && drop.seriesId === wo.seriesId) matched = true;
  if (wo.type === 'rare' && !drop.isMeme && (drop.rarity === 'SR' || drop.rarity === 'SP' || drop.rarity === 'SE')) matched = true;
  if (wo.type === 'meme' && drop.isMeme) matched = true;
  let orderHit = false;
  let orderCompleted: WishOrder | null = null;
  if (matched) {
    wo.progress++;
    orderHit = true;
    if (wo.progress >= wo.need) {
      s.cash += wo.reward;
      s.fans += wo.fans;
      s.stats.totalEarned += wo.reward;
      s.ordersDone++;
      orderCompleted = { ...wo };
      s.wishOrder = makeWishOrder(s);
    }
  }

  // 系列收集里程碑：常规12全齐送SP券，SP两只全齐送SE券
  for (const m of SERIES_META) {
    const prog = seriesCollectionProgress(s, m.id);
    if (!prog.setBonusClaimed && prog.baseOwned >= prog.baseTotal) {
      s.claimedSeriesSetBonus.push(m.id);
      s.spTickets += 1;
      const bonus = Math.round(m.packPrice * 60);
      s.cash += bonus;
      milestones.push(`🎉 集齐「${m.name}」常规 12 款！奖励 ¥${bonus.toLocaleString()} + 小隐藏必中券×1！`);
    }
    if (!prog.spBonusClaimed && prog.spOwned >= prog.spTotal) {
      s.claimedSpSetBonus.push(m.id);
      s.seTickets += 1;
      milestones.push(`👑 集齐「${m.name}」全部小隐藏！获赠【大隐藏必中券】×1！`);
    }
  }

  // 主播生涯闯关晋升
  while (s.careerStage < CAREER_STAGES.length) {
    const def = CAREER_STAGES[s.careerStage];
    let done = false;
    if (def.metric === 'orders') done = s.ordersDone >= def.target;
    else if (def.metric === 'dex') done = uniqueDexCountOf(s) >= def.target;
    else if (def.metric === 'se') done = hasOwnedSE(s) || s.stats.seCount > 0;
    if (!done) break;
    s.cash += def.rewardCash;
    s.spTickets += def.spTickets || 0;
    s.seTickets += def.seTickets || 0;
    s.careerStage++;
    let extra = '';
    if (def.unlockSeriesName) extra += `，解锁新货盘「${def.unlockSeriesName}」`;
    if (def.spTickets) extra += `，送小隐藏必中券×${def.spTickets}`;
    if (def.seTickets) extra += `，送大隐藏必中券×${def.seTickets}`;
    milestones.push(`🎬 生涯达成【${def.shortTitle}】！奖金 +¥${def.rewardCash.toLocaleString()}${extra}！`);
    if (s.careerStage >= CAREER_STAGES.length) trophyUnlocked = true;
  }

  // 6. 若队列清空：本波结束，结算押注
  let waveSummary: RipEvent['waveSummary'];
  if (s.queue === 0) {
    const paid = Math.max(1, s.wavePaid);
    let betWin: { label: string; win: boolean; stake: number; payout: number } | undefined;
    if (s.activeBet) {
      const b = s.activeBet;
      let win = false;
      if (b.id === 'pairs') win = s.wavePairs >= 23;
      if (b.id === 'hidden') win = s.waveHidden;
      if (b.id === 'jackpot') win = s.waveSECount > 0;
      const payout = win ? Math.round(b.stake * b.mult) : 0;
      if (win) s.cash += payout;
      betWin = { label: b.label, win, stake: b.stake, payout };
      s.activeBet = null;
    }
    waveSummary = { paidBags: s.wavePaid, openedBags: s.waveOpened, pairs: s.wavePairs, betWin };
  }

  return {
    ok: true,
    cellIndex,
    item: { uid: item.uid, drop },
    pairIdxs,
    pairGhosts,
    pairItemUids,
    pairName,
    wishHit,
    evCombo,
    comboCash,
    saleCash,
    shardGain,
    starUps,
    kept,
    bonusBags,
    newBagsFromSpecial,
    giftCashTotal: giftCash,
    orderHit,
    orderCompleted,
    milestones,
    trophyUnlocked,
    ticketUsed: drop.ticketUsed ?? null,
    rentEvents: [],
    waveSummary,
  };
}

export function getGiftMultiplier(s: LiveGameState): number {
  // 展柜魅力 + 装修人气的简单加成（1.0 ~ 1.6）
  let charm = 0;
  const arr = Object.entries(s.toys)
    .filter(([, r]) => r.copies > 0)
    .map(([id, r]) => {
      const rar = TOY_MAP[id]?.rarity ?? 'M';
      const base = rar === 'SE' ? 65 : rar === 'SP' ? 30 : rar === 'SR' ? 12 : rar === 'R' ? 5 : rar === 'N' ? 2 : 10;
      return base * [1, 1.22, 1.5, 1.85, 2.3][Math.max(0, Math.min(4, r.star - 1))];
    })
    .sort((a, b) => b - a)
    .slice(0, 12);
  charm = arr.reduce((a, b) => a + b, 0);
  const fame = s.decorOwned.reduce((acc, id) => acc + (DECOR_MAP[id]?.fame ?? 0), 0);
  return 1 + Math.min(0.6, charm * 0.0012 + fame * 0.0015);
}
