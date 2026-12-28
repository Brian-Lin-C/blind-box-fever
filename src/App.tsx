import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Volume2, VolumeX, BookOpen, Settings, Store, Sparkles, TrendingUp, X } from 'lucide-react';
import { TOY_MAP } from './game/data';
import { DECOR_MAP } from './game/decor';
import {
  INC_SERIES, INC_SERIES_MAP, INC_COLORS, INC_QUALITY, INC_RARITY,
  incImgUrl, incBoxUrl, machineImg, fmtCN, nextIncStarNeed,
} from './inc/data';
import {
  createIncState, loadIncState, saveIncState, ripBag, buyUpgrade, upgradeQuote, UPGRADE_DEFS,
  unlockSeries, canUnlockSeries, branchCost, buyBranch, applyOffline, checkMilestones,
  autoRate, bagNetIncome, bagIncomePerSec, shelfIncomePerSec, totalIncomePerSec, getShelfSlots,
  INC_MILESTONES, branchMult, INC_SAVE_KEY,
} from './inc/engine';
import type { IncState, RipOutcome, UpgradeKey } from './inc/types';
import { liveSfx } from './live/sfx';
import { DexModal } from './live/components/DexModal';
import { InspectModal } from './live/components/InspectModal';
import { ShowcaseModal } from './live/components/ShowcaseModal';
import { RevealOverlay, type RevealPayload } from './live/components/RevealOverlay';
import { HiddenAura } from './components/HiddenAura';

interface CellFx {
  id: number;
  cells: number[]; // 碰掉的格子索引
  items: { cellIndex: number; id: string }[];
}
interface FloatItem { id: number; text: string; color: string; left: number; top: number; big?: boolean }
interface BannerItem { id: number; title: string; sub?: string; tone: 'epic' | 'gold' | 'normal' }

import type { DropItem } from './live/types';
function outcomeToDrop(o: RipOutcome): DropItem {
  return {
    id: o.id, name: o.name, isMeme: o.isMeme, memeGroup: o.memeGroup as DropItem['memeGroup'], color: o.color, rarity: o.rarity,
    qIdx: o.qIdx, baseSell: o.baseIncome, shardBase: o.shardGain, kept: o.isNew,
    seriesId: undefined,
  };
}

export function App() {
  const [state, setState] = useState<IncState>(() => {
    const s = loadIncState();
    const off = applyOffline(s);
    liveSfx.setMuted(!s.settings.soundOn);
    (window as unknown as { __offlineInit?: { seconds: number; gain: number } }).__offlineInit = off || undefined;
    return s;
  });
  const sRef = useRef(state);
  const commit = useCallback(() => {
    setState({ ...sRef.current, board: [...sRef.current.board] });
  }, []);

  const [offlineReport, setOfflineReport] = useState<{ seconds: number; gain: number } | null>(() => (window as unknown as { __offlineInit?: { seconds: number; gain: number } }).__offlineInit || null);
  const [buyMode, setBuyMode] = useState<1 | 10 | 'max'>(1);
  const [dexOpen, setDexOpen] = useState<'normal' | 'meme' | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [decorOpen, setDecorOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [reveal, setReveal] = useState<RevealPayload | null>(null);

  const [cellFx, setCellFx] = useState<CellFx[]>([]);
  const [floats, setFloats] = useState<FloatItem[]>([]);
  const [banner, setBanner] = useState<BannerItem | null>(null);
  const [machinePulse, setMachinePulse] = useState(0);
  const [recentOut, setRecentOut] = useState<{ key: string; id: string; rar: string; color: number }[]>([]);
  const [displayCash, setDisplayCash] = useState(state.cash);

  const modalOpenRef = useRef(false);
  modalOpenRef.current = dexOpen !== null || shopOpen || decorOpen || settingsOpen || inspectId !== null || reveal !== null || offlineReport !== null;

  const holdingMouseRef = useRef(false);
  const holdingSpaceRef = useRef(false);
  const lastManualAtRef = useRef(0);
  const lastRevealAtRef = useRef(0);
  const nextVisualAtRef = useRef(0);
  const autoAccRef = useRef(0);
  const lastTickAtRef = useRef(performance.now());

  const modalOpenRefForFx = modalOpenRef;

  const pushFloat = useCallback((text: string, color: string, left = 50, top = 45, big = false) => {
    const id = Date.now() + Math.random();
    setFloats((prev) => [...prev.slice(-12), { id, text, color, left, top, big }]);
    window.setTimeout(() => setFloats((prev) => prev.filter((f) => f.id !== id)), big ? 1300 : 950);
  }, []);

  const showBanner = useCallback((title: string, tone: 'epic' | 'gold' | 'normal' = 'normal', sub?: string) => {
    const id = Date.now() + Math.random();
    setBanner({ id, title, tone, sub });
    window.setTimeout(() => setBanner((cur) => (cur?.id === id ? null : cur)), 3000);
  }, []);

  // 单只出货反馈（visual=true 时画盘/闪电/飘字；false 时只静默结算数值）
  const applyOutcomeVisual = useCallback((s: IncState, o: RipOutcome, visual: boolean, batchExtra = 0) => {
    if (!visual) return;
    setMachinePulse((p) => p + 1);
    setRecentOut((prev) => [{ key: `${Date.now()}-${Math.random()}`, id: o.id, rar: o.rarity, color: o.color }, ...prev].slice(0, 6));

    if (o.pairWith && o.pairWith.length > 0) {
      liveSfx.bell(s.luckLv * 0 + (s.stats.pairCount % 8), true);
      const partnerCellIdx = o.pairWith[0].cellIndex;
      const idxCells = [partnerCellIdx, Math.min(8, partnerCellIdx + 1)];
      const pid = Date.now() + Math.random();
      setCellFx((prev) => [...prev.slice(-2), { id: pid, cells: idxCells, items: [{ cellIndex: partnerCellIdx, id: o.pairWith![0].id }] }]);
      window.setTimeout(() => setCellFx((prev) => prev.filter((f) => f.id !== pid)), 340);
      pushFloat(`叮铃！对碰彩金 +¥${fmtCN(o.pairBonus)}`, '#fde047', 50 + (Math.random() * 16 - 8), 32, true);
      s.stats.pairCount; // already updated
    } else {
      liveSfx.rip(Math.floor(Math.random() * 4));
    }

    const col = INC_COLORS[o.color].hex;
    if (o.rarity === 'SE' || o.rarity === 'SP') {
      pushFloat(`${o.rarity === 'SE' ? '👑 大隐藏' : '🌸 小隐藏'}「${o.name}」！`, o.rarity === 'SE' ? '#fde047' : '#f9a8d4', 50, 24, true);
      spawnTinyStars();
    } else if (o.isNew) {
      pushFloat(`NEW 图鉴 · +¥${fmtCN(o.totalGain)}`, '#6ee7b7', 52 + (Math.random() * 20 - 10), 48);
    } else {
      pushFloat(`+¥${fmtCN(o.totalGain)}`, col, 50 + (Math.random() * 24 - 12), 50 + (Math.random() * 14 - 7));
    }
    if (batchExtra > 0) {
      pushFloat(`机器连产 +${batchExtra} 袋`, '#7dd3fc', 72, 38, true);
    }

    // 高规格全屏演出（设置里开启且不在冷却中才弹）
    if ((o.rarity === 'SE' || o.rarity === 'SP') && s.settings.showHiddenModal) {
      const now = Date.now();
      if (!modalOpenRefForFx.current && now - lastRevealAtRef.current > 2500) {
        lastRevealAtRef.current = now;
        holdingMouseRef.current = false;
        holdingSpaceRef.current = false;
        setReveal({ drop: outcomeToDrop(o) });
      }
    }
  }, [pushFloat]);

  function spawnTinyStars() {
    pushFloat('✨ ✨ ✨', '#fde047', 50, 32, true);
  }

  // 引擎主循环：每秒精确按时间 dt 结算挂机收益；视觉限制在每秒最多 5~6 次落盘
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nowPerf = performance.now();
      const dt = Math.min(0.25, (nowPerf - lastTickAtRef.current) / 1000);
      lastTickAtRef.current = nowPerf;
      const s = sRef.current;

      // 1. 手动按住连拆（舒适节奏 0.22 秒/袋，看得清！）
      if ((holdingMouseRef.current || holdingSpaceRef.current) && !modalOpenRef.current) {
        if (nowPerf - lastManualAtRef.current >= 220) {
          lastManualAtRef.current = nowPerf;
          const o = ripBag(s);
          applyOutcomeVisual(s, o, true);
          checkMilestonesSafe(s);
          commit();
        }
      }

      // 2. 自动拆盒机运转
      if (s.autoLv > 0) {
        autoAccRef.current += autoRate(s) * dt;
        const nowSec = nowPerf / 1000;
        // 视觉间隔：低速时一一对应（如 0.4袋/s -> 2.5s 一次），高速时封顶约 5 次/秒（0.2s）
        const visualInterval = autoRate(s) <= 4.8 ? 1 / autoRate(s) : 0.2;
        if (nowSec >= nextVisualAtRef.current && autoAccRef.current >= 1) {
          nextVisualAtRef.current = nowSec + visualInterval;
          const totalDue = Math.floor(autoAccRef.current);
          autoAccRef.current -= totalDue;
          let lastO: RipOutcome | null = null;
          let lastVisualIdx = -1;
          for (let i = 0; i < totalDue; i++) {
            const o = ripBag(s);
            // 最后一只做主视觉展示；高速批量时最后一只带 batchExtra 提示
            lastO = o;
            lastVisualIdx = i;
          }
          void lastVisualIdx;
          if (lastO) applyOutcomeVisual(s, lastO, true, totalDue - 1);
          // 同时把前几只如有特殊稀有度也弹提示（SE 优先）
          checkMilestonesSafe(s);
          commit();
        }
      }

      // 3. 展柜每秒租金持续进账（平滑 dt 累加）
      const shInc = shelfIncomePerSec(s) * dt;
      if (shInc > 0) {
        s.cash += shInc;
        s.totalEarned += shInc;
        if (!modalOpenRef.current) {
          // 数字平滑刷新
          setState((prev) => ({ ...prev, cash: s.cash, totalEarned: s.totalEarned }));
        }
      }

      // 顶部金币数字平滑逼近真实值（视觉更爽）
      setDisplayCash((prev) => {
        const target = sRef.current.cash;
        if (Math.abs(target - prev) < Math.max(1, Math.abs(target) * 0.002)) return target;
        return prev + (target - prev) * 0.35;
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [applyOutcomeVisual, commit]);

  function checkMilestonesSafe(s: IncState) {
    const newly = checkMilestones(s);
    for (const m of newly) {
      liveSfx.upgrade();
      showBanner(`🏆 达成目标：${m.title}！奖励 +¥${fmtCN(m.reward)}`, 'gold');
    }
  }

  // 手动单点（0.16s 冷却，清脆）
  const manualRip = useCallback(() => {
    const now = performance.now();
    if (now - lastManualAtRef.current < 160) return;
    lastManualAtRef.current = now;
    const s = sRef.current;
    const o = ripBag(s);
    applyOutcomeVisual(s, o, true);
    checkMilestonesSafe(s);
    commit();
  }, [applyOutcomeVisual, commit]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (modalOpenRef.current) return;
      e.preventDefault();
      liveSfx.unlockAudio();
      holdingSpaceRef.current = true;
      if (!e.repeat) manualRip();
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') holdingSpaceRef.current = false; };
    const blur = () => { holdingMouseRef.current = false; holdingSpaceRef.current = false; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [manualRip]);

  // 定时存档
  useEffect(() => {
    const t = window.setInterval(() => saveIncState(sRef.current), 2000);
    const onUnload = () => saveIncState(sRef.current);
    window.addEventListener('beforeunload', onUnload);
    return () => { window.clearInterval(t); window.removeEventListener('beforeunload', onUnload); };
  }, []);

  const s = state;
  const bagPS = bagIncomePerSec(s);
  const shelfPS = shelfIncomePerSec(s);
  const totalPS = bagIncomePerSec(s) + shelfPS;
  const shelfGroup = getShelfSlots(s);
  const bCost = branchCost(s.branches);
  const bMult = branchMult(s);
  const curSeries = INC_SERIES_MAP[s.seriesId];
  const nextLockedSeries = INC_SERIES.find((x) => !s.unlocked.includes(x.id));
  const nextMilestone = INC_MILESTONES.find((m) => !s.milestonesClaimed.includes(m.id));
  const normalDexCount = Object.keys(s.toys).filter((id) => TOY_MAP[id] && s.toys[id].copies > 0).length;
  const memeDexCount = Object.keys(s.toys).filter((id) => !TOY_MAP[id] && s.toys[id].copies > 0).length;

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const h = Math.floor(m / 60);
    if (h > 0) return `${h} 小时 ${m % 60} 分钟`;
    if (m > 0) return `${m} 分 ${Math.floor(sec % 60)} 秒`;
    return `${Math.floor(sec)} 秒`;
  };

  return (
    <div className="min-h-screen bg-[#0f0d1d] text-white selection:bg-fuchsia-500/30 lg:h-screen lg:overflow-hidden flex flex-col">
      {/* 柔和背景光 */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(168,85,247,0.16),transparent_60%),radial-gradient(ellipse_at_85%_90%,rgba(251,191,36,0.08),transparent_55%)]" />

      {/* 顶部资源栏 */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#17132b]/90 px-5 py-2.5 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-amber-400 text-xl shadow-lg">🧸</div>
          <div>
            <h1 className="text-lg font-black tracking-wide">盲盒上头中 <span className="text-xs font-bold text-fuchsia-300">放置开箱</span></h1>
            <div className="text-[11px] font-bold text-white/50">🏪 {s.branches === 0 ? '小工作室总店' : `连锁潮玩 · 已开 ${s.branches} 家分店`} · 全场倍率 ×{bMult}</div>
          </div>
        </div>

        {/* 核心 C 位：金币 + 每秒进账 */}
        <div className="flex items-center gap-4">
          <div className="rounded-2xl border border-amber-300/30 bg-gradient-to-b from-amber-400/15 to-amber-500/5 px-5 py-1.5 text-center shadow-[0_0_25px_rgba(251,191,36,0.12)]">
            <div className="text-[10px] font-bold tracking-wider text-amber-200/75">💰 我的小金库</div>
            <div className="tabular text-3xl font-black leading-tight text-amber-300 drop-shadow">{fmtCN(displayCash)}</div>
          </div>
          <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-center">
            <div className="text-[10px] font-bold text-emerald-200/75">每秒进账</div>
            <div className="tabular text-xl font-black text-emerald-300">+{fmtCN(totalPS)}<span className="text-xs">/秒</span></div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button onClick={() => setDexOpen('normal')} className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-black transition hover:bg-white/20">
            <BookOpen className="h-3.5 w-3.5 text-cyan-300" /> 图鉴 <span className="text-white/50">{normalDexCount + memeDexCount}/114</span>
          </button>
          <button onClick={() => setShopOpen(true)} className="flex items-center gap-1.5 rounded-xl bg-fuchsia-500/25 px-3.5 py-2 text-xs font-black text-fuchsia-100 transition hover:bg-fuchsia-500/40">
            <Store className="h-3.5 w-3.5" /> 换货盘 <span className="text-white/60">({curSeries.short})</span>
          </button>
          <button onClick={() => setDecorOpen(true)} className="rounded-xl bg-white/10 px-3 py-2 text-xs font-black transition hover:bg-white/20">🖼 装修</button>
          <button onClick={() => setSettingsOpen(true)} className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white/75 hover:bg-white/20"><Settings className="h-4 w-4" /></button>
        </div>
      </header>

      {/* 三栏主体 */}
      <div className="relative z-10 flex flex-1 flex-col gap-3 overflow-hidden p-3 lg:flex-row">

        {/* 左栏：升级工坊 */}
        <aside className="flex w-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#17132b]/85 lg:w-[324px]">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-white"><Sparkles className="h-4 w-4 text-amber-300" /> 升级工坊</h2>
            <div className="flex items-center gap-1 rounded-xl bg-black/40 p-1">
              {([1, 10, 'max'] as const).map((m) => (
                <button
                  key={String(m)}
                  onClick={() => setBuyMode(m)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-black transition ${buyMode === m ? 'bg-amber-400 text-black' : 'text-white/60 hover:text-white'}`}
                >
                  {m === 'max' ? 'MAX' : `×${m}`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
            {UPGRADE_DEFS.map((u) => {
              const lv = u.key === 'auto' ? s.autoLv : u.key === 'profit' ? s.profitLv : u.key === 'shelfEff' ? s.shelfEffLv : u.key === 'slot' ? s.slotLv : s.luckLv;
              const quote = upgradeQuote(s, u.key, buyMode);
              const canBuy = quote.count > 0;
              let effectLine = '';
              if (u.key === 'auto') effectLine = lv === 0 ? `购置后自动拆袋：0.40 袋/秒` : `速度 ${autoRate(s).toFixed(2)} → ${(0.4 + lv * 0.18).toFixed(2)} 袋/秒`;
              else if (u.key === 'profit') effectLine = `每袋净利提升 · 当前 +${Math.round(s.profitLv * 9 + s.luckLv * 2)}%`;
              else if (u.key === 'shelfEff') effectLine = `展柜租金加成 · 当前 +${Math.round(s.shelfEffLv * 10)}%`;
              else if (u.key === 'slot') effectLine = `展柜格子 ${shelfGroup.cap} 格（满级 60 格）`;
              else effectLine = `稀有与极品率提升 · Lv.${lv}`;

              return (
                <div key={u.key} className={`flex items-center gap-3 rounded-2xl border p-3 transition ${canBuy ? 'border-emerald-400/25 bg-gradient-to-r from-emerald-500/[0.07] to-white/[0.03]' : 'border-white/10 bg-white/[0.03]'}`}>
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-2xl shadow-inner">{u.icon}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black text-white">{u.key === 'auto' && lv === 0 ? '购置自动机' : u.name}</span>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white/65">Lv.{lv}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] font-bold text-white/50">{effectLine}</div>
                    <button
                      disabled={!canBuy}
                      onClick={() => {
                        if (buyUpgrade(sRef.current, u.key, buyMode)) {
                          liveSfx.upgrade();
                          saveIncState(sRef.current);
                          commit();
                        }
                      }}
                      className={`mt-2 flex w-full items-center justify-center rounded-xl px-2 py-1.5 text-xs font-black transition active:translate-y-0.5 ${
                        canBuy ? 'bg-gradient-to-r from-emerald-400 to-teal-400 text-[#052e22] shadow-md shadow-emerald-500/20 hover:brightness-110' : 'bg-white/10 text-white/40 cursor-not-allowed'
                      }`}
                    >
                      {quote.count > 1 ? `买${quote.count}级 · ` : ''}¥{fmtCN(quote.cost)}
                    </button>
                  </div>
                </div>
              );
            })}

            {/* 下一货盘解锁提示（挂机攒钱的大目标） */}
            {nextLockedSeries ? (
              <div className="mt-2 rounded-2xl border border-fuchsia-400/30 bg-gradient-to-br from-fuchsia-500/10 to-indigo-500/10 p-3">
                <div className="flex items-center gap-3">
                  <img src={incBoxUrl(nextLockedSeries.id)} alt="" className="h-12 w-12 object-contain drop-shadow" />
                  <div className="flex-1">
                    <div className="text-xs font-black text-white">🔓 下一货盘：{nextLockedSeries.name}</div>
                    <div className="text-[10px] text-white/55">出货基准价值 ¥{fmtCN(nextLockedSeries.packPrice)}/袋（越高越值钱）</div>
                  </div>
                </div>
                <button
                  disabled={!canUnlockSeries(s, nextLockedSeries.id)}
                  onClick={() => {
                    if (unlockSeries(sRef.current, nextLockedSeries.id)) {
                      liveSfx.se();
                      showBanner(`🎉 解锁新货盘「${nextLockedSeries.name}」！已自动切换生产`, 'epic');
                      commit();
                    }
                  }}
                  className={`mt-2.5 w-full rounded-xl py-2 text-xs font-black transition ${canUnlockSeries(s, nextLockedSeries.id) ? 'bg-gradient-to-r from-fuchsia-400 to-pink-400 text-black shadow-lg hover:brightness-110' : 'bg-white/10 text-white/45'}`}
                >
                  授权解锁 ¥{fmtCN(nextLockedSeries.unlockCost)}
                </button>
              </div>
            ) : (
              <div className="mt-2 rounded-2xl border border-emerald-400/25 bg-emerald-400/5 p-3 text-center text-xs font-bold text-emerald-200">
                ✅ 全部 6 盘货盘均已解锁！继续升星、开分店滚大数吧！
              </div>
            )}
          </div>
        </aside>

        {/* 中栏：展柜 + 自动机与九宫格 + 手动帮拆 */}
        <main className="relative flex min-w-0 flex-1 flex-col items-center justify-between gap-2 rounded-3xl border border-white/10 bg-gradient-to-b from-[#1b1633]/80 to-[#120f23]/90 p-4 overflow-hidden">
          {/* 上：私藏展柜橱窗 */}
          <div className="w-full max-w-[660px] rounded-3xl border border-amber-200/15 bg-gradient-to-b from-amber-100/[0.05] to-white/[0.02] p-3 shadow-inner">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-black text-amber-100">🖼 私藏展柜 <span className="ml-1 font-bold text-white/45">（自动摆上收益最高的 {shelfGroup.count}/{shelfGroup.cap} 只）</span></span>
              <div className="flex items-center gap-2">
                {shelfGroup.synergyText && <span className="rounded-lg bg-fuchsia-500/20 px-2 py-0.5 text-[10px] font-black text-fuchsia-200">{shelfGroup.synergyText}</span>}
                <span className="rounded-lg bg-emerald-400/15 px-2 py-0.5 text-[11px] font-black text-emerald-300">每秒租金 +¥{fmtCN(shelfPS)}</span>
              </div>
            </div>
            <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
              {Array.from({ length: 12 }).map((_, i) => {
                const it = shelfGroup.items[i];
                const rar = it ? (TOY_MAP[it.id]?.rarity ?? 'M') : null;
                return it ? (
                  <button key={i} onClick={() => setInspectId(it.id)} className={`group relative flex h-14 items-center justify-center rounded-xl bg-black/25 transition hover:-translate-y-0.5 ${rar === 'SE' ? 'ring-1 ring-amber-300/70' : rar === 'SP' ? 'ring-1 ring-pink-400/60' : ''}`} title={`${TOY_MAP[it.id]?.name || ''} · 点击查看大图`}>
                    {(rar === 'SE' || rar === 'SP') && <div className="pointer-events-none absolute inset-0 opacity-80"><HiddenAura variant={rar === 'SE' ? 'se' : 'sp'} /></div>}
                    <img src={incImgUrl(it.id)} alt="" className="relative z-10 h-11 w-11 object-contain drop-shadow" loading="lazy" />
                    <span className="absolute bottom-0 right-0.5 z-20 text-[8px] font-black text-amber-300">{'★'.repeat(it.star)}</span>
                  </button>
                ) : (
                  <div key={i} className="flex h-14 items-center justify-center rounded-xl border border-dashed border-white/10 text-[9px] text-white/20">空位</div>
                );
              })}
            </div>
          </div>

          {/* 中：自动拆盒机 + 九宫格对碰展示台 */}
          <div className="relative flex w-full flex-1 items-center justify-center gap-6 py-1">
            {/* 实体自动拆盒机模型 */}
            <div className="flex w-[130px] shrink-0 flex-col items-center sm:w-[165px]">
              <div className="relative flex items-center justify-center">
                <motion.button
                  key={s.autoLv === 0 ? 'off' : machinePulse}
                  animate={s.autoLv > 0 ? { y: [0, -4, 0], scale: [1, 1.03, 1] } : { scale: 1 }}
                  transition={{ duration: 0.26 }}
                  onClick={() => {
                    if (s.autoLv === 0) {
                      if (buyUpgrade(sRef.current, 'auto', 1)) { liveSfx.upgrade(); showBanner('🤖 第一台自动拆盒机开工啦！它会自动帮你拆袋赚钱！', 'gold'); commit(); }
                    } else {
                      buyUpgrade(sRef.current, 'auto', 1) && (liveSfx.upgrade(), commit());
                    }
                  }}
                  className={`relative flex h-36 w-32 items-center justify-center sm:h-44 sm:w-40 ${s.autoLv === 0 ? 'cursor-pointer' : ''}`}
                  title={s.autoLv === 0 ? '点击购置第一台自动拆盒机（¥150）' : '点击升级自动机速度'}
                >
                  <img
                    src={machineImg()}
                    alt="自动拆盒机"
                    className="h-full w-full object-contain drop-shadow-[0_16px_22px_rgba(0,0,0,0.5)]"
                    style={s.autoLv === 0 ? { filter: 'grayscale(1) brightness(0.65)', opacity: 0.65 } : { filter: 'drop-shadow(0 0 16px rgba(251,191,36,0.25))' }}
                  />
                  {s.autoLv === 0 && (
                    <span className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-black text-black shadow-xl">¥150 购置</span>
                    </span>
                  )}
                </motion.button>
              </div>
              <div className="mt-2 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-center">
                <div className="text-xs font-black text-white">{s.autoLv === 0 ? '未购置机器' : `自动机 Lv.${s.autoLv}`}</div>
                <div className="text-[11px] font-bold text-cyan-300">{autoRate(s).toFixed(2)} 袋/秒</div>
              </div>
              {s.autoLv > 0 && (
                <div className="mt-1 text-center text-[10px] font-bold text-emerald-300/85">拆盒净利 +¥{fmtCN(bagPS)}/秒</div>
              )}
            </div>

            {/* 九宫格对碰展示台 */}
            <div className="relative">
              <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] font-bold text-white/50">
                <span>🎯 实时对碰展示台</span>
                <span>碰一对额外爆彩金！</span>
              </div>
              <div className="relative aspect-square w-[min(37vh,330px)] rounded-3xl border-2 border-white/15 bg-gradient-to-br from-white/[0.08] to-white/[0.02] p-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-md">
                <div className="grid h-full w-full grid-cols-3 grid-rows-3 gap-2">
                  {Array.from({ length: 9 }).map((_, idx) => {
                    // 引擎 s.board 存的是最近 9 只（后 push 前 shift），把前 9 个映射到格子
                    const cell = s.board[idx];
                    if (!cell) return <div key={idx} className="rounded-xl border border-white/5 bg-black/20" />;
                    const cDef = INC_COLORS[cell.color];
                    const rar = cell.rarity;
                    return (
                      <div key={idx} onClick={() => setInspectId(cell.id)} className={`relative flex cursor-pointer items-center justify-center overflow-hidden rounded-xl border ${rar === 'SE' ? 'border-amber-300/80' : rar === 'SP' ? 'border-pink-400/70' : 'border-white/10'}`} style={{ background: `radial-gradient(circle, ${cDef.hex}20, rgba(0,0,0,0.3))` }}>
                        <motion.img
                          key={cell.uid}
                          initial={{ scale: 0.3, y: -24, opacity: 0 }}
                          animate={{ scale: 1, y: 0, opacity: 1 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                          src={incImgUrl(cell.id)}
                          alt={cell.name}
                          className="h-[82%] w-[88%] object-contain drop-shadow-md"
                        />
                        <span className="absolute bottom-0.5 rounded bg-black/55 px-1 text-[8px] font-black" style={{ color: cDef.hex }}>{cDef.name}</span>
                      </div>
                    );
                  })}
                </div>

                {/* 对碰闪电线 */}
                <div className="pointer-events-none absolute inset-0 z-20">
                  <AnimatePresence>
                    {cellFx.map((fx) => {
                      const a = fx.cells[0] ?? 0, b = fx.cells[1] ?? a + 1;
                      const x1 = (a % 3) * 33.33 + 16.66, y1 = Math.floor(a / 3) * 33.33 + 16.66;
                      const x2 = (b % 3) * 33.33 + 16.66, y2 = Math.floor(b / 3) * 33.33 + 16.66;
                      return (
                        <motion.div key={fx.id} initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.32 }} className="absolute inset-0">
                          <svg viewBox="0 0 100 100" className="h-full w-full">
                            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fde047" strokeWidth="2" strokeDasharray="4 2" style={{ filter: 'drop-shadow(0 0 4px #fbbf24)' }} />
                          </svg>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </div>

              {/* 飘字 */}
              <div className="pointer-events-none absolute inset-0 z-30 overflow-visible">
                <AnimatePresence>
                  {floats.map((f) => (
                    <motion.div
                      key={f.id}
                      initial={{ opacity: 0, y: 10, scale: 0.75 }}
                      animate={{ opacity: [0, 1, 1, 0], y: -38, scale: f.big ? 1.15 : 1 }}
                      transition={{ duration: 1.0 }}
                      className="absolute -translate-x-1/2 whitespace-nowrap font-black drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
                      style={{ left: `${f.left}%`, top: `${f.top}%`, color: f.color, fontSize: f.big ? 16 : 13 }}
                    >
                      {f.text}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* 横幅（挂机出货喜报） */}
          <div className="pointer-events-none absolute left-1/2 top-2 z-40 w-full max-w-[560px] -translate-x-1/2 px-4">
            <AnimatePresence>
              {banner && (
                <motion.div
                  key={banner.id}
                  initial={{ scale: 0.8, y: 14, opacity: 0 }}
                  animate={{ scale: 1, y: 0, opacity: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className={`rounded-3xl border-2 px-5 py-3 text-center shadow-2xl backdrop-blur-xl ${banner.tone === 'epic' ? 'border-amber-300 bg-gradient-to-r from-amber-500/95 to-pink-500/95 text-white' : 'border-amber-300/60 bg-[#2b1d12]/95 text-amber-100'}`}
                >
                  <div className="whitespace-nowrap text-sm font-black">{banner.title}</div>
                  {banner.sub && <div className="mt-0.5 text-xs font-bold text-white/80">{banner.sub}</div>}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 底部：手动帮拆台（舒适节奏） */}
          <div className="z-20 flex w-full max-w-[600px] flex-col items-center">
            <button
              onPointerDown={(e) => { e.preventDefault(); holdingMouseRef.current = true; manualRip(); }}
              onClick={(e) => { if (e.detail === 0) manualRip(); }}
              onPointerUp={() => { holdingMouseRef.current = false; }}
              onPointerLeave={() => { holdingMouseRef.current = false; }}
              className="w-full rounded-2xl bg-gradient-to-r from-fuchsia-500 via-pink-500 to-amber-400 px-6 py-3.5 text-center text-white shadow-xl shadow-fuchsia-500/25 transition hover:brightness-110 active:scale-[0.99]"
            >
              <div className="text-lg font-black sm:text-xl">✋ 手动帮拆 1 袋（按住可连拆）</div>
              <div className="mt-0.5 text-[11px] font-bold text-white/85">每袋净利 +¥{fmtCN(bagNetIncome(s))} · 也能拆出新图鉴和专属碎片升星</div>
            </button>
            <div className="mt-1.5 text-[11px] font-bold text-white/45">
              当前生产货盘：<b className="text-white/80">{curSeries.name}</b>（基准 ¥{curSeries.packPrice}/袋）· 自动机挂机时完全不花你的钱！
            </div>
          </div>
        </main>

        {/* 右栏：目标 / 每秒构成 / 连锁分店 / 最近出货 */}
        <aside className="flex w-full flex-col gap-3 overflow-y-auto lg:w-[304px]" style={{ scrollbarWidth: 'none' }}>
          {/* 当前经营目标（只显示 1 个） */}
          <div className="rounded-3xl border border-amber-300/25 bg-gradient-to-br from-amber-400/10 to-white/[0.02] p-4">
            <div className="flex items-center justify-between text-xs font-black text-amber-200">
              <span>🎯 当前经营目标</span>
              <span className="text-[10px] text-white/45">已完成 {s.milestonesClaimed.length}/{INC_MILESTONES.length}</span>
            </div>
            {nextMilestone ? (
              <>
                <div className="mt-2 text-sm font-black text-white">{nextMilestone.title}</div>
                <div className="mt-1 flex items-center justify-between text-xs font-bold">
                  <span className="text-white/55">进度：{nextMilestone.progress ? nextMilestone.progress(s) : ''}</span>
                  <span className="text-emerald-300">达成自动发 ¥{fmtCN(nextMilestone.reward)}</span>
                </div>
              </>
            ) : (
              <div className="mt-2 text-sm font-black text-amber-200">🏆 全部里程碑达成！继续开分店打造万亿帝国！</div>
            )}
          </div>

          {/* 每秒收益明细 */}
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
            <div className="flex items-center gap-1.5 text-xs font-black text-white/90"><TrendingUp className="h-3.5 w-3.5 text-emerald-300" /> 每秒收益从哪来？</div>
            <div className="mt-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between rounded-xl bg-black/25 px-3 py-2">
                <span className="font-bold text-white/75">🤖 自动机拆袋净利</span>
                <span className="tabular font-black text-emerald-300">+¥{fmtCN(bagPS)}/s</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-black/25 px-3 py-2">
                <span className="font-bold text-white/75">🖼 展柜宝贝收租</span>
                <span className="tabular font-black text-cyan-300">+¥{fmtCN(shelfPS)}/s</span>
              </div>
              <div className="flex items-center justify-between px-1 text-[11px] font-bold text-white/50">
                <span>分店总倍率（每店 ×2）</span>
                <span className="text-amber-300">×{bMult}</span>
              </div>
            </div>
          </div>

          {/* 连锁分店扩张 */}
          <div className="rounded-3xl border border-fuchsia-400/30 bg-gradient-to-br from-fuchsia-500/15 via-pink-500/10 to-amber-400/10 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-fuchsia-100">🏪 连锁分店扩张</span>
              <span className="rounded-lg bg-black/30 px-2 py-0.5 text-[10px] font-black text-fuchsia-200">已开 {s.branches} 家</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-white/70">
              开下一家分店，<b className="text-amber-300">全场所有收益永久 ×2</b>（拆袋净利、展柜租金统统翻倍），<b>你的图鉴、升星和机器等级一个都不丢！</b>
            </p>
            <div className="mt-2 flex items-center justify-between text-xs font-bold text-white/70">
              <span>扩张后收益倍率：×{bMult * 2}</span>
            </div>
            <button
              disabled={s.cash < bCost}
              onClick={() => {
                if (buyBranch(sRef.current)) {
                  liveSfx.se();
                  showBanner(`🏪 第 ${sRef.current.branches} 家分店开业！全场收益永久翻倍 ×2！`, 'epic');
                  commit();
                }
              }}
              className={`mt-3 w-full rounded-2xl py-3 text-sm font-black transition active:translate-y-0.5 ${s.cash >= bCost ? 'bg-gradient-to-r from-amber-300 via-pink-400 to-fuchsia-400 text-black shadow-lg shadow-fuchsia-500/30 hover:brightness-110' : 'bg-white/10 text-white/40'}`}
            >
              扩张分店 · ¥{fmtCN(bCost)}
            </button>
          </div>

          {/* 最近出货小橱窗 */}
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs font-black text-white/80">
              <span>🎁 刚刚拆出</span>
              <span className="text-[10px] font-normal text-white/40">点图看大图</span>
            </div>
            {recentOut.length === 0 ? (
              <p className="py-2 text-center text-xs text-white/35">点下方「手动帮拆」或看自动机出货～</p>
            ) : (
              <div className="grid grid-cols-6 gap-1.5">
                {recentOut.map((r) => (
                  <button key={r.key} onClick={() => setInspectId(r.id)} className="relative aspect-square overflow-hidden rounded-lg border border-white/15 bg-black/30 p-0.5 hover:scale-110 transition" title={TOY_MAP[r.id]?.name || r.id}>
                    <img src={incImgUrl(r.id)} alt="" className="h-full w-full object-contain" loading="lazy" />
                    {(r.rar === 'SE' || r.rar === 'SP' || r.rar === 'M') && (
                      <span className={`absolute right-0 top-0 rounded-bl px-0.5 text-[7px] font-black ${r.rar === 'SE' ? 'bg-amber-300 text-black' : r.rar === 'SP' ? 'bg-pink-400 text-black' : 'bg-fuchsia-500 text-white'}`}>{r.rar === 'M' ? '怪' : r.rar}</span>
                    )}
                  </button>
                ))}
              </div>
            )}
            <p className="mt-3 text-center text-[10px] font-bold text-white/40">💤 离线也能挂机！关掉页面再回来，上线领离线收益</p>
          </div>
        </aside>
      </div>

      {/* 弹窗层 */}
      <AnimatePresence>
        {dexOpen && <DexModal key="dex" state={s} initialMode={dexOpen} suspended={inspectId !== null} onClose={() => setDexOpen(null)} onInspect={(id) => setInspectId(id)} />}
        {inspectId && <InspectModal key={`ins-${inspectId}`} itemId={inspectId} state={s} onClose={() => setInspectId(null)} />}
        {decorOpen && <ShowcaseModal key="decor" state={s} onClose={() => setDecorOpen(false)} onInspect={(id) => setInspectId(id)} onBuyDecor={(id) => {
          const d = DECOR_MAP[id];
          if (d && !sRef.current.decorOwned.includes(id) && sRef.current.cash >= d.cost) {
            sRef.current.cash -= d.cost; sRef.current.decorOwned.push(id);
            liveSfx.upgrade(); commit();
          }
        }} />}
        {reveal && <RevealOverlay key="rev" payload={reveal} suspended={inspectId !== null} onClose={() => setReveal(null)} onInspect={(id) => setInspectId(id)} />}

        {/* 换货盘弹窗 */}
        {shopOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md" onClick={(e) => { if (e.target === e.currentTarget) setShopOpen(false); }}>
            <div className="w-full max-w-3xl rounded-3xl border border-white/15 bg-[#1a1430] p-6 shadow-2xl">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black">🛍 选择当前生产货盘</h3>
                  <p className="mt-0.5 text-xs text-white/55">袋价基准越高的货盘，拆出的公仔产金与展柜租金基准也越高！未解锁货盘花授权费永久解锁。</p>
                </div>
                <button onClick={() => setShopOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 hover:bg-rose-500"><X className="h-5 w-5" /></button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {INC_SERIES.map((m) => {
                  const unlocked = s.unlocked.includes(m.id);
                  const cur = s.seriesId === m.id;
                  const baseOwned = (Object.values(TOY_MAP) as { id: string; series: string; rarity: string }[]).filter((t) => t.series === m.id && t.rarity !== 'SP' && t.rarity !== 'SE' && (s.toys[t.id]?.copies ?? 0) > 0).length;
                  return (
                    <div key={m.id} className={`flex flex-col rounded-2xl border-2 p-3.5 ${cur ? 'border-amber-300 bg-amber-400/10' : unlocked ? 'border-white/15 bg-white/5' : 'border-white/10 bg-black/25'}`}>
                      <div className="flex items-center gap-2.5">
                        <img src={incBoxUrl(m.id)} alt="" className="h-12 w-12 object-contain" />
                        <div>
                          <div className="text-sm font-black">{m.name}</div>
                          <div className="text-xs font-bold text-amber-300">基准 ¥{fmtCN(m.packPrice)} · 常规 {baseOwned}/12</div>
                        </div>
                      </div>
                      {unlocked ? (
                        <button
                          onClick={() => { sRef.current.seriesId = m.id; liveSfx.click(); commit(); setShopOpen(false); }}
                          className={`mt-3 rounded-xl py-2 text-xs font-black ${cur ? 'bg-amber-400 text-black' : 'bg-white/15 text-white hover:bg-white/25'}`}
                        >
                          {cur ? '✓ 当前生产中' : '切换到此货盘'}
                        </button>
                      ) : (
                        <button
                          disabled={s.cash < m.unlockCost}
                          onClick={() => {
                            if (unlockSeries(sRef.current, m.id)) { liveSfx.se(); showBanner(`🎉 永久解锁「${m.name}」并已切换生产！`, 'epic'); commit(); setShopOpen(false); }
                          }}
                          className={`mt-3 rounded-xl py-2 text-xs font-black ${s.cash >= m.unlockCost ? 'bg-fuchsia-400 text-black' : 'bg-white/10 text-white/40'}`}
                        >
                          🔒 买断授权 ¥{fmtCN(m.unlockCost)}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 设置弹窗 */}
        {settingsOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) setSettingsOpen(false); }}>
            <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#1b1533] p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black">设置</h3>
                <button onClick={() => setSettingsOpen(false)} className="text-xl font-black text-white/60">×</button>
              </div>
              <div className="mt-4 space-y-2.5 text-xs font-black">
                <button onClick={() => { sRef.current.settings.soundOn = !sRef.current.settings.soundOn; liveSfx.setMuted(!sRef.current.settings.soundOn); commit(); }} className="flex w-full items-center justify-between rounded-xl bg-white/10 px-4 py-3">
                  <span>音效</span><span>{s.settings.soundOn ? '🔊 开' : '🔇 关'}</span>
                </button>
                <button onClick={() => { sRef.current.settings.showHiddenModal = !sRef.current.settings.showHiddenModal; commit(); }} className="flex w-full items-center justify-between rounded-xl bg-white/10 px-4 py-3">
                  <span>出隐藏款弹全屏演出（挂机时默认不弹）</span><span>{s.settings.showHiddenModal ? '开' : '关'}</span>
                </button>
                <button onClick={() => setShopOpen(true)} className="w-full rounded-xl bg-white/10 px-4 py-3 text-left hover:bg-white/20" >查看货盘与解锁</button>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
                <button onClick={() => {
                  localStorage.removeItem(INC_SAVE_KEY);
                  sRef.current = createIncState();
                  setRecentOut([]);
                  commit();
                  setSettingsOpen(false);
                }} className="text-xs font-bold text-rose-300/80 hover:text-rose-200">重开新档</button>
                <button onClick={() => setSettingsOpen(false)} className="rounded-xl bg-amber-300 px-5 py-2 font-black text-black">确定</button>
              </div>
            </div>
          </div>
        )}

        {/* 离线收益结算 */}
        {offlineReport && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
            <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="w-full max-w-md rounded-3xl border-2 border-amber-300/60 bg-gradient-to-b from-[#2b2042] to-[#191228] p-8 text-center shadow-2xl">
              <div className="text-5xl">💤✨</div>
              <h3 className="mt-3 text-2xl font-black text-amber-200">老板，欢迎回来！</h3>
              <p className="mt-2 text-sm text-white/75">你不在的 <b className="text-white">{formatDuration(offlineReport.seconds)}</b> 里，拆盒机和展柜一直在替你打工（按 60% 效率结算）！</p>
              <div className="mt-5 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 py-4">
                <div className="text-xs font-bold text-emerald-200/80">离线挂机总收入</div>
                <div className="mt-1 text-3xl font-black text-emerald-300">+¥ {fmtCN(offlineReport.gain)}</div>
              </div>
              <button onClick={() => { liveSfx.upgrade(); setOfflineReport(null); commit(); }} className="mt-6 w-full rounded-2xl bg-gradient-to-r from-amber-300 to-pink-400 py-3 text-base font-black text-black shadow-xl hover:brightness-110">收下收益 · 继续开工</button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
