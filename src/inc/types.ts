import type { SeriesId } from '../game/types';

export interface ToyRecord {
  copies: number;
  star: number; // 1..5 碎片升星
  shards: number; // 专属碎片
  bestQ: number; // 0..4 历史最佳品相
}

export type UpgradeKey = 'auto' | 'profit' | 'shelfEff' | 'slot' | 'luck';

export interface IncSettings {
  soundOn: boolean;
  showHiddenModal: boolean; // 出小/大隐藏是否弹全屏（默认关，轻量金光横幅不打断挂机）
}

export interface IncState {
  version: number;
  cash: number;
  totalEarned: number;
  lifetimeBags: number;
  autoLv: number; // 0=未买自动机；>=1 机器速度等级
  profitLv: number; // 回收议价等级
  shelfEffLv: number; // 展柜装修效率等级
  slotLv: number; // 展柜容量等级
  luckLv: number; // 欧气品控等级
  branches: number; // 已额外开的分店数（每店全场收益 ×2）
  seriesId: SeriesId; // 当前挂机货盘
  unlocked: SeriesId[]; // 已解锁货盘
  toys: Record<string, ToyRecord>; // 图鉴/收录池（与图鉴弹窗通用）
  decorOwned: string[];
  milestonesClaimed: string[]; // 已领取的经营里程碑 id
  board: { uid: number; id: string; name: string; color: number; isMeme: boolean; rarity: string; qIdx: number }[]; // 桌上九宫格展示
  pitySe: number;
  nextUid: number;
  lastSavedAt: number;
  stats: { srCount: number; seCount: number; spCount: number; memeCount: number; pairCount: number; star5Count: number };
  settings: IncSettings;
}

export interface RipOutcome {
  id: string;
  name: string;
  color: number;
  isMeme: boolean;
  memeGroup?: number;
  rarity: 'N' | 'R' | 'SR' | 'SP' | 'SE' | 'M';
  qIdx: number;
  pairWith?: { uid: number; cellIndex: number; id: string }[]; // 被碰掉的已有格子信息
  pairBonus: number; // 对碰奖金
  baseIncome: number; // 该袋拆出净利润（含对碰奖前）
  totalGain: number; // 本袋总金币净增
  shardGain: number; // 重复转化碎片（仅重复给；首只也少量给）
  starUp: boolean;
  isNew: boolean; // 是否首次点亮图鉴
}
