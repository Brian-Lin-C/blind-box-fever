import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Sparkles,
  Volume2,
  VolumeX,
  RotateCcw,
  Lock,
  BookOpen,
  LayoutGrid,
  Crown,
  Undo2,
  Zap,
  Gift,
  Wrench,
  Package,
  CircleHelp,
} from 'lucide-react';
import {
  BALANCE,
  CHANNEL_INFO,
  PROMO_MAP,
  SE_BASE_BY_ID,
  SERIES_LIST,
  SERIES_MAP,
  SERIES_ORDER,
  UPGRADES,
  TALENT_NODES,
  QUALITY_LIST,
  QUALITY_INFO,
  BOOTLEG_MAP,
  TOY_MAP,
  toyImgUrl,
  boxImgUrl,
  sceneImgUrl,
  machineImgUrl,
  logoUrl,
  iconUrl,
  bootlegImgUrl,
  formatNum,
  handIntervalSec,
  autoIntervalSec,
  seriesUnlockLv,
  shopXpNeeded,
  upgradeCost,
} from './game/data';
import {
  loadState,
  saveState,
  freshNewGame,
  createInitialState,
  applyOffline,
  makeOffer,
  openManualSingle,
  openBulk,
  autoPullOne,
  refundOffer,
  refundFeePreview,
  buyUpgrade,
  claimSupply,
  buySupplyPack,
  supplyPackCost,
  tickTimers,
  shelfGps,
  wallCapacity,
  caseCapacity,
  handInterval,
  canChainHoldSpace,
  currentSeRate,
  isSeriesUnlocked,
  boxUnitCost,
  bulkCost,
  qualityWeightsNow,
  previewPrestigeStars,
  totalAllDiscoveredCount,
  completedSeriesCount,
  seDiscoveredCount,
  talentLv,
  canBuyTalent,
  cloneState,
  toggleBootShowcase,
} from './game/engine';
import { setMuted, isMuted, sfx } from './game/sfx';
import type { Channel, DrawResult, GameState, OfferBox, SeriesId, UpgradeId } from './game/types';
import { ShakeBox } from './components/ShakeBox';
import { ParticleLayer, emitFx } from './components/ParticleLayer';
import { CeremonyModal } from './components/CeremonyModal';
import { BinderModal } from './components/BinderModal';
import { ShowcaseModal } from './components/ShowcaseModal';
import { PrestigeModal } from './components/PrestigeModal';
import { FigureShowcaseModal } from './components/FigureShowcaseModal';
import { TableOfferCard } from './components/TableOfferCard';
import { TableMachine } from './components/TableMachine';
import { SpecialRevealModal, type SpecialRevealData } from './components/SpecialRevealModal';
import { SrSparkleLayer, type SrSparkItem } from './components/SrSparkleLayer';
import { ShowcaseFrame } from './components/ShowcaseFrame';
import { DecorModal } from './components/DecorModal';
import { decoArtUrl, DECOR_MAP, machineCoatingFilter } from './game/decor';
import { OnboardIntro, OnboardQuestCard, loadOnboard, saveOnboard, currentQuest, type OnboardData, type QuestDef } from './components/Onboarding';

type OpenMode = 'single' | 'five' | 'case12';

interface LootPop {
  key: number;
  r: DrawResult;
}

const SERIES_PASTEL: Record<SeriesId, string> = {
  forest: '#e4f6ea',
  ocean: '#e0f2fd',
  sweet: '#fce4f1',
  cyber: '#e0f8fd',
  magma: '#f3e8e4',
  astral: '#efe6fd',
};

const SLOT_CHANNELS: Channel[] = ['official', 'wholesale', 'shady'];

function findSeToy(sid: SeriesId) {
  return SERIES_MAP[sid].toys.find((t) => t.rarity === 'SE');
}

export function App() {
  const bootInit = useRef<{ state: GameState; offlineSeconds: number; offlineReport: ReturnType<typeof applyOffline>['report'] } | null>(null);
  if (!bootInit.current) {
    const { state, report } = loadState();
    bootInit.current = { state, offlineSeconds: report?.seconds ?? 0, offlineReport: report };
  }

  const [gameState, setGameState] = useState<GameState>(bootInit.current.state);
  const gsRef = useRef(gameState);
  const commitState = useCallback((next: GameState) => {
    gsRef.current = next;
    setGameState(next);
  }, []);

  const [activeSeries, setActiveSeries] = useState<SeriesId>(() => {
    const s = bootInit.current!.state;
    const u = SERIES_ORDER.filter((sid) => isSeriesUnlocked(s, sid));
    return u[u.length - 1] ?? 'forest';
  });
  const [mode, setMode] = useState<OpenMode>('single');
  const [leftTab, setLeftTab] = useState<'box' | 'upg'>('box');

  // 桌面上同时摆 3 只不同来源的候选盒：官方 / 批发 / 尾货，自由挑、自由退
  const [offers, setOffers] = useState<OfferBox[]>(() => {
    const s = bootInit.current!.state;
    const sid = isSeriesUnlocked(s, activeSeries) ? activeSeries : 'forest';
    return SLOT_CHANNELS.map((ch, i) => makeOffer(s, sid, ch, i === 0 && s.freeBoxes[sid] > 0));
  });
  const [selectedSlot, setSelectedSlot] = useState(0); // 空格 / 底部大红按钮拆哪一格
  const offersRef = useRef(offers);
  offersRef.current = offers;
  const selectedSlotRef = useRef(selectedSlot);
  selectedSlotRef.current = selectedSlot;
  const [slotBursts, setSlotBursts] = useState<number[]>([0, 0, 0]);

  const refreshAllOffers = useCallback((gs: GameState, sid: SeriesId) => {
    const uSid = isSeriesUnlocked(gs, sid) ? sid : 'forest';
    const next = SLOT_CHANNELS.map((ch, i) => makeOffer(gs, uSid, ch, i === 0 && gs.freeBoxes[uSid] > 0));
    offersRef.current = next;
    setOffers(next);
  }, []);

  // 切换盲盒系列时整批铺新盒（只切选中格不重掷，防止无成本刷掉盗版线索）
  useEffect(() => {
    refreshAllOffers(gsRef.current, activeSeries);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSeries]);

  const [pops, setPops] = useState<LootPop[]>([]);
  const popKeyRef = useRef(1);
  const pushPops = useCallback((results: DrawResult[]) => {
    if (!results.length) return;
    setPops((prev) => [...results.map((r) => ({ key: popKeyRef.current++, r })).reverse(), ...prev].slice(0, 4));
  }, []);

  const [burstSignal, setBurstSignal] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());
  const [mutedUi, setMutedUi] = useState(isMuted());
  const [toast, setToast] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ title: string; sub: string; color: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [offlineReport, setOfflineReport] = useState(bootInit.current.offlineReport);

  // 新手引导状态（独立存 localStorage，巡展重开也不会重复烦老玩家）
  const [onboard, setOnboard] = useState<OnboardData>(() => loadOnboard());
  const [introOpen, setIntroOpen] = useState<boolean>(() => !loadOnboard().introDone);
  const updateOnboard = useCallback((fn: (d: OnboardData) => OnboardData) => {
    setOnboard((prev) => {
      const next = fn(prev);
      saveOnboard(next);
      return next;
    });
  }, []);
  const activeQuest = currentQuest(onboard);
  const questActiveOn = (t: string) => !!activeQuest && activeQuest.target === t && !activeQuest.done(gameState, onboard);

  const handleClaimQuest = (q: QuestDef) => {
    const s = cloneState(gsRef.current);
    if (q.reward.gold) s.gold += q.reward.gold;
    if (q.reward.shards) s.shards += q.reward.shards;
    if (q.reward.stars) s.prestige += q.reward.stars;
    if (q.reward.free) s.freeBoxes.forest += q.reward.free;
    commitState(s);
    updateOnboard((d) => ({ ...d, claimed: d.claimed.includes(q.id) ? d.claimed : [...d.claimed, q.id] }));
    sfx.upgrade();
    emitFx({ type: 'confetti', count: 45 });
    notify(`新手目标达成！奖励「${q.rewardLabel}」已到账`);
  };

  const [binderOpen, setBinderOpen] = useState(false);
  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const [prestigeOpen, setPrestigeOpen] = useState(false);
  const [decorOpen, setDecorOpen] = useState(false);
  const [inspectToyId, setInspectToyId] = useState<string | null>(null);
  const [ceremony, setCeremony] = useState<{
    sid: SeriesId;
    mode: 'five' | 'case12';
    channel: Channel;
    initialResults: DrawResult[];
    initialState: GameState;
  } | null>(null);
  const [specialReveal, setSpecialReveal] = useState<SpecialRevealData | null>(null);
  const specialRevealRef = useRef<SpecialRevealData | null>(null);
  specialRevealRef.current = specialReveal;
  const specialQueueRef = useRef<SpecialRevealData[]>([]);
  const [machineUi, setMachineUi] = useState({ k1: 0, k2: 0, img1: '', img2: '' });
  const [srSparks, setSrSparks] = useState<SrSparkItem[]>([]);
  const srSparkKeyRef = useRef(1);
  const machK1Ref = useRef(0);
  const machK2Ref = useRef(0);
  const machImg1Ref = useRef('');
  const machImg2Ref = useRef('');
  useEffect(() => {
    if (showcaseOpen && !onboard.showcaseVisited) {
      updateOnboard((d) => ({ ...d, showcaseVisited: true }));
    }
  }, [showcaseOpen, onboard.showcaseVisited, updateOnboard]);


  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const bannerTimerRef = useRef<number | null>(null);
  const showBanner = useCallback((title: string, sub: string, color = '#ffd84d') => {
    setBanner({ title, sub, color });
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setBanner(null), 2800);
  }, []);

  // 手速冷却
  const cooldownUntilRef = useRef(0);
  const cooldownTotalRef = useRef(1);
  const barFillRef = useRef<HTMLDivElement>(null);
  const autoAcc1Ref = useRef(0);
  const autoAcc2Ref = useRef(0);
  const autoPopsBufferRef = useRef<DrawResult[]>([]);

  const closeSpecialReveal = useCallback(() => {
    const next = specialQueueRef.current.shift() ?? null;
    setSpecialReveal(next);
    specialRevealRef.current = next;
  }, []);

  const enqueueSpecials = useCallback((specials: DrawResult[], meta?: { omen?: boolean; pityBefore?: number; channelName?: string }) => {
    if (!specials.length) return;
    const items: SpecialRevealData[] = specials.map((r) => ({
      result: r,
      isOmen: !!(meta?.omen && r.toy?.rarity === 'SE'),
      pityBefore: meta?.pityBefore ?? 0,
      seriesChannelName: meta?.channelName,
    }));
    specialQueueRef.current.push(...items);
    if (!specialRevealRef.current) {
      const first = specialQueueRef.current.shift() ?? null;
      specialRevealRef.current = first;
      setSpecialReveal(first);
    }
  }, []);

  const handleResultsSideEffects = useCallback(
    (results: DrawResult[], meta?: { omen?: boolean; pityBefore?: number; channelName?: string }) => {
      pushPops(results);
      const specials = results.filter((r) => r.toy?.rarity === 'SE' || r.isFake || r.isSmallHidden);
      if (specials.length > 0) {
        enqueueSpecials(specials, meta);
        return; // 最高规格出货的礼花与音效由专属弹窗播放
      }
      // SR 小闪时刻（非阻断轻演出，不干扰连拆）
      const srLight = results.filter((r) => !r.isFake && r.toy?.rarity === 'SR');
      if (srLight.length > 0) {
        sfx.srChime();
        const items: SrSparkItem[] = srLight.slice(0, 2).map((r) => ({ key: srSparkKeyRef.current++, r }));
        const keys = items.map((x) => x.key);
        setSrSparks((prev) => [...prev.filter((p) => !keys.includes(p.key)), ...items].slice(-2));
        window.setTimeout(() => {
          setSrSparks((prev) => prev.filter((x) => !keys.includes(x.key)));
        }, 1650);
        emitFx({ type: 'starBurst', color: '#e879f9', count: 26 });
        return;
      }
      sfx.rip(results[0].qualityIndex ?? 0);
      if (results.some((r) => (r.cashDelta ?? 0) > 0)) {
        sfx.coin();
        const anchor = document.getElementById('coin-counter-anchor')?.getBoundingClientRect();
        if (anchor) emitFx({ type: 'coins', x: anchor.left + anchor.width / 2, y: anchor.top, count: 8 });
      }
    },
    [pushPops, enqueueSpecials],
  );

  const selectSlot = (slotIdx: number) => {
    if (slotIdx < 0 || slotIdx > 2) return;
    setSelectedSlot(slotIdx);
    commitState({ ...gsRef.current, channel: SLOT_CHANNELS[slotIdx] });
  };

  const handleRefundSlot = (slotIdx: number) => {
    const cur = offersRef.current[slotIdx];
    if (!cur || cur.channel === 'official') return;
    const fee = refundFeePreview(gsRef.current, cur.cost, cur.freeUsed);
    const afterRefund = refundOffer(gsRef.current, cur);
    const committed = { ...afterRefund, channel: cur.channel };
    commitState(committed);
    const fresh = makeOffer(committed, cur.seriesId, cur.channel, false, true);
    const nextArr = [...offersRef.current];
    nextArr[slotIdx] = fresh;
    offersRef.current = nextArr;
    setOffers(nextArr);
    notify(fee > 0 ? `退掉一只盒子换新品，仅扣手续费 ${fee} 金` : '免费盒已退回');
  };

  const openSlotByIndex = useCallback((slotIdx: number) => {
    const nowPerf = performance.now();
    if (nowPerf < cooldownUntilRef.current) return;
    const s = gsRef.current;
    const curOffer = offersRef.current[slotIdx];
    if (!curOffer || !isSeriesUnlocked(s, curOffer.seriesId)) return;
    const ch = curOffer.channel;
    const pityBefore = s.sinceSe;

    try {
      const out = openManualSingle(s, curOffer);
      const interval = handInterval(out.state);
      cooldownUntilRef.current = nowPerf + interval * 1000;
      cooldownTotalRef.current = interval;
      const committed = { ...out.state, channel: ch };
      commitState(committed);
      const nextArr = [...offersRef.current];
      nextArr[slotIdx] = makeOffer(committed, curOffer.seriesId, ch, slotIdx === 0 && committed.freeBoxes[curOffer.seriesId] > 0);
      offersRef.current = nextArr;
      setOffers(nextArr);
      setSelectedSlot(slotIdx);
      setSlotBursts((prev) => prev.map((v, i) => (i === slotIdx ? v + 1 : v)));
      handleResultsSideEffects(out.results, {
        omen: omenTalentOn && !!curOffer.preRolledSe,
        pityBefore,
        channelName: CHANNEL_INFO[ch].short,
      });
      if (out.levelsUp > 0) {
        sfx.upgrade();
        notify(`店长升级到 Lv.${committed.shopLevel}！`);
      }
    } catch (e) {
      cooldownUntilRef.current = 0;
      notify(e instanceof Error && e.message === '金币不足' ? '这只现金不够拆！换便宜的货源格、领补给或等挂机回金' : '暂时开不了这盒');
    }
  }, [commitState, handleResultsSideEffects, notify]);

  const handleManualOpen = useCallback(() => {
    const s = gsRef.current;
    const now = performance.now();
    const currentMode: OpenMode = modeRef.current;
    if (currentMode !== 'single') {
      if (now < cooldownUntilRef.current) return;
      const cnt = currentMode === 'five' ? 5 : 12;
      const cdSec = cnt * Math.max(0.09, handInterval(s) * 0.55);
      cooldownUntilRef.current = now + cdSec * 1000;
      cooldownTotalRef.current = cdSec;
      openBulkFromUi(s, activeSeriesRef.current, currentMode, SLOT_CHANNELS[selectedSlotRef.current]);
      return;
    }
    openSlotByIndex(selectedSlotRef.current);
  }, [openSlotByIndex]);

  const openBulkFromUi = (s: GameState, sid: SeriesId, m: 'five' | 'case12', ch: Channel) => {
    if (!isSeriesUnlocked(s, sid)) return;
    try {
      const out = openBulk(s, sid, m, ch);
      commitState(out.state);
      setBurstSignal((k) => k + 1);
      const se = out.results.find((r) => r.toy?.rarity === 'SE');
      if (se) emitFx({ type: 'confetti', count: 120 });
      sfx.shakeOpen();
      setCeremony({ sid, mode: m, channel: ch, initialResults: out.results, initialState: out.state });
    } catch (e) {
      notify(e instanceof Error && e.message === '金币不足' ? '金币不足，无法整组开盒' : '暂时无法开盒');
    }
  };

  // 用 ref 避免键盘/定时器闭包读到旧 state
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const activeSeriesRef = useRef(activeSeries);
  activeSeriesRef.current = activeSeries;
  const openRef = useRef(handleManualOpen);
  openRef.current = handleManualOpen;
  const modalOpenRef = useRef(false);
  modalOpenRef.current = binderOpen || showcaseOpen || prestigeOpen || !!ceremony || !!inspectToyId || !!offlineReport || introOpen || !!specialReveal || decorOpen;

  // 键盘：未解锁前按住空格 e.repeat 绝不连拆；解锁后按住可连拆
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      if (modalOpenRef.current) return;
      if (e.repeat && !canChainHoldSpace(gsRef.current)) return;
      openRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // 50ms 主循环：冷却进度条直写 DOM（不触发整树重渲染）+ 1号/2号自动开盒机
  useEffect(() => {
    let last = performance.now();
    let lastUiSync = 0;
    const iv = window.setInterval(() => {
      const nowPerf = performance.now();
      const dt = Math.min(0.2, (nowPerf - last) / 1000);
      last = nowPerf;

      // 冷却进度条
      if (barFillRef.current) {
        const remain = Math.max(0, (cooldownUntilRef.current - nowPerf) / 1000);
        const pct = cooldownTotalRef.current > 0 ? Math.max(0, Math.min(1, remain / cooldownTotalRef.current)) : 0;
        barFillRef.current.style.width = `${pct * 100}%`;
      }

      const s = gsRef.current;
      // 打开任何弹窗（尤其特殊出货弹窗、五连揭晓、引导）时自动机暂停拆盒，关闭后再继续狂转
      if (!modalOpenRef.current && s.upgrades.auto > 0 && (s.autoEnabled || (talentLv(s, 'secondMachine') > 0 && s.autoEnabled2))) {
        const speedMult = 1 + talentLv(s, 'autoSpeed') * 0.08;
        const intSec = autoIntervalSec(s.upgrades.auto) / speedMult;
        let cur = s;
        let changed = false;

        if (cur.autoEnabled) {
          autoAcc1Ref.current += dt * 1000;
          let guard = 0;
          while (autoAcc1Ref.current >= intSec * 1000 && guard < 6) {
            autoAcc1Ref.current -= intSec * 1000;
            guard++;
            const out = autoPullOne(cur, cur.autoSeries);
            if (!out) { autoAcc1Ref.current = 0; break; }
            cur = out.state;
            changed = true;
            machK1Ref.current += 1;
            machImg1Ref.current = out.result.toy ? toyImgUrl(out.result.toy.id) : bootlegImgUrl(out.result.bootlegId ?? 'boot_1');
            autoPopsBufferRef.current.unshift(out.result);
            if (out.result.toy?.rarity === 'SE') {
              // 自动机出货不打断玩家操作：金色横幅+礼花庆祝；手动开出的隐藏/假才弹全屏页
              showBanner(`自动机喜提大隐藏 · ${out.result.toy.name}！`, `头彩 +${formatNum(out.result.cashDelta)} 金已入账`, '#ffd84d');
              sfx.seFanfare();
              emitFx({ type: 'confetti', count: 70 });
            } else {
              sfx.machineTick();
            }
          }
          if (autoAcc1Ref.current > intSec * 1000 * 2) autoAcc1Ref.current = 0;
        }

        if (!modalOpenRef.current && talentLv(cur, 'secondMachine') > 0 && cur.autoEnabled2) {
          autoAcc2Ref.current += dt * 1000;
          let guard = 0;
          while (autoAcc2Ref.current >= intSec * 1000 && guard < 6) {
            autoAcc2Ref.current -= intSec * 1000;
            guard++;
            const out = autoPullOne(cur, cur.autoSeries2);
            if (!out) { autoAcc2Ref.current = 0; break; }
            cur = out.state;
            changed = true;
            machK2Ref.current += 1;
            machImg2Ref.current = out.result.toy ? toyImgUrl(out.result.toy.id) : bootlegImgUrl(out.result.bootlegId ?? 'boot_1');
            autoPopsBufferRef.current.unshift(out.result);
            if (out.result.toy?.rarity === 'SE') {
              showBanner(`2号机喜提大隐藏 · ${out.result.toy.name}！`, `头彩 +${formatNum(out.result.cashDelta)} 金已入账`, '#ffd84d');
              emitFx({ type: 'confetti', count: 70 });
            }
          }
          if (autoAcc2Ref.current > intSec * 1000 * 2) autoAcc2Ref.current = 0;
        }

        if (changed) {
          gsRef.current = cur;
          if (nowPerf - lastUiSync > 200) {
            lastUiSync = nowPerf;
            setGameState(cur);
            const batch = autoPopsBufferRef.current.slice(0, 4);
            autoPopsBufferRef.current = [];
            if (batch.length) pushPops(batch);
            setMachineUi({ k1: machK1Ref.current, k2: machK2Ref.current, img1: machImg1Ref.current, img2: machImg2Ref.current });
          }
        }
      }
    }, 50);
    return () => window.clearInterval(iv);
  }, [pushPops, showBanner]);

  // 1s 挂机产金与计时、10s 自动存档、离开页面存档
  useEffect(() => {
    const iv = window.setInterval(() => {
      const next = tickTimers(gsRef.current, 1, Date.now());
      gsRef.current = next;
      setGameState(next);
      setNowTick(Date.now());
    }, 1000);
    const saveIv = window.setInterval(() => saveState(gsRef.current), 10000);
    const onUnload = () => saveState(gsRef.current);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.clearInterval(iv);
      window.clearInterval(saveIv);
      window.removeEventListener('beforeunload', onUnload);
      saveState(gsRef.current);
    };
  }, []);

  // 空间不足或金币不足时主按钮置灰判断
  const s = gameState;
  const curSid = isSeriesUnlocked(s, activeSeries) ? activeSeries : 'forest';
  const activeCh: Channel = SLOT_CHANNELS[selectedSlot] ?? 'official';
  const selOffer = offers[selectedSlot] ?? offers[0];
  const unitCost = boxUnitCost(s, curSid, activeCh);
  const bulkTotal = mode === 'single' ? unitCost : bulkCost(s, curSid, mode === 'five' ? 'five' : 'case12', activeCh);
  const freeForCur = s.freeBoxes[curSid];
  const isFreeSingle = mode === 'single' && !!selOffer?.freeUsed;
  const mainDisabled =
    mode === 'single'
      ? isFreeSingle ? false : s.gold < unitCost
      : s.gold < (freeForCur >= (mode === 'five' ? 5 : 12) ? 0 : bulkTotal);

  const seRateNow = currentSeRate(s, curSid, activeCh);
  const pityPct = Math.min(100, (s.sinceSe / BALANCE.seSoftStart) * 100);
  const qWs = qualityWeightsNow(s, activeCh);
  const qSum = qWs.reduce((a, b) => a + b, 0);
  const gps = shelfGps(s);
  const xpNeed = shopXpNeeded(s.shopLevel);
  const xpPct = Math.min(100, (s.shopXp / xpNeed) * 100);
  const previewStars = previewPrestigeStars(s).total;
  const hotRemainSec = Math.max(0, Math.ceil((s.hotUntil - nowTick) / 1000));
  const supplyRemainSec = Math.max(0, Math.ceil((60000 - (Date.now() - s.supplyClaimAt)) / 1000));
  const canPrestigeNow = s.shopLevel >= BALANCE.unlockLevels.prestige;
  const chainUnlocked = canChainHoldSpace(s);
  const intervalSec = handInterval(s);
  const wallIds = s.shelfIds.slice(0, wallCapacity(s));
  const omenTalentOn = talentLv(s, 'goldOmen') > 0;

  // 卡框皮肤应用到 body，保证 Portal 弹窗中的卡片也统一换框
  useEffect(() => {
    const skin = gameState.decorEquipped?.cardSkin;
    document.body.classList.toggle('card-skin-gold', skin === 'cs_gold');
    document.body.classList.toggle('card-skin-neon', skin === 'cs_neon');
    return () => { document.body.classList.remove('card-skin-gold', 'card-skin-neon'); };
  }, [gameState.decorEquipped?.cardSkin]);

  const handleSelectSeries = (sid: SeriesId) => {
    if (!isSeriesUnlocked(s, sid)) {
      notify(`${SERIES_MAP[sid].name} 需店长达到 Lv.${seriesUnlockLv(sid)} 解锁（当前 Lv.${s.shopLevel}）`);
      return;
    }
    setActiveSeries(sid);
  };

  const handleResetSave = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    localStorage.removeItem('blind-box-fever-save-v3');
    localStorage.removeItem('bbf-onboard-v1');
    setOnboard(loadOnboard());
    setIntroOpen(true);
    const ns = freshNewGame();
    saveState(ns);
    commitState(ns);
    setActiveSeries('forest');
    refreshAllOffers(ns, 'forest');
    setSelectedSlot(0);
    setPops([]);
    setConfirmReset(false);
    notify('已开启全新店铺（巡展天赋已重置）');
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f3e5cd] text-[#3b2a1e] lg:h-screen lg:min-h-[760px] lg:overflow-hidden select-none">
      <ParticleLayer />
      <SrSparkleLayer items={srSparks} />
      <OnboardIntro
        open={introOpen}
        step={onboard.step}
        onStep={(n) => updateOnboard((d) => ({ ...d, step: n }))}
        onFinish={() => { updateOnboard((d) => ({ ...d, introDone: true, step: 3 })); setIntroOpen(false); }}
      />

      {/* 顶部导航栏 */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between border-b-2 border-[#3b2a1e] bg-[#fff7e8] px-3.5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <img src={logoUrl()} alt="logo" className="h-10 w-10 object-contain" />
          <div>
            <div className="text-lg font-black leading-none tracking-tight">盲盒上头中</div>
            <div className="mt-0.5 text-[10px] font-bold tracking-wider text-[#8c7259]">BLIND BOX FEVER · 潮玩馆模拟</div>
          </div>
        </div>

        <div className="hidden items-center gap-2.5 md:flex">
          <div className="flex items-center gap-2 rounded-xl border-2 border-[#3b2a1e] bg-white px-3 py-1 shadow-[2px_2px_0_#3b2a1e]">
            <span className="rounded bg-[#e8503a] px-1.5 py-0.5 text-[10px] font-black text-white">店长 Lv.{s.shopLevel}</span>
            <div className="w-24">
              <div className="h-2 overflow-hidden rounded-full bg-[#efe3d0]">
                <div className="h-full bg-[#e8503a] transition-all" style={{ width: `${xpPct}%` }} />
              </div>
              <div className="mt-0.5 text-[9px] font-bold text-[#8c7259]">经验 {formatNum(s.shopXp)}/{formatNum(xpNeed)}</div>
            </div>
          </div>
          <div className="rounded-xl border-2 border-[#3b2a1e] bg-[#fff1c2] px-3 py-1.5 text-xs font-black shadow-[2px_2px_0_#3b2a1e]">
            图鉴 {totalAllDiscoveredCount(s)}/{SERIES_LIST.reduce((a, x) => a + x.toys.length, 0)} <span className="mx-1 text-[#b39b7d]">|</span> 大隐藏 {seDiscoveredCount(s)}/{SERIES_LIST.length}
          </div>
          {s.prestigeCount > 0 && (
            <div className="rounded-xl border-2 border-[#3b2a1e] bg-[#ede0ff] px-3 py-1.5 text-xs font-black shadow-[2px_2px_0_#3b2a1e]">
              挑战周目 {s.prestigeCount} 次
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => { updateOnboard((d) => ({ ...d, step: 0 })); setIntroOpen(true); }}
            className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl"
            title="怎么看玩法？重看新手三步说明"
          >
            <CircleHelp className="h-4 w-4" />
          </button>
          <button
            onClick={() => { const m = !mutedUi; setMuted(m); setMutedUi(m); }}
            className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl"
            title={mutedUi ? '开启音效' : '静音'}
          >
            {mutedUi ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button onClick={handleResetSave} className={`sticker-btn flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-black ${confirmReset ? '!bg-[#e8503a] !text-white' : ''}`}>
            <RotateCcw className="h-3.5 w-3.5" /> {confirmReset ? '确认重开？' : '重开'}
          </button>
        </div>
      </header>

      {/* 三栏主区域 */}
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 lg:grid-cols-[276px_minmax(0,1fr)_284px]">
        {/* 左栏 */}
        <aside className="flex min-h-0 flex-col gap-2.5 lg:overflow-hidden">
          {/* 货币面板 */}
          <div className="sticker-panel shrink-0 p-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img src={iconUrl('coin')} alt="" className="h-8 w-8 object-contain" />
                <div>
                  <div className="text-[10px] font-bold text-[#8c7259]">店铺现金</div>
                  <div id="coin-counter-anchor" className="text-xl font-black leading-tight tabular-nums text-[#3b2a1e]">{formatNum(s.gold)}</div>
                </div>
              </div>
              <div className="text-right text-[11px] font-black">
                <div className="flex items-center justify-end gap-1 text-[#7c3aed]">
                  <img src={iconUrl('shard')} alt="" className="h-4 w-4 object-contain" /> {formatNum(s.shards)} 碎片
                </div>
                <div className="mt-1 flex items-center justify-end gap-1 text-[#b45309]">
                  <Crown className="h-3.5 w-3.5" /> {formatNum(s.prestige)} 星章
                </div>
              </div>
            </div>
          </div>

          {/* Tab 切换 */}
          <div className="grid shrink-0 grid-cols-3 gap-2 px-0.5">
            <button onClick={() => setLeftTab('box')} className={`rounded-xl py-2 text-xs font-black transition ${leftTab === 'box' ? 'sticker-btn-coral' : 'sticker-btn'}`}>
              选盲盒
            </button>
            <button onClick={() => setLeftTab('upg')} className={`rounded-xl py-2 text-xs font-black transition ${leftTab === 'upg' ? 'sticker-btn-coral' : 'sticker-btn'} ${questActiveOn('upgTab') && leftTab !== 'upg' ? 'ring-4 ring-[#ffd84d] animate-pulse' : ''}`}>
              强化
            </button>
            <button onClick={() => { setDecorOpen(true); sfx.click(); }} title="装修工坊：橱窗/底座/海报/摆件/涂装/卡框" className={`rounded-xl py-2 text-xs font-black transition ${decorOpen ? 'sticker-btn-coral' : 'sticker-btn'}`}>
              装修
            </button>
          </div>

          {leftTab === 'box' ? (
            <>
              {/* 台面三货源对照（点击切换空格/主按钮拆哪一格） */}
              <div className="sticker-panel shrink-0 p-2.5">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-black">
                  <span>🎲 桌面三货源同摆</span>
                  <span className="text-[10px] font-bold text-[#8c7259]">点盒选中·点拆才开</span>
                </div>
                <div className="flex flex-col gap-1">
                  {SLOT_CHANNELS.map((ch, idx) => {
                    const active = selectedSlot === idx;
                    const promoTag = PROMO_MAP[s.promos?.[ch]]?.tag;
                    const tag = `${ch === 'official' ? '0%假' : ch === 'wholesale' ? '8折' : '5折'}·${promoTag}`;
                    return (
                      <button
                        key={ch}
                        title={PROMO_MAP[s.promos?.[ch]]?.desc + "（促销每3分钟随风向刷新）"}
                        onClick={() => { selectSlot(idx); sfx.click(); }}
                        className={`flex items-center justify-between rounded-lg border-2 px-2 py-0.5 text-left text-[11px] font-black transition ${
                          active ? 'border-[#3b2a1e] bg-[#ffd84d] shadow-sm' : 'border-[#3b2a1e]/25 bg-white hover:bg-[#fff6df]'
                        }`}
                      >
                        <span className="text-[11px]">{CHANNEL_INFO[ch].short}<span className="ml-1 text-[10px] font-bold text-amber-800">{promoTag}</span></span>
                        <span className="text-[#b83b26]">{boxUnitCost(s, curSid, ch)}金 {active && '✓'}</span>
                      </button>
                    );
                  })}
                </div>
                {/* 开法 */}
                <div className="mt-2 grid grid-cols-3 gap-2.5">
                  {([
                    ['single', '单盒'],
                    ['five', '五连 9折'],
                    ['case12', '端盒 9折'],
                  ] as [OpenMode, string][]).map(([m, label]) => (
                    <button
                      key={m}
                      onClick={() => { setMode(m); sfx.click(); }}
                      className={`rounded-lg py-1.5 text-xs font-black transition ${mode === m ? 'sticker-btn-mint' : 'sticker-btn'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {mode !== 'single' && (
                  <div className="mt-1 text-[10px] font-bold text-[#7c6450]">五连/端盒按「{CHANNEL_INFO[activeCh].short}」货源进货</div>
                )}
              </div>

              {/* 系列列表（可滚动不挤压底部按钮） */}
              <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-1 py-1 pr-0.5">
                {SERIES_LIST.map((ser) => {
                  const sid = ser.id;
                  const unlocked = isSeriesUnlocked(s, sid);
                  const active = curSid === sid;
                  const price = mode === 'single' ? boxUnitCost(s, sid, s.channel) : bulkCost(s, sid, mode === 'five' ? 'five' : 'case12', s.channel);
                  const freeN = s.freeBoxes[sid];
                  return (
                    <button
                      key={sid}
                      onClick={() => handleSelectSeries(sid)}
                      style={{ backgroundColor: SERIES_PASTEL[sid] }}
                      className={`relative flex w-full shrink-0 items-center gap-2 rounded-xl border-2 px-2 py-1.5 text-left transition ${
                        active ? 'border-[#3b2a1e] shadow-[3px_3px_0_#3b2a1e] ring-2 ring-[#e8503a]' : 'border-[#3b2a1e] shadow-[2px_2px_0_#3b2a1e] hover:-translate-y-0.5'
                      } ${unlocked ? '' : 'opacity-75 grayscale-[35%]'}`}
                    >
                      <img src={boxImgUrl(sid)} alt={ser.name} className="h-10 w-10 shrink-0 object-contain drop-shadow" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-black">{ser.name}</span>
                          {active && (
                            <span className="shrink-0 rounded border border-[#3b2a1e] bg-[#e8503a] px-1.5 py-0.5 text-[9px] font-black text-white">当前</span>
                          )}
                        </div>
                        <div className="text-[9px] font-bold text-[#7c6450]">NO.{SERIES_LIST.findIndex((x) => x.id === sid) + 1} · {ser.specLabel}</div>
                        {unlocked ? (
                          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs font-black text-[#b83b26]">
                            <span>{mode === 'single' && freeN > 0 ? `免费券剩 ${freeN}` : `${formatNum(price)} 金`}</span>
                            {(s.seTickets?.[sid] ?? 0) > 0 && <span className="rounded bg-[#ffd84d] px-1 text-[9px] font-black text-[#7c2d12]">🎟️必中券×{s.seTickets[sid]}</span>}
                            {s.hotSeries === sid && <span title={`热搜返金加成中（品质返金 +${talentLv(s, 'hotBoost') > 0 ? 20 : 12}%）`} className="rounded bg-amber-300 px-1 text-[9px] text-[#3b2a1e]">热搜</span>}
                          </div>
                        ) : (
                          <div className="mt-1 flex items-center gap-1 text-[10px] font-black text-[#6b5543]">
                            <Lock className="h-3 w-3" /> 店长 Lv.{seriesUnlockLv(sid)} 解锁
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-1 py-1 pr-0.5">
              {UPGRADES.map((u) => {
                const lv = s.upgrades[u.id];
                const cost = upgradeCost(u.id, lv);
                const maxed = lv >= u.maxLv;
                const canAfford = !maxed && s.gold >= cost;
                const iconName = u.id === 'auto' ? 'machine' : u.id === 'recycle' ? 'recycle' : u.id === 'luck' ? 'luck' : u.id === 'shelf' ? 'shelf' : 'machine';
                return (
                  <div key={u.id} className="sticker-card shrink-0 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-black">
                        <img src={iconUrl(iconName)} alt="" className="h-5 w-5 object-contain" /> {u.name}
                      </span>
                      <span className="rounded bg-[#f3e5cd] px-1.5 py-0.5 text-[10px] font-black">Lv.{lv}/{u.maxLv}</span>
                    </div>
                    <div className="mt-1 text-[10px] font-bold text-[#5c4632]">{u.effectText(lv)}</div>
                    <div className="mt-0.5 text-[10px] font-semibold text-[#8c7259]">{maxed ? '已满级' : u.nextText(lv)}</div>
                    <button
                      disabled={!canAfford}
                      onClick={() => {
                        const ns = buyUpgrade(gsRef.current, u.id as UpgradeId);
                        if (ns !== gsRef.current) {
                          commitState(ns);
                          updateOnboard((d) => ({ ...d, upgBought: true }));
                          sfx.upgrade();
                          emitFx({ type: 'burst', color: '#fcd34d', count: 20 });
                        }
                      }}
                      className={`mt-2 w-full rounded-lg py-1.5 text-xs font-black ${canAfford ? 'sticker-btn-coral' : 'sticker-btn'}`}
                    >
                      {maxed ? '已满级' : u.id === 'auto' && lv === 0 ? `解锁自动机 · ${formatNum(cost)}金` : `升级 · ${formatNum(cost)}金`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* 左下固定功能入口 */}
          <div className="grid shrink-0 grid-cols-3 gap-3 px-1.5 pb-1.5 pt-2">
            <button onClick={() => { setBinderOpen(true); sfx.click(); }} title="图鉴：查看收集进度、精修品相、放大欣赏公仔" className={`sticker-btn flex flex-col items-center rounded-xl py-2 text-[11px] font-black ${questActiveOn('dex') ? 'ring-4 ring-[#ffd84d] animate-pulse' : ''}`}>
              <BookOpen className="mb-0.5 h-4 w-4" /> 图鉴
            </button>
            <button onClick={() => { setShowcaseOpen(true); sfx.click(); }} title="展柜：摆放公仔赚挂机金币（只补空位不顶掉）" className={`sticker-btn flex flex-col items-center rounded-xl py-2 text-[11px] font-black ${questActiveOn('showcase') ? 'ring-4 ring-[#ffd84d] animate-pulse' : ''}`}>
              <LayoutGrid className="mb-0.5 h-4 w-4" /> 展柜
            </button>
            <button title="声望天赋树：用星章点亮改变规则的天赋（正常升级就送星章，不用重开）" onClick={() => { setPrestigeOpen(true); sfx.click(); }} className="sticker-btn relative flex flex-col items-center rounded-xl py-2 text-[11px] font-black">
              <Crown className="mb-0.5 h-4 w-4" /> 天赋
              {TALENT_NODES.some((n) => canBuyTalent(s, n.id)) && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border border-[#3b2a1e] bg-[#e8503a] animate-ping" />}
            </button>
          </div>
        </aside>

        {/* 中间实景店铺场景 */}
        <section className="relative flex min-h-[600px] flex-col overflow-hidden rounded-2xl border-2 border-[#3b2a1e] shadow-[4px_4px_0_#3b2a1e] lg:min-h-0">
          <img src={sceneImgUrl()} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" draggable={false} />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-[#5b3d1e]/10" />

          {/* 顶部信息浮条 */}
          <div className="pointer-events-none relative z-20 flex flex-wrap items-start justify-between gap-2 p-2.5">
            <div className="pointer-events-auto rounded-xl border-2 border-[#3b2a1e] bg-[#fffcf3]/95 px-3 py-1.5 text-[11px] font-black shadow-[3px_3px_0_#3b2a1e]">
              <span className="text-[#8c7259]">墙上 C 位</span> {wallIds.length}/{wallCapacity(s)} · <span className="text-emerald-700">+{formatNum(gps)}金/秒</span>
            </div>

            <div
              title={`规则：当前系列大隐藏基础概率 ${(SE_BASE_BY_ID[curSid] * 100).toFixed(1)}%；连续 ${BALANCE.seSoftStart} 盒没出后，之后每盒概率都会额外增加；最迟第 ${BALANCE.seHardCap} 盒必出大隐藏！`}
              className="pointer-events-auto w-64 cursor-help rounded-xl border-2 border-[#3b2a1e] bg-[#fffcf3]/95 px-3 py-1.5 shadow-[3px_3px_0_#3b2a1e] sm:w-72"
            >
              <div className="flex items-center justify-between text-[11px] font-black">
                <span className="flex items-center gap-1"><Sparkles className="h-3.5 w-3.5 text-amber-500" /> 大隐藏概率</span>
                <span className="text-sm font-black text-[#e8503a]">{(seRateNow * 100).toFixed(2)}%</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#efe3d0]">
                <div className={`h-full transition-all ${s.sinceSe >= BALANCE.seSoftStart ? 'bg-[#e8503a]' : 'bg-amber-400'}`} style={{ width: `${pityPct}%` }} />
              </div>
              <div className="mt-1 text-[10px] font-bold text-[#6b5543]">
                {s.sinceSe < BALANCE.seSoftStart
                  ? `再拆 ${BALANCE.seSoftStart - s.sinceSe} 盒后概率开始提升`
                  : '🔥 概率提升中！'}
                <span className="float-right text-[#8c7259]">第{BALANCE.seHardCap}盒必出</span>
              </div>
            </div>

            <div className="pointer-events-auto rounded-xl border-2 border-[#3b2a1e] bg-[#ffd84d] px-3 py-1.5 text-[11px] font-black shadow-[3px_3px_0_#3b2a1e]">
              热搜：{SERIES_MAP[s.hotSeries].name}
            </div>
          </div>

          {/* 墙上两层展柜（随装修皮肤切换 6 种橱窗与 6 种统一底座） */}
          <ShowcaseFrame gameState={s} onInspect={(tid) => { setInspectToyId(tid); sfx.click(); }} />

          {/* 左右侧墙海报（安全走廊位置：x 宽 < 66px，中央展柜占 68% 居中两边完全错开） */}
          {s.decorEquipped?.wallArtL && DECOR_MAP[s.decorEquipped.wallArtL]?.artKey && (
            <button
              data-deco="wallArtL"
              onClick={() => setDecorOpen(true)}
              title={`${DECOR_MAP[s.decorEquipped.wallArtL].name}（点击打开装修更换）`}
              className="pointer-events-auto absolute z-10 w-14 rounded-sm border-[3px] border-[#8c6239] bg-white p-0.5 shadow-md transition-transform hover:scale-105 sm:w-16"
              style={{ left: '1.5%', top: '14%' }}
            >
              <img src={decoArtUrl(DECOR_MAP[s.decorEquipped.wallArtL].artKey!)} alt="海报" className="w-full object-cover" draggable={false} />
            </button>
          )}
          {s.decorEquipped?.wallArtR && DECOR_MAP[s.decorEquipped.wallArtR]?.artKey && (
            <button
              data-deco="wallArtR"
              onClick={() => setDecorOpen(true)}
              title={`${DECOR_MAP[s.decorEquipped.wallArtR].name}（点击打开装修更换）`}
              className="pointer-events-auto absolute z-10 w-14 rounded-sm border-[3px] border-[#8c6239] bg-white p-0.5 shadow-md transition-transform hover:scale-105 sm:w-16"
              style={{ right: '1.5%', top: '14%' }}
            >
              <img src={decoArtUrl(DECOR_MAP[s.decorEquipped.wallArtR].artKey!)} alt="海报" className="w-full object-cover" draggable={false} />
            </button>
          )}

          {/* 左右海报下方的小搁板与摆件 */}
          {s.decorEquipped?.propL && DECOR_MAP[s.decorEquipped.propL]?.artKey && (
            <div data-deco="propL" className="pointer-events-none absolute z-10 flex flex-col items-center" style={{ left: '1.8%', top: '34%' }}>
              <img src={decoArtUrl(DECOR_MAP[s.decorEquipped.propL].artKey!)} alt="摆件" className="h-11 w-11 object-contain drop-shadow-sm" draggable={false} />
              <div className="h-1.5 w-14 rounded-sm bg-[#b98a56] shadow" />
            </div>
          )}
          {s.decorEquipped?.propR && DECOR_MAP[s.decorEquipped.propR]?.artKey && (
            <div data-deco="propR" className="pointer-events-none absolute z-10 flex flex-col items-center" style={{ right: '1.8%', top: '34%' }}>
              <img src={decoArtUrl(DECOR_MAP[s.decorEquipped.propR].artKey!)} alt="摆件" className="h-11 w-11 object-contain drop-shadow-sm" draggable={false} />
              <div className="h-1.5 w-14 rounded-sm bg-[#b98a56] shadow" />
            </div>
          )}

          {/* 顶部灯饰：彩灯串与霓虹灯牌均挂在左右侧墙走廊（海报正上方、胶囊下方，互不遮挡） */}
          {s.decorEquipped?.ceiling === 'ceil_lights' && (
            <>
              {['left', 'right'].map((side) => (
                <svg data-deco={`ceil_lights_${side}`} key={side} viewBox="0 0 120 26" className="pointer-events-none absolute z-10 h-5 w-[72px]" style={{ [side]: '1.2%', top: '10.4%' } as React.CSSProperties}>
                  <path d="M2 4 Q60 26 118 4" stroke="#5c4632" strokeWidth="2.4" fill="none" />
                  {[14, 36, 60, 84, 106].map((x, i) => {
                    const cols = ['#f43f5e', '#fbbf24', '#34d399', '#38bdf8', '#c084fc'];
                    const y = 8 + Math.sin((x / 120) * Math.PI) * 11;
                    const c = cols[i % cols.length];
                    return <circle key={x} cx={x} cy={y} r="4.8" fill={c} stroke="#fff" strokeWidth="0.8" className="animate-pulse" style={{ filter: `drop-shadow(0 0 5px ${c})`, animationDelay: `${i * 0.3}s` }} />;
                  })}
                </svg>
              ))}
            </>
          )}
          {s.decorEquipped?.ceiling === 'ceil_neon' && (
            <>
              <div data-deco="ceil_neon_l" className="pointer-events-none absolute z-10 flex h-5 w-[72px] items-center justify-center rounded-md border border-fuchsia-400 bg-[#1a1033]/90 text-[9px] font-black tracking-widest text-cyan-200" style={{ left: '1.2%', top: '10.4%', boxShadow: '0 0 10px rgba(232,121,249,0.7), inset 0 0 6px rgba(34,211,238,0.4)' }}>
                潮玩馆
              </div>
              <div data-deco="ceil_neon_r" className="pointer-events-none absolute z-10 flex h-5 w-[72px] items-center justify-center rounded-md border border-cyan-300 bg-[#1a1033]/90 text-[9px] font-black tracking-widest text-fuchsia-200" style={{ right: '1.2%', top: '10.4%', boxShadow: '0 0 10px rgba(34,211,238,0.7), inset 0 0 6px rgba(232,121,249,0.4)' }}>
                OPEN
              </div>
            </>
          )}

          {/* 桌面交互区：左侧实体自动机 + 中央三盒混摆 + 右侧2号机/猎奇展示角 */}
          <div className="absolute inset-x-0 bottom-0 top-[33.5%] z-10 flex flex-col items-center justify-between px-2.5 pb-2.5 pt-1">
            <div className="relative grid min-h-0 w-full flex-1 grid-cols-[176px_minmax(0,1fr)_160px] items-end gap-1.5 pb-1 px-1 sm:gap-2.5">
              {s.decorEquipped?.tablecloth && s.decorEquipped.tablecloth !== 'tc_none' && (
                <div className={`pointer-events-none absolute bottom-1 left-1/2 z-0 h-10 w-[56%] -translate-x-1/2 rounded-[50%] border-2 border-amber-300/80 shadow-inner ${s.decorEquipped.tablecloth === 'tc_green' ? 'bg-emerald-800/85' : 'bg-rose-900/85'}`} />
              )}
              {/* 左桌机器区：自动开盒机整体靠左摆放，双机天赋解锁后并排 */}
              <div className="flex items-end justify-start gap-1">
                <TableMachine
                  bayIndex={1}
                  unlocked={s.upgrades.auto > 0}
                  enabled={s.autoEnabled}
                  onToggle={() => commitState({ ...gsRef.current, autoEnabled: !s.autoEnabled })}
                  sid={s.autoSeries}
                  unlockedSids={SERIES_ORDER.filter((sid) => isSeriesUnlocked(s, sid))}
                  onSelectSeries={(sid) => commitState({ ...gsRef.current, autoSeries: sid })}
                  speedLabel={`${(1 / (autoIntervalSec(s.upgrades.auto) / (1 + talentLv(s, 'autoSpeed') * 0.08))).toFixed(2)}/s`}
                  kick={machineUi.k1}
                  lastItemImg={machineUi.img1}
                  onGoUpgrade={() => setLeftTab('upg')}
                  coatingFilter={machineCoatingFilter(s)}
                  compact={talentLv(s, 'secondMachine') > 0}
                />
                {talentLv(s, 'secondMachine') > 0 && (
                  <TableMachine
                    bayIndex={2}
                    unlocked={s.upgrades.auto > 0}
                    enabled={s.autoEnabled2}
                    onToggle={() => commitState({ ...gsRef.current, autoEnabled2: !s.autoEnabled2 })}
                    sid={s.autoSeries2}
                    unlockedSids={SERIES_ORDER.filter((sid) => isSeriesUnlocked(s, sid))}
                    onSelectSeries={(sid) => commitState({ ...gsRef.current, autoSeries2: sid })}
                    speedLabel="协同"
                    kick={machineUi.k2}
                    lastItemImg={machineUi.img2}
                    onGoUpgrade={() => setLeftTab('upg')}
                    coatingFilter={machineCoatingFilter(s)}
                    compact
                  />
                )}
              </div>

              {/* 中央：三货源盲盒同台 */}
              <div className="flex items-end justify-center gap-1.5 sm:gap-2.5">
                {offers.map((ofr, idx) =>
                  ofr ? (
                    <TableOfferCard
                      key={idx}
                      offer={ofr}
                      gameState={s}
                      selected={selectedSlot === idx}
                      omenEnabled={omenTalentOn}
                      burstSignal={slotBursts[idx]}
                      onOpen={() => openSlotByIndex(idx)}
                      onRefund={() => handleRefundSlot(idx)}
                      onSelect={() => selectSlot(idx)}
                    />
                  ) : null,
                )}
              </div>

              {/* 右桌：猎奇邪神围观展台（用途明确：放盗版邪神收门票，没摆时显示空位牌） */}
              <button
                onClick={() => setShowcaseOpen(true)}
                title="猎奇邪神围观展台：把开出的盗版邪神摆上来收门票（每只 +5 金/秒），点击管理"
                className="flex h-[208px] w-full flex-col items-end justify-end pb-0.5 text-right transition-transform hover:-translate-y-0.5"
              >
                {s.bootShowcaseIds.length > 0 ? (
                  <div className="flex w-full items-end justify-end gap-1">
                    {s.bootShowcaseIds.slice(0, 2).map((bid) => (
                      <img key={bid} src={bootlegImgUrl(bid)} alt="邪神" className="h-28 w-1/2 object-contain drop-shadow-[0_8px_6px_rgba(59,42,30,0.35)] animate-bounce" style={{ animationDuration: '2.2s' }} />
                    ))}
                  </div>
                ) : (
                  <div className="mb-2 flex h-28 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#6d3b8e]/40 bg-white/25 p-2 text-center">
                    <span className="text-lg">😈</span>
                    <span className="text-[10px] font-black text-[#5b356b]">空邪神展位</span>
                    <span className="text-[9px] font-semibold leading-tight text-[#6b5543]">开出盗版可摆上收门票</span>
                  </div>
                )}
                <div className="mt-0.5 w-full rounded-xl border-2 border-[#3b2a1e] bg-[#f3e8ff] px-1.5 py-1.5 text-center text-[10px] font-black text-[#4c1d95] shadow-[2px_2px_0_#3b2a1e]">
                  猎奇围观 +{s.bootShowcaseIds.length * 5}金/s
                  <div className="text-[9px] font-bold text-[#7e5aa6]">点我摆上邪神</div>
                </div>
              </button>
            </div>

            {/* 固定 4 格战利品展示槽（高度恒定，主按钮绝不动） */}
            <div className="grid h-[74px] shrink-0 grid-cols-4 grid-rows-1 gap-2 overflow-hidden w-full max-w-lg">
              {[0, 1, 2, 3].map((idx) => {
                const item = pops[idx];
                if (!item) {
                  return (
                    <div key={idx} className="flex h-[74px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#3b2a1e]/25 bg-[#fffcf3]/45 text-[10px] font-bold text-[#7c6450]/70">
                      战利品位
                    </div>
                  );
                }
                const r = item.r;
                const isBoot = !!r.isFake;
                const bootDef = isBoot ? BOOTLEG_MAP[r.bootlegId ?? 'boot_1'] : undefined;
                const name = isBoot ? bootDef?.name ?? '邪神' : r.toy?.name ?? '';
                const qInfo = !isBoot && r.qualityIndex !== undefined ? QUALITY_INFO[QUALITY_LIST[r.qualityIndex]] : null;
                const neg = r.cashDelta < 0;
                return (
                  <button
                    key={idx}
                    onClick={() => { setInspectToyId(isBoot ? bootDef?.id ?? 'boot_1' : r.toy!.id); sfx.click(); }}
                    className={`relative flex h-[74px] items-center gap-1.5 overflow-hidden rounded-xl border-2 bg-[#fffcf3] p-1.5 text-left transition-transform active:scale-95 shadow-[2px_2px_0_#3b2a1e] ${
                      r.toy?.rarity === 'SE' ? 'border-[#d99a16] ring-2 ring-amber-300' : 'border-[#3b2a1e]'
                    }`}
                    title="点击放大鉴赏"
                  >
                    <img src={isBoot ? bootlegImgUrl(bootDef!.id) : toyImgUrl(r.toy!.id)} alt={name} className="h-12 w-10 shrink-0 object-contain" draggable={false} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[10px] font-black leading-tight">{name}</div>
                      <div className={`mt-1 truncate rounded px-1 py-0.5 text-[9px] font-black leading-tight ${neg ? 'bg-[#e8503a] text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                        {isBoot ? (r.isViralFake ? `爆款+${formatNum(r.cashDelta)}` : `盗版 ${r.cashDelta}`) : `${['残次','普通','良品','精品','极品'][r.qualityIndex ?? 2]} +${formatNum(r.cashDelta)}`}
                      </div>
                    </div>
                    {(r.starDropped ?? 0) > 0 && <span title="额外获得巡展星章" className="absolute left-1 top-1 z-10 rounded bg-amber-400 px-1 text-[8px] font-black text-amber-950">+{r.starDropped}星章</span>}
                    {r.isNew && !isBoot ? <span className="absolute right-1 top-1 rounded bg-[#e8503a] px-1 text-[8px] font-black text-white">NEW</span> : (!isBoot && r.shardGain > 0 && <span title={`重复公仔自动转化为 ${r.shardGain} 碎片`} className="absolute right-1 top-1 rounded bg-purple-600 px-1 text-[8px] font-black text-white">+{r.shardGain}碎</span>)}
                  </button>
                );
              })}
            </div>

            {/* 底部主按钮 + 左右固定槽位 */}
            <div className="grid w-full shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="flex flex-col items-start gap-1 pl-1">
                <div className="rounded-lg border-2 border-[#3b2a1e] bg-[#fffcf3] px-2 py-0.5 text-[10px] font-black shadow-[2px_2px_0_#3b2a1e]">
                  <Zap className="mr-0.5 inline h-3 w-3 text-amber-500" /> 手速 {intervalSec.toFixed(2)}s/盒
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-[#3b2a1e]/50 bg-[#fffcf3]/95 px-1.5 py-0.5 text-[10px] font-black">
                  <span className="text-[#5b4332]">空格拆</span>
                  {SLOT_CHANNELS.map((ch, i) => (
                    <button key={ch} onClick={() => selectSlot(i)} className={`rounded px-1 text-[10px] font-black ${selectedSlot === i ? 'bg-[#e8503a] text-white' : 'bg-[#f3e5cd] text-[#3b2a1e]'}`}>
                      {['官', '批', '尾'][i]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col items-center">
                <button
                  onClick={handleManualOpen}
                  disabled={mainDisabled}
                  className={`sticker-btn-coral relative w-64 overflow-hidden rounded-2xl py-3 text-lg font-black tracking-wide ${questActiveOn('main') ? 'ring-4 ring-[#ffd84d] animate-pulse' : ''}`}
                  style={{ height: 52 }}
                >
                  {mode === 'single' && (
                    <div ref={barFillRef} className="pointer-events-none absolute inset-y-0 left-0 bg-black/15" style={{ width: '0%' }} />
                  )}
                  <span className="relative z-10">
                    {mainDisabled
                      ? '现金不足 · 换便宜货源'
                      : mode === 'single'
                        ? isFreeSingle
                          ? `拆免费券盒（剩${freeForCur}）`
                          : `拆${['官方盒', '批发盒', '尾货盒'][selectedSlot]} · ${unitCost}金`
                        : mode === 'five'
                          ? `${['官方', '批发', '尾货'][selectedSlot]}五连！· ${formatNum(bulkTotal)}金`
                          : `${['官方', '批发', '尾货'][selectedSlot]}端盒！· ${formatNum(bulkTotal)}金`}
                  </span>
                </button>
                <div className="mt-1 rounded-md border border-[#3b2a1e]/40 bg-[#fffcf3]/95 px-2 py-0.5 text-[10px] font-bold text-[#5b4332]">
                  {chainUnlocked ? '✓ 按住空格连拆此格' : `空格开选中盒 · Lv.${BALANCE.unlockLevels.chain}解锁长按连拆`}
                </div>
              </div>

              <div className="flex justify-end pr-1">
                <div className="w-36 rounded-xl border-2 border-[#3b2a1e]/30 bg-[#fffcf3]/85 px-2 py-1.5 text-center text-[10px] font-bold leading-snug text-[#6b5543]">
                  每格「退」键可退掉可疑盒换货<br />只收小额手续费
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 右栏 */}
        <aside className="flex min-h-0 flex-col gap-1.5 overflow-y-auto px-0.5 pb-1.5 pt-0.5">
          <OnboardQuestCard
            gameState={gameState}
            onboard={onboard}
            onClaim={handleClaimQuest}
            onDismiss={() => updateOnboard((d) => ({ ...d, dismissed: true }))}
            onShowIntro={() => { updateOnboard((d) => ({ ...d, step: 0 })); setIntroOpen(true); }}
          />
          {/* 市场热搜 */}
          <div className="sticker-panel shrink-0 p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black">🔥 市场热搜风向</span>
              <span className="rounded bg-[#ffd84d] px-1.5 py-0.5 text-[10px] font-black">{hotRemainSec}s 后换风向</span>
            </div>
            <div className="mt-2 flex items-center gap-2.5 rounded-xl border-2 border-[#3b2a1e] bg-[#fff3cf] p-2">
              <img src={boxImgUrl(s.hotSeries)} alt="" className="h-10 w-10 object-contain" />
              <div>
                <div className="text-sm font-black">{SERIES_MAP[s.hotSeries].name}系列</div>
                <div className="text-[10px] font-bold text-[#7c5a1c]">品级返金 +{talentLv(s, 'hotBoost') > 0 ? 20 : 12}% · 小隐藏率提升</div>
              </div>
            </div>
          </div>

          {/* 展柜挂机 */}
          <div className="sticker-panel shrink-0 p-2.5">
            <div className="flex items-center justify-between text-xs font-black">
              <span title="新公仔只补空位、不顶掉已摆好的公仔；换位与锁定都在展柜里">🏪 我的陈列室</span>
              <span className="text-emerald-700">+{formatNum(gps)} 金/秒</span>
            </div>
            <div className="mt-2 space-y-1 text-[11px] font-bold text-[#5c4632]">
              <div className="flex justify-between"><span>墙上 C 位</span><span>{s.shelfIds.length}/{wallCapacity(s)}</span></div>
              <div className="flex justify-between"><span>展柜陈列款数</span><span>{s.bigCaseIds.filter((id) => (s.toys[id]?.copies ?? 0) > 0).length} 款</span></div>
              <div className="flex justify-between"><span>系列套装加成</span><span>{completedSeriesCount(s)}/{SERIES_LIST.length} 套（+{completedSeriesCount(s) * 15}%）</span></div>
              <div className="flex justify-between"><span>猎奇邪神围观角</span><span>{s.bootShowcaseIds.length}/2</span></div>
            </div>
            
            <button onClick={() => setShowcaseOpen(true)} className="sticker-btn-mint mt-2 w-full rounded-xl py-2 text-xs font-black">整理展柜与上墙</button>
            <button
              onClick={() => { commitState({ ...gsRef.current, autoRecycleDup: !(s.autoRecycleDup !== false) }); sfx.click(); }}
              title="开启时：每款第 1 只公仔留在手里供陈列收藏，多余普通重复款自动折算成回收金与专属碎片（库存只数不虚增）；关闭时：保留所有抽到的普通重复实物只数。图鉴点亮与专属碎片均不受影响。"
              className={`mt-1.5 flex w-full items-center justify-between rounded-lg border-2 px-2 py-1 text-[10px] font-black transition ${s.autoRecycleDup !== false ? 'border-[#3b2a1e] bg-emerald-100 text-emerald-900' : 'border-[#3b2a1e]/40 bg-[#f4ecdf] text-[#7d6650]'}`}
            >
              <span>重复公仔自动回收</span>
              <span>{s.autoRecycleDup !== false ? '✓ 已开启' : '已关闭（攒实物）'}</span>
            </button>
          </div>

          {/* 品质概率速览（紧凑五连胶囊） */}
          <div className="sticker-panel shrink-0 p-2.5">
            <div className="flex items-center justify-between text-xs font-black">
              <span>🎚️ 每盒品相五档</span>
              <span className="text-[10px] font-bold text-[#8c7259]">{CHANNEL_INFO[s.channel].short}渠道概率</span>
            </div>
            <div className="mt-1.5 grid grid-cols-5 gap-1">
              {QUALITY_LIST.map((q, i) => {
                const pct = (qWs[i] / qSum) * 100;
                const shortQ = ['残次', '普通', '良品', '精品', '极品'][i];
                return (
                  <div
                    key={q}
                    title={`${QUALITY_INFO[q].label}：出现概率 ${pct.toFixed(1)}%，返金倍率 ${Math.round(BALANCE.qCashMult[i] * 100)}%盒价`}
                    className="rounded-lg border border-[#3b2a1e] px-0.5 py-1 text-center"
                    style={{ backgroundColor: QUALITY_INFO[q].bg, color: QUALITY_INFO[q].color }}
                  >
                    <div className="text-[9px] font-black leading-tight tracking-tighter">{shortQ}</div>
                    <div className="mt-0.5 text-[10px] font-black leading-tight tabular-nums">{pct.toFixed(0)}%</div>
                  </div>
                );
              })}
            </div>
            <p className="mt-1.5 text-[10px] font-bold text-[#5c4632]">残次小回收 · 官方极品返约 {((BALANCE.qCashMult[4] ?? 3.4) * 1.1).toFixed(1)} 倍盒价 · 大隐藏必极品</p>
          </div>

          {/* 巡展声望（新手前期折叠成一行，避免信息轰炸） */}
          {s.shopLevel < 5 && s.prestigeCount === 0 ? (
            <div className="sticker-panel flex shrink-0 items-center justify-between bg-[#f5efff] px-3 py-2">
              <div className="text-[11px] font-bold text-[#5c4632]">
                <span className="font-black text-purple-800">⭐ 声望天赋</span> · 升级送星章，不用重开
              </div>
              <button onClick={() => setPrestigeOpen(true)} className="sticker-btn rounded-lg px-2 py-1 text-[10px] font-black">去加点</button>
            </div>
          ) : (
          <div className="sticker-panel shrink-0 bg-[#f5efff] p-2.5">
            <div className="flex items-center justify-between text-xs font-black">
              <span title="星章来源：店长每升1级+3、集齐一套15款+20、尾货概率掉落。无需重开！">⭐ 声望天赋</span>
              <span className="text-purple-700">可用星章 {formatNum(s.prestige)}</span>
            </div>
            <div className="mt-1 text-[11px] font-bold text-[#5c4632]">天赋已点 {TALENT_NODES.reduce((a, n) => a + talentLv(s, n.id), 0)} / {TALENT_NODES.reduce((a, n) => a + n.maxLv, 0)} 点</div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-white">
              <div className="h-full bg-purple-500 transition-all" style={{ width: `${Math.min(100, (TALENT_NODES.reduce((a, n) => a + talentLv(s, n.id), 0) / TALENT_NODES.reduce((a, n) => a + n.maxLv, 0)) * 100)}%` }} />
            </div>
            <div className="mt-1 text-[10px] font-bold text-[#7c6450]">升级 +4星/级 · 套装集齐 +20星/套 · 尾货掉星章</div>
            <button onClick={() => setPrestigeOpen(true)} className="sticker-btn-coral mt-2 w-full rounded-xl py-2 text-xs font-black">
              {TALENT_NODES.some((n) => canBuyTalent(s, n.id)) ? '打开声望天赋树（有点可点！）' : '打开声望天赋树'}
            </button>
          </div>
          )}

          {/* 免费补给 */}
          <div className="sticker-panel shrink-0 p-2.5">
            <div className="flex items-center justify-between text-xs font-black">
              <span className="flex items-center gap-1"><Gift className="h-3.5 w-3.5 text-[#e8503a]" /> 店长应急补给</span>
              <span className="text-[10px] text-[#8c7259]">每分钟可领</span>
            </div>
            <button
              disabled={supplyRemainSec > 0}
              onClick={() => {
                const ns = claimSupply(gsRef.current);
                if (ns !== gsRef.current) {
                  commitState(ns);
                  sfx.upgrade();
                  emitFx({ type: 'coins', count: 25 });
                  notify('补给到账！现金 + 免费森林盲盒已入库');
                }
              }}
              className={`mt-2 w-full rounded-xl py-2 text-xs font-black ${supplyRemainSec > 0 ? 'sticker-btn' : 'sticker-btn-mint'}`}
            >
              {supplyRemainSec > 0 ? `冷却中（${supplyRemainSec}s）` : '免费领取现金 + 免费盲盒'}
            </button>
            <button
              disabled={s.gold < supplyPackCost(s, curSid)}
              onClick={() => {
                const ns = buySupplyPack(gsRef.current, curSid);
                if (ns) {
                  commitState(ns);
                  refreshAllOffers(ns, curSid);
                  sfx.coin();
                  emitFx({ type: 'coins', count: 14 });
                  notify(`加购成功：+3 张「${SERIES_MAP[curSid].name}」免费券与 60 通用碎片已到账`);
                }
              }}
              title="花现金购买补给箱（无冷却，后期现金换培养资源出口）：+3 张当前选中系列免费券 + 60 通用碎片（升星自动补差用）"
              className={`mt-1.5 w-full rounded-lg py-1.5 text-[11px] font-black ${s.gold >= supplyPackCost(s, curSid) ? 'sticker-btn' : 'sticker-btn'}`}
            >
              金币加购：{formatNum(supplyPackCost(s, curSid))}金 → +3券+60通用碎
            </button>
          </div>
        </aside>
      </main>

      {/* 大隐藏 / 邪神爆款 顶部横幅 */}
      <AnimatePresence>
        {banner && (
          <motion.div
            initial={{ opacity: 0, y: -40, x: '-50%', scale: 0.85 }}
            animate={{ opacity: 1, y: 0, x: '-50%', scale: 1 }}
            exit={{ opacity: 0, y: -30, x: '-50%' }}
            className="pointer-events-none fixed left-1/2 top-16 z-[100] rounded-2xl border-2 border-[#3b2a1e] px-7 py-3 text-center text-[#3b2a1e] shadow-[4px_4px_0_#3b2a1e]"
            style={{ backgroundColor: banner.color }}
          >
            <div className="flex items-center justify-center gap-2 text-xl font-black"><Sparkles className="h-5 w-5" /> {banner.title}</div>
            <div className="mt-0.5 text-xs font-bold">{banner.sub}</div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 轻提示 */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed bottom-4 left-1/2 z-[110] -translate-x-1/2 rounded-xl border-2 border-[#3b2a1e] bg-[#3b2a1e] px-4 py-2 text-xs font-bold text-[#fffcf3] shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 离线收益弹窗 */}
      <AnimatePresence>
        {offlineReport && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
            <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="sticker-panel max-w-sm p-5 text-center">
              <div className="text-lg font-black">欢迎回店！离线收益到账</div>
              <p className="mt-2 text-xs font-bold text-[#5c4632]">
                离开 {Math.floor(offlineReport.seconds / 60)} 分钟（展柜租金养自动机，本金分文不动）：
              </p>
              <div className="mt-3 rounded-xl bg-[#fff3cf] p-3 text-sm font-black text-emerald-700">现金净收益 {offlineReport.goldTotal >= 0 ? '+' : ''}{formatNum(offlineReport.goldTotal)} 金</div>
              <div className="mt-1 text-xs font-bold text-[#5c4632]">自动机拆盒 {offlineReport.boxesOpened} 个 · 大隐藏 {offlineReport.seCount} 只</div>
              <button onClick={() => setOfflineReport(null)} className="sticker-btn-coral mt-4 w-full rounded-xl py-2.5 text-sm font-black">收下收益</button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 各类功能弹窗 */}
      {ceremony && (
        <CeremonyModal
          sid={ceremony.sid}
          mode={ceremony.mode}
          channel={ceremony.channel}
          initialResults={ceremony.initialResults}
          initialState={ceremony.initialState}
          onStateChange={(ns) => commitState(ns)}
          onClose={() => {
            setCeremony(null);
            refreshAllOffers(gsRef.current, activeSeries);
          }}
        />
      )}

      {decorOpen && (
        <DecorModal
          gameState={gameState}
          onChange={(ns) => commitState(ns)}
          onClose={() => setDecorOpen(false)}
          onNotify={notify}
        />
      )}

      {binderOpen && (
        <BinderModal
          gameState={gameState}
          onChange={(ns) => commitState(ns)}
          onClose={() => setBinderOpen(false)}
          onInspect={(id) => setInspectToyId(id)}
          onNotify={notify}
        />
      )}

      {showcaseOpen && (
        <ShowcaseModal
          gameState={gameState}
          onChange={(ns) => commitState(ns)}
          onClose={() => setShowcaseOpen(false)}
          onInspect={(id) => setInspectToyId(id)}
          onNotify={notify}
        />
      )}

      {prestigeOpen && (
        <PrestigeModal
          gameState={gameState}
          onChange={(ns) => {
            const wasPrestige = ns.prestigeCount !== gsRef.current.prestigeCount;
            commitState(ns);
            if (wasPrestige) {
              setActiveSeries('forest');
              refreshAllOffers(ns, 'forest');
              emitFx({ type: 'confetti', count: 160 });
              showBanner('挑战周目开启！', '图鉴、满星升星与碎片全部保留；重开后靠升级和收集继续拿星章', '#e9d5ff');
            }
          }}
          onClose={() => setPrestigeOpen(false)}
          onNotify={notify}
        />
      )}


      <AnimatePresence>
        {specialReveal && (
          <SpecialRevealModal
            data={specialReveal}
            suspended={!!inspectToyId}
            onClose={closeSpecialReveal}
            onInspect={(id) => setInspectToyId(id)}
            onPutBootOnShelf={(bootId) => commitState(toggleBootShowcase(gsRef.current, bootId))}
            onNotify={notify}
          />
        )}
      </AnimatePresence>

      {inspectToyId && (
        <FigureShowcaseModal
          toyId={inspectToyId}
          gameState={gameState}
          onChange={(ns) => commitState(ns)}
          onClose={() => setInspectToyId(null)}
          onNotify={notify}
        />
      )}
    </div>
  );
}

export default App;
