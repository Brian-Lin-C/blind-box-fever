import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Settings, Store, Sparkles, X } from 'lucide-react';
import { TOY_MAP } from './game/data';
import { DECOR_MAP } from './game/decor';
import { INC_SERIES, INC_SERIES_MAP, INC_COLORS, incImgUrl, incBoxUrl, machineImg, fmtCN } from './inc/data';
import {
  createIncState, loadIncState, saveIncState, spawnBag, pairSlots, autoPairOnce, findPairOnBoard,
  buyUpgrade, upgradeQuote, UPGRADE_DEFS, UPGRADE_MAX_LV, levelOf, unlockSeries, canUnlockSeries, branchCost, buyBranch,
  applyOffline, checkMilestones, ensureCurrentOrder, tryFinishOrder, orderEstimatedTotal,
  autoRate, pairerInterval, profitMult, totalIncomePerSec, shelfIncomePerSec, getShelfSlots,
  INC_MILESTONES, branchMult, BOARD_SLOTS, INC_SAVE_KEY, canPairItems, BOARD_LINES,
} from './inc/engine';
import type { IncState, SpawnResult, UpgradeKey, PairResult } from './inc/types';
import { liveSfx } from './live/sfx';
import { DexModal } from './live/components/DexModal';
import { InspectModal } from './live/components/InspectModal';
import { ShowcaseModal } from './live/components/ShowcaseModal';
import { RevealOverlay, type RevealPayload } from './live/components/RevealOverlay';
import type { DropItem } from './live/types';
import type { SeriesId } from './game/types';

interface MergeFx {
  id: number;
  kind: 'pair' | 'same' | 'triple';
  slotA: number; slotB: number; slotC?: number;
  xA: number; yA: number; xB: number; yB: number; xC: number; yC: number; mx: number; my: number;
  idA: string; idB: string; idC?: string; color: number;
  reward: number; combo: number; auto: boolean; pairBagBonus: number; clearBonus: number; delayMs: number;
}
interface FloatItem { id: number; text: string; color: string; x: number; y: number; big?: boolean }
interface BannerItem { id: number; text: string; tone: 'gold' | 'green' | 'coral' }
interface DragVisual { fromSlot: number; id: string; name: string; color: number; rarity: string; qIdx: number; x: number; y: number; hoverSlot: number | null }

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
    setState({ ...sRef.current, board: [...sRef.current.board], currentOrder: sRef.current.currentOrder ? { ...sRef.current.currentOrder } : null });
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
  const [pairHintUntil, setPairHintUntil] = useState(0);
  const [bagAddedNotice, setBagAddedNotice] = useState<{ id: number; count: number; reason: string } | null>(null);
  const [, forceTick] = useState(0);

  const modalOpenRef = useRef(false);
  modalOpenRef.current = dexOpen !== null || shopOpen || decorOpen || settingsOpen || inspectId !== null || reveal !== null || offlineReport !== null || showRoute;

  const holdingManualRef = useRef(false);
  const pointerHandledRef = useRef(false);
  const lastManualAtRef = useRef(0);
  const lastRevealAtRef = useRef(0);
  const lastWishFxAtRef = useRef(0);
  const spawnAccRef = useRef(0);
  const pairAccRef = useRef(0);
  const lastTickRef = useRef(performance.now());
  const comboRef = useRef(0);
  const lastPairAtRef = useRef(0);
  const boardMatRef = useRef<HTMLDivElement | null>(null);

  const dragRef = useRef<{ fromSlot: number; startX: number; startY: number; moved: boolean; hoverSlot: number | null } | null>(null);
  const selectedSlotRef = useRef<number | null>(null);
  selectedSlotRef.current = selectedSlot;

  const pushFloat = useCallback((text: string, color: string, x = 50, y = 50, big = false) => {
    const id = Date.now() + Math.random();
    setFloats((prev) => [...prev.slice(-12), { id, text, color, x, y, big }]);
    window.setTimeout(() => setFloats((prev) => prev.filter((f) => f.id !== id)), big ? 1350 : 950);
  }, []);

  const showBanner = useCallback((text: string, tone: 'gold' | 'green' | 'coral' = 'gold') => {
    const id = Date.now() + Math.random();
    setBanner({ id, text, tone });
    window.setTimeout(() => setBanner((cur) => (cur?.id === id ? null : cur)), 3000);
  }, []);

  const pushMergeAnim = useCallback((res: PairResult, isAuto: boolean, delayMs = 0) => {
    const pos = (s: number) => ({ x: (s % 4) * 25 + 12.5, y: Math.floor(s / 4) * 33.333 + 16.666 });
    const pA = pos(res.slotA), pB = pos(res.slotB);
    const hasC = res.slotC !== undefined && !!res.idC;
    const pC = hasC ? pos(res.slotC!) : { x: pA.x, y: pA.y };
    const mx = hasC ? (pA.x + pB.x + pC.x) / 3 : (pA.x + pB.x) / 2;
    const my = hasC ? (pA.y + pB.y + pC.y) / 3 : (pA.y + pB.y) / 2;
    const id = Date.now() + Math.random();
    setMerges((prev) => [...prev.slice(-2), {
      id, kind: res.kind || 'pair', slotA: res.slotA, slotB: res.slotB, slotC: res.slotC,
      xA: pA.x, yA: pA.y, xB: pB.x, yB: pB.y, xC: pC.x, yC: pC.y, mx, my,
      idA: res.idA, idB: res.idB, idC: res.idC, color: res.color,
      reward: res.reward, combo: res.combo, auto: isAuto, pairBagBonus: res.pairBagBonus || 0, clearBonus: res.clearBonus || 0, delayMs,
    }]);
    window.setTimeout(() => setMerges((prev) => prev.filter((m) => m.id !== id)), 1480 + delayMs);
  }, []);

  const playPairSuccess = useCallback((res: PairResult, isAuto: boolean, delayMs = 0) => {
    if (!res.ok) return;
    lastPairAtRef.current = Date.now();
    comboRef.current = res.combo;
    if (res.kind === 'triple') {
      // 三连大满贯：三声递进铃音 + 收钱音，爽感拉满！
      window.setTimeout(() => {
        liveSfx.bell(5, true);
        window.setTimeout(() => liveSfx.bell(7, true), 90);
        window.setTimeout(() => liveSfx.bell(10, true), 180);
        window.setTimeout(() => liveSfx.coin(), 330);
      }, delayMs + 330);
    } else {
      window.setTimeout(() => {
        liveSfx.bell(Math.min(10, res.combo + (res.kind === 'same' ? 3 : 1)), true);
        window.setTimeout(() => liveSfx.coin(), 130);
      }, delayMs + 310);
    }
    if (isAuto) setArmSwing((t) => t + 1);
    pushMergeAnim(res, isAuto, delayMs);
    const totalBagAdded = (res.pairBagBonus || 0) + (res.clearBonus || 0);
    if (totalBagAdded > 0) {
      const reason = res.clearBonus && !res.pairBagBonus ? '清台奖励' : res.kind === 'triple' ? '三连大满贯' : '碰对奖励';
      const noticeId = Date.now() + Math.random();
      window.setTimeout(() => {
        setBagAddedNotice({ id: noticeId, count: totalBagAdded, reason });
        liveSfx.bell(9, true); // 加拆专属清脆铃声：恭喜加拆！
      }, delayMs + 360);
      window.setTimeout(() => {
        setBagAddedNotice((cur) => (cur && cur.id === noticeId ? null : cur));
      }, delayMs + 2700);
      if (res.clearBonus) {
        window.setTimeout(() => pushFloat(`✨ 清台！加拆 +${res.clearBonus} 袋！`, '#e8503a', 50, 28, true), delayMs + 350);
      }
    }
  }, [pushMergeAnim, pushFloat]);

  const doPairSlots = useCallback((a: number, b: number, isAuto: boolean) => {
    const s = sRef.current;
    const res = pairSlots(s, a, b, comboRef.current);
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
      for (const m of newly) showBanner(`🏆 达成目标「${m.title}」奖励 +¥${fmtCN(m.reward)}`, 'green');
    }
  }

  const handleSpawnVisual = useCallback((res: SpawnResult) => {
    if (res.boardFull) {
      pushFloat('桌面满啦！先把同色拖一起碰掉', '#e8503a', 50, 40, true);
      return;
    }
    if (res.outOfQueue || !res.placed) return;
    setRecentOut((prev) => [res.id, ...prev].slice(0, 6));

    if (res.wishHit) {
      const now = Date.now();
      if (now - lastWishFxAtRef.current > 900) {
        lastWishFxAtRef.current = now;
        pushFloat(res.bonusAdded ? '🌟 许愿+1袋' : '🌟 许愿色', '#d97706', 50, 16, true);
        liveSfx.bell(7, true);
      }
    }

    if (res.rarity === 'SE' || res.rarity === 'SP') {
      liveSfx.sr();
      showBanner(`${res.rarity === 'SE' ? '👑 大隐藏出货' : '🌸 小隐藏出货'}：「${res.name}」！本单小费暴涨！`, 'gold');
      if (sRef.current.settings.showHiddenModal && Date.now() - lastRevealAtRef.current > 3000 && !modalOpenRef.current) {
        lastRevealAtRef.current = Date.now();
        const P = INC_SERIES_MAP[sRef.current.currentOrder?.seriesId || sRef.current.seriesId].packPrice;
        const d: DropItem = { id: res.id, name: res.name, isMeme: false, color: res.color, rarity: res.rarity as DropItem['rarity'], qIdx: res.qIdx, baseSell: Math.round(P * (res.rarity === 'SE' ? 38 : 11)), shardBase: 0 };
        setReveal({ drop: d });
      }
    }
  }, [pushFloat, showBanner]);

  // 手动拆一袋
  const manualSpawnOne = useCallback(() => {
    const s = sRef.current;
    ensureCurrentOrder(s);
    if (!s.currentOrder || s.currentOrder.queue <= 0) return false;
    liveSfx.unlockAudio();
    liveSfx.rip(Math.floor(Math.random() * 5));
    const res = spawnBag(s);
    handleSpawnVisual(res);
    commit();
    return res.placed;
  }, [commit, handleSpawnVisual]);

  // 自动挂机主循环
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nowPerf = performance.now();
      const nowMs = Date.now();
      const dt = Math.min(0.25, (nowPerf - lastTickRef.current) / 1000);
      lastTickRef.current = nowPerf;
      const s = sRef.current;
      let dirty = false;

      // 到点自动接下一单顾客（排单制：换人本身自动衔接）
      if (!s.currentOrder && nowMs >= s.orderCooldownUntil) {
        ensureCurrentOrder(s, nowMs);
        dirty = true;
      }

      // 手动按住慢慢连拆（0.85s 一袋，看清每一只公仔再碰）
      if (holdingManualRef.current && !modalOpenRef.current) {
        if (nowPerf - lastManualAtRef.current >= 850) {
          lastManualAtRef.current = nowPerf;
          if (manualSpawnOne()) dirty = true;
        }
      }

      // 弹窗打开时机器先歇口气，回来状态不乱
      if (!modalOpenRef.current && s.currentOrder) {
        // 自动拆袋机：从本单 queue 拆袋上桌
        if (s.autoLv > 0) {
          spawnAccRef.current += autoRate(s) * dt;
          if (spawnAccRef.current >= 1) {
            const n = Math.min(4, Math.floor(spawnAccRef.current));
            spawnAccRef.current = Math.max(0, spawnAccRef.current - n);
            let spawnedAny = false;
            for (let i = 0; i < n; i++) {
              const res = spawnBag(s);
              if (res.placed) {
                spawnedAny = true;
                if (i === n - 1 || res.wishHit) handleSpawnVisual(res);
                else setRecentOut((prev) => [res.id, ...prev].slice(0, 6));
              } else spawnAccRef.current = 0;
            }
            if (spawnedAny) dirty = true;
          }
        }

        // 配对机械手技能
        if (s.pairerLv > 0) {
          pairAccRef.current += dt;
          const interval = pairerInterval(s);
          if (pairAccRef.current >= interval) {
            pairAccRef.current = 0;
            const found = findPairOnBoard(s);
            if (found) {
              const res = autoPairOnce(s, comboRef.current);
              if (res) {
                playPairSuccess(res, true);
                dirty = true;
              }
            }
          }
        }
      }

      if (comboRef.current > 0 && nowMs - lastPairAtRef.current > 5000) comboRef.current = 0;

      // 结单检测（本单拆完 + 桌上无对 + 缓冲结束）
      const sum = tryFinishOrder(s, nowMs);
      if (sum) {
        liveSfx.bell(6, true);
        window.setTimeout(() => liveSfx.coin(), 220);
        checkMilestonesSafe(s); // 里程碑达成横幅保留，普通结单信息集中显示在已发货小票上，不重复刷屏
        dirty = true;
      }

      // 展柜租金平滑入账
      const shInc = shelfIncomePerSec(s) * dt;
      if (shInc > 0) {
        s.cash += shInc; s.totalEarned += shInc;
        dirty = true;
      }

      if (dirty) commit();

      setDisplayCash((prev) => {
        const target = sRef.current.cash;
        if (Math.abs(target - prev) < Math.max(0.5, Math.abs(target) * 0.003)) return target;
        return prev + (target - prev) * 0.4;
      });
    }, 50);
    const uiTick = window.setInterval(() => forceTick((n) => n + 1), 300);
    return () => { window.clearInterval(timer); window.clearInterval(uiTick); };
  }, [commit, handleSpawnVisual, manualSpawnOne, playPairSuccess, showBanner]);

  // 拖拽 / 点选配对 pointer 监听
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
          if (dst && canPairItems(src, dst)) {
            doPairSlots(d.fromSlot, target, false);
            setSelectedSlot(null);
          } else if (!dst) {
            // 拖到空格：摆位置凑三连/调整阵型！刷新操作时间防系统抢结单
            s.board[target] = { ...src, slot: target };
            s.board[d.fromSlot] = null;
            if (s.currentOrder) s.currentOrder.lastActionAt = Date.now();
            liveSfx.click();
            setSelectedSlot(null);
            commit();
          } else {
            pushFloat('底色不同不能碰哦，找同底色的！', '#e8503a', 50, 28, true);
          }
        }
        setDragVisual(null);
      } else {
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
          if (a && b && canPairItems(a, b)) {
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

  // 空格键拆袋
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { setSelectedSlot(null); return; }
      if (e.code !== 'Space' || modalOpenRef.current) return;
      e.preventDefault();
      if (!sRef.current.currentOrder) {
        if (e.repeat) return;
        sRef.current.orderCooldownUntil = 0;
        ensureCurrentOrder(sRef.current, Date.now());
        liveSfx.click();
        commit();
        return;
      }
      holdingManualRef.current = true;
      if (!e.repeat) {
        lastManualAtRef.current = performance.now();
        manualSpawnOne();
      }
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') holdingManualRef.current = false; };
    const blur = () => { holdingManualRef.current = false; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [manualSpawnOne]);

  useEffect(() => {
    const t = window.setInterval(() => saveIncState(sRef.current), 2000);
    const onUnload = () => saveIncState(sRef.current);
    window.addEventListener('beforeunload', onUnload);
    return () => { window.clearInterval(t); window.removeEventListener('beforeunload', onUnload); };
  }, []);

  // 统计与派生
  const s = state;
  const curOrder = s.currentOrder;
  const summary = s.lastOrderSummary;
  const shelfGroup = getShelfSlots(s);
  const shelfPS = shelfIncomePerSec(s);
  const totalPS = totalIncomePerSec(s);
  const bMult = branchMult(s);
  const bCost = branchCost(s.branches);
  const curSeries = INC_SERIES_MAP[s.seriesId];
  const nextLocked = INC_SERIES.find((x) => !s.unlocked.includes(x.id));
  const nextMilestone = INC_MILESTONES.find((m) => !s.milestonesClaimed.includes(m.id));
  const normalDexCount = Object.keys(s.toys).filter((id) => TOY_MAP[id] && s.toys[id].copies > 0).length;
  const memeDexCount = Object.keys(s.toys).filter((id) => !TOY_MAP[id] && s.toys[id].copies > 0).length;
  const boardCount = s.board.filter(Boolean).length;
  const pairTotalOnBoard = curOrder ? orderEstimatedTotal(s) : 0;

  // 可配对位置高亮（同色或同款均算可碰）
  const pairableSlots = new Set<number>();
  s.board.forEach((b, i) => {
    if (!b) return;
    for (let j = 0; j < BOARD_SLOTS; j++) {
      if (j !== i && s.board[j] && canPairItems(b, s.board[j])) { pairableSlots.add(i); break; }
    }
  });
  const hasPairOnBoard = findPairOnBoard(s) !== null;
  const dragItem = dragVisual ? s.board[dragVisual.fromSlot] : null;
  const selectedItem = selectedSlot !== null ? s.board[selectedSlot] : null;

  // 判断某 slot 是否与选中/拖拽项构成三连、同款或同色关系
  const relationWith = (source: { id: string; color: number } | null, targetSlot: number): 'triple' | 'same' | 'color' | null => {
    const target = s.board[targetSlot];
    if (!source || !target || !canPairItems(source, target)) return null; // 异色一律不可配
    for (const line of BOARD_LINES) {
      const srcSlots: number[] = dragItem && source === dragItem && dragVisual ? [dragVisual.fromSlot] : selectedSlot !== null ? [selectedSlot] : [];
      const thirdSlots = line.filter((x) => x !== targetSlot && !srcSlots.includes(x));
      if (srcSlots.length === 1 && line.includes(srcSlots[0]) && line.includes(targetSlot) && thirdSlots.length === 1) {
        const tc = s.board[thirdSlots[0]];
        if (tc && tc.color === source.color) return 'triple';
      }
    }
    return target.id === source.id ? 'same' : 'color'; // 同色且同款 = 1.8倍紫框幸运对
  };

  // 听牌提示：线上已有 2 只同底色、第 3 格为空 -> 提示「三连位」
  const listenEmptyColor: Map<number, number> = new Map();
  for (const line of BOARD_LINES) {
    const items = line.map((sl) => s.board[sl]);
    const emptyIdx = items.findIndex((x) => !x);
    if (emptyIdx < 0) continue;
    const others = items.filter(Boolean) as NonNullable<typeof items[number]>[];
    if (others.length === 2 && others[0].color === others[1].color) {
      const emptySlot = line[emptyIdx];
      if (!listenEmptyColor.has(emptySlot)) listenEmptyColor.set(emptySlot, others[0].color);
    }
    if (listenEmptyColor.size >= 3) break;
  }

  // 新手动态引导文案（前 5 单智能提示当前该做什么）
  let guideText = '';
  if (s.ordersDone < 5) {
    if (!curOrder) guideText = '📦 太棒啦！刚才那一单已经打包寄走，马上迎接下一位顾客～';
    else if (curOrder.queue > 0 && boardCount === 0) guideText = `👉 第 1 步：点下方红色大按钮【拆盲袋】，把 ${curOrder.customerName} 买的盲袋拆到桌上！`;
    else if (curOrder.queue > 0 && hasPairOnBoard) guideText = `👉 有【同底色】对子！碰掉一对就会【加拆 1 袋】新盲袋进待拆队列，接着拆接着碰！`;
    else if (curOrder.queue > 0) guideText = `继续点【拆盲袋】上桌！记住：碰一对就加拆 1 袋，拆中许愿色（${INC_COLORS[curOrder.wishColor].name}）也加拆 1 袋！`;
    else if (hasPairOnBoard) guideText = '待拆袋暂时清空！继续碰桌上同底色对子（额度没用完还会送新袋来拆），碰光对子就发货！';
  }

  const hintFlashing = Date.now() < pairHintUntil;

  // 仅做提示闪烁，不替玩家配对（保护机械手技能价值！）
  const flashPairableHint = () => {
    if (!hasPairOnBoard) return;
    setPairHintUntil(Date.now() + 1800);
    liveSfx.click();
    pushFloat('👉 只有相同衬卡底色的两只才能碰一起！', '#1f7a52', 50, 28, true);
  };

  const bgUrl = `${import.meta.env.BASE_URL}art/misc/toy_shop_scene.webp`;

  return (
    <div className="relative min-h-screen text-[#3b2a1e] lg:h-screen lg:overflow-hidden flex flex-col" style={{ backgroundImage: `linear-gradient(rgba(252,248,240,0.45), rgba(252,244,226,0.35)), url(${bgUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
      {/* 顶部奶油贴纸招牌栏 */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-[#3b2a1e] bg-[#fcf8f0] px-4 py-2 shadow-[0_4px_0_rgba(59,42,30,0.15)]">
        <div className="flex items-center gap-3">
          <div className="sticker-tag flex h-10 w-10 items-center justify-center rounded-2xl bg-[#ffd84d] text-xl">🧸</div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black tracking-tight">盲盒上头中</h1>
              <span className="sticker-tag rounded-md bg-[#2cb67d] px-2 py-0.5 text-[10px] font-black text-white">直播对对碰 · 放置排单</span>
            </div>
            <div className="text-[11px] font-bold text-[#7d6b58]">🏪 {s.branches === 0 ? '小工作室总店' : `已开 ${s.branches} 家连锁分店`} · 全场收益 ×{bMult} · 已完成 {s.ordersDone} 单</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="sticker-tag rounded-2xl bg-[#ffd84d] px-5 py-1.5 text-center">
            <div className="text-[10px] font-black text-[#6b4a1b]">我的小金库</div>
            <div className="tabular text-2xl font-black leading-tight">¥{fmtCN(displayCash)}</div>
          </div>
          <div className="sticker-tag rounded-2xl bg-[#bfead7] px-4 py-2 text-center" title="含展柜每秒租金 + 自动拆袋挂机收入估算">
            <div className="text-[10px] font-black text-[#1d5c43]">{s.autoLv > 0 ? '挂机每秒进账' : '展柜每秒收租'}</div>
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

      {/* 三栏主体 */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3 lg:flex-row">

        {/* 左栏：升级工坊 */}
        <aside className="sticker-panel flex w-full flex-col overflow-hidden rounded-3xl lg:w-[324px]">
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

          <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
            {UPGRADE_DEFS.map((u) => {
              const lv = levelOf(s, u.key);
              const quote = upgradeQuote(s, u.key, buyMode);
              const maxed = Boolean(quote.maxed) || lv >= UPGRADE_MAX_LV[u.key];
              const canBuy = quote.count > 0 && !maxed;
              let effectLine = '';
              if (u.key === 'pairer') effectLine = lv === 0 ? '解锁后自动帮你碰同色公仔！' : `每 ${pairerInterval(s).toFixed(2)} 秒自动碰 1 对`;
              else if (u.key === 'auto') effectLine = lv === 0 ? '自动拆当前订单的袋放上桌' : `每 ${(1 / autoRate(s)).toFixed(1)} 秒自动拆 1 袋上桌`;
              else if (u.key === 'profit') effectLine = `订单底金/提成/小费 +${Math.round(s.profitLv * 8)}%`;
              else if (u.key === 'order') effectLine = lv === 0 ? '提升 17/30/45 袋大套餐占比' : `大套餐出现率提升 Lv.${lv}`;
              else if (u.key === 'shelfEff') effectLine = `展柜每秒租金加成 +${Math.round(s.shelfEffLv * 10)}%`;
              else effectLine = `隐藏款与精品品相概率提升 Lv.${lv}`;

              const highlight = (u.key === 'pairer' && lv === 0 && s.ordersDone >= 1) || (u.key === 'auto' && lv === 0 && s.pairerLv >= 1);

              return (
                <div key={u.key} className={`rounded-2xl border-2 border-[#3b2a1e] bg-[#fffdf8] p-2 shadow-[3px_3px_0_#3b2a1e] ${highlight ? 'bg-[#fff6da] ring-2 ring-[#ffd84d]' : ''}`}>
                  <div className="flex items-start gap-2.5">
                    <div className="sticker-tag flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff4cc] text-xl">{u.icon}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black">{u.name}</span>
                        <span className="rounded border border-[#3b2a1e] bg-[#efe4cf] px-1.5 text-[10px] font-black">Lv.{lv}</span>
                      </div>
                      {u.badge && <span className="mt-0.5 inline-block rounded bg-[#e8503a] px-1.5 text-[9px] font-black text-white">{u.badge}</span>}
                      <div className="mt-0.5 text-[10px] font-bold text-[#7d6b58]">{effectLine}</div>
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
                    className={`mt-1.5 w-full rounded-xl py-1 text-xs font-black ${canBuy || maxed ? 'sticker-btn-mint' : 'sticker-btn'}`}
                  >
                    {maxed ? '✓ 已满级 MAX' : `${u.key === 'pairer' || u.key === 'auto' ? (lv === 0 ? (u.key === 'pairer' ? '解锁技能 · ' : '购置 · ') : '') : ''}${quote.count > 1 ? `买${quote.count}级 · ` : ''}¥${fmtCN(quote.cost)}`}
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
                    <div className="text-[10px] font-bold text-[#7d6b58]">新客单价 ¥{fmtCN(nextLocked.packPrice)}（袋价越高单越值钱）</div>
                  </div>
                </div>
                <button
                  disabled={!canUnlockSeries(s, nextLocked.id)}
                  onClick={() => {
                    if (unlockSeries(sRef.current, nextLocked.id)) {
                      liveSfx.se();
                      showBanner(`🎉 新货盘「${nextLocked.name}」上架！下一位新顾客起按新货盘算钱！`, 'green');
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

        {/* 中栏：顾客小票 + 暖木桌面大舞台 */}
        <main className="flex min-w-0 min-h-0 flex-1 flex-col items-center justify-between gap-2 overflow-hidden">
          {/* 顶部：当前顾客订单小票（排单制核心） */}
          <div className="w-full max-w-[780px]">
            <AnimatePresence mode="wait">
              {curOrder ? (
                <motion.div
                  key={`order-${curOrder.customerName}-${s.ordersDone}`}
                  initial={{ y: -14, opacity: 0, rotate: -1 }}
                  animate={{ y: 0, opacity: 1, rotate: 0 }}
                  exit={{ y: -16, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                  data-order-ticket="true"
                  className="sticker-panel relative rounded-3xl bg-[#fffcf6] px-4 pb-2 pt-2"
                >
                  <div className="grid grid-cols-4 items-center gap-2">
                    {/* 顾客与套餐 */}
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="sticker-tag flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ffe4ee] text-lg">{curOrder.avatar}</div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-black">{curOrder.customerName}</div>
                        <div className="mt-0.5 flex items-center gap-1">
                          <span className="sticker-tag rounded bg-[#ffd84d] px-1.5 py-0 text-[10px] font-black">{curOrder.packLabel}</span>
                        </div>
                      </div>
                    </div>

                    {/* 许愿衬卡色 */}
                    <div className="min-w-0 text-center">
                      <div className="text-[9px] font-black text-[#7d6b58]">🎯 许愿衬卡色</div>
                      <div className="mt-0.5 flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border-2 px-1.5 py-0.5 text-[11px] font-black shadow-[2px_2px_0_#3b2a1e]" style={{ background: INC_COLORS[curOrder.wishColor].bg, borderColor: '#3b2a1e', color: INC_COLORS[curOrder.wishColor].ink }}>
                        <span className="inline-block h-2.5 w-2.5 rounded-full border border-black/20" style={{ background: INC_COLORS[curOrder.wishColor].border }} />
                        {INC_COLORS[curOrder.wishColor].name}
                        <span className="text-[9px] font-bold">+1袋</span>
                      </div>
                    </div>

                    {/* 剩余盲袋 */}
                    <div className="min-w-0 text-center">
                      <div className="text-[9px] font-black text-[#7d6b58]">本单待拆盲袋</div>
                      <motion.div
                        key={`${s.ordersDone}-${curOrder.queue}`}
                        initial={{ scale: bagAddedNotice ? 1.45 : 1.15, y: -2 }}
                        animate={{ scale: 1, y: 0 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 20 }}
                        className="tabular text-lg font-black leading-tight text-[#e8503a]"
                      >
                        {curOrder.queue}<span className="text-[10px] font-black text-[#3b2a1e]"> 袋</span>
                      </motion.div>
                      {bagAddedNotice ? (
                        <div key={bagAddedNotice.id} className="text-[9px] font-black text-[#1d8a5b]">✨ {bagAddedNotice.reason} +{bagAddedNotice.count} 袋</div>
                      ) : (
                        <div className="text-[9px] font-bold text-[#8c7a63]">加拆额度余 {curOrder.bonusLeft}</div>
                      )}
                    </div>

                    {/* 本单预计收入 */}
                    <div className="sticker-tag min-w-0 rounded-xl bg-[#bfead7] px-2 py-1 text-center">
                      <div className="text-[9px] font-black text-[#1d5c43]">本单预计收入</div>
                      <div data-order-est-income="true" className="tabular truncate text-base font-black leading-tight text-[#143f2e]">¥{fmtCN(pairTotalOnBoard)}</div>
                      <div className="text-[9px] font-bold text-[#1d5c43]">已碰 {curOrder.pairs} 次 · 结单发</div>
                    </div>
                  </div>

                  {/* 一句话加拆规则：告诉玩家碰完多拆一个！ */}
                  <div className="mt-1 rounded-lg bg-[#fff4cc] px-2 py-0.5 text-center text-[10px] font-black text-[#6b4a1b]">
                    🔁 碰一对 = 加拆 1 袋新盲袋！中许愿色 +1 袋，清台 +3 袋（本单最多加拆 {curOrder.bonusCap} 袋，用完只拿提成不加袋）
                  </div>

                  {/* 排队顾客条：一目了然「这单完了换下一位」 */}
                  <div className="mt-1.5 flex items-center gap-1.5 overflow-hidden whitespace-nowrap border-t border-dashed border-[#d8c7ad] pt-1 text-[10px] font-bold text-[#7d6b58]">
                    <span className="font-black text-[#5b4329]">⏳ 后面排队的顾客：</span>
                    {s.nextQueue.map((p, i) => (
                      <span key={`${p.name}-${i}`} className="rounded-lg border border-[#d8c7ad] bg-[#faf3e6] px-2 py-0.5 text-[#5b4329]">
                        {i + 1}. {p.avatar}{p.name}（拍1拆{[6, 8, 17, 30, 45][p.tierIdx]}）
                      </span>
                    ))}
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key={`done-${s.ordersDone}`}
                  initial={{ scale: 0.92, opacity: 0, y: -10 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  data-order-done="true"
                  className="sticker-panel relative overflow-hidden rounded-3xl bg-[#e9f9f0] px-5 py-2.5"
                >
                  {summary && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 text-sm font-black text-[#1d5c43]">
                            <span className="text-xl">{summary.avatar}</span>
                            <span>「{summary.customerName}」的包裹已打包寄出！</span>
                          </div>
                          <div className="mt-1 text-[11px] font-bold text-[#2b6b4f]">
                            底金 ¥{fmtCN(summary.baseFee)} + 配对提成 ¥{fmtCN(summary.pairCash)} + 小费 ¥{fmtCN(summary.tip + summary.leftover)}（共拆 {summary.bags} 袋 · 碰 {summary.pairs} 对）
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px] font-black">
                            <span className="rounded bg-white px-1.5 py-0.5 text-[#e8503a]">弹幕：老板大气！</span>
                            <span className="rounded bg-white px-1.5 py-0.5 text-[#d97706]">「这手气也太欧了吧」</span>
                            <span className="rounded bg-white px-1.5 py-0.5 text-[#7c3aed]">「吸吸欧气」</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="tabular text-3xl font-black text-[#1d5c43]">+¥{fmtCN(summary.total)}</div>
                          <div className="text-[11px] font-black text-[#2b8a67]">下一位顾客马上入座…</div>
                        </div>
                      </div>
                      <motion.div
                        initial={{ scale: 2.4, opacity: 0, rotate: -28 }}
                        animate={{ scale: 1, opacity: 1, rotate: -14 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 16 }}
                        className="pointer-events-none absolute right-36 top-3 rounded-lg border-[3px] border-[#e8503a] px-2 py-0.5 text-sm font-black tracking-widest text-[#e8503a]"
                      >
                        已发货
                      </motion.div>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 中部流水线区域：左机械工位 + 中央 12 格木托桌面 */}
          <div className="flex min-h-0 w-full max-w-[880px] flex-1 items-center justify-center gap-3 overflow-hidden">
            {/* 左：自动拆盒机 + 自动配对机械臂 */}
            <div className="hidden w-[126px] shrink-0 flex-col items-center gap-2 sm:flex lg:w-[138px]">
              <div className="sticker-card w-full rounded-2xl p-2 text-center">
                <div className="text-[11px] font-black">自动拆袋机</div>
                <button
                  onClick={() => { if (s.autoLv === 0 || s.cash >= upgradeQuote(s, 'auto', 1).cost) { if (buyUpgrade(sRef.current, 'auto', 1)) { liveSfx.upgrade(); commit(); } } }}
                  className={`relative mx-auto my-0.5 block h-20 w-20 ${s.autoLv === 0 ? 'cursor-pointer' : ''}`}
                  title={s.autoLv === 0 ? '点击购置自动拆袋机（自动拆当前单）' : '点击升级拆袋速度'}
                >
                  <motion.img
                    src={machineImg()} alt="自动拆袋机"
                    animate={s.autoLv > 0 && curOrder && curOrder.queue > 0 ? { rotate: [0, -2, 2, 0] } : { rotate: 0 }}
                    transition={s.autoLv > 0 ? { repeat: Infinity, duration: 0.5 } : {}}
                    className={`h-full w-full object-contain ${s.autoLv === 0 ? 'grayscale opacity-60' : ''}`}
                  />
                  {s.autoLv === 0 && <span className="sticker-tag absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#ffd84d] px-2 py-0.5 text-[10px] font-black">¥{fmtCN(upgradeQuote(s, 'auto', 1).cost)} 购置</span>}
                </button>
                <div className="text-[10px] font-black text-[#2b8a67]">Lv.{s.autoLv} · {autoRate(s).toFixed(2)}袋/秒</div>
              </div>

              <motion.div
                key={armSwing}
                onClick={() => {
                  const q = upgradeQuote(sRef.current, 'pairer', 1);
                  if (!q.maxed && sRef.current.cash >= q.cost) {
                    if (buyUpgrade(sRef.current, 'pairer', 1)) {
                      liveSfx.upgrade();
                      saveIncState(sRef.current);
                      commit();
                    }
                  } else if (sRef.current.pairerLv === 0) {
                    pushFloat(`先攒钱解锁机械手（¥${fmtCN(upgradeQuote(sRef.current, 'pairer', 1).cost)}）`, '#e8503a', 50, 40);
                  }
                }}
                animate={armSwing > 0 ? { rotate: [0, -8, 6, -3, 0], scale: [1, 1.05, 1] } : {}}
                transition={{ duration: 0.4 }}
                title={s.pairerLv === 0 ? '点击花 ¥150 解锁配对机械手（自动帮你碰对子）' : '点击升级机械手配对速度'}
                className={`sticker-card relative w-full cursor-pointer rounded-2xl p-2 text-center transition hover:-translate-y-0.5 ${s.pairerLv === 0 ? 'bg-[#fff6da]' : 'bg-[#fff6da]'}`}
              >
                <div className="text-[11px] font-black">🦾 配对机械手</div>
                <div className="relative mx-auto my-1 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#3b2a1e]" style={{ background: s.pairerLv > 0 ? '#ffe48a' : '#f5ead5' }}>
                  <svg viewBox="0 0 64 64" className="h-12 w-12">
                    <rect x="8" y="48" width="24" height="10" rx="3" fill="#3b2a1e" />
                    <rect x="14" y="38" width="12" height="12" rx="2" fill={s.pairerLv > 0 ? '#e8503a' : '#9b8e7e'} stroke="#3b2a1e" strokeWidth="2" />
                    <path d="M20 38 L30 18 L46 22" fill="none" stroke="#3b2a1e" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M20 38 L30 18 L46 22" fill="none" stroke={s.pairerLv > 0 ? '#ffd84d' : '#cfc4b4'} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M46 20 L52 28 L48 34 M46 20 L40 28 L44 34" fill="none" stroke="#3b2a1e" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="text-[10px] font-black text-[#7d6b58]">
                  {s.pairerLv === 0 ? '点我解锁自动碰对' : `Lv.${s.pairerLv} · 每 ${pairerInterval(s).toFixed(2)}s 碰一对`}
                </div>
                {s.pairerLv === 0 && <span className="sticker-tag mt-1 inline-block rounded-md bg-[#ffd84d] px-2 py-0.5 text-[10px] font-black">¥{fmtCN(upgradeQuote(s, 'pairer', 1).cost)} 解锁</span>}
              </motion.div>
            </div>

            {/* 中央 12 格木质展示垫 */}
            <div data-wood-mat="true" style={{ height: 'clamp(250px, calc(100vh - 352px), 414px)' }} className="wood-mat relative flex min-h-0 flex-1 max-w-[640px] flex-col overflow-hidden rounded-[1.8rem] p-2.5 sm:p-3">
              {/* 新手动态引导条 / 规则一句话 */}
              <div className={`mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#3b2a1e] px-3 py-1 text-[11px] font-black ${guideText ? 'bg-[#fff4cc]' : 'bg-[#ffd84d]'}`}>
                <span data-guide-banner="true">{guideText || '📌 碰一对 = 加拆 1 袋！（同色才能碰；同色同款提成×1.8；三连大满贯加拆 2 袋！）'}</span>
                {s.ordersDone >= 5 && curOrder && curOrder.pairs >= 3 && (
                  <span className="sticker-tag rounded-lg bg-[#e8503a] px-2 py-0.5 text-[11px] text-white">本单已碰 {curOrder.pairs} 次</span>
                )}
              </div>

              <div ref={boardMatRef} className="relative grid min-h-0 flex-1 grid-cols-4 grid-rows-3 gap-2 sm:gap-2.5">
                {s.board.map((b, slotIdx) => {
                  const isDraggingThis = dragVisual && dragVisual.fromSlot === slotIdx && dragVisual.fromSlot >= 0;
                  const isSelected = selectedSlot === slotIdx;

                  // 1) 拖拽悬停时的即时反馈
                  let hoverCls = '';
                  if (dragVisual && dragVisual.hoverSlot === slotIdx && dragVisual.fromSlot !== slotIdx && dragItem) {
                    if (!b) {
                      // 拖到空格：检查放下后是否能直接形成三连！
                      let formsTriple = false;
                      for (const line of BOARD_LINES) {
                        if (!line.includes(slotIdx)) continue;
                        const otherTwo = line.filter((x) => x !== slotIdx).map((sl) => s.board[sl]);
                        if (otherTwo[0] && otherTwo[1] && otherTwo[0].color === dragItem.color && otherTwo[1].color === dragItem.color) { formsTriple = true; break; }
                      }
                      hoverCls = formsTriple ? 'bg-[#fff0b8] ring-4 ring-[#e6a400]' : 'bg-[#d8f3ff] ring-2 ring-[#38bdf8]';
                    } else {
                      const rel = relationWith(dragItem, slotIdx);
                      if (rel === 'triple') hoverCls = 'bg-[#fff0b8] ring-4 ring-[#e6a400]';
                      else if (rel === 'same') hoverCls = 'bg-[#efe6ff] ring-4 ring-[#8b5cf6]';
                      else if (rel === 'color') hoverCls = 'ring-4 ring-[#2cb67d]';
                      else hoverCls = 'ring-2 ring-[#e8503a]/50';
                    }
                  }

                  // 2) 选中某只时高亮所有可碰伙伴与三连相关格
                  let selCls = '';
                  if (!hoverCls && selectedItem && selectedSlot !== slotIdx) {
                    const rel = relationWith(selectedItem, slotIdx);
                    if (rel === 'triple') selCls = 'bg-[#fff4c2] ring-4 ring-[#e6a400]';
                    else if (rel === 'same') selCls = 'bg-[#f3edff] ring-4 ring-[#8b5cf6]';
                    else if (rel === 'color') selCls = 'bg-[#e9f9f0] ring-4 ring-[#2cb67d]';
                  }

                  // 3) 听牌空位高亮（拖选了一只对应颜色的公仔时高亮它的三连落点，平时轻金虚线提示）
                  let listenCls = '';
                  if (!b && !hoverCls) {
                    const lColor = listenEmptyColor.get(slotIdx);
                    if (lColor !== undefined) {
                      if (selectedItem && selectedItem.color === lColor) listenCls = 'ring-4 ring-[#e6a400] bg-[#fff4c2]';
                      else if (!selectedItem) listenCls = 'border-2 border-dashed border-[#e0a22a] bg-[#fff6d6]/60';
                    }
                  }

                  const hintPairGlow = s.pairCount < 6 && b && pairableSlots.has(slotIdx) && !selectedItem;

                  let ringClass = 'wood-slot-empty';
                  if (hoverCls) ringClass = hoverCls;
                  else if (isSelected) ringClass = 'bg-[#ffe48a] ring-4 ring-[#e8503a]';
                  else if (selCls) ringClass = selCls;
                  else if (hintFlashing && pairableSlots.has(slotIdx)) ringClass = 'ring-4 ring-[#e8503a] bg-[#ffe9b8]';
                  else if (listenCls) ringClass = listenCls;
                  else if (hintPairGlow) ringClass = 'ring-2 ring-[#2cb67d]/70';

                  return (
                    <div
                      key={slotIdx}
                      data-slot={slotIdx}
                      className={`relative flex min-h-0 flex-col items-center justify-center overflow-hidden rounded-2xl p-1 transition ${ringClass}`}
                      style={b && hoverCls && (hoverCls.includes('ring-[#2cb67d]')) ? { background: INC_COLORS[b.color].bg } : undefined}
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
                          style={{ background: INC_COLORS[b.color].bg, borderColor: INC_COLORS[b.color].border }}
                          data-card-color={b.color}
                          className="toy-sticker-card relative flex h-full w-full cursor-grab flex-col justify-between overflow-hidden rounded-xl p-1 active:cursor-grabbing"
                          title={`${b.name}（垫在${INC_COLORS[b.color].name}衬卡上）—— 只有相同衬卡底色的公仔才能配对！`}
                        >
                          {/* 左上：许愿色小星星 / 右：稀有度 */}
                          {curOrder && b.color === curOrder.wishColor && (
                            <span className="absolute left-0.5 top-0.5 z-10 flex h-4 w-4 items-center justify-center rounded-full border border-[#3b2a1e] bg-[#ffd84d] text-[9px]" title="客人许愿的衬卡色！">★</span>
                          )}
                          <span className={`absolute right-0.5 top-0.5 z-10 rounded px-1 text-[9px] font-black ${b.rarity === 'SE' ? 'bg-[#fde047] text-[#3b2a1e]' : b.rarity === 'SP' ? 'bg-[#f472b6] text-white' : b.rarity === 'SR' ? 'bg-[#c084fc] text-white' : b.isMeme ? 'bg-[#e879f9] text-[#3b2a1e]' : 'bg-[#fffcf6] text-[#7d6b58]'}`}>
                            {b.isMeme ? '怪' : b.rarity}
                          </span>
                          <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden pt-1">
                            <img src={incImgUrl(b.id)} alt={b.name} draggable={false} className="max-h-full max-w-[86%] object-contain drop-shadow-sm" />
                          </div>
                          {/* 衬卡纸色名小字（色弱友好，不再是突兀丝带） */}
                          <div className="text-center text-[9px] font-black leading-tight" style={{ color: INC_COLORS[b.color].ink, opacity: 0.8 }}>
                            {INC_COLORS[b.color].name}
                          </div>
                        </motion.div>
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center text-xs font-bold text-[#b89d74]">
                          <span>{slotIdx + 1}</span>
                          {!hoverCls && listenEmptyColor.has(slotIdx) && (
                            <span className="mt-0.5 rounded bg-[#ffd84d]/80 px-1 text-[9px] font-black text-[#7a4d00]">3连位</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* 配对合并爆礼盒动画层 */}
                <div className="pointer-events-none absolute inset-0 z-40">
                  <AnimatePresence>
                    {merges.map((m) => (
                      <React.Fragment key={m.id}>
                        <motion.img
                          src={incImgUrl(m.idA)} alt=""
                          initial={{ left: `${m.xA}%`, top: `${m.yA}%`, scale: 1.02, opacity: 0 }}
                          animate={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0.45, opacity: [0, 1, 0] }}
                          transition={{ duration: 0.4, delay: m.delayMs / 1000, ease: 'easeInOut' }}
                          className="absolute h-16 w-16 -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-lg"
                        />
                        <motion.img
                          src={incImgUrl(m.idB)} alt=""
                          initial={{ left: `${m.xB}%`, top: `${m.yB}%`, scale: 1.02, opacity: 0 }}
                          animate={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0.45, opacity: [0, 1, 0] }}
                          transition={{ duration: 0.4, delay: m.delayMs / 1000, ease: 'easeInOut' }}
                          className="absolute h-16 w-16 -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-lg"
                        />
                        {m.kind === 'triple' && m.idC && (
                          <motion.img
                            src={incImgUrl(m.idC)} alt=""
                            initial={{ left: `${m.xC}%`, top: `${m.yC}%`, scale: 1.02, opacity: 0 }}
                            animate={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0.45, opacity: [0, 1, 0] }}
                            transition={{ duration: 0.4, delay: m.delayMs / 1000, ease: 'easeInOut' }}
                            className="absolute h-16 w-16 -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-lg"
                          />
                        )}
                        {/* 冲击光圈（三连用更大双层金环！） */}
                        <motion.div
                          initial={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0.2, opacity: 0 }}
                          animate={{ scale: m.kind === 'triple' ? [0.2, 4.2] : [0.2, 3.0], opacity: [0, 1, 0] }}
                          transition={{ duration: 0.65, delay: m.delayMs / 1000 + 0.36 }}
                          className={`absolute h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full ${m.kind === 'triple' ? 'border-[6px] border-[#ffb700] shadow-[0_0_30px_#ffd84d]' : 'border-4 border-[#ffd84d]'}`}
                        />
                        {(m.kind === 'triple' ? [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330] : [0, 45, 90, 135, 180, 225, 270, 315]).map((deg) => {
                          const rad = (deg * Math.PI) / 180;
                          const dist = m.kind === 'triple' ? 95 : 70;
                          return (
                            <span
                              key={deg}
                              className="burst-star absolute text-xl"
                              style={{
                                left: `${m.mx}%`, top: `${m.my}%`,
                                ['--dx' as string]: `${Math.cos(rad) * dist}px`,
                                ['--dy' as string]: `${Math.sin(rad) * dist}px`,
                                animationDelay: `${m.delayMs / 1000 + 0.36}s`,
                                animationFillMode: 'both',
                                color: m.kind === 'triple' ? '#f59e0b' : undefined,
                              }}
                            >✦</span>
                          );
                        })}
                        <motion.div
                          initial={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0, y: 0, opacity: 0 }}
                          animate={{ scale: m.kind === 'triple' ? [0, 1.4, 1.1] : [0, 1.2, 1], y: [-6, -26, -56], opacity: [0, 1, 1, 0] }}
                          transition={{ duration: 1.05, delay: m.delayMs / 1000 + 0.36, times: [0, 0.2, 0.75, 1] }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 text-center"
                        >
                          <div className={`${m.kind === 'triple' ? 'text-5xl' : 'text-4xl'} drop-shadow-[0_4px_6px_rgba(59,42,30,0.25)]`}>{m.kind === 'triple' ? '🏆' : '🎁'}</div>
                          <div className={`whitespace-nowrap ${m.kind === 'triple' ? 'text-2xl' : 'text-xl'} font-black`} style={{ color: m.kind === 'triple' ? '#d97706' : m.kind === 'same' ? '#7c3aed' : '#e8503a', WebkitTextStroke: '3px #fffdf8', paintOrder: 'stroke fill' }}>
                            +¥{fmtCN(m.reward)}
                          </div>
                          <div className={`mt-0.5 inline-block rounded-md border border-[#3b2a1e] px-1.5 text-[10px] font-black ${m.pairBagBonus + m.clearBonus > 0 || m.kind === 'triple' ? 'bg-[#ffd84d] text-[#3b2a1e]' : m.kind === 'same' ? 'bg-[#e5d8ff] text-[#5b21b6]' : 'bg-white text-[#3b2a1e]'}`}>
                            {m.clearBonus > 0 ? `🎉 加拆 +${m.pairBagBonus + m.clearBonus} 袋（含清台）！` : m.pairBagBonus > 0 ? (m.kind === 'triple' ? '🎉 三连加拆 +2 袋！' : m.kind === 'same' ? '同款×1.8 · 加拆+1袋' : '🎉 加拆 +1 袋！') : m.kind === 'triple' ? '🌟 三连大满贯！小费+12%' : m.kind === 'same' ? '✨ 同款×1.8（额度满）' : m.auto ? '🦾 机械手 · 提成' : '本单提成（额度满）'}
                          </div>
                        </motion.div>
                      </React.Fragment>
                    ))}
                  </AnimatePresence>

                  {/* 桌面提示飘字 */}
                  {floats.map((f) => (
                    <motion.div key={f.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: [0, 1, 1, 0], y: -32 }} transition={{ duration: 1.1 }} className="absolute z-50 -translate-x-1/2 whitespace-nowrap rounded-lg border-2 border-[#3b2a1e] bg-white px-2.5 py-0.5 text-xs font-black shadow-md" style={{ left: `${f.x}%`, top: `${f.y}%`, color: f.color }}>
                      {f.text}
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* 木桌下沿工具条 */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#6b5135]">
                <span>桌上 {boardCount}/12 只 · {curOrder ? `本单剩 ${curOrder.queue} 袋` : '正在换顾客'} · 拖不动也能点两只</span>
                <span className="rounded-lg border border-[#d8c7ad] bg-[#fffaf0] px-2 py-0.5 text-[10px] font-black text-[#7d6b58]">
                  {hasPairOnBoard ? '有对子可碰 · 同底色配对' : s.pairerLv > 0 ? '🦾 机械手值守中' : '手动拖同底色配对'}
                </span>
              </div>
            </div>
          </div>

          {/* 底部拆袋控制条 */}
          <div className="flex w-full max-w-[640px] shrink-0 flex-col items-center gap-1">
            {curOrder && curOrder.queue > 0 ? (
              <button
                data-main-action="spawn"
                onPointerDown={(e) => {
                  e.preventDefault();
                  pointerHandledRef.current = true;
                  holdingManualRef.current = true;
                  lastManualAtRef.current = performance.now();
                  manualSpawnOne();
                }}
                onPointerUp={() => { holdingManualRef.current = false; }}
                onPointerLeave={() => { holdingManualRef.current = false; }}
                onClick={() => {
                  if (pointerHandledRef.current) { pointerHandledRef.current = false; return; }
                  manualSpawnOne();
                }}
                className="sticker-btn-coral w-full shrink-0 rounded-2xl px-6 py-2.5 text-center"
              >
                <div className="text-lg font-black tracking-wide">📦 拆盲袋上桌！（本单还剩 {curOrder.queue} 袋）</div>
                <div className="text-[11px] font-bold text-[#ffe8df]">按住慢慢连拆 · 空格键也能拆 · 碰对提成先记小票，结单一起到账</div>
              </button>
            ) : curOrder ? (
              <button
                data-main-action="finish"
                onClick={flashPairableHint}
                className={`w-full shrink-0 rounded-2xl px-6 py-2.5 text-center ${hasPairOnBoard ? 'sticker-btn-cream' : 'sticker-btn-mint'}`}
              >
                <div className="text-lg font-black tracking-wide">
                  {hasPairOnBoard ? '🖐 本单袋已拆完！去碰掉桌上剩余对子' : '🎁 正在给客人打包发货…'}
                </div>
                <div className={`text-[11px] font-bold ${hasPairOnBoard ? 'text-[#6b4a1b]' : 'text-[#e6fff3]'}`}>
                  {hasPairOnBoard ? '（点我高亮对子位置）只有同底色能碰 · 买「配对机械手」自动碰' : '结单报酬马上到账，下一位顾客马上入座！'}
                </div>
              </button>
            ) : (
              <button
                data-main-action="next"
                onClick={() => {
                  sRef.current.orderCooldownUntil = 0;
                  ensureCurrentOrder(sRef.current, Date.now());
                  liveSfx.click();
                  commit();
                }}
                className="sticker-btn-cream w-full shrink-0 rounded-2xl px-6 py-2.5 text-center"
              >
                <div className="text-lg font-black tracking-wide">⏭ 迎接下一位顾客（也可点上方空格键）</div>
                <div className="text-[11px] font-bold text-[#6b4a1b]">
                  上一单小票展示中（剩 {Math.max(0, (s.orderCooldownUntil - Date.now()) / 1000).toFixed(1)} 秒）· 想快点就点我直接接单
                </div>
              </button>
            )}
            <div className="flex items-center gap-1.5 text-[11px] font-black text-[#5b4329]">
              <img src={incBoxUrl(s.seriesId)} alt="" className="h-6 w-6 object-contain" />
              当前货盘：{curSeries.name}（袋价基准 ¥{curSeries.packPrice}）· 点右上角「换货盘」切换下批新客套餐
            </div>
          </div>
        </main>

        {/* 右栏：下一步目标 / 私藏展柜 / 分店 / 战绩 */}
        <aside className="flex w-full flex-col gap-3 overflow-y-auto lg:w-[304px]" style={{ scrollbarWidth: 'none' }}>
          <div className="sticker-panel rounded-3xl bg-[#fff8dc] p-4">
            <div className="flex items-center justify-between text-xs font-black">
              <span>🎯 下一步做什么？</span>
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
              <div className="mt-2 text-sm font-black text-[#2b8a67]">🏆 全部目标达成！继续扩张分店与全图鉴吧！</div>
            )}
          </div>

          {/* 私藏展柜（挪到右栏，界面更干净） */}
          <div className="sticker-panel rounded-3xl p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
              <span className="font-black">🖼 私藏展柜 <span className="text-[10px] font-bold text-[#8c7a63]">（{shelfGroup.count}/{shelfGroup.cap}）</span></span>
              <span className="sticker-tag rounded-md bg-[#bfead7] px-2 py-0.5 text-[11px] font-black">每秒租金 +¥{fmtCN(shelfPS)}</span>
            </div>
            <div className="mt-2 grid grid-cols-6 gap-1.5">
              {Array.from({ length: 12 }).map((_, i) => {
                const it = shelfGroup.items[i];
                return it ? (
                  <button key={i} onClick={() => setInspectId(it.id)} className="sticker-tag relative flex h-10 items-center justify-center rounded-lg bg-[#f6efe3] hover:-translate-y-0.5 transition">
                    <img src={incImgUrl(it.id)} alt="" className="h-8 w-8 object-contain drop-shadow-sm" loading="lazy" />
                  </button>
                ) : <div key={i} className="flex h-10 items-center justify-center rounded-lg border-2 border-dashed border-[#d6c3a3] text-[9px] text-[#b3a086]">空</div>;
              })}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] font-bold text-[#8c7a63]">
              <span className="truncate">自动摆最好的宝贝收租 · 点图放大</span>
              {shelfGroup.synergyText && <span className="shrink-0 whitespace-nowrap rounded border border-[#3b2a1e] bg-[#f8d7f3] px-1.5 text-[#3b2a1e]">{shelfGroup.synergyText}</span>}
            </div>
          </div>

          <div className="sticker-panel rounded-3xl bg-[#ffeef5] p-4">
            <div className="flex items-center justify-between text-xs font-black">
              <span>🏪 连锁分店扩张</span>
              <span className="sticker-tag rounded bg-white px-1.5 py-0.5 text-[10px]">已开 {s.branches} 家</span>
            </div>
            <p className="mt-1.5 text-xs font-bold leading-relaxed text-[#6b5135]">
              开下一家分店，<b className="text-[#e8503a]">全场所有收益永久 ×2</b>！图鉴、装修、机器技能全部保留不重来。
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
              <span>📦 最近开到</span>
              <span className="text-[10px] text-[#8c7a63]">累计配对 {s.pairCount} 对</span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {recentOut.length === 0 ? (
                <div className="col-span-6 py-1 text-center text-xs font-bold text-[#a38e72]">点下方红按钮开始拆第一单～</div>
              ) : (
                recentOut.map((id, i) => (
                  <button key={`${id}-${i}`} onClick={() => setInspectId(id)} className="sticker-tag aspect-square overflow-hidden rounded-lg bg-[#f6efe3] p-0.5 hover:scale-105 transition">
                    <img src={incImgUrl(id)} alt="" className="h-full w-full object-contain" loading="lazy" />
                  </button>
                ))
              )}
            </div>
            <p className="mt-2 text-center text-[10px] font-bold text-[#8c7a63]">💤 挂机或离线都在赚钱，回来领收益！</p>
          </div>
        </aside>
      </div>

      {/* 顶部喜报横幅 */}
      <div className="pointer-events-none fixed left-1/2 top-[72px] z-[90] w-full max-w-xl -translate-x-1/2 px-4">
        <AnimatePresence>
          {banner && (
            <motion.div key={banner.id} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className={`sticker-tag whitespace-nowrap overflow-hidden text-ellipsis rounded-2xl px-4 py-2 text-center text-sm font-black ${banner.tone === 'green' ? 'bg-[#2cb67d] text-white' : banner.tone === 'coral' ? 'bg-[#e8503a] text-white' : 'bg-[#ffd84d] text-[#3b2a1e]'}`}>
              {banner.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 拖拽跟手浮层公仔卡（衬卡底色背景） */}
      {dragVisual && (
        <div className="pointer-events-none fixed z-[160]" style={{ left: dragVisual.x - 52, top: dragVisual.y - 116, width: 104, height: 110 }}>
          <div className="toy-sticker-card flex h-full w-full flex-col justify-between overflow-hidden rounded-xl p-1 ring-4 ring-[#ffd84d]" style={{ background: INC_COLORS[dragVisual.color].bg, borderColor: INC_COLORS[dragVisual.color].border, boxShadow: '8px 14px 0 rgba(59,42,30,0.28)', transform: 'rotate(-5deg)' }}>
            <div className="flex flex-1 items-center justify-center p-1">
              <img src={incImgUrl(dragVisual.id)} alt="" className="h-16 w-16 object-contain" draggable={false} />
            </div>
            <div className="text-center text-[10px] font-black" style={{ color: INC_COLORS[dragVisual.color].ink }}>
              {INC_COLORS[dragVisual.color].name}
            </div>
          </div>
        </div>
      )}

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
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-[#3b2a1e]/45 p-4 backdrop-blur-[2px]" onClick={(e) => { if (e.target === e.currentTarget) setShopOpen(false); }}>
            <div className="sticker-panel max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-3xl p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black">🛍 换一盘盲袋货盘</h3>
                  <p className="mt-0.5 text-xs font-bold text-[#7d6b58]">切换后，<b>后面新排到的顾客</b>开始点这个系列的套餐（正在做的这单不受影响）。</p>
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
                          <div className="text-xs font-bold text-[#7d6b58]">单袋基准 ¥{fmtCN(m.packPrice)}</div>
                        </div>
                      </div>
                      {unlocked ? (
                        <button onClick={() => { sRef.current.seriesId = m.id; liveSfx.click(); commit(); setShopOpen(false); }} className={`mt-3 w-full rounded-xl py-2 text-xs font-black ${cur ? 'sticker-btn-cream' : 'sticker-btn-mint'}`}>
                          {cur ? '✓ 当前货盘' : '切换到此货盘'}
                        </button>
                      ) : (
                        <button
                          disabled={s.cash < m.unlockCost}
                          onClick={() => { if (unlockSeries(sRef.current, m.id)) { liveSfx.se(); showBanner(`🎉 解锁「${m.name}」！后续新订单按新货盘算钱！`, 'green'); commit(); setShopOpen(false); } }}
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

        {/* 设置弹窗 */}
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
                <button onClick={() => { setSettingsOpen(false); setShowRoute(true); }} className="sticker-btn-cream w-full rounded-xl px-4 py-3">查看排单与玩法说明</button>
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
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black">📌 一分钟搞懂「顾客排单对对碰」</h3>
                <button onClick={() => setShowRoute(false)} className="sticker-btn h-8 w-8 rounded-lg">×</button>
              </div>
              <p className="mt-3">1️⃣ <b>顾客排单</b>：每位客人买一个盲袋套餐（如「拍 1 拆 8」）并<b>许愿一种衬卡色</b>。小票显示当前还有多少袋待拆，后面还有顾客排队。</p>
              <p className="mt-2">2️⃣ <b>核心循环：碰一对，加拆 1 袋！</b>把两只<b>同衬卡底色</b>的公仔碰掉（拖一起或点两只）→ 小票上的「待拆盲袋」立刻 <b>+1 袋</b> → 继续把这些袋子拆出来摆上桌接着碰！直到<b>待拆袋清零且桌上没有同色对子</b>，才结单发货给客人！</p>
              <p className="mt-2">3️⃣ <b>三种加袋来源（共用每单额度池）</b>：碰一对 <b>+1 袋</b>、拆中客人许愿色 <b>+1 袋</b>、桌面碰光「清台」<b>+3 袋</b>。每单有「加拆上限」（例如拍 1 拆 8 最多加拆 16 袋，一单封顶 24 袋）：所以非酋可能只拆 10 袋，欧皇能连碰连拆滚到 20 多袋！额度用完后再碰只给提成，不再加袋。</p>
              <p className="mt-2">4️⃣ <b>牌型奖励</b>：只有<b>同底色</b>才能碰（异色再像也不能碰）；同底色且是<b>同一款公仔</b>（紫框提示）提成 ×1.8；横/竖/斜<b>连续 3 格同底色</b>触发<b>三连大满贯</b>：一次消 3 只、<b>加拆 2 袋</b>、高倍提成还加本单小费！</p>
              <p className="mt-2">5️⃣ <b>钱与放置</b>：碰对提成和小费先记在小票上，结单发货时一次性打进小金库。买「配对机械手」自动帮你碰对加拆，买「自动拆袋机」自动把队列里的袋子拆开上桌，完全挂机看对碰！</p>
              <button onClick={() => setShowRoute(false)} className="sticker-btn-coral mt-4 w-full rounded-xl py-2 font-black">明白啦！</button>
            </div>
          </div>
        )}

        {/* 离线收益结算 */}
        {offlineReport && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center bg-[#3b2a1e]/55 p-4 backdrop-blur-[2px]">
            <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="sticker-panel w-full max-w-md rounded-3xl bg-[#fcf8f0] p-8 text-center">
              <div className="text-5xl">💤🧸</div>
              <h3 className="mt-3 text-2xl font-black">老板，欢迎回来！</h3>
              <p className="mt-2 text-sm font-bold text-[#7d6b58]">你不在的 <b className="text-[#3b2a1e]">{Math.floor(offlineReport.seconds / 60)} 分钟</b> 里，店里一直在帮你接客营业（按 85% 结算）：</p>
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
