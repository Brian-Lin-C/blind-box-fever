import type { SeriesId } from '../game/types';
import { TOY_MAP } from '../game/data';
import { DECOR_MAP, DEFAULT_DECOR_OWNED } from '../game/decor';
import {
  COLORS, SERIES_META, LIVE_SERIES_MAP, RARITY_SELL_MULT, DUP_SHARDS, QUALITY_LIVE,
  SERIES_RARITY_WEIGHTS, SE_BASE_RATE, MEME_MAP, MEME_LIST, nextStarNeed, seriesCollectionProgress,
} from './data';
import { MAIN_QUESTS, makeLoopQuest, countUniqueDex, maxSeriesBaseOwned } from './quests';
import type { CellItem, DropItem, LiveGameState, MemeGroup, RipEvent } from './types';

export const SAVE_KEY = 'zhubo_bie_shangtou_live_v1';

export function createInitialState(): LiveGameState {
  return {
    version: 1,
    cash: 300, // 启动 ¥300（森林一袋 ¥10，够买 30 袋）
    debt: 0,
    seriesId: 'forest',
    wishColor: 0, // 默认红
    queue: 10, // 开局桌上直接摆 10 袋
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
    questIndex: 0,
    questProgress: 0,
    questBase: 0,
    unlockedSeries: ['forest', 'ocean'],
    forceColorSeq: [0, 0], // 前两袋都是红色，第 2 下必碰一对！
    loopQuest: null,
    loopOrders: 0,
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
      debt: 0, // 取消欠款机制
      settings: { ...init.settings, ...parsed.settings },
      stats: { ...init.stats, ...parsed.stats },
      unlockedSeries: Array.isArray(parsed.unlockedSeries) && parsed.unlockedSeries.length > 0 ? parsed.unlockedSeries : init.unlockedSeries,
      claimedSeriesSetBonus: Array.isArray(parsed.claimedSeriesSetBonus) ? parsed.claimedSeriesSetBonus : [],
      claimedSpSetBonus: Array.isArray(parsed.claimedSpSetBonus) ? parsed.claimedSpSetBonus : [],
    };
    // 老存档首次进入新任务线：从第 1 关带全新引导玩起，但保留以前已解锁的货盘与资产
    if (typeof parsed.questIndex !== 'number') {
      merged.questIndex = 0;
      merged.questProgress = 0;
      merged.forceColorSeq = [0, 0];
      merged.unlockedSeries = Array.from(new Set([...merged.unlockedSeries, ...init.unlockedSeries]));
    }
    return merged;
  } catch {
    return createInitialState();
  }
}

export function saveLiveState(s: LiveGameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    // ignore quota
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

function pickPool(s: LiveGameState, sid: SeriesId, rarity: string, usedColor: number): DropItem {
  const P = LIVE_SERIES_MAP[sid].packPrice;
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
    color: usedColor,
    rarity: rarity as DropItem['rarity'],
    qIdx,
    baseSell: P * (RARITY_SELL_MULT[rarity] ?? 0.055) * QUALITY_LIVE[qIdx].mult,
    shardBase: DUP_SHARDS[rarity] ?? 2,
  };
}

function makeBagDrop(s: LiveGameState, color: number): DropItem {
  const sid = s.seriesId;
  const P = LIVE_SERIES_MAP[sid].packPrice;

  // 必中券最优先
  const forcedTicket: 'se' | 'sp' | null = s.seTickets > 0 ? 'se' : s.spTickets > 0 ? 'sp' : null;
  if (forcedTicket === 'se') { s.seTickets--; s.pitySe = 0; const d = pickPool(s, sid, 'SE', color); d.ticketUsed = 'se'; return d; }
  if (forcedTicket === 'sp') { s.spTickets--; const d = pickPool(s, sid, 'SP', color); d.ticketUsed = 'sp'; return d; }

  // 阴间乱入
  const memeProb = s.settings.memeParty ? 0.30 : 0.05;
  if (Math.random() < memeProb) {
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
      id: def.id, name: def.name, isMeme: true, memeGroup: group, color, rarity: 'M', qIdx: 2,
      baseSell, shardBase: 5 + group * 2, bonusBagsSelf, specialNote,
    };
  }

  // 正常公仔
  s.pitySe++;
  let isSE = Math.random() < SE_BASE_RATE[sid];
  if (s.pitySe >= 140) isSE = true;
  else if (s.pitySe >= 90) isSE = Math.random() < 0.03 * (s.pitySe - 89);
  let rarity: 'N' | 'R' | 'SR' | 'SP' | 'SE';
  if (isSE) { rarity = 'SE'; s.pitySe = 0; }
  else if (Math.random() < 0.014) rarity = 'SP';
  else {
    const w = SERIES_RARITY_WEIGHTS[sid];
    rarity = (['N', 'R', 'SR'] as const)[pickWeightedIndices([w.N, w.R, w.SR])];
  }
  return pickPool(s, sid, rarity, color);
}

export function buyBags(s: LiveGameState, count: number): { ok: boolean; bought: number; cost: number; msg?: string } {
  const P = LIVE_SERIES_MAP[s.seriesId].packPrice;
  if (s.queue === 0) {
    s.board = Array(9).fill(null);
    s.wavePaid = 0; s.waveOpened = 0; s.wavePairs = 0; s.waveHidden = false; s.waveSECount = 0;
  }
  const canBuy = Math.min(count, Math.floor(s.cash / P));
  if (canBuy <= 0) return { ok: false, bought: 0, cost: 0, msg: '金币不够啦' };
  const cost = canBuy * P;
  s.cash -= cost;
  s.queue += canBuy;
  s.wavePaid += canBuy;
  s.lifetimePaid += canBuy;
  return { ok: true, bought: canBuy, cost };
}

/** 主按钮一键开拆专用：没袋时自动买 10 袋继续，无需玩家操心买袋 */
export function ensureBagsForRip(s: LiveGameState, packBundle = 10): boolean {
  if (s.queue > 0) return true;
  const r = buyBags(s, packBundle);
  return r.ok;
}

export function claimReliefBags(s: LiveGameState): number {
  const P = LIVE_SERIES_MAP[s.seriesId].packPrice;
  if (s.cash >= P && s.queue === 0) return 0;
  const give = 8;
  if (s.queue === 0) { s.board = Array(9).fill(null); s.wavePaid = 0; s.waveOpened = 0; s.wavePairs = 0; }
  s.queue += give;
  return give;
}

function pickNextLoopOrder(s: LiveGameState): void {
  s.loopOrders = (s.loopOrders || 0) + 1;
  s.loopQuest = makeLoopQuest(s, s.seriesId);
}

export function ripOneBag(s: LiveGameState): RipEvent {
  const emptyEvent = (reason: string): RipEvent => ({
    ok: false, reason, pairIdxs: [], pairGhosts: [], pairItemUids: [], wishHit: false, evCombo: false,
    comboCash: 0, saleCash: 0, shardGain: 0, starUps: 0, kept: false, bonusBags: 0, newBagsFromSpecial: 0,
    giftCashTotal: 0, rentEvents: [], milestones: [],
  });
  if (s.queue <= 0) return emptyEvent('袋子空了，自动补货中…');

  s.queue--;
  s.waveOpened++;
  const color = s.forceColorSeq.length > 0 ? s.forceColorSeq.shift()! : Math.floor(Math.random() * COLORS.length);
  let cellIndex = s.board.findIndex((c) => c === null);
  if (cellIndex === -1) { s.board = Array(9).fill(null); cellIndex = 0; }

  const drop = makeBagDrop(s, color);
  drop.color = color;
  const item: CellItem = { uid: s.nextUid++, drop };
  s.board[cellIndex] = item;
  s.lifetimeOpened++;
  // 粉丝随拆袋自然增长（氛围数值）
  s.fans += 8 + Math.floor(Math.random() * 7);

  let bonusBags = 0;
  const newBagsFromSpecial = drop.bonusBagsSelf ?? 0;
  if (newBagsFromSpecial) { bonusBags += newBagsFromSpecial; s.queue += newBagsFromSpecial; }

  const wishHit = color === s.wishColor;
  if (wishHit) { bonusBags += 1; s.queue += 1; }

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
      const c = s.board[i]!;
      pairIdxs.push(i); pairGhosts.push({ cellIndex: i, item: c }); pairItemUids.push(c.uid);
      s.board[i] = null;
    }
    pairName = pairGhosts[0].item.drop.name;
    bonusBags += 1; s.queue += 1; s.wavePairs++;
  }

  let evCombo = false, comboCash = 0;
  if (wishHit || evPair) s.streak++; else s.streak = 0;
  if (s.streak > 0 && s.streak % 3 === 0) evCombo = true;

  // 图鉴入库、重复自动卖钱+碎片升星
  const rec = s.toys[drop.id] || (s.toys[drop.id] = { copies: 0, star: 1, shards: 0, bestQ: 0 });
  rec.copies++;
  if (!drop.isMeme && drop.qIdx > rec.bestQ) rec.bestQ = drop.qIdx;
  const kept = rec.copies === 1;
  drop.kept = kept;
  let saleCash = 0, shardGain = 0, starUps = 0;
  const charmGiftMult = getGiftMultiplier(s);
  if (kept) {
    const debutGift = LIVE_SERIES_MAP[s.seriesId].packPrice * 0.06 * charmGiftMult;
    s.cash += debutGift; s.stats.totalEarned += debutGift;
  } else {
    saleCash = drop.baseSell * (1 + (rec.star - 1) * 0.08) * (1 + Math.min(0.3, (charmGiftMult - 1) * 0.5));
    shardGain = drop.shardBase;
    s.cash += saleCash; s.stats.totalEarned += saleCash;
    rec.shards += shardGain;
    while (rec.star < 5) {
      const need = nextStarNeed(drop.id, rec.star);
      if (rec.shards >= need) { rec.shards -= need; rec.star++; starUps++; } else break;
    }
  }

  const P = LIVE_SERIES_MAP[s.seriesId].packPrice;
  let giftCash = 0;
  if (evPair && Math.random() < 0.5) giftCash += P * 0.05 * charmGiftMult;
  if (evCombo) { comboCash = P * 0.9 * charmGiftMult; giftCash += comboCash; }
  if (!drop.isMeme) {
    if (drop.rarity === 'SR') { giftCash += P * 0.65 * charmGiftMult; s.stats.srCount++; }
    if (drop.rarity === 'SP') { giftCash += P * 4.5 * charmGiftMult; s.stats.spCount++; s.waveHidden = true; }
    if (drop.rarity === 'SE') { giftCash += P * 16 * charmGiftMult; s.stats.seCount++; s.waveHidden = true; s.waveSECount++; }
  } else {
    giftCash += P * 0.55 * charmGiftMult; s.stats.memeCount++;
  }
  s.cash += giftCash;
  s.stats.totalEarned += giftCash;
  if (s.waveOpened > s.stats.maxWaveItems) s.stats.maxWaveItems = s.waveOpened;

  // ===== 单线主任务进度与晋级 =====
  const milestones: string[] = [];
  let questCompletedTitle: string | undefined;
  let trophyUnlocked = false;

  if (s.questIndex < MAIN_QUESTS.length) {
    const q = MAIN_QUESTS[s.questIndex];
    // 任务进度累加（每种任务只看自己的目标维度）
    if (q.id === 'first_pair') { if (evPair) s.questProgress += 1; }
    else if (q.id === 'hold_rip') { s.questProgress += 1; }
    else if (q.id === 'open_dex') { s.questProgress = countUniqueDex(s); }
    else if (q.colorTarget !== undefined) { if (drop.color === q.colorTarget) s.questProgress += 1; }
    else if (q.id === 'rare_hunter') { if (['SR', 'SP', 'SE'].includes(drop.rarity)) s.questProgress += 1; }
    else if (q.id === 'meet_sp') { if (drop.rarity === 'SP') s.questProgress = Math.max(1, s.questProgress); }
    else if (q.id === 'streak_four') { s.questProgress = Math.max(s.questProgress, s.streak); }
    else if (q.id === 'meme_night') { if (drop.isMeme) s.questProgress += 1; }
    else if (q.id === 'big_hidden') { if (drop.rarity === 'SE') s.questProgress += 1; }
    else if (q.id === 'series_master') { s.questProgress = maxSeriesBaseOwned(s); }
    else if (q.id === 'grand_final') { s.questProgress = s.fans; }

    if (s.questProgress >= q.target) {
      // 过关！发奖、解锁新货盘
      s.cash += q.rewardCash;
      s.spTickets += q.spReward || 0;
      s.seTickets += q.seReward || 0;
      if (q.unlockSeries && !s.unlockedSeries.includes(q.unlockSeries)) {
        s.unlockedSeries.push(q.unlockSeries);
      }
      milestones.push(`🎉 通过「${q.title}」！奖励 ¥${q.rewardCash.toLocaleString()}${q.unlockSeries ? ` · 解锁新货盘「${LIVE_SERIES_MAP[q.unlockSeries].name}」` : ''}${q.spReward ? ` · 小隐藏必中券×${q.spReward}` : ''}${q.seReward ? ` · 大隐藏必中券×${q.seReward}` : ''}`);
      questCompletedTitle = q.title;
      s.questIndex++;
      s.questProgress = 0;
      s.careerStage = Math.min(5, s.questIndex);
      // 进入下一关：处理「开局送券」（如第10关开局送大隐藏必中券）
      if (s.questIndex < MAIN_QUESTS.length) {
        const nq = MAIN_QUESTS[s.questIndex];
        if (nq.grantSeOnStart) {
          s.seTickets += nq.grantSeOnStart;
          milestones.push(`🎁 老板贺礼：送你【大隐藏必中券】×${nq.grantSeOnStart}！下一袋必出大隐藏！`);
        }
        if (nq.grantSpOnStart) s.spTickets += nq.grantSpOnStart;
        // 新关卡自动对齐便利设置（第 5 关自动帮设蓝，减少卡壳？不，第5关保留玩家点「许愿蓝」按钮的操作）
      } else {
        trophyUnlocked = true;
        pickNextLoopOrder(s);
      }
    }
  } else {
    // 自由循环单任务
    if (!s.loopQuest) pickNextLoopOrder(s);
    const lq = s.loopQuest!;
    if (lq.colorTarget !== undefined) { if (drop.color === lq.colorTarget) lq.progress += 1; }
    else if (lq.title.startsWith('对碰')) { if (evPair) lq.progress += 1; }
    else if (lq.title.startsWith('拆出 2 只 SR')) { if (['SR', 'SP', 'SE'].includes(drop.rarity)) lq.progress += 1; }
    if (lq.progress >= lq.target) {
      const reward = Math.round(P * 20);
      s.cash += reward;
      // 每完成 3 个循环任务送 1 张小隐藏券，保持收集动力
      if ((s.loopOrders || 1) % 3 === 0) { s.spTickets += 1; milestones.push(`🔥 循环悬赏达成！奖金 ¥${reward} + 小隐藏必中券×1！`); }
      else milestones.push(`🔥 循环悬赏达成！奖金 +¥${reward}！`);
      pickNextLoopOrder(s);
    }
  }

  // 系列集齐惊喜奖励（自动发，不打断）
  for (const m of SERIES_META) {
    const prog = seriesCollectionProgress(s, m.id);
    if (!prog.setBonusClaimed && prog.baseOwned >= prog.baseTotal) {
      s.claimedSeriesSetBonus.push(m.id);
      s.spTickets += 1;
      const bonus = Math.round(m.packPrice * 60);
      s.cash += bonus;
      milestones.push(`🎁 意外之喜：集齐「${m.name}」常规 12 款，再送 ¥${bonus.toLocaleString()} + 小隐藏必中券×1！`);
    }
    if (!prog.spBonusClaimed && prog.spOwned >= prog.spTotal) {
      s.claimedSpSetBonus.push(m.id);
      s.seTickets += 1;
      milestones.push(`👑 隐藏锦鲤：集齐「${m.name}」两只小隐藏，获赠【大隐藏必中券】×1！`);
    }
  }

  let waveSummary: RipEvent['waveSummary'];
  if (s.queue === 0) {
    waveSummary = { paidBags: s.wavePaid, openedBags: s.waveOpened, pairs: s.wavePairs };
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
    milestones,
    questCompletedTitle,
    trophyUnlocked,
    ticketUsed: drop.ticketUsed ?? null,
    rentEvents: [],
    waveSummary,
  };
}

/** 跳过新手前 4 关：直接解锁甜心、机甲（与打过前5关一致），跳到第 5 关 */
export function skipEarlyGuide(s: LiveGameState): void {
  if (s.questIndex >= 4) return;
  for (const sid of ['sweet', 'magma'] as SeriesId[]) {
    if (!s.unlockedSeries.includes(sid)) s.unlockedSeries.push(sid);
  }
  // 机甲在第 5 关结束才解锁，跳过前4关只解锁甜心（与正常第3关奖励对齐）
  s.unlockedSeries = s.unlockedSeries.filter((id) => id !== 'magma' || s.questIndex >= 5);
  s.questIndex = 3;
  s.questProgress = 0;
  s.forceColorSeq = [];
}

export function skipAllGuide(s: LiveGameState): void {
  s.unlockedSeries = Array.from(new Set([...s.unlockedSeries, 'forest', 'ocean', 'sweet']));
  s.questIndex = 3;
  s.questProgress = 0;
  s.forceColorSeq = [];
}

export function getGiftMultiplier(s: LiveGameState): number {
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
