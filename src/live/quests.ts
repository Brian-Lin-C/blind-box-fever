import type { SeriesId } from '../game/types';
import type { LiveGameState, LoopQuestInfo } from './types';
import { TOY_MAP } from '../game/data';
import { COLORS, LIVE_SERIES_MAP } from './data';

export type QuestHighlight = 'none' | 'rip' | 'wishBtn' | 'memeBtn' | 'dexBtn' | 'shopBtn';

export interface MainQuest {
  id: string;
  title: string; // 关卡短名
  goalText: string; // 大白话：你要干什么
  bubble?: string; // 手把手引导气泡文案
  target: number;
  rewardCash: number;
  unlockSeries?: SeriesId;
  grantSpOnStart?: number;
  grantSeOnStart?: number;
  spReward?: number;
  seReward?: number;
  colorTarget?: number; // 颜色任务的指定色
  hasWishBtn?: boolean; // 任务卡上自带「一键设为许愿色」按钮
  wishBtnColor?: number;
  hasMemeBtn?: boolean; // 任务卡上自带「一键开阴间专场」按钮
  highlight: QuestHighlight;
}

export const MAIN_QUESTS: MainQuest[] = [
  {
    id: 'first_pair',
    title: '第 1 关 · 碰出第一对',
    goalText: '点下方大按钮拆袋，让 2 只同色碰一下！',
    bubble: '点这个发光的大按钮，亲手撕 2 袋！第 2 袋会跟它碰一对，白送你新袋！',
    target: 1,
    rewardCash: 100,
    highlight: 'rip',
  },
  {
    id: 'hold_rip',
    title: '第 2 关 · 连拆才够爽',
    goalText: '按住大按钮（或空格键）别松手，连拆 15 袋！',
    bubble: '现在【按住按钮不松手】或者按住键盘空格，它会自己一直拆！拆满 15 袋就过关',
    target: 15,
    rewardCash: 180,
    highlight: 'rip',
  },
  {
    id: 'green_wish',
    title: '第 3 关 · 学会许愿色',
    goalText: '点「许愿绿」，再拆出 3 只绿色公仔',
    bubble: '先点右边这个【许愿绿】，再狂拆！许愿色拆中就白送新袋，专门帮你凑绿色！',
    target: 3,
    colorTarget: 3,
    hasWishBtn: true,
    wishBtnColor: 3,
    rewardCash: 260,
    unlockSeries: 'sweet',
    highlight: 'wishBtn',
  },
  {
    id: 'open_dex',
    title: '第 4 关 · 看看你的宝贝',
    goalText: '图鉴收录达到 18 款不同公仔',
    target: 18,
    rewardCash: 350,
    highlight: 'dexBtn',
  },
  {
    id: 'blue_wish',
    title: '第 5 关 · 蓝色风暴',
    goalText: '把许愿色设为蓝色，拆出 8 只蓝色公仔',
    target: 8,
    colorTarget: 5,
    hasWishBtn: true,
    wishBtnColor: 5,
    rewardCash: 600,
    unlockSeries: 'magma',
    highlight: 'none',
  },
  {
    id: 'rare_hunter',
    title: '第 6 关 · 典藏欧气',
    goalText: '拆出 3 只 SR 典藏及以上的公仔',
    target: 3,
    rewardCash: 900,
    spReward: 1,
    highlight: 'none',
  },
  {
    id: 'meet_sp',
    title: '第 7 关 · 邂逅小隐藏',
    goalText: '拆出 1 只小隐藏 SP（上关送的必中券已备好）',
    target: 1,
    grantSpOnStart: 0, // 第 6 关结束已发，进入本关直接有券可用
    rewardCash: 1500,
    unlockSeries: 'astral',
    highlight: 'rip',
  },
  {
    id: 'streak_four',
    title: '第 8 关 · 欧气连中',
    goalText: '挑战连续命中（对碰或中许愿）达到 5 连中',
    target: 5,
    rewardCash: 3000,
    highlight: 'none',
  },
  {
    id: 'meme_night',
    title: '第 9 关 · 阴间整活夜',
    goalText: '开「阴间专场」，拆出 3 只阴间离谱款',
    bubble: '先点右边【一键开阴间专场】，离谱款概率暴涨到 30%，看看能拆出什么鬼！',
    target: 3,
    hasMemeBtn: true,
    rewardCash: 4500,
    unlockSeries: 'cyber',
    highlight: 'memeBtn',
  },
  {
    id: 'big_hidden',
    title: '第 10 关 · 决战大隐藏',
    goalText: '拆出你的第 1 只大隐藏 SE（送你必中券直接圆梦！）',
    grantSeOnStart: 1,
    target: 1,
    rewardCash: 10000,
    spReward: 2,
    highlight: 'rip',
  },
  {
    id: 'series_master',
    title: '第 11 关 · 系列收藏家',
    goalText: '集齐任意 1 个系列的全部 12 款常规公仔',
    target: 12,
    rewardCash: 20000,
    seReward: 1,
    highlight: 'none',
  },
  {
    id: 'grand_final',
    title: '终章 · 年度金麦盛典',
    goalText: '拆袋狂开攒粉丝，冲击粉丝 10,000 人气！',
    target: 10000,
    rewardCash: 100000,
    highlight: 'none',
  },
];

// 单线任务当前进度显示值
export function getQuestDisplayProgress(s: LiveGameState): { current: number; target: number; title: string; goalText: string; rewardText: string; colorTarget?: number; hasWishBtn?: boolean; wishBtnColor?: number; hasMemeBtn?: boolean; highlight: QuestHighlight; isMain: boolean } {
  if (s.questIndex < MAIN_QUESTS.length) {
    const q = MAIN_QUESTS[s.questIndex];
    let cur = s.questProgress;
    if (q.id === 'open_dex') cur = countUniqueDex(s);
    if (q.id === 'series_master') cur = maxSeriesBaseOwned(s);
    const rewards: string[] = [`¥${q.rewardCash.toLocaleString()}`];
    if (q.unlockSeries) rewards.push(`新货盘`);
    if (q.spReward) rewards.push(`小隐藏券×${q.spReward}`);
    if (q.seReward) rewards.push(`大隐藏券×${q.seReward}`);
    if (q.grantSeOnStart) rewards.push(`开局送大隐藏券`);
    return {
      current: Math.min(q.target, cur),
      target: q.target,
      title: q.title,
      goalText: q.goalText,
      rewardText: rewards.join(' + '),
      colorTarget: q.colorTarget,
      hasWishBtn: q.hasWishBtn,
      wishBtnColor: q.wishBtnColor,
      hasMemeBtn: q.hasMemeBtn,
      highlight: q.highlight,
      isMain: true,
    };
  }
  // 自由循环任务：每次只有一个轻目标
  const lq = s.loopQuest || makeLoopQuest(s, s.seriesId);
  return {
    current: Math.min(lq.target, lq.progress),
    target: lq.target,
    title: '🔥 自由冲榜悬赏',
    goalText: lq.title,
    rewardText: '现金大奖',
    colorTarget: lq.colorTarget,
    hasWishBtn: typeof lq.colorTarget === 'number',
    wishBtnColor: lq.colorTarget,
    hasMemeBtn: lq.title.includes('阴间'),
    highlight: 'none',
    isMain: false,
  };
}

export function makeLoopQuest(s: LiveGameState, sid: SeriesId): LoopQuestInfo {
  const P = LIVE_SERIES_MAP[sid].packPrice;
  const r = Math.random();
  const id = s.loopOrders || 0;
  if (r < 0.45) {
    const c = Math.floor(Math.random() * COLORS.length);
    const need = 4 + (id % 2);
    return { title: `拆出 ${need} 只「${COLORS[c].name}」公仔（赏金 ¥${P * 18}）`, target: need, progress: 0, colorTarget: c };
  }
  if (r < 0.75) {
    return { title: `对碰消除 ${10 + (id % 3) * 4} 次（赏金 ¥${P * 16}）`, target: 10 + (id % 3) * 4, progress: 0 };
  }
  return { title: `拆出 2 只 SR 及以上稀有款（赏金 ¥${P * 20}）`, target: 2, progress: 0 };
}

export function countUniqueDex(s: LiveGameState): number {
  return Object.values(s.toys).filter((r) => r.copies > 0).length;
}

export function maxSeriesBaseOwned(s: LiveGameState): number {
  const counts: Record<string, number> = {};
  for (const [id, rec] of Object.entries(s.toys)) {
    if (rec.copies <= 0) continue;
    const t = TOY_MAP[id];
    if (!t || t.rarity === 'SP' || t.rarity === 'SE') continue;
    counts[t.series] = (counts[t.series] || 0) + 1;
  }
  return Math.max(0, ...Object.values(counts));
}
