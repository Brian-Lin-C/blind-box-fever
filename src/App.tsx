import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Settings, Store, Sparkles, X, Palette } from 'lucide-react';
import { TOY_MAP } from './game/data';

import { INC_SERIES, INC_SERIES_MAP, INC_COLORS, incThumbUrl, incBoxUrl, machineImg, fmtCN, MEME_ITEMS } from './inc/data';
import {
  createIncState, loadIncState, saveIncState, spawnBag, pairSlots, autoPairOnce, findPairOnBoard,
  buyUpgrade, upgradeQuote, UPGRADE_DEFS, UPGRADE_MAX_LV, levelOf, unlockSeries, canUnlockSeries, branchCost, buyBranch,
  applyOffline, checkMilestones, ensureCurrentOrder, tryFinishOrder, orderEstimatedTotal,
  autoRate, pairerInterval, totalIncomePerSec, shelfIncomePerSec, getShelfSlots,
  INC_MILESTONES, branchMult, BOARD_SLOTS, INC_SAVE_KEY, canPairItems, BOARD_LINES, orderShowcaseBonus,
  autoBagsPerAction, mechanicalActionsPerTurn, armSmartStep, isUpgradeUnlocked, UPGRADE_UNLOCK_MANAGER_LV, MAX_BRANCHES,
  upgradeEffectInfo, checkManagerPromotions, makeOrderFromPreview, managerMult, tickQueueHeat, managerProgressToNext, upgradeCountForNextManagerLevel,
  fameProgress, fameTierInfo, FAME_PER_RARITY,
  maxEnergy, energyRegenPerSec, energyReserveForMachine, regenEnergy, seEnergyRecover, energyCostPerBag, stateYieldMult,
  tryRhythmHit, tryBellEnergy, tryArmAutoBell, bellChainInfo, ensureBellChainForTutorial, rhythmGainPreview,
} from './inc/engine';
import type { IncState, SpawnResult, UpgradeKey, PairResult } from './inc/types';
import { haptic } from './inc/haptics';
import { liveSfx } from './live/sfx';
import { DexModal } from './live/components/DexModal';
import { TutorialGuide, type GuideStepView } from './components/TutorialGuide';
import { RhythmMiniGame } from './components/RhythmMiniGame';
import { InspectModal } from './live/components/InspectModal';
import { RoomDecorModal } from './components/RoomDecorModal';
import { buyRoomDecor, equipRoomDecor, equippedRoomDecor, roomDecorBonusPct, ROOM_DECOR_MAP } from './inc/roomDecor';
import { DecorCelebrationFx } from './components/DecorCelebrationFx';
import { RevealOverlay, type RevealPayload } from './live/components/RevealOverlay';
import type { DropItem } from './live/types';
import type { SeriesId } from './game/types';

const BELL_CHAIN_TIP = '碰后拍铃口诀「黄条快拍，绿条再碰」：碰一对后黄条亮起（3 秒拍铃窗），快拍铃回 +3 体力（拍铃不延时，黄条变绿条）；变绿条后若仍在原 3 秒内，再手动碰一对才会延时并把下一拍升为 +6！超 3 秒未再碰断链重来。';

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

/** 已空闲预加载过的缩略图 URL 集合（全局只预载一次，不重复占用网络） */
const thumbPreloadedSet = new Set<string>();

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
  const lastPassiveFlushRef = useRef(0); // 被动数值（活力/店租/热度）的 UI 刷新节流时间戳
  const wasModalOpenRef = useRef(false); // 弹窗期间暂停被动 UI 刷新，关弹窗后一次性补齐

  const [offlineReport, setOfflineReport] = useState<{ seconds: number; gain: number } | null>(() => (window as unknown as { __offInit?: { seconds: number; gain: number } }).__offInit || null);
  const [buyMode, setBuyMode] = useState<1 | 10 | 'max'>(1);
  const [dexOpen, setDexOpen] = useState<'normal' | 'meme' | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [decorOpen, setDecorOpen] = useState(false);
  const [decorBurst, setDecorBurst] = useState<{ id: number; name: string; bonusPct: number } | null>(null);
  const decorBurstTimerRef = useRef<number | null>(null);
  useEffect(() => () => { if (decorBurstTimerRef.current) window.clearTimeout(decorBurstTimerRef.current); }, []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [inspectList, setInspectList] = useState<string[] | undefined>(undefined);
  const closeInspect = useCallback(() => setInspectId(null), []);
  const handleDexInspect = useCallback((id: string, ids?: string[]) => {
    setInspectList(ids);
    setInspectId(id);
  }, []);
  const openSingleInspect = useCallback((id: string, ids?: string[]) => {
    setInspectList(ids && ids.length > 1 ? ids : undefined);
    setInspectId(id);
  }, []);
  const [reveal, setReveal] = useState<RevealPayload | null>(null);
  const [showRoute, setShowRoute] = useState(false);

  // 视觉与交互状态
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [rhythmOpen, setRhythmOpen] = useState(false);
  const [bellGain, setBellGain] = useState<{ gain: number; tick: number } | null>(null);
  const bellStreakRef = useRef(0); // 连续保持 +6 档连携的次数（驱动音效升调，纯表现层）
  const [dragVisual, setDragVisual] = useState<DragVisual | null>(null);
  const [merges, setMerges] = useState<MergeFx[]>([]);
  const [floats, setFloats] = useState<FloatItem[]>([]);
  const [banner, setBanner] = useState<BannerItem | null>(null);
  const [armSwing, setArmSwing] = useState(0);
  const [recentOut, setRecentOut] = useState<string[]>([]);
  const [displayCash, setDisplayCash] = useState(state.cash);
  const [pairHintUntil, setPairHintUntil] = useState(0);
  const [bagAddedNotice, setBagAddedNotice] = useState<{ id: number; count: number; reason: string } | null>(null);
  const [danmaku, setDanmaku] = useState<{ id: number; text: string; gold?: boolean }[]>([
    { id: 1, text: '🔴 直播对对碰开张啦，围观老板拆盲袋！', gold: true },
    { id: 2, text: '前排蹲一个隐藏款上展示架～' },
    { id: 3, text: '许愿色中了记得敲铃！' },
  ]);
  const [viewers, setViewers] = useState(1680);
  const [bellFx, setBellFx] = useState<{ tick: number; showRing: boolean }>({ tick: 0, showRing: false });
  const [flyRare, setFlyRare] = useState<{ id: number; itemId: string; rarity: string }[]>([]);
  const [upFlash, setUpFlash] = useState<{ key: string; id: number } | null>(null);
  const pushDanmaku = useCallback((text: string, gold = false) => {
    const id = Date.now() + Math.random();
    setDanmaku((prev) => [...prev.slice(-3), { id, text, gold }]);
  }, []);

  const triggerBellRing = useCallback((showRing = true) => {
    setBellFx((prev) => ({ tick: prev.tick + 1, showRing }));
  }, []);

  const [tutorialStep, setTutorialStep] = useState<number>(() => (state.tutorialDone ? 99 : 0));
  const [branchOpen, setBranchOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1280 : true));
  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 1280);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const tutBaseRef = useRef({ pairCount: 0, ordersDone: 0, bellGainAt: 0 });

  const startTutorial = useCallback(() => {
    const s = sRef.current;
    // 给玩家一个干净的第 1 单练习场（保留图鉴/永久升级等收藏，只重置当前订单与桌面，保底现金够体验买机械手）
    const prev = { name: '草莓奶冻', avatar: '🍓', tierIdx: 1, seriesId: 'forest' as const, heat: 1 };
    s.currentOrder = makeOrderFromPreview(s, prev, 0);
    s.board = Array(12).fill(null);
    s.showcase = [];
    s.lastOrderSummary = null;
    s.orderCooldownUntil = 0;
    s.seriesId = 'forest';
    s.preferSeriesId = 'all';
    if (s.cash < 300) s.cash = 300;
    s.energy = maxEnergy(s);
    s.lastEnergyAt = Date.now();
    s.tutorialDone = false;
    tutBaseRef.current = { pairCount: s.pairCount, ordersDone: s.ordersDone, bellGainAt: s.bellChainLastGainAt || 0 };
    setDexOpen(null); setShopOpen(false); setDecorOpen(false); setSettingsOpen(false); setInspectId(null); setShowRoute(false); setBranchOpen(false);
    setTutorialStep(0);
    saveIncState(s);
    commit();
  }, [commit]);

  const finishTutorial = useCallback(() => {
    sRef.current.tutorialDone = true;
    saveIncState(sRef.current);
    setTutorialStep(99);
    commit();
    if (window.innerWidth < 1024) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [commit]);

  const modalOpenRef = useRef(false);
  modalOpenRef.current = dexOpen !== null || shopOpen || decorOpen || settingsOpen || inspectId !== null || reveal !== null || offlineReport !== null || showRoute;

  const holdingManualRef = useRef(false);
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
    setFloats((prev) => [...prev.slice(-8), { id, text, color, x, y, big }]);
    window.setTimeout(() => setFloats((prev) => prev.filter((f) => f.id !== id)), big ? 2700 : 2100);
  }, []);

  const bannerQueueRef = useRef<{ id: number; text: string; tone: 'gold' | 'green' | 'coral' }[]>([]);
  const bannerUntilRef = useRef(0);
  const showBanner = useCallback((text: string, tone: 'gold' | 'green' | 'coral' = 'gold') => {
    bannerQueueRef.current.push({ id: Date.now() + Math.random(), text, tone });
    if (bannerQueueRef.current.length > 4) bannerQueueRef.current.shift();
  }, []);
  useEffect(() => {
    const t = window.setInterval(() => {
      if (Date.now() < bannerUntilRef.current) return;
      const next = bannerQueueRef.current.shift();
      if (next) {
        bannerUntilRef.current = Date.now() + 4800; // 每条完整展示 4.8 秒再切下一条
        setBanner(next);
      } else {
        setBanner((cur) => (cur ? null : cur));
      }
    }, 200);
    return () => window.clearInterval(t);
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
    window.setTimeout(() => setMerges((prev) => prev.filter((m) => m.id !== id)), 1950 + delayMs);
  }, []);

  const playPairSuccess = useCallback((res: PairResult, isAuto: boolean, delayMs = 0) => {
    if (!res.ok) return;
    lastPairAtRef.current = Date.now();
    comboRef.current = res.combo;
    if (res.kind === 'triple') {
      // 三连大满贯：三声递进铃音 + 收钱音，爽感拉满！
      pushDanmaku('🌟 三连大满贯！直播间沸腾了！', true);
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
        triggerBellRing(true);
        const lines = ['叮！又加一袋！', '这也能碰？老板继续欧！', '主播别停，接着拆！', '这手气我服了', '老板大气！'];
        pushDanmaku(lines[Math.floor(Math.random() * lines.length)], true);
        setViewers((v) => v + Math.floor(120 + Math.random() * 600));
      }, delayMs + 360);
      window.setTimeout(() => {
        setBagAddedNotice((cur) => (cur && cur.id === noticeId ? null : cur));
      }, delayMs + 2700);
      if (res.clearBonus) {
        window.setTimeout(() => pushFloat(`✨ 清台！加拆 +${res.clearBonus} 袋！`, '#e8503a', 50, 28, true), delayMs + 350);
      }
    }
  }, [pushMergeAnim, pushFloat, pushDanmaku, triggerBellRing]);

  const doPairSlots = useCallback((a: number, b: number, isAuto: boolean) => {
    const s = sRef.current;
    const res = pairSlots(s, a, b, comboRef.current, isAuto);
    if (res.ok) {
      if (!isAuto) {
        // 手动碰对震动：三连最重、连击次之、普通对子轻快一下；自动机械手不震
        if (res.kind === 'triple') haptic(s, [24, 30, 34]);
        else if (res.combo >= 3) haptic(s, [14, 20, 18]);
        else haptic(s, 16);
      }
      if (!isAuto && s.tutorialDone && !(s.milestonesClaimed || []).includes('tip_bell_chain')) {
        s.milestonesClaimed = [...(s.milestonesClaimed || []), 'tip_bell_chain'];
        showBanner('🔔 新连携：碰后 3 秒内拍铃回 +3（不延时），原窗内再碰一对才延时升 +6！', 'gold');
      }
      playPairSuccess(res, isAuto);
      checkMilestonesSafe(s);
      commit();
    }
    return res;
  }, [commit, playPairSuccess, showBanner]);

  const handleBuyUpgrade = useCallback((key: UpgradeKey, mode: 1 | 10 | 'max') => {
    const s = sRef.current;
    if (!buyUpgrade(s, key, mode)) return false;
    haptic(s, 14);
    liveSfx.upgrade();
    const fid = Date.now() + Math.random();
    setUpFlash({ key, id: fid });
    window.setTimeout(() => setUpFlash((cur) => (cur && cur.id === fid ? null : cur)), 700);

    const promos = checkManagerPromotions(s);
    for (const p of promos) {
      liveSfx.se();
      const unlockText = p.unlockedNames.length > 0 ? ` · 解锁新升级【${p.unlockedNames.join('】【')}】` : '';
      showBanner(`🎙 主播晋升 Lv.${p.level}！全店收益累计 +${(p.level - 1) * 15}% · 晋升礼金 +¥${fmtCN(p.gift)}${unlockText}`, 'green');
      pushDanmaku(`🎙 主播升到 Lv.${p.level} 啦！全场收益暴涨！`, true);
      setViewers((v) => v + 3000 * p.level);
    }
    checkMilestonesSafe(s);
    saveIncState(s);
    commit();
    return true;
  }, [commit, pushDanmaku, showBanner]);

  function checkMilestonesSafe(s: IncState) {
    const newly = checkMilestones(s);
    if (newly.length > 0) {
      liveSfx.upgrade();
      for (const m of newly) showBanner(`🏆 达成目标「${m.title}」奖励 +¥${fmtCN(m.reward)}`, 'green');
    }
  }

  const handleSpawnVisual = useCallback((res: SpawnResult) => {
    if (res.boardFull) {
      pushFloat('垫纸满啦！先碰掉同色腾位置', '#e8503a', 50, 40, true);
      return;
    }
    if (res.outOfQueue || (!res.placed && !res.onShowcase)) return;
    setRecentOut((prev) => [res.id, ...prev].slice(0, 6));

    // 高货（SR/SP/SE/名场面）套上透明座飞上亚克力展示架，给直播间观众看！
    if (res.onShowcase) {
      liveSfx.sr();
      triggerBellRing(true);
      const fid = Date.now() + Math.random();
      setFlyRare((prev) => [...prev, { id: fid, itemId: res.id, rarity: res.rarity }]);
      window.setTimeout(() => setFlyRare((prev) => prev.filter((x) => x.id !== fid)), 720);
      const bump = res.rarity === 'SE' ? 26000 : res.rarity === 'SP' ? 8000 : 1500;
      setViewers((v) => v + bump + Math.floor(Math.random() * 500));
      if (res.fameGain && res.fameGain > 0) {
        pushFloat(`🔥 人气 +${res.fameGain}`, res.rarity === 'SE' || res.rarity === 'SP' ? '#e8503a' : '#b45309', 50, 26, res.rarity !== 'SR');
      }
      if (res.fameTierUpTitle) {
        const upInfo = fameTierInfo(sRef.current);
        liveSfx.se();
        window.setTimeout(() => liveSfx.bell(9, true), 180);
        showBanner(`🔥 直播间人气升至「${upInfo.title}」！${upInfo.unlockText}`, 'green');
        pushDanmaku(`🎉 人气突破「${upInfo.title}」！大单豪客涌进来了！`, true);
        setViewers((v) => v + 2500 * (upInfo.tier || 1));
      }
      if (res.rarity === 'SE' && res.energyGain) {
        pushFloat(`⚡ 活力 +${res.energyGain} 超充回血！`, '#d97706', 50, 40, true);
        pushDanmaku(`🔋 大隐藏回能 +${res.energyGain}！活力拉满继续狂拆！`, true);
      }
      if (res.rarity === 'SE') {
        showBanner(`👑 大隐藏「${res.name}」炸场！人气 +${res.fameGain || FAME_PER_RARITY.SE} · ⚡活力 +${res.energyGain || seEnergyRecover(sRef.current)} 超充！`, 'gold');
        pushDanmaku('卧槽大隐藏！！老板大气刷起来！', true);
        pushDanmaku('这单人气直接起飞，后面大单要来！', true);
      } else if (res.rarity === 'SP') {
        showBanner(`🌸 小隐藏「${res.name}」上架！人气 +${res.fameGain || FAME_PER_RARITY.SP}，大单顾客在路上了～`, 'gold');
        pushDanmaku('小隐藏上展示架！人气暴涨吸吸欧气！', true);
      } else if (res.rarity === 'SR') {
        pushDanmaku(`哇！SR「${res.name}」摆上展示架～`);
      } else {
        pushDanmaku(`哈哈哈这离谱款「${res.name}」也上架展示！`);
      }
      if ((res.rarity === 'SE' || res.rarity === 'SP') && sRef.current.settings.showHiddenModal && Date.now() - lastRevealAtRef.current > 3000 && !modalOpenRef.current) {
        lastRevealAtRef.current = Date.now();
        const P = INC_SERIES_MAP[sRef.current.currentOrder?.seriesId || sRef.current.seriesId].packPrice;
        const d: DropItem = { id: res.id, name: res.name, isMeme: false, color: res.color, rarity: res.rarity as DropItem['rarity'], qIdx: res.qIdx, baseSell: Math.round(P * (res.rarity === 'SE' ? 38 : 11)), shardBase: 0 };
        setReveal({ drop: d });
      }
      return;
    }

    if (res.wishHit) {
      const now = Date.now();
      triggerBellRing(true);
      if (now - lastWishFxAtRef.current > 900) {
        lastWishFxAtRef.current = now;
        pushFloat(res.bonusAdded ? '🌟 中许愿+1袋' : '🌟 许愿色', '#d97706', 50, 16, true);
        liveSfx.bell(7, true);
        pushDanmaku('许愿色欧中！叮铃加拆！', true);
      }
    } else if (Math.random() < 0.12) {
      const chat = ['这袋颜色不错', '看看下一袋啥色', '九宫格快摆满啦', '主播手速稳'];
      pushDanmaku(chat[Math.floor(Math.random() * chat.length)]);
    }
  }, [pushFloat, pushDanmaku, showBanner, triggerBellRing]);

  // 手动拆一袋
  const lastNoEnergyToastRef = useRef(0);
  const manualSpawnOne = useCallback(() => {
    const s = sRef.current;
    ensureCurrentOrder(s);
    if (!s.currentOrder || s.currentOrder.queue <= 0) return false;
    regenEnergy(s, Date.now());
    if (s.energy < maxEnergy(s) * 0.5) {
      const now = Date.now();
      if (now - lastNoEnergyToastRef.current > 2600) {
        lastNoEnergyToastRef.current = now;
        pushFloat(`🔋 活力偏低效率打折 · 大隐藏+${seEnergyRecover(s)}超充！`, '#b45309', 50, 30, false);
      }
    }
    liveSfx.unlockAudio();
    liveSfx.rip(Math.floor(Math.random() * 5));
    const res = spawnBag(s);
    if (res.placed || res.onShowcase) {
      // 仅手动拆袋震动：普通款极轻，SR/怪款中等，小隐藏双跳，大隐藏三拍重锤；自动拆袋机不震
      if (res.rarity === 'SE') haptic(s, [38, 35, 65]);
      else if (res.rarity === 'SP') haptic(s, [22, 24, 30]);
      else if (res.rarity === 'SR' || res.isMeme) haptic(s, 22);
      else haptic(s, 9);
    }
    handleSpawnVisual(res);
    commit();
    return res.placed || !!res.onShowcase;
  }, [commit, handleSpawnVisual, pushFloat]);

  // 引导进度自动推进（7 步：拆袋 -> 碰对 -> 实操拍铃连携 -> 高货人气 -> 首单发货 -> 买机械手 -> 毕业总结；绝不卡死）
  useEffect(() => {
    const s = state;
    if (s.tutorialDone) return;
    if (tutorialStep === 0) {
      if (s.currentOrder && s.currentOrder.opened >= 3) {
        tutBaseRef.current.pairCount = s.pairCount;
        setTutorialStep(1);
      }
    } else if (tutorialStep === 1) {
      if (s.pairCount > tutBaseRef.current.pairCount) {
        s.bellChainTier = 1;
        s.bellChainReady = true;
        s.bellChainUntil = Date.now() + 3000;
        tutBaseRef.current.bellGainAt = s.bellChainLastGainAt || 0;
        setTutorialStep(2);
        commit();
      }
    } else if (tutorialStep === 2) {
      ensureBellChainForTutorial(sRef.current, Date.now());
      if ((s.bellChainLastGainAt || 0) > (tutBaseRef.current.bellGainAt || 0)) {
        tutBaseRef.current.ordersDone = s.ordersDone;
        setTutorialStep(3);
        commit();
      }
    } else if (tutorialStep === 4) {
      if (s.ordersDone > tutBaseRef.current.ordersDone) {
        if (s.cash < 220) s.cash = 220;
        liveSfx.se();
        showBanner('🎉 第一桶金到手！升级工坊开张啦～', 'green');
        setTutorialStep(5);
        commit();
      }
    } else if (tutorialStep === 5) {
      if (s.pairerLv >= 1) setTutorialStep(6);
    }
  }, [state, tutorialStep, commit, showBanner]);

  const [, forceTick] = useState(0);


  // 自动挂机主循环
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nowPerf = performance.now();
      const nowMs = Date.now();
      const dt = Math.min(0.25, (nowPerf - lastTickRef.current) / 1000);
      lastTickRef.current = nowPerf;
      const s = sRef.current;
      let dirty = false;
      const ordRefBefore = s.currentOrder, bagsBefore = s.lifetimeBags, pairsBefore = s.pairCount, doneBefore = s.ordersDone;

      // 到点自动接下一单顾客（排单制：换人本身自动衔接）
      if (!s.currentOrder && nowMs >= s.orderCooldownUntil) {
        ensureCurrentOrder(s, nowMs);
        dirty = true;
      }

      // 弹窗打开时强制清除按住连拆标记，防止关弹窗后还在自动拆
      if (modalOpenRef.current && holdingManualRef.current) holdingManualRef.current = false;
      // 手动按住慢慢连拆（0.85s 一袋，看清每一只公仔再碰）
      if (holdingManualRef.current && !modalOpenRef.current) {
        if (nowPerf - lastManualAtRef.current >= 850) {
          lastManualAtRef.current = nowPerf;
          if (manualSpawnOne()) dirty = true;
        }
      }

      // 弹窗打开时机器先歇口气，回来状态不乱
      if (regenEnergy(s, nowMs)) dirty = true; // 活力按真实时间持续回复
      if (!modalOpenRef.current && s.currentOrder) {
        // 自动拆袋机：按当前等级速度线性拆袋（每次 1 袋）
        if (s.autoLv > 0) {
          spawnAccRef.current += autoRate(s) * dt;
          let turns = 0;
          while (spawnAccRef.current >= 1 && turns < 4) {
            spawnAccRef.current -= 1;
            turns++;
            const perTurn = autoBagsPerAction(s);
            let did = false;
            for (let k = 0; k < perTurn; k++) {
              const res = spawnBag(s, undefined, true); // 自动机走省电储备规则
              if (res.placed) {
                did = true;
                if (k === perTurn - 1 || res.wishHit) handleSpawnVisual(res);
                else setRecentOut((prev) => [res.id, ...prev].slice(0, 6));
              } else if (res.onShowcase) {
                did = true;
                handleSpawnVisual(res);
              } else break;
            }
            if (!did) { spawnAccRef.current = 0; break; }
            dirty = true;
          }
        }

        // 配对机械手：智能碰对 + Lv.3 自动摆阵挪公仔 + Lv.10 双爪一次两步！
        if (s.pairerLv > 0) {
          pairAccRef.current += dt;
          const interval = pairerInterval(s);
          if (pairAccRef.current >= interval) {
            const turns = mechanicalActionsPerTurn(s);
            let acted = false;
            for (let t = 0; t < turns; t++) {
              const step = armSmartStep(s, comboRef.current);
              if (!step) break;
              acted = true;
              if (step.type === 'pair') {
                playPairSuccess(step.res, true);
                // Lv.5 解锁自动拍铃：机械手碰对后自动拍铃回 +3 普通桶（不动玩家黄绿条窗口，满桶不拍，不震手机）
                const ab = tryArmAutoBell(s, nowMs);
                if (ab.ok && ab.gain > 0) {
                  triggerBellRing(false);
                  liveSfx.bell(7, true);
                  pushFloat(`🔔 自动拍铃 +${ab.gain}⚡`, '#166b46', 50 + (Math.random() * 12 - 6), 14, false);
                }
              } else {
                liveSfx.click();
                pushFloat('🦾 机械手摆阵凑三连！', '#7c3aed', 50, 24, true);
                pushDanmaku('🦾 哇机械手还会自己摆位置凑三连？！');
              }
              dirty = true;
            }
            pairAccRef.current = acted ? 0 : interval * 0.5; // 做完动作重新计时；桌上暂时没活干保留半拍，落新袋后快速接上，不空睡一整轮
          }
        }
      }

      if (tickQueueHeat(s, dt)) dirty = true;

      if (comboRef.current > 0 && nowMs - lastPairAtRef.current > 5000) comboRef.current = 0;

      // 结单检测（本单拆完 + 桌上无对 + 缓冲结束）
      const sum = tryFinishOrder(s, nowMs);
      if (sum) {
        if (sum.critMult > 1) {
          liveSfx.se();
          window.setTimeout(() => liveSfx.coin(), 200);
          showBanner(`🔥 金主打赏暴击 ×${sum.critMult}！本单收入暴涨至 +¥${fmtCN(sum.total)}！`, 'gold');
          pushDanmaku(`🔥 卧槽金主暴击 ×${sum.critMult}！老板大气！`, true);
          setViewers((v) => v + 5000);
        } else {
          liveSfx.bell(6, true);
          window.setTimeout(() => liveSfx.coin(), 220);
        }
        setViewers((v) => v + Math.floor(300 + Math.random() * 1200));
        const doneLines = ['恭喜老板喜提包裹！', `这单带走 ${sum.bags} 只，太值了！`, '展示架清空，下一位快开！', '吸吸这单欧气！'];
        pushDanmaku(doneLines[Math.floor(Math.random() * doneLines.length)], true);
        checkMilestonesSafe(s); // 里程碑达成横幅保留，普通结单信息集中显示在已发货小票上，不重复刷屏
        dirty = true;
      }

      // 展柜租金平滑入账
      const shInc = shelfIncomePerSec(s) * dt;
      if (shInc > 0) {
        s.cash += shInc; s.totalEarned += shInc;
        dirty = true;
      }

      // 性能优化：主动操作（开袋/碰对/购买/结单）直接 commit 零延迟；纯被动数值（活力回复/店租/队列热度）节流到约 6Hz；
      // 弹窗（图鉴/大图/商店等）打开期间底层全树不做被动刷新，关弹窗瞬间一次性补齐（数值底层照常累计）
      const structuralChanged = s.currentOrder !== ordRefBefore || s.lifetimeBags !== bagsBefore || s.pairCount !== pairsBefore || s.ordersDone !== doneBefore;
      const modalNow = modalOpenRef.current;
      const justClosedModal = wasModalOpenRef.current && !modalNow;
      wasModalOpenRef.current = modalNow;
      if (structuralChanged || (dirty && (justClosedModal || (!modalNow && nowPerf - lastPassiveFlushRef.current >= 160)))) {
        lastPassiveFlushRef.current = nowPerf;
        commit();
        setDisplayCash((prev) => {
          const target = sRef.current.cash;
          if (Math.abs(target - prev) < Math.max(0.5, Math.abs(target) * 0.003)) return target;
          return prev + (target - prev) * 0.4;
        });
      }
    }, 50);
    // 300ms UI 辅助 tick 仅在「引导进行中」或「拍铃倒计时进行中」且没有弹窗遮挡时触发
    const uiTick = window.setInterval(() => {
      if (!modalOpenRef.current && (!sRef.current.tutorialDone || (sRef.current.bellChainUntil || 0) > Date.now())) forceTick((n) => n + 1);
    }, 300);
    return () => { window.clearInterval(timer); window.clearInterval(uiTick); };
  }, [commit, handleSpawnVisual, manualSpawnOne, playPairSuccess, pushFloat, showBanner, triggerBellRing]);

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
            pushFloat('衬卡底色不同，不能碰！', '#e8503a', 50, 28, true);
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

  // 兜底释放按住连拆：松手在按钮外或窗口失焦时也确保停止连拆，不残留按住状态
  useEffect(() => {
    const release = () => { holdingManualRef.current = false; };
    window.addEventListener('pointerup', release);
    window.addEventListener('blur', release);
    return () => { window.removeEventListener('pointerup', release); window.removeEventListener('blur', release); };
  }, []);

  // 空格键拆袋
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { setSelectedSlot(null); holdingManualRef.current = false; return; }
      if (e.code !== 'Space' || modalOpenRef.current) return;
      e.preventDefault();
      // 按空格拆袋前把焦点从按钮上移走，彻底杜绝按钮原生 Space 激活导致的二次拆袋或误买升级
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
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
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') { if (!modalOpenRef.current) e.preventDefault(); holdingManualRef.current = false; } };
    const blur = () => { holdingManualRef.current = false; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [manualSpawnOne]);

  // 兜底防卡连拆：无论在窗口哪个位置松开鼠标/触控/被取消（捕获阶段监听），立刻停止按住连拆！
  useEffect(() => {
    const stopHold = () => { holdingManualRef.current = false; };
    window.addEventListener('pointerup', stopHold, true);
    window.addEventListener('pointercancel', stopHold, true);
    window.addEventListener('lostpointercapture', stopHold, true);
    window.addEventListener('blur', stopHold);
    document.addEventListener('visibilitychange', stopHold);
    return () => {
      window.removeEventListener('pointerup', stopHold, true);
      window.removeEventListener('pointercancel', stopHold, true);
      window.removeEventListener('lostpointercapture', stopHold, true);
      window.removeEventListener('blur', stopHold);
      document.removeEventListener('visibilitychange', stopHold);
    };
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => saveIncState(sRef.current), 2000);
    const onUnload = () => saveIncState(sRef.current);
    window.addEventListener('beforeunload', onUnload);
    return () => { window.clearInterval(t); window.removeEventListener('beforeunload', onUnload); };
  }, []);

  // 空闲预加载已解锁货盘与怪款的小图标缩略图（首屏完成后分批静默加载，不抢首屏带宽，拆到公仔时秒出不闪烁）
  const unlockedKey = state.unlocked.join(',');
  useEffect(() => {
    let cancelled = false;
    let intervalId: number | null = null;
    const startTimer = window.setTimeout(() => {
      const unlockedSet = new Set<string>(sRef.current.unlocked || ['forest']);
      const urls: string[] = [];
      for (const t of Object.values(TOY_MAP) as { id: string; series: string }[]) {
        if (unlockedSet.has(t.series)) urls.push(incThumbUrl(t.id));
      }
      for (const m of MEME_ITEMS) urls.push(incThumbUrl(m.id));
      const todo = urls.filter((u) => !thumbPreloadedSet.has(u));
      if (!todo.length) return;
      let idx = 0;
      intervalId = window.setInterval(() => {
        if (cancelled) return;
        const batch = todo.slice(idx, idx + 8);
        idx += 8;
        for (const u of batch) {
          thumbPreloadedSet.add(u);
          const img = new Image();
          img.decoding = 'async';
          img.src = u;
        }
        if (idx >= todo.length && intervalId !== null) { window.clearInterval(intervalId); intervalId = null; }
      }, 120);
    }, 1000);
    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [unlockedKey]);

  // 统计与派生
  const s = state;
  const rd = equippedRoomDecor(s);
  const fp = fameProgress(s);
  const maxE = maxEnergy(s);
  const regenRate = energyRegenPerSec(s);
  const machineSaving = s.energy < maxE * 0.5; // 低于半桶充沛线（活力效率打折）
  const eCost = energyCostPerBag(s);
  const lowEnergy = s.energy < maxE * 0.5;
  const overcharge = s.energy > maxE + 0.01;
  const energyPct = Math.max(0, Math.min(100, (s.energy / maxE) * 100));
  const seHeal = seEnergyRecover(s);
  const bc = bellChainInfo(s, Date.now()); // 300ms UI tick 驱动倒计时与光圈刷新
  const curOrder = s.currentOrder;
  const summary = s.lastOrderSummary;
  const shelfGroup = getShelfSlots(s);
  const shelfPS = shelfIncomePerSec(s);
  const totalPS = totalIncomePerSec(s);
  const bMult = branchMult(s);
  const bCost = branchCost(s.branches);
  const curSeries = INC_SERIES_MAP[s.seriesId];
  const showLeft = s.tutorialDone || tutorialStep >= 5;
  const showRight = s.tutorialDone;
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

  const hintFlashing = Date.now() < pairHintUntil;

  // 仅做提示闪烁，不替玩家配对（保护机械手技能价值！）
  const flashPairableHint = () => {
    if (!hasPairOnBoard) return;
    setPairHintUntil(Date.now() + 1800);
    liveSfx.click();
    pushFloat('点两只同底色的公仔碰对！', '#1f7a52', 50, 28, true);
  };

  // 🎤 喊麦整活点击回能（引擎负责冷却/桶容上限与连击，UI 负责音效弹幕与即时刷新）
  const handleRhythmPlay = useCallback((pos: number, combo: number) => {
    const s = sRef.current;
    const res = tryRhythmHit(s, pos, Date.now(), combo);
    if (res.ok && res.gain > 0) {
      if (res.grade === 'perfect') {
        liveSfx.coin();
        if (res.combo >= 2) pushDanmaku(`🎤 主播喊麦连击 ×${res.combo}！这波节奏太稳了！`, true);
      } else if (res.grade === 'good') liveSfx.bell(4, false);
      else liveSfx.click();
      saveIncState(s);
      commit();
    } else if (res.grade !== 'cooldown') liveSfx.click();
    return res;
  }, [commit, pushDanmaku]);

  const ringBellManual = () => {
    liveSfx.unlockAudio();
    triggerBellRing(false);
    const s = sRef.current;
    const be = tryBellEnergy(s, Date.now());
    if (be.ok && be.gain > 0) {
      haptic(s, be.tier === 6 ? [18, 22, 28] : 18); // 拍铃回体力清脆震动，连携升档更有层次
      bellStreakRef.current = be.tier === 6 ? (bellStreakRef.current || 0) + 1 : 0;
      setBellGain({ gain: be.gain, tick: Date.now() });
      liveSfx.bellCombo(be.tier, bellStreakRef.current); // 连携专属琶音（内置金属铃基音）
      pushFloat(be.tier === 6 ? `🔥 连携升档 +${be.gain}⚡` : `🔔 碰后拍 +${be.gain}⚡`, be.tier === 6 ? '#b45309' : '#166b46', 50 + (Math.random() * 14 - 7), 8, true);
      if (be.tier === 6 && Math.random() < 0.35) pushDanmaku('🔔 进阶连携拍铃 +6 体力！这手感太顺了！', true);
      saveIncState(s);
      commit();
    } else {
      bellStreakRef.current = 0;
      haptic(s, 6); // 空拍只给极轻指尖反馈
      liveSfx.bell(8, true);
      // 非连携窗口只敲铃响与卖萌，不白给体力
      const fun = ['叮——！黄条亮起再拍铃才有体力哦', '先碰一对，黄条亮了快拍铃！', '主播敲铃提醒：碰后拍铃回体力～'];
      pushDanmaku(fun[Math.floor(Math.random() * fun.length)], false);
    }
  };

  // 镜头展示架：按稀有度排序（最稀有的站顶层），分三层每层4位
  const sortedShowcase = [...(s.showcase || [])].sort((a, b) => {
    const w: Record<string, number> = { SE: 4, SP: 3, SR: 2, M: 1 };
    return (w[b.rarity] || 1) - (w[a.rarity] || 1);
  });
  const viewersText = viewers >= 10000 ? `${(viewers / 10000).toFixed(1)}万` : `${Math.round(viewers).toLocaleString()}`;


  const renderBoardGrid = () => (
    <div ref={boardMatRef} className="relative grid min-h-0 flex-1 grid-cols-4 grid-rows-3 gap-1.5 lg:gap-2">
                    {s.board.map((b, slotIdx) => {
                      const isDraggingThis = dragVisual && dragVisual.fromSlot === slotIdx && dragVisual.fromSlot >= 0;
                      const isSelected = selectedSlot === slotIdx;

                      let hoverCls = '';
                      if (dragVisual && dragVisual.hoverSlot === slotIdx && dragVisual.fromSlot !== slotIdx && dragItem) {
                        if (!b) {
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

                      let selCls = '';
                      if (!hoverCls && selectedItem && selectedSlot !== slotIdx) {
                        const rel = relationWith(selectedItem, slotIdx);
                        if (rel === 'triple') selCls = 'bg-[#fff4c2] ring-4 ring-[#e6a400]';
                        else if (rel === 'same') selCls = 'bg-[#f3edff] ring-4 ring-[#8b5cf6]';
                        else if (rel === 'color') selCls = 'bg-[#e9f9f0] ring-4 ring-[#2cb67d]';
                      }

                      let listenCls = '';
                      if (!b && !hoverCls) {
                        const lColor = listenEmptyColor.get(slotIdx);
                        if (lColor !== undefined) {
                          if (selectedItem && selectedItem.color === lColor) listenCls = 'ring-4 ring-[#e6a400] bg-[#fff4c2]';
                          else if (!selectedItem) listenCls = 'border-2 border-dashed border-[#e0a22a] bg-[#fff6d6]/70';
                        }
                      }

                      const hintPairGlow = s.pairCount < 6 && b && pairableSlots.has(slotIdx) && !selectedItem;

                      let ringClass = 'bg-[#f7f2e7] border border-[#e3d9c6]';
                      if (hoverCls) ringClass = hoverCls;
                      else if (isSelected) ringClass = 'bg-[#ffe48a] ring-4 ring-[#e8503a]';
                      else if (selCls) ringClass = selCls;
                      else if (hintFlashing && pairableSlots.has(slotIdx)) ringClass = 'ring-4 ring-[#e8503a] bg-[#ffe9b8]';
                      else if (listenCls) ringClass = listenCls;
                      else if (hintPairGlow) ringClass = 'bg-[#eefaf3] ring-2 ring-[#2cb67d]/60';

                      return (
                        <div
                          key={slotIdx}
                          data-slot={slotIdx}
                          className={`relative flex min-h-0 flex-col items-center justify-center overflow-hidden rounded-xl p-0.5 transition ${ringClass}`}
                        >
                          {/* 垫纸印刷编号（直播九宫格数字感） */}
                          {!b && (
                            <div className="flex h-full w-full flex-col items-center justify-center text-[#b89d74]">
                              <span className="text-xs font-black text-[#c98a6b]">{slotIdx + 1}</span>
                              {!hoverCls && listenEmptyColor.has(slotIdx) && (
                                <span className="mt-0.5 rounded bg-[#ffd84d] px-1 text-[8px] font-black text-[#7a4d00]">3连位</span>
                              )}
                            </div>
                          )}

                          {b && (
                            <motion.div
                              key={b.uid}
                              initial={{ scale: 0.35, y: -20, opacity: 0 }}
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
                              className="toy-sticker-card relative flex h-full w-full cursor-grab flex-col justify-between overflow-hidden rounded-lg p-1 active:cursor-grabbing"
                              title={`${b.name}（${INC_COLORS[b.color].name}衬卡）—— 同底色才能碰！`}
                            >
                              {curOrder && b.color === curOrder.wishColor && (
                                <span className="absolute left-0.5 top-0.5 z-10 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[#3b2a1e] bg-[#ffd84d] text-[8px]" title="客人许愿色">★</span>
                              )}
                              <span className={`absolute right-0.5 top-0.5 z-10 rounded px-1 text-[8px] font-black ${b.rarity === 'SR' ? 'bg-[#c084fc] text-white' : 'bg-[#fffcf6] text-[#7d6b58]'}`}>
                                {b.rarity}
                              </span>
                              <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden pt-0.5">
                                <img src={incThumbUrl(b.id)} alt={b.name} draggable={false} className="max-h-full max-w-[88%] object-contain drop-shadow-sm" />
                              </div>
                              <div className="text-center text-[8px] font-black leading-tight" style={{ color: INC_COLORS[b.color].ink, opacity: 0.85 }}>
                                {INC_COLORS[b.color].name}
                              </div>
                            </motion.div>
                          )}
                        </div>
                      );
                    })}

                    {/* 配对飞拢礼盒/奖杯动画层（坐标基于垫纸网格） */}
                    <div className="pointer-events-none absolute inset-0 z-40">
                      <AnimatePresence>
                        {merges.map((m) => (
                          <React.Fragment key={m.id}>
                            <motion.img
                              src={incThumbUrl(m.idA)} alt=""
                              initial={{ left: `${m.xA}%`, top: `${m.yA}%`, scale: 1.02, opacity: 0 }}
                              animate={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0.45, opacity: [0, 1, 0] }}
                              transition={{ duration: 0.4, delay: m.delayMs / 1000, ease: 'easeInOut' }}
                              className="absolute h-14 w-14 -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-lg"
                            />
                            <motion.img
                              src={incThumbUrl(m.idB)} alt=""
                              initial={{ left: `${m.xB}%`, top: `${m.yB}%`, scale: 1.02, opacity: 0 }}
                              animate={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0.45, opacity: [0, 1, 0] }}
                              transition={{ duration: 0.4, delay: m.delayMs / 1000, ease: 'easeInOut' }}
                              className="absolute h-14 w-14 -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-lg"
                            />
                            {m.kind === 'triple' && m.idC && (
                              <motion.img
                                src={incThumbUrl(m.idC)} alt=""
                                initial={{ left: `${m.xC}%`, top: `${m.yC}%`, scale: 1.02, opacity: 0 }}
                                animate={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0.45, opacity: [0, 1, 0] }}
                                transition={{ duration: 0.4, delay: m.delayMs / 1000, ease: 'easeInOut' }}
                                className="absolute h-14 w-14 -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-lg"
                              />
                            )}
                            <motion.div
                              initial={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0.2, opacity: 0 }}
                              animate={{ scale: m.kind === 'triple' ? [0.2, 4.0] : [0.2, 2.8], opacity: [0, 1, 0] }}
                              transition={{ duration: 0.65, delay: m.delayMs / 1000 + 0.36 }}
                              className={`absolute h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full ${m.kind === 'triple' ? 'border-[6px] border-[#ffb700]' : 'border-4 border-[#ffd84d]'}`}
                            />
                            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
                              const rad = (deg * Math.PI) / 180;
                              return (
                                <span
                                  key={deg}
                                  className="burst-star absolute text-base"
                                  style={{
                                    left: `${m.mx}%`, top: `${m.my}%`,
                                    ['--dx' as string]: `${Math.cos(rad) * 60}px`,
                                    ['--dy' as string]: `${Math.sin(rad) * 60}px`,
                                    animationDelay: `${m.delayMs / 1000 + 0.36}s`,
                                    animationFillMode: 'both',
                                  }}
                                >✦</span>
                              );
                            })}
                            <motion.div
                              initial={{ left: `${m.mx}%`, top: `${m.my}%`, scale: 0, y: 0, opacity: 0 }}
                              animate={{ scale: [0, 1.2, 1], y: [-6, -20, -44], opacity: [0, 1, 1, 0] }}
                              transition={{ duration: 1.6, delay: m.delayMs / 1000 + 0.36, times: [0, 0.2, 0.8, 1] }}
                              className="absolute -translate-x-1/2 -translate-y-1/2 text-center"
                            >
                              <div className={`${m.kind === 'triple' ? 'text-4xl' : 'text-3xl'} drop-shadow`}>{m.kind === 'triple' ? '🏆' : '🎁'}</div>
                              <div className={`whitespace-nowrap ${m.kind === 'triple' ? 'text-xl' : 'text-lg'} font-black`} style={{ color: m.kind === 'triple' ? '#d97706' : m.kind === 'same' ? '#7c3aed' : '#e8503a', WebkitTextStroke: '3px #fffdf8', paintOrder: 'stroke fill' }}>
                                +¥{fmtCN(m.reward)}
                              </div>
                              <div className={`mt-0.5 inline-block rounded border border-[#3b2a1e] px-1 text-[9px] font-black ${m.pairBagBonus + m.clearBonus > 0 ? 'bg-[#ffd84d] text-[#3b2a1e]' : 'bg-white text-[#3b2a1e]'}`}>
                                {m.clearBonus > 0 ? `加拆+${m.pairBagBonus + m.clearBonus}袋(清台)` : m.pairBagBonus > 0 ? (m.kind === 'triple' ? '加拆+2袋！' : '加拆+1袋！') : m.kind === 'triple' ? '大满贯提成' : '提成'}
                              </div>
                            </motion.div>
                          </React.Fragment>
                        ))}
                      </AnimatePresence>

                      {floats.map((f) => (
                        <motion.div key={f.id} initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0], y: [8, -4, -16, -30] }} transition={{ duration: f.big ? 2.6 : 2.0, times: [0, 0.12, 0.8, 1], ease: 'easeOut' }} className="pointer-events-none absolute z-50 max-w-[230px] -translate-x-1/2 whitespace-normal rounded-xl border-2 border-[#3b2a1e] bg-[#fffdf8] px-2.5 py-1 text-center text-xs font-black leading-snug shadow-md" style={{ left: `${f.x}%`, top: `${f.y}%`, color: f.color }}>
                          {f.text}
                        </motion.div>
                      ))}
                    </div>
                  </div>
  );

  const renderDanmakuBar = () => (
    <div data-danmaku-bar="true" className="mt-2 flex h-[26px] shrink-0 items-center gap-2 overflow-hidden rounded-xl bg-[#3b2a1e] px-2.5 text-[#fffdf8]">
                <span className="flex shrink-0 items-center gap-1 text-[10px] font-black text-[#ff7a6b]">
                  <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#ff4d3d]" /> 公屏
                </span>
                <div className="flex flex-1 items-center justify-end gap-2 overflow-hidden">
                  <AnimatePresence initial={false}>
                    {danmaku.slice(-3).map((d) => (
                      <motion.span
                        key={d.id}
                        initial={{ x: 24, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 0.25 }}
                        className={`shrink-0 truncate rounded-md px-1.5 py-0 text-[10px] font-bold ${d.gold ? 'bg-[#ffd84d] text-[#3b2a1e]' : 'bg-white/15 text-[#fffdf8]'}`}
                      >
                        {d.text}
                      </motion.span>
                    ))}
                  </AnimatePresence>
                </div>
              </div>
  );

  const renderShowcaseButtonItem = (p: (typeof sortedShowcase)[number] | undefined, idx: number, compact: boolean) => (
    p ? (
      <motion.button
        key={p.uid}
        layout
        initial={{ scale: 0.3, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        onClick={() => openSingleInspect(p.id, sortedShowcase.map((x) => x.id))}
        title={`${p.name}（${p.rarity}）高货展示，点击看大图`}
        className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-md border ${p.rarity === 'SE' ? 'border-[#eab308] bg-[#fef9c3]' : p.rarity === 'SP' ? 'border-[#f472b6] bg-[#fce7f3]' : p.rarity === 'SR' ? 'border-[#c084fc] bg-[#f3e8ff]' : 'border-[#e879f9] bg-[#fdf4ff]'}`}
      >
        <img src={incThumbUrl(p.id)} alt={p.name} className={`${compact ? 'max-h-[75%]' : 'max-h-[80%]'} max-w-[88%] object-contain drop-shadow-sm`} decoding="async" />
        <span className={`rounded px-0.5 text-[7px] font-black leading-tight ${p.rarity === 'SE' ? 'bg-[#eab308] text-white' : p.rarity === 'SP' ? 'bg-[#ec4899] text-white' : p.rarity === 'SR' ? 'bg-[#a855f7] text-white' : 'bg-[#d946ef] text-white'}`}>
          {p.rarity === 'M' ? '怪' : p.rarity}
        </span>
      </motion.button>
    ) : (
      <div key={`empty-${idx}`} className="flex h-full w-full items-center justify-center rounded-md bg-white/40">
        <span className="h-1.5 w-5 rounded-[50%] bg-black/[0.06]" />
      </div>
    )
  );

  // 手机竖屏直播台：顶部横向亚克力展示架 -> 全宽大直播垫 -> 盲袋+按铃横条 -> 公屏弹幕
  const mobileStageJsx = (
    <div data-wood-mat="true" data-room-mat={rd.matId} className="wood-mat relative flex w-full flex-col gap-1.5 rounded-[1.4rem] p-2" style={{ backgroundImage: rd.mat.bgImage, backgroundSize: rd.mat.bgSize, boxShadow: rd.mat.glowShadow }}>
      {/* 顶部：横向镜头展示架（2 行 × 6 列，高货照样自动上架展示） */}
      <div data-showcase-rack="true" data-room-rack={rd.rackId} className="rounded-xl border-2 p-1.5 shadow-sm" style={{ borderColor: rd.rack.border, background: rd.rack.bg, boxShadow: rd.rack.glowShadow }}>
      <div className="mb-1 flex items-center justify-between px-0.5 text-[10px] font-black">
      <span className="rounded px-1.5" style={{ background: rd.rack.badgeBg, color: rd.rack.badgeText }}>✨ 镜头展示架</span>
          <span className="text-[#7d6b58]">高货 {s.showcase?.length || 0} 件 · <span className="text-[#e8503a]">人气 +{curOrder?.fameGainedInOrder || 0}</span></span>
        </div>
        <div className="grid grid-cols-6 gap-1">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="h-8 sm:h-9">
              {renderShowcaseButtonItem(sortedShowcase[i], i, true)}
            </div>
          ))}
        </div>
      </div>

      {/* 中部：全宽直播垫纸（大格子方便手指拖拽） */}
      <div style={{ borderColor: rd.mat.innerBorder }} className="relative flex h-[clamp(205px,30dvh,285px)] flex-col rounded-xl border-2 bg-[#fffdf8] p-1.5 sm:h-[clamp(196px,25.5dvh,280px)]">
      <span className="pointer-events-none absolute -left-1.5 -top-1 h-3 w-8 -rotate-45 rounded-sm" style={{ background: rd.mat.tape }} />
      <span className="pointer-events-none absolute -right-1.5 -top-1 h-3 w-8 rotate-45 rounded-sm" style={{ background: rd.mat.tape }} />
      <span className="pointer-events-none absolute -bottom-1 -left-1.5 h-3 w-8 rotate-45 rounded-sm" style={{ background: rd.mat.tape }} />
      <span className="pointer-events-none absolute -bottom-1 -right-1.5 h-3 w-8 -rotate-45 rounded-sm" style={{ background: rd.mat.tape }} />
        <div className="mb-1 flex shrink-0 items-center justify-between px-0.5 text-[9px] font-black text-[#7d6b58]">
          <span>直播垫 · 同底色碰对</span>
          <span className="rounded bg-[#fff4cc] px-1 text-[#b83a2a]">碰1加1·许愿+1·三连+2</span>
        </div>
        {renderBoardGrid()}
      </div>

      {/* 底部：盲袋堆 + 呼唤铃 + 机器状态横条 */}
      <div className="flex items-stretch gap-2">
        <button
          onClick={(e) => { if (e.detail > 0) manualSpawnOne(); }}
          className="mobile-hold-btn flex flex-1 items-center justify-between rounded-xl border-2 border-[#3b2a1e] bg-[#fff8ea] px-2.5 py-1 shadow-[2px_2px_0_#3b2a1e] active:translate-y-0.5"
        >
          <div className="text-left">
            <div className="text-sm font-black text-[#e8503a]">剩 {curOrder?.queue ?? 0} 袋</div>
            <div className="text-[9px] font-bold text-[#7d6b58]">{(curOrder?.queue ?? 0) > 0 ? '点我拆袋' : '碰对加拆补货'}</div>
          </div>
          <svg viewBox="0 0 40 40" className="h-10 w-10 shrink-0">
            <rect x="6" y="6" width="28" height="28" rx="4" fill="#fffcf4" stroke="#3b2a1e" strokeWidth="2" />
            <circle cx="20" cy="21" r="8" fill={curOrder ? INC_SERIES_MAP[curOrder.seriesId].accent : curSeries.accent} />
          </svg>
        </button>

        <button
          onClick={ringBellManual}
          data-room-bell={rd.bellId}
          data-bell-chain={bc.ready ? 'ready' : bc.active ? 'wait' : 'idle'}
          title={BELL_CHAIN_TIP}
          className={`relative flex w-16 flex-col items-center justify-center rounded-xl border-2 border-[#3b2a1e] py-0.5 shadow-[2px_2px_0_#3b2a1e] transition active:scale-95 ${bc.ready ? 'animate-pulse bg-[#fff0b3] ring-4 ring-[#ffd84d]' : bc.active ? 'bg-[#e9f9f0]' : 'bg-white/80'}`}
        >
          {bellGain && <motion.span key={`mb-${bellGain.tick}`} initial={{ opacity: 1, y: 2, scale: 1.2 }} animate={{ opacity: 0, y: -16, scale: 1 }} transition={{ duration: 1.0 }} className={`pointer-events-none absolute -top-2 right-0 z-20 rounded border border-[#3b2a1e] px-1 text-[10px] font-black ${bellGain.gain >= 6 ? 'bg-[#ffd84d] text-[#7c4a03]' : 'bg-[#e9f9f0] text-[#1d8a5b]'}`}>+{bellGain.gain}⚡</motion.span>}
        <motion.div key={bellFx.tick} initial={bellFx.tick > 0 ? { scaleY: 1.2, y: -2 } : false} animate={{ scaleY: 1, y: 0 }} transition={{ type: 'spring', stiffness: 700, damping: 14 }} className="h-8 w-9">
        <svg viewBox="0 0 80 64" className="h-full w-full">
        <defs>
        <linearGradient id="bellMetalLiveMob" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor={rd.bell.d1} />
        <stop offset="50%" stopColor={rd.bell.d2} />
        <stop offset="100%" stopColor={rd.bell.d3} />
        </linearGradient>
        </defs>
        <ellipse cx="40" cy="54" rx="32" ry="7" fill={rd.bell.baseOuter} />
        <ellipse cx="40" cy="51" rx="29" ry="5.5" fill={rd.bell.baseInner} />
        <path d="M13 49 C13 23, 67 23, 67 49 Z" fill="url(#bellMetalLiveMob)" stroke={rd.bell.stroke} strokeWidth="2.5" />
        <path d="M22 44 C23 32, 32 28, 38 29" fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" opacity="0.85" />
        <ellipse cx="40" cy="14" rx="10" ry="5" fill={rd.bell.btn} stroke="#3b2a1e" strokeWidth="2" />
        </svg>
          </motion.div>
          {bc.ready ? (
            <span className="mt-0.5 whitespace-nowrap rounded bg-[#ffd84d] px-1 text-[9px] font-black text-[#7c4a03]">快拍+{bc.gainIfRing}⚡</span>
          ) : bc.active ? (
            <span className="mt-0.5 text-[9px] font-black text-[#166b46]">再碰才延时</span>
          ) : (
            <span className="mt-0.5 text-[9px] font-black text-[#6b5135]">碰后拍铃</span>
          )}
          {bc.active && <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-white"><div className={`h-full ${bc.ready ? 'bg-gradient-to-r from-[#f59e0b] to-[#e8503a]' : 'bg-[#2cb67d]'}`} style={{ width: `${Math.max(0, Math.min(100, (bc.remainMs / 3000) * 100))}%` }} /></div>}
        </button>

        <div className="flex w-[76px] flex-col justify-center gap-1">
          <button onClick={() => handleBuyUpgrade('auto', 1)} className={`rounded-md border border-[#3b2a1e] px-1 py-0.5 text-center text-[10px] font-black ${s.autoLv > 0 ? (machineSaving ? 'bg-[#ffe4a8]' : 'bg-[#bfead7]') : 'bg-[#efe7da]'}`} title={machineSaving ? `活力低于半桶充沛线：出货与提成效率打折中，大隐藏+${seHeal}可超充拉满（点击升级）` : '自动拆袋机（点击购买/升级）'}>🤖机{s.autoLv}/{UPGRADE_MAX_LV.auto}</button>
          <button onClick={() => handleBuyUpgrade('pairer', 1)} className={`rounded-md border border-[#3b2a1e] px-1 py-0.5 text-center text-[10px] font-black ${s.pairerLv > 0 ? 'bg-[#ffd84d]' : 'bg-[#efe7da]'}`} title="配对机械手（点击购买/升级）">🦾手{s.pairerLv}/{UPGRADE_MAX_LV.pairer}</button>
        </div>
      </div>

      {isDesktop && renderDanmakuBar()}
    </div>
  );

  const bgUrl = `${import.meta.env.BASE_URL}art/misc/toy_shop_scene.webp`;

  return (
  <div data-room-wall={rd.wallId} className="relative min-h-dvh-safe min-h-screen overflow-x-clip text-[#3b2a1e] xl:h-screen xl:overflow-hidden flex flex-col" style={{ backgroundImage: `linear-gradient(${rd.wall.overlayTop}, ${rd.wall.overlayBottom}), url(${bgUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }}>
  {/* 顶部奶油贴纸招牌栏 */}
  <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b-[3px] border-[#3b2a1e] bg-[#fcf8f0] px-2.5 py-1.5 shadow-[0_4px_0_rgba(59,42,30,0.15)] lg:gap-3 lg:px-4 lg:py-2">
        <div className="flex items-center gap-3">
          <div className="sticker-tag hidden h-9 w-9 items-center justify-center rounded-2xl bg-[#ffd84d] text-lg sm:flex lg:h-10 lg:w-10 lg:text-xl">🧸</div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="whitespace-nowrap text-[15px] font-black tracking-tight lg:text-xl">盲盒上头中</h1>
              <span className="sticker-tag hidden rounded-md bg-[#2cb67d] px-2 py-0.5 text-[10px] font-black text-white lg:inline-block">直播对对碰 · 放置排单</span>
            </div>
            <div className="hidden text-[11px] font-bold text-[#7d6b58] lg:block">{s.branches > 0 ? `已开 ${s.branches} 家分店 · ` : ''}主播 Lv.{s.managerLevel} · 直播间对对碰</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 lg:gap-3">
        <div className="sticker-tag shrink-0 whitespace-nowrap rounded-xl bg-[#ffd84d] px-2 py-0.5 text-center lg:rounded-2xl lg:px-5 lg:py-1.5">
            <div className="whitespace-nowrap text-[9px] font-black text-[#6b4a1b] lg:text-[10px]"><span className="lg:hidden">小金库</span><span className="hidden lg:inline">我的小金库</span></div>
            <div className="tabular whitespace-nowrap text-lg font-black leading-tight lg:text-2xl">¥{fmtCN(displayCash)}</div>
          </div>
          <div
            data-header-fame="true"
            className="sticker-tag hidden shrink-0 whitespace-nowrap rounded-2xl bg-[#ffe4d6] px-4 py-1.5 text-center xl:block"
            title={`当前人气档位：${fp.tier.title}（${fp.tier.unlockText}）${fp.next ? `；下一档「${fp.next.title}」还需 ${Math.max(0, fp.next.need - fp.cur)} 人气` : ''}`}
          >
            <div className="text-[10px] font-black text-[#b83a2a]">🔥 直播间人气 · Lv.{fp.idx}</div>
            <div className="tabular text-xl font-black leading-tight text-[#e8503a]">{fmtCN(fp.cur)}</div>
          </div>
          {totalPS > 0.05 && (
            <div className="sticker-tag hidden rounded-2xl bg-[#bfead7] px-4 py-2 text-center lg:block" title="每秒挂机进账（含展柜租金与机器接单估算）">
              <div className="text-[10px] font-black text-[#1d5c43]">{s.autoLv > 0 ? '挂机每秒进账' : '展柜每秒收租'}</div>
              <div className="tabular text-xl font-black">+{fmtCN(totalPS)}<span className="text-xs">/秒</span></div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1 lg:gap-2.5">
        {s.tutorialDone && (
        <>
        <button onClick={() => { setDexOpen('normal'); setSelectedSlot(null); }} className="sticker-btn flex items-center gap-1 rounded-xl px-1.5 py-1.5 text-xs font-black lg:px-3.5 lg:py-2" title="图鉴">
        <BookOpen className="h-4 w-4" /><span className="hidden lg:inline">图鉴<span className="text-[#8c7a63]">{normalDexCount + memeDexCount}/114</span></span>
        </button>
        <button onClick={() => setShopOpen(true)} className="sticker-btn flex items-center gap-1 rounded-xl px-1.5 py-1.5 text-xs font-black lg:px-3.5 lg:py-2" title="货盘">
        <Store className="h-4 w-4" /><span className="hidden lg:inline">货盘<span className="text-[#8c7a63]">{s.unlocked.length}/6</span></span>
        </button>
        <button onClick={() => setDecorOpen(true)} data-open-decor="true" title="直播间装修" className="sticker-btn flex items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-xs font-black lg:px-3 lg:py-2">
        <Palette className="h-4 w-4" /><span className="hidden lg:inline">装修</span>
        </button>
        </>
        )}
        <button onClick={startTutorial} className="sticker-btn-cream shrink-0 rounded-xl px-1.5 py-1.5 text-xs font-black lg:px-2.5 lg:py-2" title="打开 / 重看新手引导">{isDesktop ? '? 引导' : '?'}</button>
          <button onClick={() => setSettingsOpen(true)} title="设置" data-settings-btn="true" className="sticker-btn flex h-8 w-8 items-center justify-center rounded-xl lg:h-9 lg:w-9"><Settings className="h-4 w-4" /></button>
        </div>
      </header>

      {/* 三栏主体 */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center gap-2.5 overflow-visible p-2 xl:flex-row xl:items-stretch xl:gap-3 xl:overflow-hidden xl:p-3">

        <aside data-workshop-panel="true" className={`sticker-panel order-2 flex w-full max-w-[720px] flex-col overflow-hidden rounded-3xl xl:order-none xl:w-[300px] xl:max-w-none ${showLeft ? '' : 'hidden'}`}>
          <div className="flex shrink-0 items-center justify-between rounded-t-[22px] border-b-2 border-[#3b2a1e] bg-[#fff4cc] px-3.5 py-2">
            <h2 className="flex items-center gap-1.5 text-xs font-black"><Sparkles className="h-3.5 w-3.5 text-[#e8503a]" /> 升级工坊</h2>
            <div className="flex items-center gap-0.5 rounded-lg border-2 border-[#3b2a1e] bg-white p-0.5">
              {([1, 10, 'max'] as const).map((m) => (
                <button key={String(m)} onClick={() => setBuyMode(m)} className={`rounded px-1.5 py-0.5 text-[10px] font-black transition ${buyMode === m ? 'bg-[#e8503a] text-white' : 'text-[#7d6b58]'}`}>
                  {m === 'max' ? 'MAX' : `×${m}`}
                </button>
              ))}
            </div>
          </div>
          {/* 紧凑主播晋升进度（不占两大块文字） */}
          <div className="shrink-0 border-b-2 border-[#3b2a1e] bg-[#ffeef5] px-3 py-2">
            <div className="flex items-center justify-between text-[11px] font-black">
              <span>主播 Lv.{s.managerLevel} <span className="text-[#e8503a]">(全场+{Math.round((managerMult(s) - 1) * 100)}%)</span></span>
              <span className="text-[10px] text-[#7d1d4d]">{s.managerLevel >= 15 ? '已满级' : `经验差 ${Math.ceil(managerProgressToNext(s).need - managerProgressToNext(s).cur)} 晋升`}</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full border border-[#3b2a1e] bg-white" title="主播经验：买 1 次升级 +5 经验，结 1 单 +2 经验（升级全满也能靠结单继续晋升）">
              <div className="h-full bg-gradient-to-r from-[#e8503a] to-[#ffb703]" style={{ width: `${Math.min(100, (managerProgressToNext(s).cur / Math.max(1, managerProgressToNext(s).need)) * 100)}%` }} />
            </div>
          </div>
          <div data-workshop-list="true" className="min-h-0 flex-1 space-y-2 overflow-x-clip overflow-y-visible p-2.5 pb-4 xl:overflow-y-auto">
            {UPGRADE_DEFS.filter((u) => isUpgradeUnlocked(s, u.key)).map((u) => {
              const lv = levelOf(s, u.key);
              const unlocked = isUpgradeUnlocked(s, u.key);
              const quote = upgradeQuote(s, u.key, buyMode);
              const maxed = Boolean(quote.maxed) || lv >= UPGRADE_MAX_LV[u.key];
              const canBuy = unlocked && quote.count > 0 && !maxed;
              const info = upgradeEffectInfo(s, u.key);
              const flashThis = upFlash && upFlash.key === u.key;
              const reqMg = UPGRADE_UNLOCK_MANAGER_LV[u.key];

              if (!unlocked) {
                return (
                  <div key={u.key} className="rounded-2xl border-2 border-dashed border-[#9c8b78] bg-[#f1ebdf] p-2 opacity-90">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e5dccb] text-xl">★</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-[#6b5b4b]">{u.name}</span>
                          <span className="rounded bg-[#e8503a] px-1.5 py-0.5 text-[9px] font-black text-white">主播 Lv.{reqMg} 解锁</span>
                        </div>
                        <div className="mt-0.5 text-[10px] font-bold text-[#7d6b58]">晋升主播 Lv.{reqMg} 即可解锁此系统！</div>
                      </div>
                    </div>
                    <button disabled className="sticker-btn mt-1.5 w-full rounded-xl py-1 text-xs font-black">🔒 先把机器升级冲主播等级</button>
                  </div>
                );
              }

              return (
                <motion.div
                  key={u.key}
                  animate={flashThis ? { scale: [1, 1.05, 1], rotate: [0, -1, 1, 0] } : {}}
                  transition={{ duration: 0.35 }}
                  className={`rounded-2xl border-2 border-[#3b2a1e] bg-[#fffdf8] p-2 shadow-[3px_3px_0_#3b2a1e] ${info.highlight ? 'bg-[#fff6da] ring-2 ring-[#ffd84d]' : ''}`}
                >
                  <div className="flex items-start gap-2">
                    <div className="sticker-tag flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff4cc] text-xl">{u.icon}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black">{u.name}</span>
                        <span title={`当前等级 Lv.${lv}，等级上限 Lv.${UPGRADE_MAX_LV[u.key]}`} className="shrink-0 rounded border border-[#3b2a1e] bg-[#efe4cf] px-1.5 text-[10px] font-black tabular">Lv.{lv}/{UPGRADE_MAX_LV[u.key]}</span>
                      </div>
                      <div className="mt-0.5 text-[10px] font-bold leading-tight text-[#5b4329]">{info.effect}</div>
                    </div>
                  </div>
                  <div className={`mt-1.5 rounded-lg border px-1.5 py-0.5 text-[10px] font-black leading-tight ${info.highlight ? 'border-[#d97706] bg-[#ffe48a] text-[#7c4a03]' : 'border-[#c8b69b] bg-[#f5efe3] text-[#6b5b4b]'}`}>
                    {info.nextUnlockText}
                  </div>
                  <button
                    disabled={!canBuy}
                    onClick={() => handleBuyUpgrade(u.key, buyMode)}
                    data-tut-buy-pairer={u.key === 'pairer' ? '1' : undefined}
                    className={`mt-1.5 w-full rounded-xl py-1 text-xs font-black ${canBuy || maxed ? 'sticker-btn-mint' : 'sticker-btn'}`}
                  >
                    {maxed ? '✓ 已满级 MAX' : (lv === 0 && (u.key === 'pairer' || u.key === 'auto')) ? `${u.key === 'pairer' ? '购置解锁' : '购置机器'} · ¥${fmtCN(quote.cost)}` : `${quote.count > 1 ? `连升${quote.count}级` : '升级'} · ¥${fmtCN(quote.cost)}`}
                  </button>
                </motion.div>
              );
            })}


            {(() => {
              const lockedItems = UPGRADE_DEFS.filter((u) => !isUpgradeUnlocked(s, u.key));
              if (lockedItems.length === 0) return null;
              const minLv = Math.min(...lockedItems.map((u) => UPGRADE_UNLOCK_MANAGER_LV[u.key]));
              const names = lockedItems.filter((u) => UPGRADE_UNLOCK_MANAGER_LV[u.key] === minLv).map((u) => u.name).join('、');
              return (
                <div className="rounded-xl border border-dashed border-[#a8957c] bg-[#f3ede2] px-2.5 py-2 text-[10px] font-bold text-[#6b5b4b]">
                  <div className="font-black text-[#7d5a2b]">🔒 主播 Lv.{minLv} 解锁：{names}</div>
                  <div className="mt-0.5">买升级（+5经验）或结单（+2经验）晋升主播解锁</div>
                </div>
              );
            })()}
            {nextLocked ? (
              <div className="rounded-2xl border-2 border-[#3b2a1e] bg-[#fff4cc] p-3 shadow-[3px_3px_0_#3b2a1e]">
                <div className="flex items-center gap-2.5">
                  <img src={incBoxUrl(nextLocked.id)} alt="" className="h-11 w-11 object-contain drop-shadow" />
                  <div>
                    <div className="text-xs font-black">新货盘：{nextLocked.name}</div>
                    <div className="text-[10px] font-bold text-[#7d6b58]">解锁后顾客会点它！袋价 ¥{fmtCN(nextLocked.packPrice)}</div>
                  </div>
                </div>
                <button
                  disabled={!canUnlockSeries(s, nextLocked.id)}
                  onClick={() => {
                    if (unlockSeries(sRef.current, nextLocked.id)) {
                      liveSfx.se();
                      showBanner(`🎉 新货盘「${nextLocked.name}」已加入顾客点单池！后续顾客会随机点到它～`, 'green');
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
            )}          </div>
        </aside>

        {/* 中栏：顾客小票 + 暖木桌面大舞台 */}
        <main className="order-1 flex w-full max-w-[720px] min-w-0 flex-col items-center justify-between gap-2 xl:order-none xl:min-h-0 xl:w-auto xl:max-w-none xl:flex-1 xl:overflow-hidden">
          {/* 顶部：直播间人气条（管单量与单质量） + 当前顾客订单小票 */}
          <div className="w-full max-w-[860px] shrink-0 space-y-1">
            <div
              data-fame-bar="true"
              className="sticker-panel flex items-center gap-x-2 rounded-2xl bg-[#fff6e8] px-2.5 py-1 sm:px-3"
              title={`人气来源：拆出高货自动上展示架涨人气（SR +${FAME_PER_RARITY.SR} / 离谱款 +${FAME_PER_RARITY.M} / 小隐藏 +${FAME_PER_RARITY.SP} / 大隐藏 +${FAME_PER_RARITY.SE}）。${fp.tier.title}权益：${fp.tier.unlockText}${fp.next ? `；再涨 ${fp.next.need - fp.cur} 人气升「${fp.next.title}」` : ''}`}
            >
              <div className="flex shrink-0 items-center gap-1 text-xs font-black">
                <span className="rounded-lg border border-[#3b2a1e] bg-[#ff8a5b] px-1.5 py-0.5 text-[11px] text-[#3b2a1e]">🔥 人气 Lv.{fp.idx}</span>
                <span className="hidden text-[#3b2a1e] sm:inline">{fp.tier.title}</span>
                <span className="tabular text-[#e8503a]">{fmtCN(fp.cur)}</span>
              </div>
              <div className="h-2.5 min-w-[36px] flex-1 overflow-hidden rounded-full border border-[#3b2a1e] bg-white" title={fp.next ? `下一档「${fp.next.title}」：${fp.next.unlockText}（还差 ${fp.next.need - fp.cur}）` : '已满档'}>
                <div className="h-full rounded-full bg-gradient-to-r from-[#ff9a3c] to-[#e8503a] transition-all duration-300" style={{ width: `${fp.pct}%` }} />
              </div>
              <span className="shrink-0 text-[9px] font-bold text-[#7d6b58]">{fp.next ? `差${fmtCN(Math.max(0, fp.next.need - fp.cur))}` : 'MAX'}</span>
              <span className="hidden max-w-[160px] shrink-0 truncate text-[10px] font-black text-[#b83a2a] md:inline" title={fp.next ? fp.next.unlockText : ''}>{fp.next ? `下档：${fp.next.unlockText}` : ''}</span>
              <div className="hidden shrink-0 items-center gap-2 text-[10px] font-black text-[#5b4329] sm:flex">
                <span className="rounded bg-white/85 px-1.5 py-0.5" title="人气控制单量：排队人数、交接速度与每单加购袋上限">单量：排{fp.tier.queueCap}人·交接{(fp.tier.restMs / 1000).toFixed(1)}s</span>
                <span className="rounded bg-white/85 px-1.5 py-0.5" title="平台人气订单分成：乘在所有订单收入上，人气越高每单越赚钱！">分成×{fp.tier.orderMult.toFixed(2)}</span>
              </div>
              <button
                onClick={() => setShowRoute(true)}
                className="sticker-btn-cream shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-black"
                title="查看人气与赚钱逻辑说明"
              >
                规则
              </button>
            </div>

            {/* 活力电池条：动态单袋能耗（电池升级省电）· 时间回复（快充升级加速）· 大隐藏超充回血 · 25% 机器省电刻度线 */}
            <div
              data-energy-bar="true"
              data-overcharge={overcharge ? '1' : '0'}
              data-machine-saving={machineSaving ? '1' : '0'}
              className="sticker-panel flex items-center gap-2 rounded-2xl bg-[#f2fbf5] px-2.5 py-1"
              title={`活力与效率规则：每拆 1 袋耗 ${eCost} 活力（电池省电，快充 +${regenRate.toFixed(2)}/秒回到桶满）。当前状态效率 ${Math.round(stateYieldMult(s) * 100)}%（作用于每袋出货金与碰对提成）：空电 50%、半桶 75%、满桶 100%、超充最高 150%！大隐藏 +${seHeal} 活力回血直接拉高状态效率！`}
            >
              <div className="flex shrink-0 items-center gap-1 text-xs font-black">
                <span className="rounded-lg border border-[#3b2a1e] bg-[#6ee7b7] px-1.5 py-0.5 text-[11px] text-[#3b2a1e]">🔋 活力</span>
                <span data-energy-text="true" className={`tabular ${overcharge ? 'text-[#d97706]' : lowEnergy ? 'text-[#e8503a]' : 'text-[#166b46]'}`}>
                  {Math.floor(s.energy)}/{maxE}
                </span>
                {overcharge && <span className="rounded bg-[#ffd84d] px-1 text-[9px] font-black text-[#7c4a03]">⚡超充</span>}
              </div>
              <div className="relative h-3 min-w-[48px] flex-1 overflow-hidden rounded-full border-2 border-[#3b2a1e] bg-white">
                <div
                  className={`h-full transition-all duration-200 ${
                    overcharge ? 'bg-gradient-to-r from-[#fcd34d] to-[#f59e0b]' : energyPct < 25 ? 'bg-gradient-to-r from-[#ff9a3c] to-[#e8503a]' : energyPct < 60 ? 'bg-gradient-to-r from-[#fde047] to-[#f59e0b]' : 'bg-gradient-to-r from-[#6ee7b7] to-[#2cb67d]'
                  }`}
                  style={{ width: `${energyPct}%` }}
                />
                {/* 50% 半桶充沛线刻度 */}
                <div className="pointer-events-none absolute inset-y-0 left-[50%] w-[3px] bg-[#3b2a1e]" title="50% 半桶充沛线（高于此线收益效率接近满值）" />
              </div>
              <div className="flex shrink-0 items-center gap-1 text-[10px] font-black">
                <span className="rounded bg-white/85 px-1 py-0.5 text-[#166b46]" title="当前每拆 1 袋消耗的活力（电池升级可降）">耗{eCost}</span>
                <span className="hidden text-[#1d8a5b] md:inline">+{regenRate.toFixed(2)}/s</span>
                <span className="hidden rounded bg-[#fef3c7] px-1.5 py-0.5 text-[#92400e] sm:inline" title="拆出大隐藏立即回复这么多活力，可超充">大隐藏+{seHeal}</span>
                {machineSaving && <span className="hidden rounded bg-[#ffe4a8] px-1.5 py-0.5 text-[#92400e] lg:inline" title="活力低于半桶：状态收益效率打折中，点右侧「🎤整活」或电池/快充升级可快速提升">效率 {Math.round(stateYieldMult(s) * 100)}%</span>}
              </div>
              <button
                data-open-rhythm="true"
                onClick={() => { liveSfx.unlockAudio(); liveSfx.click(); setRhythmOpen((v) => !v); }}
                title="整活回活力：活力低不用干等！点开玩喊麦节奏小游戏手动回活力（不暂停直播）"
                className={`shrink-0 rounded-xl border-2 border-[#3b2a1e] px-2 py-0.5 text-[11px] font-black shadow-[2px_2px_0_#3b2a1e] transition active:translate-y-0.5 ${lowEnergy ? 'bg-[#ffd84d] text-[#7c4a03]' : 'bg-[#fff4cc] text-[#5b4329]'}`}
              >{rhythmOpen ? '🎤 收起' : '🎤 整活'}</button>
            </div>

            <AnimatePresence>
              {rhythmOpen && (
                <RhythmMiniGame
                  energy={s.energy}
                  maxE={maxE}
                  preview={rhythmGainPreview(s)}
                  onPlay={handleRhythmPlay}
                  onClose={() => setRhythmOpen(false)}
                />
              )}
            </AnimatePresence>

            <AnimatePresence mode="wait">
              {curOrder ? (
                <motion.div
                  key={`order-${curOrder.customerName}-${s.ordersDone}`}
                  initial={{ y: -12, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -12, opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  data-order-ticket="true"
                  className="sticker-panel relative rounded-3xl bg-[#fffcf6] px-4 pb-2 pt-2"
                >
                  {!isDesktop ? (
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#3b2a1e] bg-[#ffe4ee] text-base">{curOrder.avatar}</span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="max-w-[68px] truncate text-xs font-black">{curOrder.customerName}</span>
                              <span className="shrink-0 rounded border border-[#3b2a1e] px-1 text-[9px] font-black" style={{ background: INC_SERIES_MAP[curOrder.seriesId].accent }}>{INC_SERIES_MAP[curOrder.seriesId].short}</span>
                            </div>
                            <div className="text-[9px] font-black text-[#e8503a]">{curOrder.packLabel}<span className="ml-1 text-[#e8503a]">●LIVE</span></div>
                          </div>
                        </div>
                        <div className="shrink-0 rounded-lg border-2 px-1.5 py-0.5 text-[10px] font-black" style={{ background: INC_COLORS[curOrder.wishColor].bg, color: INC_COLORS[curOrder.wishColor].ink }}>
                          许愿{INC_COLORS[curOrder.wishColor].name}+1
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="tabular text-base font-black leading-tight text-[#e8503a]">{curOrder.queue}<span className="text-[10px]">袋</span></div>
                          <div className="text-[8px] font-bold text-[#8c7a63]">待拆·余{curOrder.bonusLeft}</div>
                        </div>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2 border-t border-dashed border-[#d8c7ad] pt-1.5">
                        <div className="shrink-0 rounded-md bg-[#bfead7] px-1.5 py-0.5 text-[10px] font-black text-[#143f2e]">预计 <span data-order-est-income="true" className="tabular">¥{fmtCN(pairTotalOnBoard)}</span></div>
                        <div className="flex flex-1 items-center gap-1 overflow-x-auto whitespace-nowrap text-[9px] font-bold text-[#5b4329]" style={{ scrollbarWidth: 'none' }}>
                          <span className="text-[#8c7a63]">排队</span>
                          {s.nextQueue.map((p, i) => (
                            <span key={`${p.name}-${i}`} className="shrink-0 rounded bg-[#faf3e6] px-1 py-0">
                              {p.heat >= 0.82 ? '🔥' : p.heat >= 0.65 ? '♨️' : '❄️'}{INC_SERIES_MAP[(p.seriesId || 'forest')].short}·{[6, 8, 17, 30, 45][p.tierIdx]}袋
                            </span>
                          ))}
                        </div>
                      </div>
                      {bagAddedNotice && (
                        <div key={bagAddedNotice.id} className="mt-0.5 text-center text-[9px] font-black text-[#1d8a5b]">✨ {bagAddedNotice.reason} +{bagAddedNotice.count} 袋！</div>
                      )}
                    </div>
                  ) : (
                    <>
                  <div className="grid grid-cols-4 items-center gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="sticker-tag flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ffe4ee] text-lg">{curOrder.avatar}</div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-xs font-black">{curOrder.customerName}</span>
                          <span className="shrink-0 rounded-md border border-[#3b2a1e] px-1 text-[9px] font-black text-[#3b2a1e]" style={{ background: INC_SERIES_MAP[curOrder.seriesId].accent }} title={`客人指定要拆「${INC_SERIES_MAP[curOrder.seriesId].name}」`}>
                            {INC_SERIES_MAP[curOrder.seriesId].short}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-nowrap items-center gap-1 overflow-hidden whitespace-nowrap">
                          <span className="sticker-tag shrink-0 whitespace-nowrap rounded bg-[#ffd84d] px-1.5 py-0 text-[10px] font-black">{curOrder.packLabel.replace(/\s+/g, '')}</span>
                          <span className="shrink-0 whitespace-nowrap rounded bg-[#e8503a] px-1 py-0 text-[8px] font-black text-white">●LIVE {viewersText}</span>
                        </div>
                      </div>
                    </div>

                    <div className="min-w-0 text-center">
                      <div className="text-[9px] font-black text-[#7d6b58]">🎯 许愿衬卡色</div>
                      <div className="mt-0.5 flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border-2 px-1.5 py-0.5 text-[11px] font-black shadow-[2px_2px_0_#3b2a1e]" style={{ background: INC_COLORS[curOrder.wishColor].bg, color: INC_COLORS[curOrder.wishColor].ink }}>
                        <span className="inline-block h-2.5 w-2.5 rounded-full border border-black/20" style={{ background: INC_COLORS[curOrder.wishColor].border }} />
                        {INC_COLORS[curOrder.wishColor].name}
                        <span className="text-[9px] font-bold">+1袋</span>
                      </div>
                    </div>

                    <div className="min-w-0 text-center">
                      <div className="text-[9px] font-black text-[#7d6b58]">本单待拆盲袋</div>
                      <motion.div
                        key={`${s.ordersDone}-${curOrder.queue}`}
                        initial={{ scale: bagAddedNotice ? 1.4 : 1.12 }}
                        animate={{ scale: 1 }}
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

                    <div className="sticker-tag min-w-0 rounded-xl bg-[#bfead7] px-2 py-1 text-center">
                      <div className="text-[9px] font-black text-[#1d5c43]">本单预计收入</div>
                      <div data-order-est-income="true" className="tabular truncate text-base font-black leading-tight text-[#143f2e]">¥{fmtCN(pairTotalOnBoard)}</div>
                      <div className="text-[9px] font-bold text-[#1d5c43]">已碰 {curOrder.pairs} 次 · 结单发</div>
                    </div>
                  </div>



                  <div className="mt-1 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap border-t border-dashed border-[#d8c7ad] pt-1 text-[10px] font-bold text-[#7d6b58] lg:overflow-hidden" style={{ scrollbarWidth: 'none' }}>
                    <span className="font-black text-[#5b4329]" title="火苗🔥代表顾客热乎度：等太久小费会降温，升级机器加快做单保持热乎！">⏳ 排队</span>
                    {s.nextQueue.map((p, i) => (
                      <span key={`${p.name}-${i}`} className="rounded-lg border border-[#d8c7ad] bg-[#faf3e6] px-2 py-0 text-[#5b4329]">
                        {p.heat >= 0.82 ? '🔥' : p.heat >= 0.65 ? '♨️' : '❄️'}{i + 1}.{p.avatar}（{INC_SERIES_MAP[(p.seriesId || 'forest')].short}·拍1拆{[6, 8, 17, 30, 45][p.tierIdx]}）
                      </span>
                    ))}
                  </div>
                    </>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key={`done-${s.ordersDone}`}
                  initial={{ scale: 0.96, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  data-order-done="true"
                  className="sticker-panel relative overflow-hidden rounded-3xl bg-[#e9f9f0] px-4 py-2.5"
                >
                  {summary && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-black text-[#1d5c43]">
                          <span className="text-lg">{summary.avatar}</span>
                          <span>「{summary.customerName}」的包裹已打包寄出！</span>
                        </div>
                        <div className="mt-0.5 text-[11px] font-bold text-[#2b6b4f]">
                          底金 ¥{fmtCN(summary.baseFee)} + 出货 ¥{fmtCN(summary.bagFee || 0)} + 提成 ¥{fmtCN(summary.pairCash)} + 小费杂项 ¥{fmtCN(summary.tip + summary.leftover)}（共拆 {summary.bags} 袋）

                          <span className="ml-1.5 inline-block rounded border border-[#e8503a] bg-[#fff4cc] px-1.5 py-0 text-[10px] font-black text-[#e8503a]">🔥 本单高货涨人气 +{fmtCN(summary.fameGained || 0)}</span>
                        </div>
                        {(summary.showcaseIds || []).length > 0 && (
                          <div className="mt-1 flex items-center gap-1">
                            <span className="text-[10px] font-black text-[#1d5c43]">📸 高货已发走（已转为展示人气）：</span>
                            {summary.showcaseIds.slice(0, 6).map((id, idx) => (
                              <span key={`${id}-${idx}`} className="flex h-7 w-7 items-center justify-center rounded-md border border-[#3b2a1e] bg-white/80">
                                <img src={incThumbUrl(id)} alt="" className="h-6 w-6 object-contain" />
                              </span>
                            ))}
                            {summary.showcaseCount > 6 && <span className="text-[10px] font-black text-[#1d5c43]">+{summary.showcaseCount - 6}</span>}
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="tabular text-2xl font-black text-[#1d5c43]">+¥{fmtCN(summary.total)}</div>
                        {(summary.critMult || 1) > 1 && <div className="inline-block rounded bg-[#e8503a] px-1.5 text-[10px] font-black text-white">🔥 金主暴击 ×{summary.critMult}！</div>}
                        <div className="text-[10px] font-black text-[#2b8a67]">镜头展示架已清空 · 下一位马上来</div>
                      </div>
                      <motion.div
                        initial={{ scale: 2, opacity: 0, rotate: -25 }}
                        animate={{ scale: 1, opacity: 1, rotate: -14 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 16 }}
                        className="pointer-events-none absolute right-32 top-2 rounded-lg border-2 border-[#e8503a] px-1.5 text-xs font-black text-[#e8503a]"
                      >
                        已发货
                      </motion.div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 中部：直播间桌面陈设现场（盲袋堆+呼唤铃 / 编号直播垫纸 / 亚克力展示架 / 公屏弹幕） */}
          {isDesktop ? (
<div data-stage-wrap="true" className="flex min-h-0 w-full max-w-[980px] flex-1 items-center justify-center overflow-hidden">
            <div
            data-wood-mat="true"
            data-room-mat={rd.matId}
            style={{ height: '100%', maxHeight: 540, backgroundImage: rd.mat.bgImage, backgroundSize: rd.mat.bgSize, boxShadow: rd.mat.glowShadow }}
            className="wood-mat relative flex min-h-0 w-full flex-col overflow-hidden rounded-[1.8rem] p-2.5 sm:p-3"
            >
              {/* 三列道具陈设 */}
              <div
                className="grid min-h-0 flex-1 items-stretch gap-2.5"
                style={{ gridTemplateColumns: 'clamp(72px, 7.2vw, 96px) minmax(0, 1fr) clamp(136px, 13.5vw, 184px)' }}
              >
                {/* 左列：未拆盲袋堆 + 呼唤铃 + 机器徽章 */}
                <div className="flex min-h-0 flex-col items-center justify-center gap-2.5">
                  {/* 盲袋堆 */}
                  <button
                    onClick={(e) => { if (e.detail > 0) manualSpawnOne(); }}
                    title="点这摞盲袋也能拆袋上桌（碰对加拆后新袋会码到这摞上）"
                    className="sticker-card relative flex w-full flex-col items-center rounded-xl bg-[#fff8ea] px-1 pb-1.5 pt-2 transition hover:-translate-y-0.5"
                  >
                    <span className={`sticker-tag rounded-md px-1.5 py-0 text-[10px] font-black leading-tight ${(curOrder?.queue ?? 0) > 0 ? 'bg-[#ffd84d]' : 'bg-[#efe7da]'}`}>剩 {curOrder?.queue ?? 0} 袋</span>
                    <motion.div
                      key={`bagstack-${(curOrder?.queue ?? 0) > 0 ? (curOrder?.queue ?? 0) >= 5 ? 'high' : 'mid' : 'empty'}`}
                      initial={{ y: -4 }}
                      animate={{ y: 0 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                    >
                      <svg viewBox="0 0 80 76" className="my-0.5 h-20 w-20 shrink-0 drop-shadow-sm">
                        {(curOrder?.queue ?? 0) === 0 ? (
                          <>
                            <rect x="16" y="18" width="48" height="46" rx="5" fill="none" stroke="#cbb79d" strokeWidth="2" strokeDasharray="4 3" />
                            <path d="M28 42 l24 0" stroke="#cbb79d" strokeWidth="2" strokeLinecap="round" />
                            <text x="40" y="34" textAnchor="middle" fontSize="9" fontWeight="900" fill="#b39b7f">拆空啦</text>
                          </>
                        ) : (
                          <>
                            {(curOrder?.queue ?? 0) >= 3 && (
                              <g transform="rotate(-8 40 40)">
                                <rect x="14" y="18" width="52" height="52" rx="5" fill="#ece4d4" stroke="#3b2a1e" strokeWidth="2.5" />
                                <path d="M14 18 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4" fill="none" stroke="#3b2a1e" strokeWidth="2" />
                              </g>
                            )}
                            {(curOrder?.queue ?? 0) >= 2 && (
                              <g transform="rotate(6 40 42)">
                                <rect x="14" y="16" width="52" height="52" rx="5" fill="#f6efe2" stroke="#3b2a1e" strokeWidth="2.5" />
                                <circle cx="40" cy="42" r="11" fill="#ffd84d" opacity="0.6" />
                              </g>
                            )}
                            <g transform="rotate(-3 40 40)">
                              <rect x="14" y="14" width="52" height="52" rx="5" fill="#fffcf4" stroke="#3b2a1e" strokeWidth="2.5" />
                              <rect x="18" y="20" width="44" height="5" rx="1" fill="#e6dccb" />
                              <circle cx="40" cy="43" r="13" fill={curOrder ? INC_SERIES_MAP[curOrder.seriesId].accent : curSeries.accent} opacity="0.9" />
                              <text x="40" y="47" textAnchor="middle" fontSize="13" fontWeight="900" fill="#3b2a1e">袋</text>
                              <path d="M16 62 h48" stroke="#d8cbb8" strokeWidth="2" strokeDasharray="3 2" />
                            </g>
                          </>
                        )}
                      </svg>
                    </motion.div>
                    <span className="text-[9px] font-black text-[#6b5135]">{curOrder ? INC_SERIES_MAP[curOrder.seriesId].short + '盲袋' : '盲袋堆'}{(curOrder?.queue ?? 0) > 0 ? '·点拆' : '·待加拆'}</span>
                  </button>

                  {/* 呼唤铃（按铃） */}
                  <button
                    onClick={ringBellManual}
                    data-room-bell={rd.bellId}
                    data-bell-chain={bc.ready ? 'ready' : bc.active ? 'wait' : 'idle'}
                    title={BELL_CHAIN_TIP}
                    className={`relative flex w-full min-w-0 max-w-full flex-col items-center rounded-xl border-2 py-1 transition active:scale-95 ${bc.ready ? 'animate-pulse border-[#b45309] bg-[#fff3c4] ring-4 ring-[#ffd84d]' : bc.active ? 'border-[#2cb67d] bg-[#e9f9f0]' : 'border-transparent bg-transparent hover:bg-white/50'}`}
                  >
                    {bellGain && <motion.span key={`db-${bellGain.tick}`} initial={{ opacity: 1, y: 2, scale: 1.25 }} animate={{ opacity: 0, y: -18, scale: 1 }} transition={{ duration: 1.0 }} className={`pointer-events-none absolute -top-2 right-0 z-20 rounded border border-[#3b2a1e] px-1.5 text-xs font-black ${bellGain.gain >= 6 ? 'bg-[#ffd84d] text-[#7c4a03]' : 'bg-[#e9f9f0] text-[#1d8a5b]'}`}>+{bellGain.gain}⚡</motion.span>}
                    {bellFx.showRing && (
                      <motion.div
                        key={`ring-${bellFx.tick}`}
                        initial={{ scale: 0.4, opacity: 0.9 }}
                        animate={{ scale: 1.7, opacity: 0 }}
                        transition={{ duration: 0.55 }}
                        className="pointer-events-none absolute inset-0 m-auto h-12 w-12 rounded-full border-4 border-[#ffd84d]"
                      />
                    )}
                    <motion.div
                      key={bellFx.tick}
                      initial={bellFx.tick > 0 ? { scaleY: 1.2, y: -3 } : false}
                      animate={{ scaleY: 1, y: 0 }}
                      transition={{ type: 'spring', stiffness: 700, damping: 14 }}
                      className="h-14 w-14"
                    >
                      <svg viewBox="0 0 80 64" className="h-full w-full drop-shadow-[2px_3px_0_rgba(59,42,30,0.35)]">
                        <defs>
                          <linearGradient id="bellMetalLive" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor={rd.bell.d1} />
                          <stop offset="50%" stopColor={rd.bell.d2} />
                          <stop offset="100%" stopColor={rd.bell.d3} />
                          </linearGradient>
                          </defs>
                          <ellipse cx="40" cy="54" rx="34" ry="8" fill={rd.bell.baseOuter} />
                          <ellipse cx="40" cy="51" rx="31" ry="6.5" fill={rd.bell.baseInner} />
                          <path d="M13 49 C13 23, 67 23, 67 49 Z" fill="url(#bellMetalLive)" stroke={rd.bell.stroke} strokeWidth="2.5" />
                          <path d="M22 44 C23 32, 32 28, 38 29" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.85" />
                          <rect x="36" y="14" width="8" height="9" rx="2" fill={rd.bell.stem} />
                          <ellipse cx="40" cy="14" rx="10" ry="5" fill={rd.bell.btn} stroke="#3b2a1e" strokeWidth="2" />
                      </svg>
                    </motion.div>
                    {bc.ready ? (
                      <span className="mt-0.5 max-w-full whitespace-nowrap rounded-md border border-[#3b2a1e] bg-[#ffd84d] px-0.5 text-[9px] font-black text-[#7c4a03]">快拍+{bc.gainIfRing}⚡</span>
                    ) : bc.active ? (
                      <span className="mt-0.5 whitespace-nowrap text-[9px] font-black text-[#166b46]">再碰才延时</span>
                    ) : (
                      <span className="whitespace-nowrap text-[9px] font-black text-[#6b5135]">呼唤铃连携</span>
                    )}
                    {bc.active && <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full border border-[#3b2a1e] bg-white"><div className={`h-full transition-all ${bc.ready ? 'bg-gradient-to-r from-[#f59e0b] to-[#e8503a]' : 'bg-[#2cb67d]'}`} style={{ width: `${Math.max(0, Math.min(100, (bc.remainMs / 3000) * 100))}%` }} /></div>}
                  </button>

                  {/* 自动机/机械手状态小徽章（点击快捷购买升级） */}
                  <div className="flex w-full items-center justify-center gap-1">
                    <button
                      onClick={() => handleBuyUpgrade('auto', 1)}
                      title={machineSaving ? `活力低于半桶充沛线：出货与提成效率打折中，大隐藏+${seHeal}超充拉满（点击升级）` : `自动拆袋机 Lv.${s.autoLv}（点击购买/升级）`}
                      className={`sticker-tag flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[9px] font-black ${s.autoLv > 0 ? (machineSaving ? 'bg-[#ffe4a8]' : 'bg-[#bfead7]') : 'bg-[#efe7da] opacity-75'}`}
                    >
                      {machineSaving ? '⚡省' : '🤖'}{s.autoLv}
                    </button>
                    <button
                      onClick={() => handleBuyUpgrade('pairer', 1)}
                      title={`配对机械手 Lv.${s.pairerLv}（点击购买/升级）`}
                      className={`sticker-tag flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[9px] font-black ${s.pairerLv > 0 ? 'bg-[#ffd84d]' : 'bg-[#efe7da] opacity-75'}`}
                    >
                      🦾{s.pairerLv}
                    </button>
                  </div>
                </div>

                {/* 中央：带胶带贴角的白色直播编号垫纸 */}
                <div className="relative flex min-h-0 flex-col rounded-xl border-2 bg-[#fffdf8] p-2 shadow-[inset_0_0_18px_rgba(180,150,100,0.12)]" style={{ borderColor: rd.mat.innerBorder }}>
                {/* 四角胶带（随桌垫配色变化） */}
                <span className="pointer-events-none absolute -left-2 -top-1.5 h-4 w-10 -rotate-45 rounded-sm" style={{ background: rd.mat.tape }} />
                <span className="pointer-events-none absolute -right-2 -top-1.5 h-4 w-10 rotate-45 rounded-sm" style={{ background: rd.mat.tape }} />
                <span className="pointer-events-none absolute -bottom-1.5 -left-2 h-4 w-10 rotate-45 rounded-sm" style={{ background: rd.mat.tape }} />
                <span className="pointer-events-none absolute -bottom-1.5 -right-2 h-4 w-10 -rotate-45 rounded-sm" style={{ background: rd.mat.tape }} />

                  {/* 垫纸标题 + A4 规则贴纸 */}
                  <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2 pl-1">
                    <span className="truncate text-[10px] font-black tracking-wide text-[#7d6b58]">📋 对对碰直播垫（按顺序编号摆位）</span>
                    <div className="shrink-0 -rotate-2 rounded border border-[#d8cbb8] bg-[#fff8ea] px-1.5 py-0.5 text-[9px] font-black leading-tight text-[#b83a2a] shadow-sm">
                      碰1加1 · 许愿+1 · 三连+2 · 清台+3
                    </div>
                  </div>

                  {renderBoardGrid()}
                </div>

                {/* 右列：透明亚克力三层阶梯展示架（本单高货陈列，结单发货清空） */}
                <div data-showcase-rack="true" data-room-rack={rd.rackId} className="flex min-h-0 flex-col rounded-xl border-2 p-1.5 shadow-sm" style={{ borderColor: rd.rack.border, background: rd.rack.bg, boxShadow: rd.rack.glowShadow }}>
                <div className="mb-1 shrink-0 text-center">
                <div className="sticker-tag inline-block rounded-md px-2 py-0 text-[10px] font-black" style={{ background: rd.rack.badgeBg, color: rd.rack.badgeText }}>✨ 镜头展示架</div>
                    <div className="mt-0.5 text-[8px] font-bold text-[#8c7a63]">本单高货陈列 · 结单发走</div>
                  </div>

                  {/* 亚克力三层架身（玻璃反光质感） */}
                  <div
                    className="flex min-h-0 flex-1 flex-col justify-between gap-1 rounded-lg border border-white/90 p-1"
                    style={{ background: rd.rack.innerBg, boxShadow: 'inset 0 2px 8px rgba(255,255,255,0.85), 0 3px 8px rgba(59,42,30,0.08)' }}
                  >
                    {[0, 1, 2, 3].map((rowIdx) => {
                      const rowItems = sortedShowcase.slice(rowIdx * 3, rowIdx * 3 + 3);
                      return (
                        <div key={rowIdx} className="relative flex min-h-0 flex-1 flex-col justify-end rounded-md border border-white/80 bg-white/40 px-0.5 pb-1 pt-0.5 shadow-[0_3px_4px_rgba(59,42,30,0.08)]">
                          <div className="grid h-full grid-cols-3 items-end gap-1">
                            {[0, 1, 2].map((colIdx) => {
                              const p = rowItems[colIdx];
                              return (
                                <div key={colIdx} className="relative flex h-full items-center justify-center">
                                  {p ? (
                                    <motion.button
                                      layout
                                      initial={{ scale: 0.2, opacity: 0, y: -14 }}
                                      animate={{ scale: 1, opacity: 1, y: 0 }}
                                      transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                                      onClick={() => openSingleInspect(p.id, sortedShowcase.map((x) => x.id))}
                                      title={`${p.name}（${p.rarity}）摆在镜头前展示，点击看大图`}
                                      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-md border ${p.rarity === 'SE' ? 'border-[#eab308] bg-gradient-to-b from-[#fef9c3] to-[#fde68a]/80' : p.rarity === 'SP' ? 'border-[#f472b6] bg-gradient-to-b from-[#fce7f3] to-[#fbcfe8]/80' : p.rarity === 'SR' ? 'border-[#c084fc] bg-[#f3e8ff]/80' : 'border-[#e879f9] bg-[#fdf4ff]/80'}`}
                                    >
                                      {(p.rarity === 'SE' || p.rarity === 'SP') && (
                                        <motion.span animate={{ opacity: [0.3, 0.8, 0.3] }} transition={{ repeat: Infinity, duration: 1.8 }} className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(255,255,255,0.9)_0%,transparent_70%)]" />
                                      )}
                                      <img src={incThumbUrl(p.id)} alt={p.name} className="relative z-10 max-h-[80%] max-w-[90%] object-contain drop-shadow-sm" decoding="async" />
                                      <span className={`relative z-10 rounded px-0.5 text-[7px] font-black leading-tight ${p.rarity === 'SE' ? 'bg-[#eab308] text-white' : p.rarity === 'SP' ? 'bg-[#ec4899] text-white' : p.rarity === 'SR' ? 'bg-[#a855f7] text-white' : 'bg-[#d946ef] text-white'}`}>
                                        {p.rarity === 'M' ? '怪' : p.rarity}
                                      </span>
                                    </motion.button>
                                  ) : (
                                    <div className="flex h-full w-full items-center justify-center">
                                      <span className="h-2 w-6 rounded-[50%] bg-black/[0.06]" />
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          {/* 亚克力层板前沿高光挡边 */}
                          <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-[3px] rounded-b-md" style={{ background: rd.rack.barColor }} />
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-1 shrink-0 rounded bg-white/80 px-1 py-0.5 text-center text-[9px] font-black leading-tight text-[#7d6b58]">
                    高货 {s.showcase?.length || 0} 件 · <span className="text-[#e8503a]">人气 +{curOrder?.fameGainedInOrder || 0}</span>
                  </div>
                </div>
              </div>

              {/* 高货从盲袋堆飞向展示架的过渡动画 */}
              <div className="pointer-events-none absolute inset-0 z-50">
                <AnimatePresence>
                  {flyRare.map((f) => (
                    <motion.div
                      key={f.id}
                      initial={{ left: '8%', top: '32%', scale: 0.4, opacity: 0, rotate: -20 }}
                      animate={{ left: '85%', top: '28%', scale: [0.4, 1.25, 0.8], opacity: [0, 1, 1, 0], rotate: 8 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.68, ease: 'easeOut' }}
                      className="absolute -translate-x-1/2 -translate-y-1/2"
                    >
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#eab308] bg-white/85 shadow-[0_0_24px_rgba(234,179,8,0.65)]">
                        <img src={incThumbUrl(f.itemId)} alt="" className="h-12 w-12 object-contain" />
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>

              {/* 木桌下沿：直播间公屏弹幕条 */}
              {renderDanmakuBar()}
            </div>
          </div>
          ) : (
            <div className="w-full">{mobileStageJsx}</div>
          )}

          {/* 底部拆袋控制条 */}
          <div className="flex w-full max-w-[640px] shrink-0 flex-col items-center gap-1">
            {curOrder && curOrder.queue > 0 ? (
              <button
                data-main-action="spawn"
                onPointerDown={(e) => {
                  if (e.button !== 0) return; // 只响应鼠标左键
                  e.preventDefault();
                  holdingManualRef.current = true;
                  lastManualAtRef.current = performance.now();
                  manualSpawnOne();
                }}
                onPointerUp={() => { holdingManualRef.current = false; }}
                onPointerLeave={() => { holdingManualRef.current = false; }}
                onPointerCancel={() => { holdingManualRef.current = false; }}
                onContextMenu={(e) => e.preventDefault()}
                className={`mobile-hold-btn w-full shrink-0 rounded-2xl px-4 py-2 xl:py-2.5 text-center select-none touch-none lg:px-6 ${lowEnergy ? 'sticker-btn-cream' : 'sticker-btn-coral'}`}
              >
                <div className="text-lg font-black tracking-wide">
                  {lowEnergy ? `📦 疲惫拆袋（待拆 ${curOrder.queue} 袋）` : `📦 拆盲袋上桌！（本单待拆 ${curOrder.queue} 袋）`}
                </div>
                <div className={`text-[10px] font-bold lg:text-[11px] ${lowEnergy ? 'text-[#8a5a08]' : 'text-[#ffe8df]'}`}>
                  {lowEnergy ? `当前收益效率 ${Math.round(stateYieldMult(s) * 100)}%（满桶100%）· 出大隐藏 +${seHeal} 回血` : `拆 1 袋耗 ${eCost} 活力 · 收益效率 ${Math.round(stateYieldMult(s) * 100)}%（满桶100%）`}
                </div>
              </button>
            ) : curOrder ? (
              <button
                data-main-action="finish"
                onClick={flashPairableHint}
                className={`w-full shrink-0 rounded-2xl px-6 py-2.5 text-center ${hasPairOnBoard ? 'sticker-btn-cream' : 'sticker-btn-mint'}`}
              >
                <div className="text-lg font-black tracking-wide">
                  {hasPairOnBoard ? '🖐 待拆袋暂时清空！去把直播垫上的对子碰掉' : '🎁 正在给客人打包发货…'}
                </div>
                <div className={`text-[11px] font-bold ${hasPairOnBoard ? 'text-[#6b4a1b]' : 'text-[#e6fff3]'}`}>
                  {hasPairOnBoard ? '（点我高亮对子位置）碰对还会加拆 · 展示架高货随单一起发走' : '结单报酬马上到账，展示架清空迎接下一位！'}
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
              <img src={incBoxUrl(s.seriesId)} alt="" className="h-5 w-5 object-contain" />
              空格键也能拆袋
            </div>
          </div>
        </main>

        {showRight && (
        <aside className="order-3 flex w-full max-w-[720px] flex-col gap-2.5 xl:order-none xl:w-[260px] xl:max-w-none xl:overflow-y-auto" style={{ scrollbarWidth: 'none' }}>
          {/* 当前目标 */}
          <div className="sticker-panel rounded-3xl bg-[#fff8dc] p-3.5">
            <div className="flex items-center justify-between text-xs font-black">
              <span>🎯 当前目标</span>
              <span className="text-[10px] font-bold text-[#8c7a63]">{s.milestonesClaimed.length}/{INC_MILESTONES.length}</span>
            </div>
            {nextMilestone ? (
              <div className="mt-1.5">
                <div className="text-xs font-black leading-snug">{nextMilestone.title}</div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold text-[#7d6b58]">
                  <span>{nextMilestone.progress ? nextMilestone.progress(s) : ''}</span>
                  <span className="rounded bg-[#2cb67d] px-1.5 py-0.5 font-black text-white">奖 ¥{fmtCN(nextMilestone.reward)}</span>
                </div>
              </div>
            ) : (
              <div className="mt-1 text-xs font-black text-[#2b8a67]">🏆 全部目标达成！冲击图鉴与分店吧！</div>
            )}
          </div>

          {/* 私藏展柜精简条（不铺 12 格占屏，点击小图看大图、点「图鉴」看全部） */}
          <div className="sticker-panel rounded-3xl p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-black">🖼 私藏展柜</span>
              <span className="rounded-md bg-[#bfead7] px-2 py-0.5 text-[11px] font-black text-[#143f2e]">+¥{fmtCN(shelfPS)}/秒</span>
            </div>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {Array.from({ length: 4 }).map((_, i) => {
                const it = shelfGroup.items[i];
                return it ? (
                  <button key={i} onClick={() => openSingleInspect(it.id, shelfGroup.items.map((x) => x.id))} className="sticker-tag flex h-12 items-center justify-center rounded-xl bg-[#f6efe3] hover:-translate-y-0.5 transition" title="点击查看大图（私藏展柜永久收租）">
                    <img src={incThumbUrl(it.id)} alt="" className="h-9 w-9 object-contain drop-shadow-sm" decoding="async" />
                  </button>
                ) : <div key={i} className="flex h-12 items-center justify-center rounded-xl border-2 border-dashed border-[#d6c3a3] text-[10px] text-[#b3a086]">空</div>;
              })}
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] font-bold text-[#8c7a63]">
              <span>{shelfGroup.synergyText || '图鉴宝贝永久收租'}</span>
              <button onClick={() => setDexOpen('normal')} className="font-black text-[#2b8a67] hover:underline">全部 {shelfGroup.count}/12 ›</button>
            </div>
          </div>

          {/* 次级功能收纳入口（分店买得起了亮红点！） */}
          <div className="grid grid-cols-2 gap-2.5">
            <button onClick={() => setBranchOpen(true)} className="sticker-btn relative rounded-2xl px-3 py-2.5 text-xs font-black">
              🏪 分店
              {s.cash >= bCost && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-[#e8503a]" />}
            </button>
            <button onClick={() => setShowRoute(true)} className="sticker-btn rounded-2xl px-3 py-2.5 text-xs font-black">📖 玩法说明</button>
            </div>

            <button onClick={() => setDecorOpen(true)} className="sticker-btn flex w-full items-center justify-between rounded-2xl bg-[#ffeef5] px-3 py-2.5 text-xs font-black transition hover:-translate-y-0.5">
            <span className="flex items-center gap-1.5"><Palette className="h-3.5 w-3.5 text-[#e8503a]" /> 装修直播间</span>
            <span className="rounded-md bg-white/85 px-1.5 py-0.5 text-[10px] text-[#1d8a5b]">
            {roomDecorBonusPct(s) > 0 ? `收益 +${roomDecorBonusPct(s)}%` : '装扮还能涨收益'}
            </span>
            </button>
            </aside>
        )}
      </div>

      {/* 顶部喜报横幅 */}
      <div className="pointer-events-none fixed left-1/2 z-[90] w-full max-w-xl -translate-x-1/2 px-4" style={{ top: isDesktop ? 72 : s.tutorialDone ? 58 : 182 }}>
        <AnimatePresence>
          {banner && (
            <motion.div key={banner.id} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className={`sticker-tag mx-auto block w-fit max-w-[min(92vw,520px)] whitespace-normal rounded-2xl px-4 py-2 text-center text-xs leading-snug sm:text-sm font-black ${banner.tone === 'green' ? 'bg-[#2cb67d] text-white' : banner.tone === 'coral' ? 'bg-[#e8503a] text-white' : 'bg-[#ffd84d] text-[#3b2a1e]'}`}>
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
              <img src={incThumbUrl(dragVisual.id)} alt="" className="h-16 w-16 object-contain" draggable={false} />
            </div>
            <div className="text-center text-[10px] font-black" style={{ color: INC_COLORS[dragVisual.color].ink }}>
              {INC_COLORS[dragVisual.color].name}
            </div>
          </div>
        </div>
      )}

      {/* 弹窗层：同步挂载/卸载（不用 AnimatePresence 等退场动画，关闭立即物理移除 DOM，杜绝隐形遮罩拦截点击） */}
      <>
        {dexOpen && <DexModal key="dex" state={s} initialMode={dexOpen} suspended={inspectId !== null} onClose={() => setDexOpen(null)} onInspect={handleDexInspect} />}
        {inspectId && <InspectModal itemId={inspectId} state={s} ids={inspectList} onSelect={setInspectId} onClose={closeInspect} />}
        {decorOpen && (
        <RoomDecorModal
        key="room-decor"
        state={s}
        onClose={() => setDecorOpen(false)}
        onBuy={(id) => {
          if (buyRoomDecor(sRef.current, id)) {
            liveSfx.se();
            window.setTimeout(() => liveSfx.coin(), 130);
            saveIncState(sRef.current);
            commit();
            if (decorBurstTimerRef.current) window.clearTimeout(decorBurstTimerRef.current);
            setDecorBurst({ id: Date.now() + Math.random(), name: ROOM_DECOR_MAP[id]?.name || '新装修', bonusPct: roomDecorBonusPct(sRef.current) });
            decorBurstTimerRef.current = window.setTimeout(() => setDecorBurst(null), 1950);
          }
        }}
        onEquip={(id) => {
        if (equipRoomDecor(sRef.current, id)) {
        liveSfx.click();
        saveIncState(sRef.current);
        commit();
        }
        }}
        />
        )}
        {reveal && <RevealOverlay key="rev" payload={reveal} suspended={inspectId !== null} onClose={() => setReveal(null)} onInspect={(id) => openSingleInspect(id)} />}

        {/* 货盘授权与接单偏好弹窗 */}
        {shopOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-[#3b2a1e]/45 p-4 backdrop-blur-[2px]" onClick={(e) => { if (e.target === e.currentTarget) setShopOpen(false); }}>
            <div className="sticker-panel max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-3xl p-6">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black">🛍 货盘授权与接单偏好</h3>
                  <p className="mt-0.5 text-xs font-bold text-[#7d6b58]">每位顾客会<b>指定点一个已解锁系列</b>来拆；新授权解锁的系列自动加入点单池！</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                <button onClick={() => { setShopOpen(false); setDecorOpen(true); }} className="sticker-btn flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-black"><Palette className="h-3.5 w-3.5" /> 装修</button>
                <button onClick={() => setShopOpen(false)} className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl"><X className="h-5 w-5" /></button>
                </div>
                </div>

              {/* 接单模式切换 */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#3b2a1e] bg-[#fff4cc] p-3">
                <div>
                  <div className="text-xs font-black">当前接单模式：{s.preferSeriesId === 'all' ? '🎲 随机点单（平台推流：结算 ×2 + 人气 +35%）' : `📌 指定只接「${INC_SERIES_MAP[s.preferSeriesId].name}」（小圈子专场）`}</div>
                  <div className="text-[11px] font-bold text-[#7d6b58]">🎲 随机点单（默认推荐）：平台官方推流扶持，订单税前收入整体 ×2 且人气获取 +35%，赚钱涨人气两开花！📌 指定系列：只接该系列小圈子订单（不享平台推流补贴），适合定向刷某系列图鉴、品相与大隐藏收藏！</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => { sRef.current.preferSeriesId = 'all'; liveSfx.click(); commit(); }}
                    className={`rounded-xl px-3 py-2 text-xs font-black ${s.preferSeriesId === 'all' ? 'sticker-btn-coral' : 'sticker-btn'}`}
                  >
                    🎲 随机接已解锁系列
                  </button>

                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {INC_SERIES.map((m) => {
                  const unlocked = s.unlocked.includes(m.id);
                  const isPreferred = s.preferSeriesId === m.id;
                  return (
                    <div key={m.id} className={`sticker-card rounded-2xl p-3.5 ${isPreferred ? 'bg-[#fff4cc]' : unlocked ? 'bg-[#fffcf6]' : 'bg-[#f4efe6]'}`}>
                      <div className="flex items-center gap-2.5">
                        <img src={incBoxUrl(m.id)} alt="" className={`h-12 w-12 object-contain ${unlocked ? '' : 'grayscale opacity-70'}`} />
                        <div>
                          <div className="text-sm font-black">{m.name}</div>
                          <div className="text-xs font-bold text-[#7d6b58]">袋价 ¥{fmtCN(m.packPrice)} · {unlocked ? '已加入点单池' : '未授权'}</div>
                        </div>
                      </div>
                      {unlocked ? (
                        <button
                          onClick={() => {
                            sRef.current.preferSeriesId = isPreferred ? 'all' : m.id;
                            liveSfx.click();
                            showBanner(isPreferred ? '🎲 已恢复随机接所有已解锁系列' : `📌 已指定只接「${m.name}」顾客（当前这单照常完成）`, 'green');
                            commit();
                            setShopOpen(false);
                          }}
                          className={`mt-3 w-full rounded-xl py-2 text-xs font-black ${isPreferred ? 'sticker-btn-cream' : 'sticker-btn-mint'}`}
                        >
                          {isPreferred ? '✓ 当前只接此系列（点我恢复随机）' : `指定只接「${m.short}」`}
                        </button>
                      ) : (
                        <button
                          disabled={s.cash < m.unlockCost}
                          onClick={() => {
                            if (unlockSeries(sRef.current, m.id)) {
                              liveSfx.se();
                              showBanner(`🎉 授权解锁「${m.name}」！已加入顾客随机点单池～`, 'green');
                              commit();
                            }
                          }}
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
                <button
                  data-haptics-toggle="true"
                  onClick={() => {
                    const next = sRef.current.settings.hapticsOn === false;
                    sRef.current.settings.hapticsOn = next;
                    if (next) { haptic(sRef.current, 15); liveSfx.click(); }
                    commit();
                  }}
                  title="手动拆袋、碰对、拍铃时的轻震动（自动挂机不震）"
                  className="sticker-btn flex w-full items-center justify-between rounded-xl px-4 py-3"
                >
                  <span>触感震动（拆/碰/拍铃）</span><span>{s.settings.hapticsOn !== false ? '📳 开' : '关'}</span>
                </button>
                <button onClick={() => { sRef.current.settings.showHiddenModal = !sRef.current.settings.showHiddenModal; commit(); }} className="sticker-btn flex w-full items-center justify-between rounded-xl px-4 py-3">
                  <span>出隐藏款弹全屏演出</span><span>{s.settings.showHiddenModal ? '开' : '关（推荐）'}</span>
                </button>
                <button onClick={() => { setSettingsOpen(false); setShowRoute(true); }} className="sticker-btn-cream w-full rounded-xl px-4 py-3">查看排单与玩法说明</button>
                <button onClick={() => { startTutorial(); }} className="sticker-btn w-full rounded-xl px-4 py-3">重播新手引导</button>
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
            <div className="sticker-panel max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-3xl p-4 sm:p-6 text-xs font-bold leading-relaxed text-[#3b2a1e]" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black">📌 一分钟搞懂玩法与赚钱</h3>
                <button onClick={() => setShowRoute(false)} className="sticker-btn h-8 w-8 rounded-lg">×</button>
              </div>
              <p className="mt-3">1️⃣ <b>钱是怎么赚的？（一眼看懂）</b>：顾客买套餐点系列（如「拍 1 拆 8」森林货盘），你拆袋、碰对，直到<b>待拆袋清零且桌上没有同底色对子</b>就自动打包发货收钱！每单收入 = <b>套餐底金</b>（袋数 × 袋价）+ <b>碰对提成</b> + <b>人气小费</b>，小票上的「本单预计收入」会实时跳动上涨。</p>
              <p className="mt-2">2️⃣ <b>隐藏款 / 高货有什么用？（涨人气 + 大隐藏回血！）</b>：SR、离谱款、小隐藏、大隐藏拆出来会<b>自动摆上镜头展示架</b>给观众看（不占对碰位置），观众围观直接涨<b>人气值</b>：<b>小隐藏 +32、大隐藏 +180</b>（SR +3、怪款 +2）；<b>大隐藏还会直接回一大口活力</b>（把活力效率往上拉，活力越满状态效率越高）！</p>
              <p className="mt-2">🔋 <b>活力值核心经济（状态越好越赚钱！）</b>：每拆 1 袋耗活力（初始 2 点，电池升级省电）。<b>活力决定状态效率</b>（作用于每袋出货金与碰对提成，绝不卡死拆袋）：空电 50%、半桶 75%、满桶 100%、超充最高 150%！<b>🔋 电池扩容</b>（每级全店收益 +1.6% 且扩桶省电、大隐藏多回血）、<b>⚡ 极速快充</b>（每级全店收益 +1.4% 且回能更快）、<b>🍀 欧气品控</b>（大隐藏狂掉、回血与人气一起飞）三线联动养活力！</p>
              <p className="mt-2">🔔 <b>碰后拍铃连携（手动操作回体力，不用干等！）</b>：手动碰一对后铃亮 <b>3 秒</b>，铃亮<b>黄条</b>快拍铃：<b>回 +3 体力</b>（<b>拍铃不延时</b>，同一窗只能拍一次）；拍后<b>变绿条</b>，若仍在原 3 秒窗内<b>再手动碰一对</b>就会<b>重新延时 3 秒</b>且下一拍升为 <b>+6 体力</b>！口诀：<b>黄条快拍，绿条再碰</b>。一旦拖过窗口期没再碰就断链，重新从 +3 起步。手动碰对才会点亮黄绿条连携窗；机械手碰不占用此窗，但<b>机械手升至 Lv.5 解锁「自动拍铃」</b>：机械手每次碰对后自动拍铃回 +3 体力（内置冷却、满桶不拍，不影响你手动拍铃冲 +6）！</p>
              <p className="mt-2">3️⃣ <b>人气值管什么？（单量 + 单质量！）</b>：人气升到新档位会实实在在改变后面的订单——<b>单量</b>：排队顾客从 3 人涨到 6 人、交接速度加快、每单加购袋上限变高；<b>单的质量</b>：逐步解锁 <b>17 袋加量 → 淘汰 6 袋小穷单 → 30 袋豪单 → 45 袋端箱</b>，而且每升一档都直接加<b>平台订单分成倍率</b>（顶栏人气条「分成 ×N」），人气越高每单越值钱！看小票上方「🔥 人气条」就知道下一档解锁什么。</p>
              <p className="mt-2">4️⃣ <b>核心循环：碰一对，加拆 1 袋！</b>只有<b>同衬卡底色</b>的两只才能碰（拖一起或点两只），碰一对立刻<b>加拆 1 袋</b>回队列；拆中客人许愿色也 <b>+1 袋</b>、桌面碰光「清台」<b>+3 袋</b>（都受每单「加袋上限」封顶，人气越高上限越宽）。</p>
              <p className="mt-2">5️⃣ <b>牌型与放置</b>：同底色同款公仔提成 <b>×1.6</b>；横/竖/斜连续 3 格同底色触发<b>三连大满贯</b>（一次消 3 只、<b>加拆 2 袋</b>、高倍提成还加小费）。买「配对机械手」自动碰对，买「自动拆袋机」自动拆袋，轻松挂机！</p>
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
      </>
      {/* 分店扩张收纳弹窗 */}
      {branchOpen && (
        <div className="fixed inset-0 z-[115] flex items-center justify-center bg-[#3b2a1e]/45 p-4 backdrop-blur-[2px]" onClick={(e) => { if (e.target === e.currentTarget) setBranchOpen(false); }}>
          <div className="sticker-panel w-full max-w-sm rounded-3xl bg-[#fff8f9] p-6 text-center">
            <h3 className="text-lg font-black">🏪 连锁分店扩张</h3>
            <p className="mt-2 text-xs font-bold text-[#6b5135]">目前已开 {s.branches}/{MAX_BRANCHES} 家分店 · 分店收益加成合计 <b className="text-[#e8503a]">+{Math.round((bMult - 1) * 100)}%</b></p>
            <p className="mt-1 text-xs font-bold text-[#7d6b58]">每开一家分店，全场所有收益（订单+店租）永久 +20%（按基础加算：如 2 家共 +40%、3 家共 +60%）！图鉴、装修、升级全部保留。</p>
            <button
              disabled={s.cash < bCost || s.branches >= MAX_BRANCHES}
              onClick={() => { if (buyBranch(sRef.current)) { liveSfx.se(); showBanner(`🏪 第 ${sRef.current.branches} 家分店开业！全店收益再 +20%！`, 'gold'); commit(); setBranchOpen(false); } }}
              className={`mt-4 w-full rounded-2xl py-2.5 text-sm font-black ${s.cash >= bCost && s.branches < MAX_BRANCHES ? 'sticker-btn-coral' : 'sticker-btn'}`}
            >
              {s.branches >= MAX_BRANCHES ? `👑 已达最大连锁规模（${MAX_BRANCHES} 家）` : `开下一家（总加成 +${Math.round((bMult - 1 + 0.2) * 100)}%）· ¥${fmtCN(bCost)}`}
            </button>
            <button onClick={() => setBranchOpen(false)} className="sticker-btn mt-2 w-full rounded-xl py-2 text-xs font-black">关闭</button>
          </div>
        </div>
      )}

      {/* 购买新装修庆祝：彩带 + 镜头闪光 + 收益徽章（纯穿透不挡点击） */}
      {decorBurst && <DecorCelebrationFx burst={decorBurst} />}

      {/* 真·聚光灯新手引导（不挡鼠标，点高亮目标直接推进） */}
      {(() => {
        if (s.tutorialDone) return null;
        const guideMap: Record<number, GuideStepView> = {};
        if (tutorialStep === 0) {
          guideMap[0] = { title: '拆袋上桌', body: '欢迎开播！第一位顾客点了森林盲盒。点下方红色按钮拆 3 袋，把公仔摆到直播垫上吧！', targetSelector: '[data-main-action="spawn"]' };
        } else if (tutorialStep === 1) {
          const fp = findPairOnBoard(s);
          guideMap[1] = fp
            ? { title: '同色碰对加拆', body: '把【相同衬卡底色】的两只拖到一起碰掉（或点第一只再点同色那只）！碰完铃就会亮，下一步教你拍铃回体力！', targetSelector: `[data-slot="${fp[0]}"]`, extraSelectors: [`[data-slot="${fp[1]}"]`] }
            : { title: '凑出同色对子', body: '桌上还没有同底色对子，再点下方按钮拆几袋，有对子后碰掉它！', targetSelector: '[data-main-action="spawn"]' };
        } else if (tutorialStep === 2) {
          guideMap[2] = { title: '碰后拍铃回体力', body: '口诀「黄条快拍，绿条再碰」！现在黄条亮了，快拍呼唤铃回 +3 体力（拍铃不延时，拍完会变绿条）；绿条时若还在原 3 秒内，再手动碰一对才延时升 +6！', targetSelector: '[data-room-bell]' };
        } else if (tutorialStep === 3) {
          guideMap[3] = { title: '高货上展示架涨人气', body: '拆出 SR、隐藏款或怪款会自动摆上展示架给观众看，不会被碰掉！高货直接【涨人气】（小隐藏+32、大隐藏+180），人气越高后面的顾客越下大单、订单分成越高！', targetSelector: '[data-showcase-rack]', showNextButton: true, nextLabel: '知道啦 →' };
        } else if (tutorialStep === 4) {
          const fp3 = findPairOnBoard(s);
          if (fp3) {
            guideMap[4] = { title: '碰同色对子加速结单', body: '桌上有同底色对子！点这两只（或拖一起）碰掉它们，碰对还能加拆，清完自动发货领金币！', targetSelector: `[data-slot="${fp3[0]}"]`, extraSelectors: [`[data-slot="${fp3[1]}"]`] };
          } else if (s.currentOrder && s.currentOrder.queue > 0) {
            guideMap[4] = { title: '完成订单赚金币', body: '点下方红按钮把盲袋拆上桌；拆出同底色就在垫子上碰掉，把这一单做完自动发货拿钱！', targetSelector: '[data-main-action="spawn"]' };
          } else {
            guideMap[4] = { title: '正在打包发货', body: '待拆袋清零、桌上也没有对子啦，正在给客人打包，稍等 1～2 秒金币自动到账！', targetSelector: '[data-main-action="finish"]' };
          }
        } else if (tutorialStep === 5) {
          guideMap[5] = { title: '买升级晋升主播', body: '左栏升级工坊开张啦！点这里买下【配对机械手】帮你自动碰对。左栏主播等级靠买升级与结单涨经验晋升，能解锁更多系统！', targetSelector: '[data-tut-buy-pairer]', placement: 'right' };
        } else {
          guideMap[6] = { title: '', body: '上岗成功！①拍铃口诀「黄条快拍回+3，绿条再碰才延时升+6」（拍铃不延时）；②活力低点「🎤整活」也能回血；③高货涨人气拿高分成！', placement: 'center', showNextButton: true, nextLabel: '开始正式营业！' };
        }
        const gv = guideMap[tutorialStep] || guideMap[6];
        return (
          <TutorialGuide
            view={gv}
            stepIndex={tutorialStep >= 6 ? 7 : tutorialStep}
            totalSteps={7}
            onNext={() => {
              if (tutorialStep === 3) { tutBaseRef.current.ordersDone = sRef.current.ordersDone; setTutorialStep(4); }
              else if (tutorialStep >= 6) finishTutorial();
            }}
            onSkip={finishTutorial}
          />
        );
      })()}
    </div>
  );
}