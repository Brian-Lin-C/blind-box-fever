import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Gift, Sparkles, ChevronRight, ChevronLeft, X } from 'lucide-react';
import { boxImgUrl, toyImgUrl, bootlegImgUrl, BALANCE, formatNum } from '../game/data';
import { totalDiscoveredCount, canChainHoldSpace } from '../game/engine';
import type { GameState } from '../game/types';

export interface OnboardData {
  introDone: boolean;
  step: number; // 0,1,2
  claimed: string[];
  showcaseVisited: boolean;
  upgBought: boolean;
  dismissed: boolean;
}

export const ONBOARD_KEY = 'bbf-onboard-v1';

export function loadOnboard(): OnboardData {
  try {
    const raw = localStorage.getItem(ONBOARD_KEY);
    if (raw) return { ...defaultOnboard(), ...JSON.parse(raw) };
  } catch {}
  return defaultOnboard();
}

export function defaultOnboard(): OnboardData {
  return { introDone: false, step: 0, claimed: [], showcaseVisited: false, upgBought: false, dismissed: false };
}

export function saveOnboard(d: OnboardData): void {
  try {
    localStorage.setItem(ONBOARD_KEY, JSON.stringify(d));
  } catch {}
}

export interface QuestDef {
  id: string;
  title: string;
  desc: string;
  target: 'main' | 'dex' | 'showcase' | 'upgTab';
  rewardLabel: string;
  reward: { gold?: number; free?: number; shards?: number; stars?: number };
  done: (s: GameState, d: OnboardData) => boolean;
  progressText: (s: GameState) => string;
}

export const QUEST_DEFS: QuestDef[] = [
  {
    id: 't1',
    title: '先拆 3 个盲盒',
    desc: '点中间大红按钮、按空格，或者抓住盒子左右甩一甩',
    target: 'main',
    rewardLabel: '80 金',
    reward: { gold: 80 },
    done: (s) => s.lifetimeBoxes >= 3,
    progressText: (s) => `${Math.min(3, s.lifetimeBoxes)}/3`,
  },
  {
    id: 't2',
    title: '店长升到 Lv.3',
    desc: '拆新公仔给大量经验，升到 Lv.3 就能解锁「深海果冻」系列',
    target: 'main',
    rewardLabel: '免费盒 ×2',
    reward: { free: 2 },
    done: (s) => s.shopLevel >= 3,
    progressText: (s) => `Lv.${s.shopLevel}/3`,
  },
  {
    id: 't3',
    title: '点亮 6 款公仔图鉴',
    desc: '重复款会变成它的专属碎片（图鉴卡下 xxx/xxx），攒够就能升星',
    target: 'dex',
    rewardLabel: '30 通用碎片',
    reward: { shards: 30 },
    done: (s) => totalDiscoveredCount(s) >= 6,
    progressText: (s) => `${Math.min(6, totalDiscoveredCount(s))}/6`,
  },
  {
    id: 't4',
    title: '打开展柜看看陈列',
    desc: '摆出来的公仔会持续帮你赚金币，而且只补空位不顶掉心头好',
    target: 'showcase',
    rewardLabel: '120 金',
    reward: { gold: 120 },
    done: (_s, d) => d.showcaseVisited,
    progressText: (_s) => '',
  },
  {
    id: 't5',
    title: '强化任意 1 次设备',
    desc: '在「强化设备」页升级：手速更快、或解锁自动开盒流水线',
    target: 'upgTab',
    rewardLabel: '150 金',
    reward: { gold: 150 },
    done: (_s, d) => d.upgBought,
    progressText: (_s) => '',
  },
  {
    id: 't6',
    title: `店长 Lv.${BALANCE.unlockLevels.chain} 解锁连拆`,
    desc: '达到等级后，按住空格键不松手就能连续狂拆盲盒',
    target: 'main',
    rewardLabel: '3 星章',
    reward: { stars: 3 },
    done: (s) => canChainHoldSpace(s),
    progressText: (s) => (canChainHoldSpace(s) ? '已解锁' : `Lv.${s.shopLevel}`),
  },
];

export function currentQuest(d: OnboardData): QuestDef | null {
  return QUEST_DEFS.find((q) => !d.claimed.includes(q.id)) ?? null;
}

/** 三步开场小卡：只讲核心循环与爽点，不塞术语 */
export const OnboardIntro: React.FC<{
  open: boolean;
  step: number;
  onStep: (n: number) => void;
  onFinish: () => void;
}> = ({ open, step, onStep, onFinish }) => {
  const slides = [
    {
      title: '欢迎开潮玩馆！先记住一句话',
      body: '开盲盒收集公仔 → 摆上展架赚挂机金币 → 升级设备解锁新系列。就这么简单，慢慢开也会变强！',
      badge: '核心玩法',
    },
    {
      title: '想怎么拆就怎么拆',
      body: '点大红按钮、敲空格键、或者直接抓住盒子左右甩动，都能摇开盲盒。开局送免费盒，放心拆不心疼！',
      badge: '解压开盒',
    },
    {
      title: '有惊喜，也有点小刺激',
      body: '每盒公仔分五档品相：残次也只给小额回收绝不扣钱，极品高回收，大隐藏直接爆头彩免瑕疵。贪便宜去「奸商」渠道可能买到盗版邪神，但也可能歪打正着成爆款！',
      badge: '小小风险提示',
    },
  ];
  const s = slides[Math.max(0, Math.min(slides.length - 1, step))];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[115] flex items-center justify-center bg-[#241a12]/55 p-4 backdrop-blur-[2px]"
          onClick={onFinish}
        >
          <motion.div
            initial={{ scale: 0.9, y: 14 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="sticker-panel relative w-full max-w-md rounded-3xl p-6 text-center text-[#3b2a1e]"
          >
            <button onClick={onFinish} className="absolute right-3 top-3 rounded-lg px-2 py-1 text-xs font-bold text-[#8c7259] hover:bg-[#f3e5cd]" title="跳过引导">
              跳过引导 ✕
            </button>

            <div className="mx-auto mt-1 flex h-32 items-end justify-center gap-2">
              {step === 0 && (
                <>
                  <img src={toyImgUrl('ft_01')} alt="" className="h-24 w-24 object-contain drop-shadow" />
                  <img src={boxImgUrl('forest')} alt="" className="h-28 w-28 object-contain drop-shadow" />
                  <img src={toyImgUrl('ft_02')} alt="" className="h-24 w-24 object-contain drop-shadow" />
                </>
              )}
              {step === 1 && (
                <motion.img
                  src={boxImgUrl('forest')}
                  alt=""
                  animate={{ rotate: [-10, 10, -8, 8, 0] }}
                  transition={{ repeat: Infinity, duration: 1.4, repeatDelay: 0.5 }}
                  className="h-32 w-32 object-contain drop-shadow-lg"
                />
              )}
              {step === 2 && (
                <>
                  <img src={toyImgUrl('ft_06')} alt="" className="h-24 w-24 object-contain drop-shadow" />
                  <img src={bootlegImgUrl('boot_1')} alt="" className="h-28 w-28 object-contain drop-shadow" />
                </>
              )}
            </div>

            <div className="mt-3 inline-flex items-center gap-1 rounded-full border border-[#3b2a1e] bg-[#ffd84d] px-3 py-0.5 text-xs font-black">
              <Sparkles className="h-3 w-3" /> {s.badge}
            </div>
            <h3 className="mt-2.5 text-xl font-black">{s.title}</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm font-semibold leading-relaxed text-[#5c4632]">{s.body}</p>

            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                onClick={() => onStep(step - 1)}
                disabled={step === 0}
                className="sticker-btn flex items-center gap-0.5 rounded-xl px-3 py-2 text-xs font-black"
              >
                <ChevronLeft className="h-4 w-4" /> 上一步
              </button>
              <div className="flex gap-1.5">
                {slides.map((_, i) => (
                  <span key={i} className={`h-2.5 w-2.5 rounded-full border border-[#3b2a1e] ${i === step ? 'bg-[#e8503a]' : 'bg-white'}`} />
                ))}
              </div>
              {step < slides.length - 1 ? (
                <button onClick={() => onStep(step + 1)} className="sticker-btn-coral flex items-center gap-0.5 rounded-xl px-4 py-2 text-xs font-black">
                  下一步 <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button onClick={onFinish} className="sticker-btn-coral rounded-xl px-5 py-2 text-sm font-black">开始拆盒！</button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/** 右侧新手任务清单：当前一个目标 + 已完成可领奖励，打勾完自动下一条 */
export const OnboardQuestCard: React.FC<{
  gameState: GameState;
  onboard: OnboardData;
  onClaim: (q: QuestDef) => void;
  onDismiss: () => void;
  onShowIntro: () => void;
}> = ({ gameState, onboard, onClaim, onDismiss, onShowIntro }) => {
  const cur = currentQuest(onboard);
  if (!cur || onboard.dismissed) return null;
  const isReady = cur.done(gameState, onboard);
  const doneCount = QUEST_DEFS.filter((q) => onboard.claimed.includes(q.id)).length;
  const pct = Math.round((doneCount / QUEST_DEFS.length) * 100);

  return (
    <div className="sticker-panel shrink-0 rounded-2xl border-[#e8503a] bg-[#fff8ec] p-2 ring-2 ring-[#ffd84d]/70">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-black">
          <Gift className="h-4 w-4 text-[#e8503a]" /> 新手开店指南
          <span className="rounded bg-[#f3e5cd] px-1.5 text-[10px]">{doneCount}/{QUEST_DEFS.length}</span>
        </span>
        <button onClick={onDismiss} className="text-[10px] font-bold text-[#8c7259] hover:text-[#3b2a1e]" title="收起新手引导卡">
          收起 <X className="inline h-3 w-3" />
        </button>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#f3e5cd]">
        <div className="h-full bg-[#e8503a] transition-all" style={{ width: `${pct}%` }} />
      </div>

      <div className="mt-1.5 rounded-xl border-2 border-[#3b2a1e] bg-white p-2">
        <div className="flex items-center justify-between gap-1">
          <span className="text-xs font-black text-[#3b2a1e]">目标：{cur.title}</span>
          {cur.progressText(gameState) && (
            <span className="rounded bg-[#fff3cf] px-1.5 py-0.5 text-[10px] font-black text-[#8a5b12]">{cur.progressText(gameState)}</span>
          )}
        </div>
        <p className="mt-1 text-[11px] font-semibold leading-snug text-[#6b5543]">{cur.desc}</p>
        {isReady ? (
          <button onClick={() => onClaim(cur)} className="sticker-btn-coral mt-2 flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-black animate-pulse">
            <Check className="h-3.5 w-3.5" /> 领取奖励：{cur.rewardLabel}
          </button>
        ) : (
          <div className="mt-2 flex items-center justify-between text-[10px] font-bold text-[#8c7259]">
            <span>跟着目标点对应按钮试试</span>
            <span className="text-[#b83b26]">完成奖：{cur.rewardLabel}</span>
          </div>
        )}
      </div>

      <div className="mt-1 flex justify-between text-[10px] font-semibold text-[#8c7259]">
        <button onClick={onShowIntro} className="hover:text-[#3b2a1e] underline decoration-dotted">重看玩法说明</button>
        <span>已领 {doneCount}/6 份奖励</span>
      </div>
    </div>
  );
};

export function formatStars(n: number): string {
  return formatNum(n);
}
