import type { SeriesId } from '../game/types';

export interface ToyRecord {
  copies: number; // 累计开到次数（图鉴核心数据）
  star: number; // 废弃兼容字段，不再使用
  shards: number; // 废弃兼容字段，不再使用
  bestQ: number; // 0..4 历史最佳品相
}

export type UpgradeKey = 'auto' | 'pairer' | 'profit' | 'order' | 'shelfEff' | 'luck' | 'battery' | 'recharge';

export interface BoardToy {
  uid: number;
  slot: number; // 0..11
  id: string;
  name: string;
  color: number; // 衬卡色 0..5（盲盒内衬卡纸颜色，决定整张卡片底色）
  isMeme: boolean;
  rarity: string;
  qIdx: number;
  star: number; // 固定 1（兼容）
}

export interface CustomerPreview {
  name: string;
  avatar: string;
  tierIdx: number;
  seriesId: SeriesId; // 该顾客指定要拆的系列
  heat: number; // 热乎小费热度 0.5~1.0（排第2位不降温，后面排久了降温但不跑单）
}

export interface CustomerOrder {
  customerName: string;
  avatar: string;
  tierIdx: number; // 0..4 套餐档位
  tierName: string;
  packLabel: string; // 例如「拍 1 拆 8」
  seriesId: SeriesId;
  packPrice: number; // 下单时袋价快照
  wishColor: number; // 许愿衬卡色 0..5
  baseBags: number; // 起始盲袋数
  queue: number; // 剩余待拆盲袋数
  bonusCap: number; // 本单加袋总上限
  bonusLeft: number; // 本单剩余可加袋额度
  opened: number; // 本单已拆袋数
  lastClearOpened: number; // 上次清台时的已拆袋数（防刷清台）
  pairs: number; // 本单已碰对数
  pairCash: number; // 本单累计配对提成（结单时统一入账）
  bagFee: number; // 本单累计开袋出货金（每拆 1 袋立即按当时活力状态效率累计）
  tipBonus: number; // 隐藏款/三连等给小费带来的加成倍率
  heatAtStart: number; // 开单时顾客的排队热乎度（决定热乎小费加成）
  wishHits: number; // 本单许愿命中次数
  clearHits: number; // 本单清台次数
  spInOrder: number;
  seInOrder: number;
  lastActionAt: number; // 上次拆袋/碰对时间戳（用于结单前留缓冲）
  rareRarities: string[]; // 本单拆出的高货稀有度列表（SR/SP/SE/M），用于统计本单高货件数
  rareIds: string[]; // 本单拆出的高货 id 列表（用于结单展示合影）
  fameGainedInOrder: number; // 本单已拆出的高货累计带来的人气值
}

export interface OrderSummary {
  customerName: string;
  avatar: string;
  packLabel: string;
  baseFee: number;
  bagFee: number; // 开袋出货金（每袋都给）
  pairCash: number;
  tip: number;
  leftover: number;
  showcaseBonus: number; // 废弃兼容字段（新机制高货改涨人气，不再直接发现金奖，恒为 0）
  fameGained: number; // 本单高货带来的人气值增量（结单小票重点展示）
  showcaseCount: number; // 本单拆出的高货件数
  showcaseIds: string[]; // 本单高货 id（最多记录前 12 件用于发货小票合影）
  critMult: number; // 金主打赏暴击倍率（未暴击为 1）
  total: number;
  bags: number;
  pairs: number;
  wishHits: number;
  clearHits: number;
}

export interface ShowcaseItem {
  uid: number;
  id: string;
  name: string;
  color: number;
  rarity: string;
  qIdx: number;
}

export interface IncState {
  version: number;
  cash: number;
  fame: number; // 直播间人气值（拆出隐藏/高货获得，只增不减，决定单量与单质量）
  energy: number; // 活力值（拆袋耗能，低于桶容随时间回复；大隐藏回血可超充突破桶容；手动整活/拍铃回能不超过桶容）
  lastEnergyAt: number; // 上次结算活力时间戳（ms）
  totalEarned: number;
  lifetimeBags: number;
  pairCount: number;
  autoLv: number; // 自动拆袋机等级（自动拆当前订单的袋）
  pairerLv: number; // 配对机械手技能等级（自动碰同色）
  profitLv: number; // 议价与小费
  shelfEffLv: number; // 展柜装修效率
  slotLv: number; // 废弃兼容字段
  orderLv: number; // 套餐拉客等级（大单占比提升）
  luckLv: number; // 欧气品控
  batteryLv: number; // 电池扩容等级（活力上限与省电质变）
  rechargeLv: number; // 极速快充等级（活力回复速度）
  branches: number;
  seriesId: SeriesId;
  preferSeriesId: SeriesId | 'all'; // 'all' = 顾客从已解锁系列中随机点单；否则指定只接某系列顾客
  managerLevel: number; // 主播等级（靠主播经验晋升：买升级+5经验、结单基础+2经验、结单按货盘档次额外加经验、离线折算经验）
  totalUpgradesBought: number; // 累计购买升级次数（每次+5主播经验）
  xpBonus?: number; // 结单档次额外经验与离线折算经验的累加池（老存档默认 0，读档不跳变）
  lastRhythmAt?: number; // 上次喊麦整活回能时间戳（防过快连点冷却）
  bellChainTier?: number; // 碰后拍铃连携当前档位：1=拍铃回+3体力，2=拍铃回+6体力（+6封顶）
  bellChainReady?: boolean; // true=本拍铃窗尚未拍铃可拍；false=本窗已拍过铃（拍铃不延时，须在原窗内再碰才延时升档）
  bellChainUntil?: number; // 拍铃窗口截止时间戳（ms）：仅由「手动碰对」刷新设定，拍铃绝不修改它（拍铃不延时）！
  bellChainLastGainAt?: number; // 最近一次连携拍铃成功时间戳（供引导判断玩家已实操拍中）
  lastAutoBellAt?: number; // 最近一次机械手自动拍铃时间戳（内置冷却用，随存档持久化）
  unlocked: SeriesId[];
  toys: Record<string, ToyRecord>;
  decorOwned: string[];
  decorEquipped: Record<string, string>; // 直播间装修当前穿戴：wall / mat / rack / bell
  milestonesClaimed: string[];
  board: (BoardToy | null)[]; // 中央直播垫纸上的对碰公仔（仅普通款 N/R）
  showcase: ShowcaseItem[]; // 镜头前的亚克力展示架：本单高货陈列，结单发货后清空
  ordersDone: number; // 累计结单发货数
  currentOrder: CustomerOrder | null;
  nextQueue: CustomerPreview[]; // 排队顾客预览（3位）
  lastOrderSummary: OrderSummary | null;
  orderCooldownUntil: number; // 上一单发货展示结束时间戳
  pitySe: number;
  nextUid: number;
  lastSavedAt: number;
  stats: { seCount: number; spCount: number; memeCount: number; star5Count: number };
  tutorialDone: boolean; // 新手引导是否已完成
  settings: { soundOn: boolean; showHiddenModal: boolean; hapticsOn: boolean };
}

export interface SpawnResult {
  placed: boolean;
  slotIndex: number;
  item?: BoardToy;
  cashGain: number;
  pairableSlot?: number;
  rarity: string;
  isNew: boolean;
  isMeme: boolean;
  id: string;
  name: string;
  color: number;
  qIdx: number;
  wishHit?: boolean; // 是否拆中本单许愿衬卡色
  fameGain?: number; // 本次高货带来的人气值（普通款为 0）
  noEnergy?: boolean; // 活力不足（<1）未能拆袋
  energyGain?: number; // 本次拆袋补充的活力值（大隐藏回血）
  fameTierUpTitle?: string; // 若本次涨人气触发人气档位晋升，填入新档位称号
  onShowcase?: boolean; // 是否作为高货摆上了镜头展示架（不占用垫纸格子）
  bonusAdded?: number; // 本次实际加拆了几袋进本单
  outOfQueue?: boolean; // 本单袋子已拆完
  boardFull?: boolean; // 桌面已满放不下
}

export interface PairResult {
  ok: boolean;
  reason?: string;
  kind?: 'pair' | 'same' | 'triple'; // 普通同色碰 / 同款碰 / 连线三连大满贯
  slotA: number;
  slotB: number;
  slotC?: number; // 三连大满贯时的第 3 格下标
  idA: string;
  idB: string;
  idC?: string; // 三连时的第 3 只 id
  name: string;
  color: number;
  reward: number; // 本次配对给本单追加的提成（结单统一入账）
  combo: number; // 本单内累计第几次碰
  pairBagBonus?: number; // 本次配对触发加拆进待拆队列的袋数（普通碰+1/三连+2）
  clearBonus?: number; // 触发清台额外加拆进队列的袋数
}
