export type SeriesId = 'forest' | 'ocean' | 'sweet' | 'magma' | 'astral' | 'cyber';
export type Rarity = 'N' | 'R' | 'SR' | 'SP' | 'SE';
export type Quality = 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'Q5';
export type Channel = 'official' | 'wholesale' | 'shady';

export interface ToyDef {
  id: string;
  name: string;
  rarity: Rarity;
  value: number;
  subject: string;
  chaser?: boolean;
}

export interface SeriesDef {
  id: SeriesId;
  name: string;
  enName: string;
  tagline: string;
  price: number;
  accent: string;
  accent2: string;
  baseWeights: Record<'N' | 'R' | 'SR', number>;
  specLabel?: string;
  specDesc?: string;
  materialPrompt: string;
  toys: ToyDef[];
}

export type UpgradeId = 'hand' | 'auto' | 'recycle' | 'luck' | 'shelf';

export interface OfferBox {
  uid: number;
  seriesId: SeriesId;
  channel: Channel;
  isFake: boolean; // 预掷出的盗版命运
  suspiciousHint: boolean; // 外观线索（约70%真阳性、12%假阳性，退货不是稳赚过滤器）
  cost: number; // 本盒已付价格（免费盒为 0）
  freeUsed: boolean;
  preRolledSe?: boolean; // 预掷 SE 命运（支持金光预兆与退货一致）
}

export interface GameState {
  claimedMilestones: string[];
  version: number;
  gold: number;
  autoRecycleDup?: boolean; // 普通重复实物自动回收开关（默认 true：第1只入藏留库，重复只给回收金与碎片不虚增 copies）
  shards: number; // 通用碎片（升星/培养时自动补足专属碎片差额）
  toyShards?: Record<string, number>; // 每款公仔专属碎片（抽重复转化积累，满星后溢出自动转通用碎片）
  prestige: number; // 可用星章
  prestigeCount: number; // 已巡展次数
  runBoxes: number; // 本轮开盒数（巡展重置）
  runSe: number; // 本轮大隐藏数（巡展重置）
  lifetimeBoxes: number;
  shopLevel: number;
  shopXp: number;
  boxXpWindow: number;
  boxXpTimer: number;
  channel: Channel;
  promos: Record<Channel, string>; // 当期三货源促销 id（每3分钟随风向刷新）
  promoCounter: number; // 官方拆N赠1计数器
  autoSeries: SeriesId;
  autoEnabled: boolean;
  autoSeries2: SeriesId;
  autoEnabled2: boolean;
  sinceSe: number; // 距离上次出 SE 已垫的盒数（软保底精确计数）
  toys: Record<string, { copies: number }>;
  unlockedDex: Record<string, boolean>;
  bestQuality: Record<string, number>; // 每个款式历史最佳抽卡品相 0..4（对应1~5星）
  starLv: Record<string, number>; // 碎片升星星级（1~5 星，默认1星，每星提升展柜产金）
  shelfIds: string[]; // 墙上橱窗架（C 位）
  bigCaseIds: string[]; // 大玻璃展柜（24格+）
  lockedIds: string[]; // 锁定保护
  bootlegs: Record<string, number>; // 4 只邪神盗版公仔拥有计数
  bootShowcaseIds: string[]; // 放在奇葩猎奇展示位的邪神 id
  autoFillEmpty: boolean; // 抽到新品是否自动补墙上空位（默认关，墙上只放玩家最喜欢的）
  seTickets: Record<string, number>; // 各系列大隐藏必中券库存（永久保留）
  seTicketClaimed: string[]; // 已领过集齐小隐藏必中券的系列（终身防重复）
  decorOwned: string[]; // 已购买拥有的装修 id（买断永久累计人气）
  decorEquipped: Record<string, string>; // 当前穿戴：showcase/pedestal/wallArtL/wallArtR/ceiling/propL/propR/coating/tablecloth/cardSkin
  wishTargetId: string | null; // 许愿池目标（需天赋解锁）
  hotSeries: SeriesId; // 当前市场热搜系列
  upgrades: Record<UpgradeId, number>;
  talents: Record<string, number>; // 声望树节点等级
  freeBoxes: Record<SeriesId, number>;
  hotUntil: number;
  lastSavedAt: number;
  supplyClaimAt: number;
  stats: {
    sePulled: number;
    srPulled: number;
    fakeOpened: number;
    refundsDone: number;
    q1PenaltyCount: number;
  };
}

export interface DrawResult {
  isFake?: boolean;
  isSmallHidden?: boolean; // SP 小隐藏
  spAwardedTicket?: boolean; // 本次开出小隐藏恰好集齐该系列SP，获赠大隐藏必中券
  ticketUsed?: boolean; // 本次开箱消耗了大隐藏必中券
  starDropped?: number; // 本次额外掉落的星章数量
  channelBonusText?: string;
  isViralFake?: boolean;
  bootlegId?: string; // boot_1..boot_4
  toy?: ToyDef; // 非盗版时为公仔款式
  seriesId: SeriesId;
  quality?: Quality;
  qualityIndex?: number; // 0..4
  isNew?: boolean;
  improvedQuality?: boolean;
  cashDelta: number; // 正=返钱，负=扣钱
  shardGain: number;
  label: string; // 展示用一句话结论
}

export interface OfflineReport {
  seconds: number;
  boxesOpened: number;
  goldTotal: number;
  shardsTotal: number;
  newToys: string[];
  seCount: number;
}
