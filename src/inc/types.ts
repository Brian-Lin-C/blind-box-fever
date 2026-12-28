import type { SeriesId } from '../game/types';

export interface ToyRecord {
  copies: number;
  star: number; // 1..5 碎片升星
  shards: number; // 专属碎片
  bestQ: number; // 0..4 历史最佳品相
}

export type UpgradeKey = 'auto' | 'pairer' | 'profit' | 'shelfEff' | 'slot' | 'luck';

export interface BoardToy {
  uid: number;
  slot: number; // 0..11
  id: string;
  name: string;
  color: number; // 0..7
  isMeme: boolean;
  rarity: string;
  qIdx: number;
  star: number; // 出生快照星级（仅卡片装饰）
}

export interface IncState {
  version: number;
  cash: number;
  totalEarned: number;
  lifetimeBags: number;
  pairCount: number; // 累计配对发货次数
  autoLv: number; // 自动拆盒机等级（往桌上放袋速度）
  pairerLv: number; // 自动配对机械手技能等级（配对间隔）
  profitLv: number; // 回收议价（收益倍率）
  shelfEffLv: number; // 展柜装修效率
  slotLv: number; // 展柜容量等级
  luckLv: number; // 欧气品控
  branches: number; // 已开分店数（每家全场收益 ×2）
  seriesId: SeriesId; // 当前生产货盘
  unlocked: SeriesId[]; // 已解锁货盘
  toys: Record<string, ToyRecord>; // 图鉴收藏（与图鉴组件通用）
  decorOwned: string[];
  milestonesClaimed: string[];
  board: (BoardToy | null)[]; // 桌面 12 格（固定长度 12）
  pitySe: number;
  nextUid: number;
  lastSavedAt: number;
  stats: { seCount: number; spCount: number; memeCount: number; star5Count: number };
  settings: { soundOn: boolean; showHiddenModal: boolean };
}

export interface SpawnResult {
  placed: boolean; // 是否成功摆上桌面（桌面满则自动甩卖）
  slotIndex: number; // 若摆上则为格位下标
  item?: BoardToy;
  cashGain: number; // 本袋出货获得的钱（基础出货金或溢出甩卖金）
  pairableSlot?: number; // 若桌上有同色伙伴，返回一个伙伴格位（用于提示玩家！）
  rarity: string;
  isNew: boolean;
  isMeme: boolean;
  id: string;
  name: string;
  color: number;
  qIdx: number;
}

export interface PairResult {
  ok: boolean;
  reason?: string;
  slotA: number;
  slotB: number;
  idA: string;
  idB: string;
  name: string;
  color: number;
  reward: number; // 配对发货总奖金
  combo: number; // 当前连配层数
}
