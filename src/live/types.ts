import type { SeriesId } from '../game/types';

export type MemeGroup = 0 | 1 | 2 | 3; // 0热梗 1丑萌 2暗黑邪神 3不讲道理乱入

export interface MemeDef {
  id: string;
  name: string;
  group: MemeGroup;
  joke: string;
  tag: string;
}

export interface DropItem {
  id: string;
  name: string;
  isMeme: boolean;
  memeGroup?: MemeGroup;
  seriesId?: SeriesId;
  color: number; // 0..7
  rarity: 'N' | 'R' | 'SR' | 'SP' | 'SE' | 'M';
  qIdx: number; // 0..4（阴间款固定2）
  baseSell: number; // 未乘小黄车倍率的标价
  shardBase: number; // 重复时给的专属碎片
  bonusBagsSelf?: number; // 金券等自身效果额外送袋
  specialNote?: string; // 特殊说明（如欠条揭晓）
  kept?: boolean; // 是否首只收藏未卖
  ticketUsed?: 'sp' | 'se'; // 本袋使用了哪种必中券
}

export interface CellItem {
  uid: number;
  drop: DropItem;
}

export interface ToyRecord {
  copies: number;
  star: number; // 1..5 碎片升星
  shards: number; // 专属碎片
  bestQ: number; // 0..4 历史最高品相
}

export interface ActiveBet {
  id: 'pairs' | 'hidden' | 'jackpot';
  label: string;
  stake: number;
  mult: number;
}

export interface LiveSettings {
  noInterrupt: boolean; // 隐藏款免打断（只弹横幅演出）
  memeParty: boolean; // 阴间专场：离谱款掉率大幅提升
  autoRefill: boolean; // 连拆时队列空了自动续买当前批次
  soundOn: boolean;
}

export interface LoopQuestInfo {
  title: string;
  target: number;
  progress: number;
  colorTarget?: number;
}

export interface WishOrder {
  id: number;
  type: 'color' | 'series' | 'rare' | 'meme';
  color?: number;
  seriesId?: SeriesId;
  need: number;
  progress: number;
  reward: number; // 集满现金红包
  fans: number; // 集满涨粉
  title: string; // 一句话目标描述
}

export interface LiveGameState {
  version: number;
  cash: number;
  debt: number; // 欠公会坑位费（自动从收入慢慢偿还）
  seriesId: SeriesId;
  wishColor: number; // 0..7
  queue: number; // 待拆盲袋数（买的 + 加送的）
  board: (CellItem | null)[]; // 9格九宫格
  wavePaid: number; // 本波付费袋数（队列空了后下次买袋时重置）
  waveOpened: number; // 本波已拆总袋数
  wavePairs: number; // 本波对碰次数
  waveHidden: boolean; // 本波是否出过 SP/SE
  waveSECount: number; // 本波大隐藏数（押大隐藏用）
  activeBet: ActiveBet | null; // 当前波押注
  wishOrder: WishOrder | null; // 当前观众心愿悬赏
  ordersDone: number; // 累计完成心愿单数
  fans: number; // 直播间粉丝数
  careerStage: number; // 当前生涯关卡（0..4，5=已通关自由模式）
  spTickets: number; // 小隐藏必中券
  seTickets: number; // 大隐藏必中券
  claimedSeriesSetBonus: string[]; // 已领常规 12 全齐奖的系列
  claimedSpSetBonus: string[]; // 已领小隐藏集齐必中券奖的系列
  questIndex: number; // 单线主任务关卡（0..11 主线，>=12 进入自由循环任务）
  questProgress: number; // 当前关已积累的进度
  questBase: number; // 进入本关时的基线值
  unlockedSeries: SeriesId[]; // 已解锁货盘列表
  forceColorSeq: number[]; // 新手脚本指定颜色队列（用于前2袋必碰教学）
  loopQuest?: LoopQuestInfo | null; // 通关主线后的单条循环悬赏
  loopOrders?: number;
  streak: number; // 当前连中数（中许愿或对碰 +1，纯落空清零）
  lifetimeOpened: number; // 累计拆出只数（用于解锁货盘）
  lifetimePaid: number; // 累计付费买袋数
  rentProgress: number; // 本期待结算付费袋数
  rentIdx: number; // 已结算坑位费期数
  pitySe: number; // 大隐藏垫袋计数
  toys: Record<string, ToyRecord>;
  decorOwned: string[];
  nextUid: number;
  settings: LiveSettings;
  stats: {
    srCount: number;
    spCount: number;
    seCount: number;
    memeCount: number;
    maxWaveItems: number; // 单波最高拆出数纪录
    totalEarned: number;
  };
}

export interface RipEvent {
  ok: boolean;
  reason?: string;
  cellIndex?: number;
  item?: CellItem; // 刚落盘的公仔
  pairIdxs: number[]; // 本步碰掉的格子下标
  pairGhosts: { cellIndex: number; item: CellItem }[]; // 碰掉公仔的残影（用于闪电连线与爆炸动画）
  pairItemUids: number[]; // 碰掉的两个公仔 uid
  pairName?: string;
  wishHit: boolean;
  evCombo: boolean; // 触发连爆（每3连中）
  comboCash: number; // 连爆赏金
  saleCash: number; // 这只若重复在小黄车卖出的钱
  shardGain: number; // 专属碎片获得
  starUps: number; // 本次连升了几星
  kept: boolean; // 是否首只收藏（未卖）
  bonusBags: number; // 本袋白送的袋数合计
  newBagsFromSpecial: number; // 金券等特殊效果送的袋
  giftCashTotal: number; // 本袋带来的所有额外礼物（含连爆/稀有礼）
  orderHit?: boolean; // 本袋是否命中了心愿单
  orderCompleted?: WishOrder | null; // 本袋是否完成了一张心愿单
  milestones: string[]; // 本袋触发的重大里程碑（生涯晋升、集齐系列送必中券等）
  trophyUnlocked?: boolean; // 达成主线终点，开启年度金麦盛典
  questCompletedTitle?: string; // 本袋完成的主线任务标题
  ticketUsed?: 'sp' | 'se' | null; // 本袋消耗了必中券
  rentEvents: { rent: number; debtAdded: number }[]; // 本袋触发的坑位费结算
  waveSummary?: { paidBags: number; openedBags: number; pairs: number; betWin?: { label: string; win: boolean; stake: number; payout: number } }; // 若本袋后队列清空（一波完结）
}

export interface DanmakuItem {
  id: number;
  user: string;
  color: string;
  text: string;
  highlight?: boolean;
}

export interface FloatTextItem {
  id: number;
  text: string;
  color: string;
  x: number; // % 坐标（相对直播舞台）
  y: number;
  scale?: number;
}

export interface GiftBannerItem {
  id: number;
  sender: string;
  giftName: string;
  icon: string;
  count: number;
}
