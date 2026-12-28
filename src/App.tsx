import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Settings, Store, Sparkles, X } from 'lucide-react';
import { TOY_MAP } from './game/data';
import { DECOR_MAP } from './game/decor';
import { INC_SERIES, INC_SERIES_MAP, INC_COLORS, INC_QUALITY, incImgUrl, incBoxUrl, machineImg, fmtCN } from './inc/data';
import {
  createIncState, loadIncState, saveIncState, spawnBag, pairSlots, autoPairOnce, findPairOnBoard, sellBoardSingles,
  buyUpgrade, upgradeQuote, UPGRADE_DEFS, unlockSeries, canUnlockSeries, branchCost, buyBranch, applyOffline, checkMilestones,
  autoRate, pairerInterval, profitMult, estimatePairPerSec, shelfIncomePerSec, totalIncomePerSec, getShelfSlots,
  INC_MILESTONES, branchMult, BOARD_SLOTS, INC_SAVE_KEY,
} from './inc/engine';
import type { IncState, SpawnResult, UpgradeKey, BoardToy } from './inc/types';
import { liveSfx } from './live/sfx';
import { DexModal } from './live/components/DexModal';
import { InspectModal } from './live/components/InspectModal';
import { ShowcaseModal } from './live/components/ShowcaseModal';
import { RevealOverlay, type RevealPayload } from './live/components/RevealOverlay';
import { HiddenAura } from './components/HiddenAura';
import type { DropItem } from './live/types';
import type { SeriesId } from './game/types';

interface MergeFx {
  id: number;
  slotA: number; slotB: number;
  xA: number; yA: number; xB: number; yB: number; mx: number; my: number;
  idA: string; idB: string; color: number;
  reward: number; combo: number; auto: boolean;
}
interface FloatItem { id: number; text: string; color: string; x: number; y: number; big?: boolean }
interface BannerItem { id: number; text: string; tone: 'gold' | 'green' | 'coral' }
interface DragVisual { fromSlot: number; id: string; name: string; color: number; rarity: string; qIdx: number; x: number; y: number; hoverSlot: number | null }

const STAR_COLORS = { bg: '#fff4cc', text: '#3b2a1e' };

export function App() {
  const [state, setState] = useState<IncState>(() => {
    const s = loadIncState();
    const off = applyOffline(s);
    liveSfx.setMuted(!s.settings.soundOn);
    (window as unknown as { __offInit?: { seconds: number; gain: number } }).__offInit = off || undefined;
    return s;
  });
  const sRef = useRef(state);
  const commit = useCallback(() => {
    setState({ ...sRef.current, board: [...sRef.current.board] });
  }, []);

  const [offlineReport, setOfflineReport] = useState<{ seconds: number; gain: number } | null>(() => (window as unknown as { __offInit?: { seconds: number; gain: number } }).__offInit || null);
  const [buyMode, setBuyMode] = useState<1 | 10 | 'max'>(1);
  const [dexOpen, setDexOpen] = useState<'normal' | 'meme' | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [decorOpen, setDecorOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [reveal, setReveal] = useState<RevealPayload | null>(null);
  const [showRoute, setShowRoute] = useState(false);

  // 视觉与交互状态
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [dragVisual, setDragVisual] = useState<DragVisual | null>(null);
  const [merges, setMerges] = useState<MergeFx[]>([]);
  const [floats, setFloats] = useState<FloatItem[]>([]);
  const [banner, setBanner] = useState<BannerItem | null>(null);
  const [armSwing, setArmSwing] = useState(0);
  const [recentOut, setRecentOut] = useState<string[]>([]);
  const [displayCash, setDisplayCash] = useState(state.cash);
  const [overflowTip, setOverflowTip] = useState(0);

  const modalOpenRef = useRef(false);
  modalOpenRef.current = dexOpen !== null || shopOpen || decorOpen || settingsOpen || inspectId !== null || reveal !== null || offlineReport !== null || showRoute;

  const holdingManualRef = useRef(false);
  const lastManualAtRef = useRef(0);
  const lastRevealAtRef = useRef(0);
  const spawnAccRef = useRef(0);
  const pairAccRef = useRef(0);
  const lastTickRef = useRef(performance.now());
  const comboRef = useRef(0);
  const lastPairAtRef = useRef(0);
  const overflowRef = useRef(0);
  const lastOverflowUiRef = useRef(0);

  const boardMatRef = useRef<HTMLDivElement | null>(null);

  const dragRef = useRef<{ fromSlot: number; startX: number; startY: number; moved: boolean; hoverSlot: number | null } | null>(null);
  const selectedSlotRef = useRef<number | null>(null);
  selectedSlotRef.current = selectedSlot;

  const pushFloat = useCallback((text: string, color: string, x = 50, y = 50, big = false) => {
    const id = Date.now() + Math.random();
    setFloats((prev) => [...prev.slice(-12), { id, text, color, x, y, big }]);
    window.setTimeout(() => setFloats((prev) => prev.filter((f) => f.id !== id)), big ? 1250 : 900);
  }, []);

  const showBanner = useCallback((text: string, tone: 'gold' | 'green' | 'coral' = 'gold') => {
    const id = Date.now() + Math.random();
    setBanner({ id, text, tone });
    window.setTimeout(() => setBanner((cur) => (cur?.id === id ? null : cur)), 3000);
  }, []);

  const pushMergeAnim = useCallback((slotA: number, slotB: number, idA: string, idB: string, color: number, reward: number, combo: number, isAuto: boolean) => {
    const xA = (slotA % 4) * 25 + 12.5, yA = Math.floor(slotA / 4) * 33.333 + 16.666;
    const xB = (slotB % 4) * 25 + 12.5, yB = Math.floor(slotB / 4) * 33.333 + 16.666;
    const mx = (xA + xB) / 2, my = (yA + yB) / 2;
    const id = Date.now() + Math.random();
    setMerges((prev) => [...prev.slice(-4), { id, slotA, slotB, xA, yA, xB, yB, mx, my, idA, idB, color, reward, combo, auto: isAuto }]);
    window.setTimeout(() => setMerges((prev) => prev.filter((m) => m.id !== id)), 820);
  }, []);

  const playPairSuccess = useCallback((res: ReturnType<typeof pairSlots>, isAuto: boolean) => {
    if (!res.ok) return;
    lastPairAtRef.current = Date.now();
    comboRef.current = res.combo;
    liveSfx.bell(Math.min(10, res.combo + 1), true);
    window.setTimeout(() => liveSfx.coin(), 140);
    if (isAuto) setArmSwing((t) => t + 1);
    pushMergeAnim(res.slotA, res.slotB, res.idA, res.idB, res.color, res.reward, res.combo, isAuto);
    setRecentOut((prev) => [res.idA, ...prev].slice(0, 6));
  }, [pushMergeAnim]);

  const doPairSlots = useCallback((a: number, b: number, isAuto: boolean) => {
    const s = sRef.current;
    const comboBase = Date.now() - lastPairAtRef.current < 5000 ? comboRef.current : 0;
    const res = pairSlots(s, a, b, comboBase);
    if (res.ok) {
      playPairSuccess(res, isAuto);
      checkMilestonesSafe(s);
      commit();
    }
    return res;
  }, [commit, playPairSuccess]);

  function checkMilestonesSafe(s: IncState) {
    const newly = checkMilestones(s);
    if (newly.length > 0) {
      liveSfx.upgrade();
      for (const m of newly) showBanner(`🏆 达成「${m.title}」奖励 +¥${fmtCN(m.reward)}`, 'green');
    }
  }

  const handleSpawnVisual = useCallback((res: SpawnResult) => {
    if (res.placed && res.item) {
      setRecentOut((prev) => [res.id, ...prev].slice(0, 6));
    } else if (!res.placed) {
      overflowRef.current += 1;
    }
    if (res.rarity === 'SE' || res.rarity === 'SP') {
      liveSfx.sr();
      showBanner(`${res.rarity === 'SE' ? '👑 大隐藏出货' : '🌸 小隐藏出货'}：「${res.name}」！快拿去配对卖大钱`, 'gold');
      if (sRef.current.settings.showHiddenModal && Date.now() - lastRevealAtRef.current > 3000 && !modalOpenRef.current) {
        lastRevealAtRef.current = Date.now();
        const d: DropItem = { id: res.id, name: res.name, isMeme: false, color: res.color, rarity: res.rarity as DropItem['rarity'], qIdx: res.qIdx, baseSell: res.cashGain, shardBase: 10 };
        setReveal({ drop: d });
      }
    }
  }, [showBanner]);

  // 自动挂机主循环（拆盒机上桌 + 机械手自动配对 + 展柜租金）
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nowPerf = performance.now();
      const dt = Math.min(0.25, (nowPerf - lastTickRef.current) / 1000);
      lastTickRef.current = nowPerf;
      const s = sRef.current;

      // 手动按住拆袋（0.22s 一袋，节奏舒适）
      if (holdingManualRef.current && !modalOpenRef.current) {
        if (nowPerf - lastManualAtRef.current >= 220) {
          lastManualAtRef.current = nowPerf;
          liveSfx.rip(Math.floor(Math.random() * 5));
          const res = spawnBag(s);
          handleSpawnVisual(res);
          checkMilestonesSafe(s);
          commit();
        }
      }

      // 自动拆盒机出货上桌
      if (s.autoLv > 0) {
        spawnAccRef.current += autoRate(s) * dt;
        if (spawnAccRef.current >= 1) {
          const n = Math.min(8, Math.floor(spawnAccRef.current));
          spawnAccRef.current = Math.max(0, spawnAccRef.current - n);
          for (let i = 0; i < n; i++) {
            const res = spawnBag(s);
            if (i === n - 1) handleSpawnVisual(res);
            else if (!res.placed) overflowRef.current += 1;
          }
          commit();
        }
      }

      // 自动配对机械手技能：按技能间隔工作
      if (s.pairerLv > 0 && !modalOpenRef.current) {
        pairAccRef.current += dt;
        const interval = pairerInterval(s);
        if (pairAccRef.current >= interval) {
          pairAccRef.current = 0;
          const comboBase = Date.now() - lastPairAtRef.current < 5000 ? comboRef.current : 0;
          // 先找一对的位置，用于拿 id 做动画（pairSlots 会清掉它们）
          const found = findPairOnBoard(s);
          if (found) {
            const aId = s.board[found[0]]!.id, bId = s.board[found[1]]!.id;
            const res = autoPairOnce(s, comboBase);
            if (res) {
              const r2 = { ...res, idA: aId, idB: bId };
              playPairSuccess(r2, true);
              checkMilestonesSafe(s);
              commit();
            }
          }
        }
      }

      // 连配超时清零
      if (comboRef.current > 0 && Date.now() - lastPairAtRef.current > 5000) comboRef.current = 0;

      // 展柜租金平滑入账
      const shInc = shelfIncomePerSec(s) * dt;
      if (shInc > 0) {
        s.cash += shInc; s.totalEarned += shInc;
        setState((prev) => ({ ...prev, cash: s.cash, totalEarned: s.totalEarned }));
      }

      // 溢出甩卖小提示节流更新
      if (overflowRef.current > 0 && nowPerf - lastOverflowUiRef.current > 2500) {
        lastOverflowUiRef.current = nowPerf;
        setOverflowTip(overflowRef.current);
        overflowRef.current = 0;
        window.setTimeout(() => setOverflowTip(0), 2200);
      }

      setDisplayCash((prev) => {
        const target = sRef.current.cash;
        if (Math.abs(target - prev) < Math.max(0.5, Math.abs(target) * 0.003)) return target;
        return prev + (target - prev) * 0.4;
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [commit, handleSpawnVisual, playPairSuccess]);

  // 拖拽 pointer 监听（window 级）
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
      if (dist > 7) d.moved = true;
      if (d.moved) {
        let hoverSlot: number | null = null;
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const slotEl = el?.closest('[data-slot]') as HTMLElement | null;
        if (slotEl) hoverSlot = Number(slotEl.getAttribute('data-slot'));
        d.hoverSlot = hoverSlot;
        const item = sRef.current.board[d.fromSlot];
        if (item) {
          setDragVisual({ fromSlot: d.fromSlot, id: item.id, name: item.name, color: item.color, rarity: item.rarity, qIdx: item.qIdx, x: e.clientX, y: e.clientY, hoverSlot });
        }
      }
    };
    const onUp = () => {
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      const s = sRef.current;
      if (d.moved) {
        const target = d.hoverSlot;
        const src = s.board[d.fromSlot];
        if (src && target !== null && target !== d.fromSlot) {
          const dst = s.board[target];
          if (dst && dst.color === src.color) {
            doPairSlots(d.fromSlot, target, false);
            setSelectedSlot(null);
          } else if (!dst) {
            // 移到空格整理位置
            s.board[target] = { ...src, slot: target };
            s.board[d.fromSlot] = null;
            liveSfx.click();
            setSelectedSlot(null);
            commit();
          } else {
            pushFloat('要同色才能配对哦', '#e8503a', 50, 30, true);
          }
        }
        setDragVisual(null);
      } else {
        // 纯点击：点选配对（点两只同色即配对）
        const slot = d.fromSlot;
        const curSel = selectedSlotRef.current;
        if (curSel === null) {
          setSelectedSlot(slot);
          liveSfx.click();
        } else if (curSel === slot) {
          setSelectedSlot(null);
          liveSfx.click();
        } else {
          const a = s.board[curSel], b = s.board[slot];
          if (a && b && a.color === b.color) {
            doPairSlots(curSel, slot, false);
            setSelectedSlot(null);
          } else {
            setSelectedSlot(slot);
            liveSfx.click();
          }
        }
        setDragVisual(null);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [commit, doPairSlots, pushFloat]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { setSelectedSlot(null); return; }
      if (e.code !== 'Space' || modalOpenRef.current) return;
      e.preventDefault();
      liveSfx.unlockAudio();
      holdingManualRef.current = true;
      if (!e.repeat) {
        lastManualAtRef.current = performance.now();
        liveSfx.rip(1);
        handleSpawnVisual(spawnBag(sRef.current));
        commit();
      }
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') holdingManualRef.current = false; };
    const blur = () => { holdingManualRef.current = false; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [commit, handleSpawnVisual]);

  useEffect(() => {
    const t = window.setInterval(() => saveIncState(sRef.current), 2000);
    const onUnload = () => saveIncState(sRef.current);
    window.addEventListener('beforeunload', onUnload);
    return () => { window.clearInterval(t); window.removeEventListener('beforeunload', onUnload); };
  }, []);

  // 统计
  const s = state;
  const shelfGroup = getShelfSlots(s);
  const shelfPS = shelfIncomePerSec(s);
  const pairEstPS = estimatePairPerSec(s);
  const totalPS = totalIncomePerSec(s);
  const bMult = branchMult(s);
  const bCost = branchCost(s.branches);
  const curSeries = INC_SERIES_MAP[s.seriesId];
  const nextLocked = INC_SERIES.find((x) => !s.unlocked.includes(x.id));
  const nextMilestone = INC_MILESTONES.find((m) => !s.milestonesClaimed.includes(m.id));
  const normalDexCount = Object.keys(s.toys).filter((id) => TOY_MAP[id] && s.toys[id].copies > 0).length;
  const memeDexCount = Object.keys(s.toys).filter((id) => !TOY_MAP[id] && s.toys[id].copies > 0).length;
  const boardCount = s.board.filter(Boolean).length;

  // 哪些格有可配对的同色伙伴（新手前3对或选中/拖拽时高亮提示）
  const pairableSlots = new Set<number>();
  const colorCount: Record<number, number> = {};
  for (const b of s.board) if (b) colorCount[b.color] = (colorCount[b.color] || 0) + 1;
  s.board.forEach((b, i) => { if (b && colorCount[b.color] >= 2) pairableSlots.add(i); });
  const dragItem = dragVisual ? s.board[dragVisual.fromSlot] : null;

  const bgUrl = `${import.meta.env.BASE_URL}art/misc/toy_shop_scene.webp`;

  return (
    <div className="relative min-h-screen text-[#3b2a1e] lg:h-screen lg:overflow-hidden flex flex-col" style={{ backgroundImage: `linear-gradient(rgba(252,248,240,0.45), rgba(252,244,226,0.35)), url(${bgUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
      {/* 顶部奶油贴纸招牌栏 */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-[#3b2a1e] bg-[#fcf8f0] px-4 py-2.5 shadow-[0_4px_0_rgba(59,42,30,0.15)]">
        <div className="flex items-center gap-3">
          <div className="sticker-tag flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ffd84d] text-2xl">🧸</div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black tracking-tight">盲盒上头中</h1>
              <span className="sticker-tag rounded-md bg-[#2cb67d] px-2 py-0.5 text-[10px] font-black text-white">放置开箱 · 配对流水线</span>
            </div>
            <div className="text-[11px] font-bold text-[#7d6b58]">🏪 {s.branches === 0 ? '小工作室总店' : `已开 ${s.branches} 家连锁分店`} · 全场收益倍率 ×{bMult}</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="sticker-tag rounded-2xl bg-[#ffd84d] px-5 py-1.5 text-center">
            <div className="text-[10px] font-black text-[#6b4a1b]">我的小金库</div>
            <div className="tabular text-3xl font-black leading-tight">¥{fmtCN(displayCash)}</div>
          </div>
          <div className="sticker-tag rounded-2xl bg-[#bfead7] px-4 py-2 text-center">
            <div className="text-[10px] font-black text-[#1d5c43]">每秒进账</div>
            <div className="tabular text-xl font-black">+{fmtCN(totalPS)}<span className="text-xs">/秒</span></div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button onClick={() => { setDexOpen('normal'); setSelectedSlot(null); }} className="sticker-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black">
            <BookOpen className="h-3.5 w-3.5" /> 图鉴 <span className="text-[#8c7a63]">{normalDexCount + memeDexCount}/114</span>
          </button>
          <button onClick={() => setShopOpen(true)} className="sticker-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black">
            <Store className="h-3.5 w-3.5" /> 换货盘 <span className="text-[#8c7a63]">({curSeries.short})</span>
          </button>
          <button onClick={() => setDecorOpen(true)} className="sticker-btn rounded-xl px-3 py-2 text-xs font-black">🖼 装修</button>
          <button onClick={() => setSettingsOpen(true)} className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl"><Settings className="h-4 w-4" /></button>
        </div>
      </header>

      {/* 三栏主体（全部奶油纸贴纸面板） */}
      <div className="relative z-10 flex flex-1 flex-col gap-3.5 overflow-hidden p-3.5 lg:flex-row">

        {/* 左栏：升级工坊 */}
        <aside className="sticker-panel flex w-full flex-col overflow-hidden rounded-3xl lg:w-[332px]">
          <div className="flex items-center justify-between border-b-2 border-[#3b2a1e] bg-[#fff4cc] px-4 py-3">
            <h2 className="flex items-center gap-1.5 text-sm font-black"><Sparkles className="h-4 w-4 text-[#e8503a]" /> 升级工坊</h2>
            <div className="flex items-center gap-1 rounded-xl border-2 border-[#3b2a1e] bg-white p-0.5">
              {([1, 10, 'max'] as const).map((m) => (
                <button key={String(m)} onClick={() => setBuyMode(m)} className={`rounded-lg px-2.5 py-1 text-[11px] font-black transition ${buyMode === m ? 'bg-[#e8503a] text-white' : 'text-[#7d6b58] hover:bg-[#f5ead5]'}`}>
                  {m === 'max' ? 'MAX' : `×${m}`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
            {UPGRADE_DEFS.map((u) => {
              const lv = u.key === 'auto' ? s.autoLv : u.key === 'pairer' ? s.pairerLv : u.key === 'profit' ? s.profitLv : u.key === 'shelfEff' ? s.shelfEffLv : u.key === 'slot' ? s.slotLv : s.luckLv;
              const pairerMaxed = u.key === 'pairer' && pairerInterval(s) <= 0.28;
              const quote = upgradeQuote(s, u.key, buyMode);
              const canBuy = quote.count > 0 && !pairerMaxed;
              let effectLine = '';
              if (u.key === 'pairer') effectLine = lv === 0 ? '解锁技能：自动帮你把同色配成对！' : `配对间隔 ${pairerInterval(s).toFixed(2)} 秒/对 → 更快`;
              else if (u.key === 'auto') effectLine = lv === 0 ? '购置后自动往桌上拆放盲盒' : `上桌速度 ${autoRate(s).toFixed(2)} 袋/秒`;
              else if (u.key === 'profit') effectLine = `配对奖金与出货钱 +${Math.round(s.profitLv * 9 + s.luckLv * 2)}%`;
              else if (u.key === 'shelfEff') effectLine = `展柜租金加成 +${Math.round(s.shelfEffLv * 10)}%`;
              else if (u.key === 'slot') effectLine = `展柜容量 ${shelfGroup.cap} 格（满级 60 格）`;
              else effectLine = `出货品质与稀有率提升 Lv.${lv}`;

              return (
                <div key={u.key} className={`rounded-2xl border-2 border-[#3b2a1e] bg-[#fffdf8] p-2.5 shadow-[3px_3px_0_#3b2a1e] ${u.key === 'pairer' ? 'bg-[#fff6da]' : ''}`}>
                  <div className="flex items-start gap-2.5">
                    <div className="sticker-tag flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#f5ead5] text-2xl">{u.icon}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black">{u.key === 'pairer' && lv === 0 ? '自动配对机械手' : u.name}</span>
                        <span className="rounded border border-[#3b2a1e] bg-[#efe4cf] px-1.5 text-[10px] font-black">Lv.{lv}</span>
                      </div>
                      {u.badge && <span className="mt-0.5 inline-block rounded bg-[#e8503a] px-1.5 text-[9px] font-black text-white">{u.badge}</span>}
                      <div className="mt-0.5 text-[10px] font-bold text-[#7d6b58]">{pairerMaxed ? '⚡ 已达最快配对速度' : effectLine}</div>
                    </div>
                  </div>
                  <button
                    disabled={!canBuy}
                    onClick={() => {
                      if (buyUpgrade(sRef.current, u.key, buyMode)) {
                        liveSfx.upgrade();
                        saveIncState(sRef.current);
                        commit();
                      }
                    }}
                    className={`mt-2 w-full rounded-xl py-1.5 text-xs font-black ${pairerMaxed ? 'sticker-btn-mint' : canBuy ? 'sticker-btn-mint' : 'sticker-btn'}`}
                  >
                    {pairerMaxed ? '✓ 满速 MAX' : `${u.key === 'pairer' && lv === 0 ? '解锁技能 · ' : quote.count > 1 ? `买${quote.count}级 · ` : ''}¥${fmtCN(quote.cost)}`}
                  </button>
                </div>
              );
            })}

            {nextLocked ? (
              <div className="rounded-2xl border-2 border-[#3b2a1e] bg-[#fff4cc] p-3 shadow-[3px_3px_0_#3b2a1e]">
                <div className="flex items-center gap-2.5">
                  <img src={incBoxUrl(nextLocked.id)} alt="" className="h-11 w-11 object-contain drop-shadow" />
                  <div>
                    <div className="text-xs font-black">🔓 新货盘：{nextLocked.name}</div>
                    <div className="text-[10px] font-bold text-[#7d6b58]">单袋价值 ¥{fmtCN(nextLocked.packPrice)}（越高越值钱）</div>
                  </div>
                </div>
                <button
                  disabled={!canUnlockSeries(s, nextLocked.id)}
                  onClick={() => {
                    if (unlockSeries(sRef.current, nextLocked.id)) {
                      liveSfx.se();
                      showBanner(`🎉 新货盘「${nextLocked.name}」已上架开工！`, 'green');
                      commit();
                    }
                  }}
                  className={`mt-2.5 w-full rounded-xl py-2 text-xs font-black ${canUnlockSeries(s, nextLocked.id) ? 'sticker-btn-coral' : 'sticker-btn'}`}
                >
                  授权解锁 ¥{fmtCN(nextLocked.unlockCost)}
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border-2 border-[#2cb67d] bg-[#e9f9f0] p-3 text-center text-xs font-black text-[#1d5c43]">✅ 6 盘货盘全部解锁！</div>
            )}
          </div>
        </aside>

        {/* 中栏：暖木桌面大舞台 */}
        <main className="flex min-w-0 flex-1 flex-col items-center justify-between gap-2.5 overflow-hidden">
          {/* 顶部展柜木架（贴纸） */}
          <div className="sticker-panel w-full max-w-[720px] rounded-3xl px-4 pb-2.5 pt-2">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-black">🖼 私藏展柜 <span className="text-[10px] font-bold text-[#8c7a63]">（自动摆最好的 {shelfGroup.count}/{shelfGroup.cap} 只收租）</span></span>
              <div className="flex items-center gap-1.5">
                {shelfGroup.synergyText && <span className="sticker-tag rounded-md bg-[#f8d7f3] px-2 py-0.5 text-[10px] font-black">{shelfGroup.synergyText}</span>}
                <span className="sticker-tag rounded-md bg-[#bfead7] px-2 py-0.5 text-[11px] font-black">每秒租金 +¥{fmtCN(shelfPS)}</span>
              </div>
            </div>
            <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
              {Array.from({ length: 12 }).map((_, i) => {
                const it = shelfGroup.items[i];
                return it ? (
                  <button key={i} onClick={() => setInspectId(it.id)} className="sticker-tag relative flex h-12 items-center justify-center rounded-lg bg-[#f6efe3] hover:-translate-y-0.5 transition">
                    <img src={incImgUrl(it.id)} alt="" className="h-9 w-9 object-contain drop-shadow-sm" loading="lazy" />
                    <span className="absolute bottom-0 right-0.5 text-[8px] font-black text-[#d97706]">{'★'.repeat(it.star)}</span>
                  </button>
                ) : <div key={i} className="flex h-12 items-center justify-center rounded-lg border-2 border-dashed border-[#d6c3a3] text-[9px] text-[#b3a086]">空</div>;
              })}
            </div>
          </div>

          {/* 中部流水线区域：左机械师工位 + 中央 12 格木托桌面 */}
          <div className="flex w-full max-w-[860px] flex-1 items-center justify-center gap-3">
            {/* 左：自动拆盒机 + 自动配对机械臂（实体可见！） */}
            <div className="hidden w-[128px] shrink-0 flex-col items-center gap-2 sm:flex lg:w-[140px]">
              <div className="sticker-card w-full rounded-2xl p-2 text-center">
                <div className="text-[11px] font-black">自动拆盒机</div>
                <button
                  onClick={() => { if (s.autoLv === 0 || s.cash >= upgradeQuote(s, 'auto', 1).cost) { if (buyUpgrade(sRef.current, 'auto', 1)) { liveSfx.upgrade(); commit(); } } }}
                  className={`relative mx-auto my-1 block h-24 w-24 ${s.autoLv === 0 ? 'cursor-pointer' : ''}`}
                  title={s.autoLv === 0 ? '点击购置自动拆盒机' : '点击升级拆盒速度'}
                >
                  <img src={machineImg()} alt="自动机" className={`h-full w-full object-contain ${s.autoLv === 0 ? 'grayscale opacity-60' : ''}`} />
                  {s.autoLv === 0 && <span className="sticker-tag absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#ffd84d] px-2 py-0.5 text-[10px] font-black">¥120 购置</span>}
                </button>
                <div className="text-[10px] font-black text-[#2b8a67]">Lv.{s.autoLv} · {autoRate(s).toFixed(2)}袋/秒</div>
              </div>

              {/* 自动配对机械手卡（有机械臂 SVG，配对时摆动） */}
              <motion.div
                key={armSwing}
                animate={armSwing > 0 ? { rotate: [0, -8, 6, -3, 0], scale: [1, 1.05, 1] } : {}}
                transition={{ duration: 0.4 }}
                className={`sticker-card w-full rounded-2xl p-2 text-center ${s.pairerLv === 0 ? 'opacity-75' : 'bg-[#fff6da]'}`}
              >
                <div className="text-[11px] font-black">🦾 配对机械手</div>
                <div className="mx-auto my-1 flex h-16 w-16 items-center justify-center rounded-xl border-2 border-[#3b2a1e]" style={{ background: s.pairerLv > 0 ? '#ffe48a' : '#e5dccb' }}>
                  <svg viewBox="0 0 64 64" className="h-12 w-12">
                    <rect x="8" y="48" width="24" height="10" rx="3" fill="#3b2a1e" />
                    <rect x="14" y="38" width="12" height="12" rx="2" fill={s.pairerLv > 0 ? '#e8503a' : '#9b8e7e'} stroke="#3b2a1e" strokeWidth="2" />
                    <path d="M20 38 L30 18 L46 22" fill="none" stroke="#3b2a1e" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M20 38 L30 18 L46 22" fill="none" stroke={s.pairerLv > 0 ? '#ffd84d' : '#cfc4b4'} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M46 20 L52 28 L48 34 M46 20 L40 28 L44 34" fill="none" stroke="#3b2a1e" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="text-[10px] font-black text-[#7d6b58]">
                  {s.pairerLv === 0 ? '未解锁（左栏开启）' : `Lv.${s.pairerLv} · 每 ${pairerInterval(s).toFixed(2)}s 配一对`}
                </div>
              </motion.div>
            </div>

            {/* 中央 12 格木质展示垫 */}
            <div className="wood-mat relative flex-1 max-w-[620px] rounded-[1.8rem] p-3 sm:p-4">
              {/* 规则一句话贴纸标语 */}
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#3b2a1e] bg-[#ffd84d] px-3 py-1.5 text-xs font-black">
                <span>📌 同色丝带拖到一起（或点两只）= 配对打包卖大钱！</span>
                {comboRef.current >= 2 && Date.now() - lastPairAtRef.current < 5000 && (
                  <span className="sticker-tag rounded-lg bg-[#e8503a] px-2 py-0.5 text-[11px] text-white">连配 ×{comboRef.current}</span>
                )}
              </div>

              {overflowTip > 0 && (
                <div className="mb-1 text-center text-[11px] font-black text-[#c2410c]">桌面满啦：刚多出的 {overflowTip} 只已自动甩卖换钱，拖配对腾位置吧！</div>
              )}

              <div ref={boardMatRef} className="relative grid grid-cols-4 grid-rows-3 gap-2.5 sm:gap-3" style={{ minHeight: 330 }}>
                {s.board.map((b, slotIdx) => {
                  const isDraggingThis = dragVisual && dragVisual.fromSlot === slotIdx && dragVisual.fromSlot >= 0;
                  const isSelected = selectedSlot === slotIdx;
                  const isHoverTarget = dragVisual && dragVisual.hoverSlot === slotIdx && dragVisual.fromSlot !== slotIdx;
                  const hoverSameColor = isHoverTarget && dragItem && b && b.color === dragItem.color;
                  const hoverEmptySlot = isHoverTarget && !b;
                  const hoverWrongColor = isHoverTarget && b && dragItem && b.color !== dragItem.color;

                  // 选中态时同色伙伴绿框；新手前3次配对给已有对子淡绿提示框
                  const isSelectedPartner = selectedSlot !== null && selectedSlot !== slotIdx && b && s.board[selectedSlot]?.color === b.color;
                  const hintPairGlow = s.pairCount < 3 && b && pairableSlots.has(slotIdx);

                  return (
                    <div
                      key={slotIdx}
                      data-slot={slotIdx}
                      className={`relative flex h-[106px] flex-col items-center justify-between rounded-2xl p-1 transition sm:h-[112px] ${
                        hoverSameColor ? 'bg-[#c9f7de] ring-4 ring-[#2cb67d]' : hoverWrongColor ? 'bg-[#ffd6ce] ring-2 ring-[#e8503a]' : hoverEmptySlot ? 'bg-[#d8f3ff] ring-2 ring-[#38bdf8]' : isSelected ? 'bg-[#ffe48a] ring-4 ring-[#e8503a]' : isSelectedPartner || hintPairGlow ? 'bg-[#e9f9f0] ring-2 ring-[#2cb67d]/70' : 'wood-slot-empty'
                      }`}
                    >
                      {b ? (
                        <motion.div
                          key={b.uid}
                          initial={{ scale: 0.3, y: -24, opacity: 0 }}
                          animate={isDraggingThis ? { scale: 0.92, opacity: 0.3 } : { scale: 1, y: 0, opacity: 1 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            e.preventDefault();
                            liveSfx.unlockAudio();
                            dragRef.current = { fromSlot: slotIdx, startX: e.clientX, startY: e.clientY, moved: false, hoverSlot: null };
                          }}
                          className="toy-sticker-card relative flex h-full w-full cursor-grab flex-col overflow-hidden rounded-xl active:cursor-grabbing"
                          title={`${b.name}（${INC_COLORS[b.color].name}色）—— 拖到同色身上配对！`}
                        >
                          {/* 稀有度小角标 */}
                          <span className={`absolute right-0.5 top-0.5 z-10 rounded px-1 text-[9px] font-black ${b.rarity === 'SE' ? 'bg-[#fde047] text-[#3b2a1e]' : b.rarity === 'SP' ? 'bg-[#f472b6] text-white' : b.rarity === 'SR' ? 'bg-[#c084fc] text-white' : b.isMeme ? 'bg-[#e879f9] text-[#3b2a1e]' : 'bg-[#f0e8db] text-[#7d6b58]'}`}>
                            {b.isMeme ? '怪' : b.rarity}
                          </span>
                          <div className="flex flex-1 items-center justify-center overflow-hidden pt-1">
                            <img src={incImgUrl(b.id)} alt={b.name} draggable={false} className="max-h-[66px] max-w-[86%] object-contain drop-shadow-sm" />
                          </div>
                          {/* 颜色丝带（一眼认出同色！） */}
                          <div className="flex items-center justify-center text-[11px] font-black text-white shadow-inner" style={{ background: INC_COLORS[b.color].hex, color: b.color === 2 || b.color === 3 ? '#1b2a1e' : '#ffffff' }}>
                            ● {INC_COLORS[b.color].name}色
                          </div>
                        </motion.div>
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs font-bold text-[#b89d74]">{slotIdx + 1}</div>
                      )}
                    </div>
                  );
                })}

                {/* 配对合并爆礼盒动画层（两只相向飞撞 → 金星环爆开 → 蝴蝶结礼盒弹出 → 金币飘起！） */}
                <div className="pointer-events-none absolute inset-0 z-40">
                  <AnimatePresence>
                    {merges.map((m) => (
                      <React.Fragment key={m.id}>
                        {/* 两只相向飞拢 */}
                        <motion.img
                          src={incImgUrl(m.idA)} alt=""
                          initial={{ left: `${m.xA}%`, top: `${m.yA}%`, scale: 1.05, opacity: 1 }}
                          animate={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0.4, opacity: 0 }}
                          transition={{ duration: 0.24, ease: 'easeIn' }}
                          className="absolute h-16 w-16 -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-lg"
                        />
                        <motion.img
                          src={incImgUrl(m.idB)} alt=""
                          initial={{ left: `${m.xB}%`, top: `${m.yB}%`, scale: 1.05, opacity: 1 }}
                          animate={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0.4, opacity: 0 }}
                          transition={{ duration: 0.24, ease: 'easeIn' }}
                          className="absolute h-16 w-16 -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-lg"
                        />
                        {/* 金色冲击光圈 */}
                        <motion.div
                          initial={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0.2, opacity: 1 }}
                          animate={{ scale: 3.2, opacity: 0 }}
                          transition={{ duration: 0.45, delay: 0.16 }}
                          className="absolute h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-[#ffd84d]"
                        />
                        {/* 金星四散 */}
                        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
                          const rad = (deg * Math.PI) / 180;
                          return (
                            <span
                              key={deg}
                              className="burst-star absolute text-xl"
                              style={{
                                left: `${m.mx}%`, top: `${m.my}%`,
                                ['--dx' as string]: `${Math.cos(rad) * 70}px`,
                                ['--dy' as string]: `${Math.sin(rad) * 70}px`,
                                animationDelay: '0.16s',
                              }}
                            >✦</span>
                          );
                        })}
                        {/* 蝴蝶结礼盒弹出飘升 */}
                        <motion.div
                          initial={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0, y: 0, opacity: 0 }}
                          animate={{ scale: [0, 1.5, 1.15], y: [-10, -40, -90], opacity: [1, 1, 0] }}
                          transition={{ duration: 0.62, delay: 0.16 }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 text-center"
                        >
                          <div className="text-5xl drop-shadow-[0_4px_6px_rgba(59,42,30,0.3)]">🎁</div>
                          <div className="whitespace-nowrap text-2xl font-black text-[#e8503a]" style={{ WebkitTextStroke: '3px #fffdf8', paintOrder: 'stroke fill' }}>
                            +¥{fmtCN(m.reward)}
                          </div>
                          <div className="mt-0.5 inline-block rounded-md border border-[#3b2a1e] bg-white px-1.5 text-[10px] font-black text-[#3b2a1e]">
                            {m.auto ? '🦾 机械手发货' : `配对发货${m.combo >= 2 ? ` · 连配×${m.combo}` : ''}`}
                          </div>
                        </motion.div>
                      </React.Fragment>
                    ))}
                  </AnimatePresence>

                  {/* 桌面提示飘字 */}
                  {floats.map((f) => (
                    <motion.div key={f.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: [0, 1, 1, 0], y: -30 }} transition={{ duration: 0.9 }} className="absolute z-50 -translate-x-1/2 whitespace-nowrap rounded-lg border-2 border-[#3b2a1e] bg-white px-2 py-0.5 text-xs font-black shadow-md" style={{ left: `${f.x}%`, top: `${f.y}%`, color: f.color }}>
                      {f.text}
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* 木桌下沿工具条 */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#6b5135]">
                <span>桌上 {boardCount}/12 只 · 拖不动也能【点第一只 → 再点同色那只】</span>
                <button
                  onClick={() => {
                    if (boardCount === 0) return;
                    const r = sellBoardSingles(sRef.current);
                    setSelectedSlot(null);
                    liveSfx.coin();
                    showBanner(`🧹 已把桌上 ${r.count} 只散货打包甩卖，+¥${fmtCN(r.cash)}`, 'coral');
                    commit();
                  }}
                  disabled={boardCount === 0}
                  className={`rounded-lg px-3 py-1 text-xs font-black ${boardCount > 0 ? 'sticker-btn' : 'sticker-btn'}`}
                >
                  🧹 甩卖桌上全部散货
                </button>
              </div>
            </div>
          </div>

          {/* 底部拆袋控制条（珊瑚红贴纸大按钮） */}
          <div className="flex w-full max-w-[640px] flex-col items-center gap-1.5">
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                holdingManualRef.current = true;
                lastManualAtRef.current = performance.now();
                liveSfx.unlockAudio();
                liveSfx.rip(2);
                handleSpawnVisual(spawnBag(sRef.current));
                commit();
              }}
              onPointerUp={() => { holdingManualRef.current = false; }}
              onPointerLeave={() => { holdingManualRef.current = false; }}
              onClick={(e) => { if (e.detail === 0) { liveSfx.rip(2); handleSpawnVisual(spawnBag(sRef.current)); commit(); } }}
              className="sticker-btn-coral w-full rounded-2xl px-6 py-3 text-center"
            >
              <div className="text-xl font-black tracking-wide">📦 拆盲盒放桌上！（按住可连拆）</div>
              <div className="text-[11px] font-bold text-[#ffe8df]">拆出就上桌摆好等你配对 · 出货即得基础金 +¥{fmtCN(curSeries.packPrice * 0.12 * profitMult(s))} · 空格键也能拆</div>
            </button>
            <div className="flex items-center gap-2 text-xs font-black text-[#5b4329]">
              <img src={incBoxUrl(s.seriesId)} alt="" className="h-6 w-6 object-contain" />
              当前货盘：{curSeries.name}（基准 ¥{curSeries.packPrice}）· 点右上角「换货盘」切换
            </div>
          </div>
        </main>

        {/* 右栏：目标 / 进账构成 / 开分店 / 最近出货（全部奶油贴纸） */}
        <aside className="flex w-full flex-col gap-3 overflow-y-auto lg:w-[304px]" style={{ scrollbarWidth: 'none' }}>
          <div className="sticker-panel rounded-3xl bg-[#fff8dc] p-4">
            <div className="flex items-center justify-between text-xs font-black">
              <span>🎯 当前经营目标</span>
              <span className="text-[10px] text-[#8c7a63]">{s.milestonesClaimed.length}/{INC_MILESTONES.length}</span>
            </div>
            {nextMilestone ? (
              <div className="mt-2">
                <div className="text-sm font-black">{nextMilestone.title}</div>
                <div className="mt-1.5 flex items-center justify-between text-xs font-bold text-[#7d6b58]">
                  <span>{nextMilestone.progress ? nextMilestone.progress(s) : ''}</span>
                  <span className="rounded bg-[#2cb67d] px-1.5 py-0.5 text-[11px] font-black text-white">奖 ¥{fmtCN(nextMilestone.reward)}</span>
                </div>
              </div>
            ) : (
              <div className="mt-2 text-sm font-black text-[#2b8a67]">🏆 全部目标达成！冲击更多分店吧！</div>
            )}
          </div>

          <div className="sticker-panel rounded-3xl p-4">
            <div className="flex items-center gap-1.5 text-xs font-black"><Sparkles className="h-3.5 w-3.5 text-[#e8503a]" /> 每秒进账从哪来？</div>
            <div className="mt-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between rounded-xl border-2 border-[#3b2a1e] bg-white px-3 py-2">
                <span className="font-bold">📦 拆袋与配对发货</span>
                <span className="tabular font-black text-[#2b8a67]">约 +¥{fmtCN(pairEstPS)}/s</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border-2 border-[#3b2a1e] bg-white px-3 py-2">
                <span className="font-bold">🖼 展柜宝贝收租</span>
                <span className="tabular font-black text-[#0284c7]">+¥{fmtCN(shelfPS)}/s</span>
              </div>
              <div className="px-1 text-[11px] font-bold text-[#7d6b58]">
                机械手：{s.pairerLv === 0 ? '未解锁（只能靠自己手配）' : `每 ${pairerInterval(s).toFixed(2)} 秒自动配 1 对`}
              </div>
            </div>
          </div>

          <div className="sticker-panel rounded-3xl bg-[#ffeef5] p-4">
            <div className="flex items-center justify-between text-xs font-black">
              <span>🏪 连锁分店扩张</span>
              <span className="sticker-tag rounded bg-white px-1.5 py-0.5 text-[10px]">已开 {s.branches} 家</span>
            </div>
            <p className="mt-1.5 text-xs font-bold leading-relaxed text-[#6b5135]">
              开下一家分店，<b className="text-[#e8503a]">全场所有收益永久 ×2</b>！图鉴、升星、机器技能全部保留不重来。
            </p>
            <button
              disabled={s.cash < bCost}
              onClick={() => { if (buyBranch(sRef.current)) { liveSfx.se(); showBanner(`🏪 第 ${sRef.current.branches} 家分店开业！全场收益 ×2！`, 'gold'); commit(); } }}
              className={`mt-3 w-full rounded-2xl py-2.5 text-sm font-black ${s.cash >= bCost ? 'sticker-btn-coral' : 'sticker-btn'}`}
            >
              扩张分店（倍率→×{bMult * 2}）· ¥{fmtCN(bCost)}
            </button>
          </div>

          <div className="sticker-panel rounded-3xl p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs font-black">
              <span>📦 最近出货</span>
              <span className="text-[10px] text-[#8c7a63]">点图看大图</span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {recentOut.length === 0 ? (
                <div className="col-span-6 py-1 text-center text-xs font-bold text-[#a38e72]">还没拆货，点下方红按钮～</div>
              ) : (
                recentOut.map((id, i) => (
                  <button key={`${id}-${i}`} onClick={() => setInspectId(id)} className="sticker-tag aspect-square overflow-hidden rounded-lg bg-[#f6efe3] p-0.5 hover:scale-105 transition">
                    <img src={incImgUrl(id)} alt="" className="h-full w-full object-contain" loading="lazy" />
                  </button>
                ))
              )}
            </div>
            <p className="mt-2.5 text-center text-[10px] font-bold text-[#8c7a63]">💤 挂着机也会赚钱，离线回来领收益！</p>
          </div>
        </aside>
      </div>

      {/* 顶部喜报横幅（不挡桌面） */}
      <div className="pointer-events-none fixed left-1/2 top-[84px] z-[90] w-full max-w-xl -translate-x-1/2 px-4">
        <AnimatePresence>
          {banner && (
            <motion.div key={banner.id} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className={`sticker-tag whitespace-nowrap overflow-hidden text-ellipsis rounded-2xl px-4 py-2 text-center text-sm font-black ${banner.tone === 'green' ? 'bg-[#2cb67d] text-white' : banner.tone === 'coral' ? 'bg-[#e8503a] text-white' : 'bg-[#ffd84d] text-[#3b2a1e]'}`}>
              {banner.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 拖拽跟手浮层公仔卡 */}
      {dragVisual && (
        <div className="pointer-events-none fixed z-[160]" style={{ left: dragVisual.x - 56, top: dragVisual.y - 122, width: 112, height: 116 }}>
          <div className="toy-sticker-card flex h-full w-full flex-col overflow-hidden rounded-xl ring-4 ring-[#ffd84d]" style={{ boxShadow: '8px 14px 0 rgba(59,42,30,0.28)', transform: 'rotate(-5deg)' }}>
            <div className="flex flex-1 items-center justify-center bg-[#fffdf8] p-1">
              <img src={incImgUrl(dragVisual.id)} alt="" className="h-16 w-16 object-contain" draggable={false} />
            </div>
            <div className="py-0.5 text-center text-[11px] font-black text-white" style={{ background: INC_COLORS[dragVisual.color].hex }}>
              ● {INC_COLORS[dragVisual.color].name}色
            </div>
          </div>
        </div>
      )}

      {/* 弹窗层（图鉴/大图/装修已统一为奶油贴纸风） */}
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

        {/* 换货盘弹窗（奶油贴纸） */}
        {shopOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-[#3b2a1e]/45 p-4 backdrop-blur-[2px]" onClick={(e) => { if (e.target === e.currentTarget) setShopOpen(false); }}>
            <div className="sticker-panel max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-3xl p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black">🛍 换一盘盲袋货盘</h3>
                  <p className="mt-0.5 text-xs font-bold text-[#7d6b58]">点「切换」只换生产货盘，不会替你自动拆袋！</p>
                </div>
                <button onClick={() => setShopOpen(false)} className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl"><X className="h-5 w-5" /></button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {INC_SERIES.map((m) => {
                  const unlocked = s.unlocked.includes(m.id);
                  const cur = s.seriesId === m.id;
                  return (
                    <div key={m.id} className={`sticker-card rounded-2xl p-3.5 ${cur ? 'bg-[#fff4cc]' : ''}`}>
                      <div className="flex items-center gap-2.5">
                        <img src={incBoxUrl(m.id)} alt="" className="h-12 w-12 object-contain" />
                        <div>
                          <div className="text-sm font-black">{m.name}</div>
                          <div className="text-xs font-bold text-[#7d6b58]">基准 ¥{fmtCN(m.packPrice)}</div>
                        </div>
                      </div>
                      {unlocked ? (
                        <button onClick={() => { sRef.current.seriesId = m.id; liveSfx.click(); commit(); setShopOpen(false); }} className={`mt-3 w-full rounded-xl py-2 text-xs font-black ${cur ? 'sticker-btn-cream' : 'sticker-btn-mint'}`}>
                          {cur ? '✓ 当前生产中' : '切换到此货盘'}
                        </button>
                      ) : (
                        <button
                          disabled={s.cash < m.unlockCost}
                          onClick={() => { if (unlockSeries(sRef.current, m.id)) { liveSfx.se(); showBanner(`🎉 解锁「${m.name}」并切换生产！`, 'green'); commit(); setShopOpen(false); } }}
                          className={`mt-3 w-full rounded-xl py-2 text-xs font-black ${s.cash >= m.unlockCost ? 'sticker-btn-coral' : 'sticker-btn'}`}
                        >
                          授权解锁 ¥{fmtCN(m.unlockCost)}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 设置弹窗（奶油贴纸） */}
        {settingsOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-[#3b2a1e]/45 p-4 backdrop-blur-[2px]" onClick={(e) => { if (e.target === e.currentTarget) setSettingsOpen(false); }}>
            <div className="sticker-panel w-full max-w-sm rounded-3xl p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black">设置</h3>
                <button onClick={() => setSettingsOpen(false)} className="sticker-btn flex h-8 w-8 items-center justify-center rounded-lg font-black">×</button>
              </div>
              <div className="mt-4 space-y-2.5 text-xs font-black">
                <button onClick={() => { sRef.current.settings.soundOn = !sRef.current.settings.soundOn; liveSfx.setMuted(!sRef.current.settings.soundOn); commit(); }} className="sticker-btn flex w-full items-center justify-between rounded-xl px-4 py-3">
                  <span>音效</span><span>{s.settings.soundOn ? '🔊 开' : '🔇 关'}</span>
                </button>
                <button onClick={() => { sRef.current.settings.showHiddenModal = !sRef.current.settings.showHiddenModal; commit(); }} className="sticker-btn flex w-full items-center justify-between rounded-xl px-4 py-3">
                  <span>出隐藏款弹全屏演出</span><span>{s.settings.showHiddenModal ? '开' : '关（推荐）'}</span>
                </button>
                <button onClick={() => setShowRoute(true)} className="sticker-btn-cream w-full rounded-xl px-4 py-3">查看配对与玩法说明</button>
              </div>
              <div className="mt-5 flex items-center justify-between border-t-2 border-[#3b2a1e]/15 pt-4">
                <button onClick={() => {
                  localStorage.removeItem(INC_SAVE_KEY);
                  sRef.current = createIncState();
                  setRecentOut([]);
                  commit(); setSettingsOpen(false);
                }} className="text-xs font-black text-[#e8503a]">重开新档</button>
                <button onClick={() => setSettingsOpen(false)} className="sticker-btn-coral rounded-xl px-5 py-2 font-black">确定</button>
              </div>
            </div>
          </div>
        )}

        {/* 玩法说明弹窗 */}
        {showRoute && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#3b2a1e]/45 p-4" onClick={() => setShowRoute(false)}>
            <div className="sticker-panel w-full max-w-md rounded-3xl p-6 text-xs font-bold leading-relaxed text-[#3b2a1e]" onClick={(e) => e.stopPropagation()}>
              <h3 className="text-base font-black">📌 一分钟搞懂这套流水线</h3>
              <p className="mt-2">1️⃣ <b>拆袋上桌</b>：拆盲盒把公仔放到 12 个木格上（买了自动机也会自动放上去）。</p>
              <p className="mt-1.5">2️⃣ <b>配对发货（大头收入！）</b>：把<b>丝带颜色相同</b>的两只拖到一起（或点第一只再点同色那只），两只打包飞走，爆出大笔「配对奖金」！连续配对还有连配加成。</p>
              <p className="mt-1.5">3️⃣ <b>自动配对技能</b>：在左边升级工坊解锁「🦾 自动配对机械手」，桌面上那个橙色小机械手就会自己伸爪帮你配！升级技能配得越来越快。</p>
              <p className="mt-1.5">4️⃣ <b>展柜收租</b>：拆到图鉴里的宝贝会自动挑最好的摆进展柜每秒收租；攒大钱开分店让全场收益 ×2，不清任何收藏！</p>
              <button onClick={() => setShowRoute(false)} className="sticker-btn-coral mt-4 w-full rounded-xl py-2 font-black">明白啦！</button>
            </div>
          </div>
        )}

        {/* 离线收益结算（奶油贴纸） */}
        {offlineReport && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center bg-[#3b2a1e]/55 p-4 backdrop-blur-[2px]">
            <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="sticker-panel w-full max-w-md rounded-3xl bg-[#fcf8f0] p-8 text-center">
              <div className="text-5xl">💤🧸</div>
              <h3 className="mt-3 text-2xl font-black">老板，欢迎回来！</h3>
              <p className="mt-2 text-sm font-bold text-[#7d6b58]">你不在的 <b className="text-[#3b2a1e]">{Math.floor(offlineReport.seconds / 60)} 分钟</b> 里，机器和展柜一直在帮你干活（按 60% 结算）：</p>
              <div className="sticker-tag mt-5 rounded-2xl bg-[#bfead7] py-4">
                <div className="text-xs font-black text-[#1d5c43]">离线总收入</div>
                <div className="mt-1 text-3xl font-black text-[#1d5c43]">+¥ {fmtCN(offlineReport.gain)}</div>
              </div>
              <button onClick={() => { liveSfx.upgrade(); setOfflineReport(null); commit(); }} className="sticker-btn-coral mt-6 w-full rounded-2xl py-3 text-base font-black">收下收益 · 继续开工</button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
