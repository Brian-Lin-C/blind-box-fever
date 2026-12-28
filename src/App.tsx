import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Volume2, VolumeX, BookOpen, ShoppingBag, Sparkles, Settings, HelpCircle, RotateCcw, Zap, Map } from 'lucide-react';
import { TOY_MAP, formatNum } from './game/data';
import {
  COLORS, LIVE_SERIES_MAP, SERIES_META, QUALITY_LIVE,
  itemImageUrl, boxArtUrl, isSeriesUnlocked, autoShowcaseIds, formatGold,
} from './live/data';
import {
  createInitialState, loadLiveState, saveLiveState, buyBags, ensureBagsForRip, ripOneBag, claimReliefBags,
  getGiftMultiplier, skipAllGuide, SAVE_KEY,
} from './live/engine';
import { getQuestDisplayProgress, MAIN_QUESTS } from './live/quests';
import { liveSfx } from './live/sfx';
import type { CellItem, DanmakuItem, DropItem, FloatTextItem, GiftBannerItem, LiveGameState, RipEvent } from './live/types';
import { DexModal } from './live/components/DexModal';
import { InspectModal } from './live/components/InspectModal';
import { RevealOverlay, type RevealPayload } from './live/components/RevealOverlay';
import { ShowcaseModal } from './live/components/ShowcaseModal';
import { CareerModal } from './live/components/CareerModal';
import { ShopModal } from './live/components/ShopModal';
import { HiddenAura } from './components/HiddenAura';
import type { SeriesId } from './game/types';

const USER_NAMES = ['拆盒小魔女', '今晚不剁手', '非洲酋长本酋', '欧皇附体喵', '暴躁老哥爱开盒', '失眠夜班人', '小饼干不吃饼', '别墅靠海哥', '鲨鱼辣椒', '芋泥啵啵', '上头青年', '戒盲盒第0天'];
const USER_COLORS = ['#fb7185', '#38bdf8', '#a78bfa', '#4ade80', '#fbbf24', '#f472b6', '#2dd4bf', '#fb923c'];
const IDLE_LINES = ['点下方按钮就能拆！', '碰一对就加一袋，太爽了', '许愿色中了我就是神', '左手吃饭右手开盒', '这按铃声好解压', '快按住别松手，一直滚！', '今晚必出隐藏！', '吸吸欧气吸吸欧气'];

let uiSeq = 1;

interface PairFx {
  id: number;
  ghosts: { cellIndex: number; item: CellItem }[];
  idxs: number[];
}
interface FlyingIcon {
  id: number;
  icon: string;
  left: number;
}
interface RectBox { x: number; y: number; w: number; h: number }

export function App() {
  const [state, setState] = useState<LiveGameState>(() => {
    const s = loadLiveState();
    liveSfx.setMuted(!s.settings.soundOn);
    return s;
  });
  const sRef = useRef(state);
  const commit = useCallback(() => {
    setState({ ...sRef.current, board: [...sRef.current.board] });
  }, []);

  // 弹窗（开启任一时暂停自动连拆）
  const [dexOpen, setDexOpen] = useState<'normal' | 'meme' | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [decorOpen, setDecorOpen] = useState(false);
  const [careerOpen, setCareerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [reveal, setReveal] = useState<RevealPayload | null>(null);
  const [trophyOpen, setTrophyOpen] = useState(false);

  // 视觉反馈
  const [pairFxList, setPairFxList] = useState<PairFx[]>([]);
  const [floats, setFloats] = useState<FloatTextItem[]>([]);
  const [danmaku, setDanmaku] = useState<DanmakuItem[]>([
    { id: -2, user: '小助手', color: '#fbbf24', text: '点下面发光按钮，开拆！', highlight: true },
  ]);
  const [giftBanners, setGiftBanners] = useState<GiftBannerItem[]>([]);
  const [rockets, setRockets] = useState<FlyingIcon[]>([]);
  const [bellTick, setBellTick] = useState(0);
  const [viewers, setViewers] = useState(168);
  const [frenzyGauge, setFrenzyGauge] = useState(0);
  const [frenzyActive, setFrenzyActive] = useState(false);
  const [banner, setBanner] = useState<{ id: number; title: string; sub?: string; tone: 'epic' | 'good' | 'bad' | 'info' } | null>(null);
  const [goalBanner, setGoalBanner] = useState<{ id: number; title: string; sub?: string } | null>(null);
  const [recentDrops, setRecentDrops] = useState<{ key: string; drop: DropItem }[]>([]);

  // Refs
  const revealRef = useRef(reveal);
  revealRef.current = reveal;
  const modalBlockRef = useRef(false);
  modalBlockRef.current = dexOpen !== null || shopOpen || decorOpen || careerOpen || settingsOpen || helpOpen || confirmReset || inspectId !== null || reveal !== null || trophyOpen;

  const holdingSpaceRef = useRef(false);
  const holdingMouseRef = useRef(false);
  const lastRipTimeRef = useRef(0);
  const lastManualRipRef = useRef(0);
  const frenzyEndRef = useRef(0);
  const frenzyGaugeRef = useRef(0);

  // 引导目标元素 refs
  const ripBtnRef = useRef<HTMLButtonElement | null>(null);
  const wishBtnRef = useRef<HTMLButtonElement | null>(null);
  const memeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dexBtnRef = useRef<HTMLButtonElement | null>(null);

  const stopHolding = () => {
    holdingSpaceRef.current = false;
    holdingMouseRef.current = false;
  };

  const openRevealSafe = (payload: RevealPayload | null) => {
    stopHolding();
    setReveal(payload);
  };

  const pushDanmaku = useCallback((text: string, opts?: { user?: string; color?: string; highlight?: boolean }) => {
    const id = uiSeq++;
    const user = opts?.user ?? USER_NAMES[Math.floor(Math.random() * USER_NAMES.length)];
    const color = opts?.color ?? USER_COLORS[Math.floor(Math.random() * USER_COLORS.length)];
    setDanmaku((prev) => [...prev.slice(-14), { id, user, color, text, highlight: opts?.highlight }]);
  }, []);

  const pushFloat = useCallback((text: string, color: string, cellIndex?: number, scale = 1) => {
    const id = uiSeq++;
    let x = 50, y = 40;
    if (typeof cellIndex === 'number' && cellIndex >= 0) {
      x = (cellIndex % 3) * 33.333 + 16.66;
      y = Math.floor(cellIndex / 3) * 33.333 + 16;
    } else {
      x = 38 + Math.random() * 24;
      y = 22 + Math.random() * 16;
    }
    setFloats((prev) => [...prev.slice(-10), { id, text, color, x, y, scale }]);
    window.setTimeout(() => setFloats((prev) => prev.filter((f) => f.id !== id)), 880);
  }, []);

  const spawnRockets = useCallback((icons: string[], n = 4) => {
    const arr: FlyingIcon[] = Array.from({ length: n }, () => ({ id: uiSeq++, icon: icons[Math.floor(Math.random() * icons.length)], left: 8 + Math.random() * 80 }));
    setRockets((prev) => [...prev, ...arr]);
    const ids = new Set(arr.map((a) => a.id));
    window.setTimeout(() => setRockets((prev) => prev.filter((r) => !ids.has(r.id))), 1600);
  }, []);

  const pushGift = useCallback((sender: string, giftName: string, icon: string) => {
    const id = uiSeq++;
    setGiftBanners((prev) => [...prev.slice(-1), { id, sender, giftName, icon, count: 1 }]);
    window.setTimeout(() => setGiftBanners((prev) => prev.filter((g) => g.id !== id)), 3400);
  }, []);

  const showBanner = useCallback((title: string, tone: 'epic' | 'good' | 'bad' | 'info', sub?: string) => {
    const id = uiSeq++;
    setBanner({ id, title, tone, sub });
    window.setTimeout(() => setBanner((cur) => (cur?.id === id ? null : cur)), 2500);
  }, []);

  const showGoalBanner = useCallback((title: string, sub?: string, delay = 0) => {
    window.setTimeout(() => {
      const id = uiSeq++;
      setGoalBanner({ id, title, sub });
      window.setTimeout(() => setGoalBanner((cur) => (cur?.id === id ? null : cur)), 3200);
    }, delay);
  }, []);

  const handleRipEffects = useCallback((s: LiveGameState, ev: RipEvent, instantAll = false) => {
    if (!ev.ok || !ev.item) return;
    const drop = ev.item.drop;
    const P = LIVE_SERIES_MAP[s.seriesId].packPrice;
    const cellIdx = ev.cellIndex ?? 4;
    setRecentDrops((prev) => [{ key: `${ev.item!.uid}-${Date.now()}-${Math.random()}`, drop }, ...prev].slice(0, 6));

    if (!instantAll) {
      liveSfx.rip(s.streak);
      if (ev.pairGhosts.length > 0 || ev.wishHit) liveSfx.bell(s.streak, ev.pairGhosts.length > 0);
      if (ev.evCombo) liveSfx.combo(s.streak);
      if (ev.saleCash > 0 || ev.giftCashTotal > 0) liveSfx.coin();
    }

    if (ev.pairGhosts.length > 0) {
      const pid = uiSeq++;
      setPairFxList((prev) => [...prev.slice(-2), { id: pid, ghosts: ev.pairGhosts, idxs: ev.pairIdxs }]);
      window.setTimeout(() => setPairFxList((prev) => prev.filter((p) => p.id !== pid)), 300);
      setBellTick((t) => t + 1);
      setViewers((v) => v + 4);
      if (s.questIndex > 0 || !ev.pairGhosts.length) pushFloat(ev.wishHit ? '碰+许愿 +2袋' : `碰！+${ev.bonusBags}袋`, '#fde047', cellIdx, 1.12);
      else pushFloat('碰上了！白送1袋！', '#fde047', cellIdx, 1.2);
      if (Math.random() < 0.25) pushDanmaku(['叮铃铃！碰了！', '碰！加包加包！', '老板太欧了！', '好爽好爽'][Math.floor(Math.random() * 4)]);
    } else if (ev.wishHit) {
      setBellTick((t) => t + 1);
      pushFloat('许愿中！+1袋', COLORS[drop.color].hex, cellIdx, 1.05);
    }

    if (ev.newBagsFromSpecial > 0) {
      pushFloat(`免单金券！白送+${ev.newBagsFromSpecial}袋`, '#fde047', cellIdx, 1.25);
      pushGift('幸运锦鲤', '嘉年华', '🎡');
    }
    if (ev.evCombo) {
      pushFloat(`连爆赏金 +¥${formatGold(ev.comboCash)}`, '#f472b6', undefined, 1.3);
      spawnRockets(['✨', '🎉'], 3);
      setViewers((v) => v + 100);
    }
    if (ev.saleCash > P * 0.4 && Math.random() < 0.5) {
      pushFloat(`卖钱 +¥${formatGold(Math.round(ev.saleCash))}`, '#6ee7b7', cellIdx, 0.95);
    }
    if (ev.starUps > 0) pushFloat(`⭐升星 Lv.${s.toys[drop.id]?.star ?? 1}`, '#fbbf24', cellIdx, 1.05);

    if (ev.ticketUsed) pushFloat('🎟 必中券生效！', '#fde047', cellIdx, 1.2);

    if (drop.isMeme) {
      if (!instantAll) liveSfx.meme();
      pushFloat(`离谱！${drop.name}`, '#e879f9', cellIdx, 1.15);
      pushDanmaku(['？？？？？', '哈哈哈哈什么鬼', '这也能开出来？！', '画风突变笑死'][Math.floor(Math.random() * 4)], { color: '#e879f9', highlight: Math.random() < 0.4 });
      if (drop.specialNote && drop.id === 'weird_1') showBanner('💰 拆出老板的宾利了！全场轰动！', 'epic');
      else if (drop.specialNote) showBanner(`🎭 ${drop.specialNote}`, 'good');
    } else if (drop.rarity === 'SR') {
      if (!instantAll && Math.random() < 0.4) liveSfx.sr();
    }

    if (drop.rarity === 'SE' || drop.rarity === 'SP') {
      const isSE = drop.rarity === 'SE';
      spawnRockets(isSE ? ['🚀', '🎇', '👑', '🎉'] : ['🚀', '💖'], isSE ? 10 : 5);
      pushGift('海岛土豪哥', isSE ? '超级火箭' : '气球', isSE ? '🚀' : '🎈');
      setViewers((v) => v + (isSE ? 4000 : 800));
      ['欧皇附体！！', isSE ? '卧槽大隐藏！！' : '小隐藏好美！', '吸吸吸吸吸！', '老板大气！'].forEach((line, i) => {
        window.setTimeout(() => pushDanmaku(line, { highlight: i < 2, color: isSE ? '#fde047' : '#f9a8d4' }), i * 80);
      });
      if (!s.settings.noInterrupt) {
        if (instantAll) {
          setReveal((prev) => {
            if (!prev) return { drop, count: 1 };
            const rank = (d: DropItem) => (d.rarity === 'SE' ? 3 : 2);
            return rank(drop) > rank(prev.drop) ? { drop, count: (prev.count ?? 1) + 1 } : { ...prev, count: (prev.count ?? 1) + 1 };
          });
          stopHolding();
        } else {
          stopHolding(); // 开全屏时松开连拆，关闭后玩家再按继续
          setReveal((prev) => {
            if (!prev) return { drop, count: 1 };
            return { ...prev, count: (prev.count ?? 1) + 1 };
          });
        }
      } else {
        showBanner(isSE ? `👑 大隐藏「${drop.name}」！` : `🌸 小隐藏「${drop.name}」！`, isSE ? 'epic' : 'good');
      }
    }

    // 任务通关与里程碑
    if (ev.milestones && ev.milestones.length > 0) {
      liveSfx.upgrade();
      spawnRockets(['🏆', '🎉', '✨'], 8);
      ev.milestones.forEach((mText, i) => {
        showGoalBanner(mText, undefined, i * 700);
        pushDanmaku('恭喜老板完成任务！', { highlight: true, color: '#fde047' });
      });
      // 引导到新解锁的功能按钮提示
      if (ev.questCompletedTitle) {
        window.setTimeout(() => {
          if (s.questIndex === 3) showBanner('📖 右上角解锁了「图鉴」！点进去能看到你的收藏', 'good');
          if (s.questIndex === 6 && s.spTickets > 0) showBanner('🎟 送你小隐藏必中券！下一袋必出小隐藏！', 'epic');
        }, 900);
      }
    }
    if (ev.trophyUnlocked) {
      window.setTimeout(() => { setTrophyOpen(true); liveSfx.se(); spawnRockets(['🏆', '🎇', '👑', '🎉'], 18); }, 1200);
    }

    if (ev.waveSummary && !ev.questCompletedTitle && !instantAll) {
      const ws = ev.waveSummary;
      if (ws.paidBags > 0 && ws.openedBags / ws.paidBags >= 3.1) {
        showBanner(`🔥 大连锁！一波滚出 ${ws.openedBags} 只！`, 'good', `对碰 ${ws.pairs} 次 · 重复公仔都自动换钱和碎片啦`);
      }
    }
  }, [pushDanmaku, pushFloat, pushGift, showBanner, showGoalBanner, spawnRockets]);

  // 单步开拆（供连拆定时器与手点共用）：没袋自动补 10 袋
  const doRipStep = useCallback((): boolean => {
    const s = sRef.current;
    if (s.queue <= 0) {
      if (s.settings.autoRefill) {
        if (!ensureBagsForRip(s, 10)) {
          if (claimReliefBags(s) === 0) { stopHolding(); return false; }
        }
      } else {
        const r = buyBags(s, 10);
        if (!r.ok && claimReliefBags(s) === 0) { stopHolding(); return false; }
      }
    }
    if (s.queue <= 0) return false;
    const ev = ripOneBag(s);
    if (ev.ok) {
      handleRipEffects(s, ev);
      commit();
      return true;
    }
    return false;
  }, [commit, handleRipEffects]);

  // 手动点一下
  const manualRipClick = useCallback(() => {
    const now = performance.now();
    if (now - lastManualRipRef.current < 28) return;
    lastManualRipRef.current = now;
    lastRipTimeRef.current = Date.now();
    liveSfx.unlockAudio();
    doRipStep();
    // 手速条积攒
    if (Date.now() >= frenzyEndRef.current) {
      frenzyGaugeRef.current = Math.min(100, frenzyGaugeRef.current + 9);
      setFrenzyGauge(frenzyGaugeRef.current);
      if (frenzyGaugeRef.current >= 100) {
        frenzyGaugeRef.current = 0;
        setFrenzyGauge(0);
        frenzyEndRef.current = Date.now() + 5000;
        setFrenzyActive(true);
        liveSfx.combo(6);
        showBanner('⚡ 无影手爆发！5 秒超高速连撕！', 'epic');
      }
    }
  }, [doRipStep, showBanner]);

  // 连拆定时循环
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      const inFrenzy = now < frenzyEndRef.current;
      if (inFrenzy !== frenzyActive) setFrenzyActive(inFrenzy);
      if (!inFrenzy && frenzyGaugeRef.current > 0) {
        frenzyGaugeRef.current = Math.max(0, frenzyGaugeRef.current - 1.1);
        setFrenzyGauge(frenzyGaugeRef.current);
      }
      if (modalBlockRef.current) return;
      if (inFrenzy) {
        if (now - lastRipTimeRef.current >= 46) { lastRipTimeRef.current = now; doRipStep(); }
      } else if (holdingSpaceRef.current || holdingMouseRef.current) {
        if (now - lastRipTimeRef.current >= 88) { lastRipTimeRef.current = now; doRipStep(); }
      }
    }, 28);
    return () => window.clearInterval(timer);
  }, [doRipStep, frenzyActive]);

  // 空格键支持（弹窗时完全让位给弹窗）
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (modalBlockRef.current) return;
      e.preventDefault();
      liveSfx.unlockAudio();
      holdingSpaceRef.current = true;
      if (!e.repeat) manualRipClick();
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') holdingSpaceRef.current = false; };
    const blur = () => stopHolding();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [manualRipClick]);

  // 弹幕氛围与存档
  useEffect(() => {
    const t1 = window.setInterval(() => {
      if (!modalBlockRef.current && Math.random() < 0.65) pushDanmaku(IDLE_LINES[Math.floor(Math.random() * IDLE_LINES.length)]);
    }, 1500);
    const t2 = window.setInterval(() => {
      setViewers((v) => {
        const base = 160 + Math.floor(sRef.current.lifetimeOpened * 0.7);
        return Math.max(base, Math.round(v + (base - v) * 0.08));
      });
    }, 1000);
    const t3 = window.setInterval(() => saveLiveState(sRef.current), 2000);
    const onUnload = () => saveLiveState(sRef.current);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.clearInterval(t1); window.clearInterval(t2); window.clearInterval(t3);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [pushDanmaku]);

  const handleBuyDecor = (id: string) => {
    const s = sRef.current;
    const d = DECOR_MAP_LOOKUP(id);
    if (!d || s.decorOwned.includes(id) || s.cash < d.cost) return;
    s.cash -= d.cost; s.decorOwned.push(id);
    pushDanmaku(`直播间新布置了「${d.name}」！`);
    commit();
  };

  const qInfo = getQuestDisplayProgress(state);
  // 第 3 关动态引导：还没切许愿色就套许愿按钮，切好了就套主拆袋按钮
  const activeHighlight: 'none' | 'rip' | 'wishBtn' | 'memeBtn' | 'dexBtn' = (() => {
    if (state.questIndex >= 4) return 'none';
    if (state.questIndex === 2 && state.wishColor !== qInfo.wishBtnColor) return 'wishBtn';
    if (state.questIndex === 2) return 'rip';
    return qInfo.highlight as 'rip' | 'wishBtn';
  })();

  const highlightRefMap: Record<string, React.RefObject<HTMLButtonElement | null>> = {
    rip: ripBtnRef, wishBtn: wishBtnRef, memeBtn: memeBtnRef, dexBtn: dexBtnRef,
  };
  const spotlightTargetRef = activeHighlight !== 'none' ? highlightRefMap[activeHighlight] : null;
  const useDarkSpotlight = spotlightTargetRef !== null && state.questIndex <= 2; // 前3关用压暗挖洞，之后只发光高亮

  // 可见的渐进按钮
  const showDexBtn = state.questIndex >= 3;
  const showShopBtn = state.questIndex >= 3;
  const showDecorBtn = state.questIndex >= 6;
  const showShelf = state.questIndex >= 3;
  const giftMult = getGiftMultiplier(state);
  const showcaseTop = autoShowcaseIds(state);
  const normalDexCount = Object.keys(state.toys).filter((id) => TOY_MAP[id] && state.toys[id].copies > 0).length;
  const memeDexCount = Object.keys(state.toys).filter((id) => !TOY_MAP[id] && state.toys[id].copies > 0).length;
  const currentSeries = LIVE_SERIES_MAP[state.seriesId];

  const questBubbleText = (() => {
    if (state.questIndex === 0) return MAIN_QUESTS[0].bubble;
    if (state.questIndex === 1) return MAIN_QUESTS[1].bubble;
    if (state.questIndex === 2) {
      if (state.wishColor !== qInfo.wishBtnColor) return '先点这个【许愿绿】，把许愿色切到绿色！';
      return '许愿成功！现在【按住大按钮不松手】或按住空格，拆出 3 只绿色！';
    }
    return '';
  })();

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#0b0918] text-white select-none lg:h-screen">
      {/* 霓虹直播背景光 */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_15%,rgba(168,85,247,0.2),transparent_58%),radial-gradient(ellipse_at_20%_90%,rgba(236,72,153,0.12),transparent_50%),radial-gradient(ellipse_at_85%_85%,rgba(34,211,238,0.1),transparent_50%)]" />

      {/* 顶部极简栏 */}
      <header className="relative z-30 flex items-center justify-between border-b border-white/10 bg-[#110d22]/85 px-5 py-3 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 rounded-lg bg-rose-500 px-2.5 py-1 text-xs font-black tracking-wider text-white shadow-lg shadow-rose-500/40">
            <span className="h-2 w-2 animate-ping rounded-full bg-white" /> LIVE
          </span>
          <span className="text-xs font-bold text-cyan-200/80"><b className="tabular text-sm text-white">{formatNum(viewers)}</b> 人在看</span>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-amber-400/35 bg-amber-400/10 px-5 py-1.5 shadow-[0_0_24px_rgba(251,191,36,0.12)]">
          <span className="text-lg">🪙</span>
          <span className="tabular text-2xl font-black text-amber-300">¥ {formatGold(state.cash)}</span>
        </div>

        <div className="flex items-center gap-2.5">
          {showDexBtn && (
            <button
              ref={dexBtnRef}
              onClick={() => { stopHolding(); liveSfx.click(); setDexOpen('normal'); }}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${state.questIndex === 3 ? 'bg-amber-400 text-black shadow-[0_0_20px_rgba(251,191,36,0.6)] animate-pulse' : 'bg-white/10 text-white hover:bg-white/20'}`}
            >
              <BookOpen className="h-3.5 w-3.5" /> 图鉴 {normalDexCount}
            </button>
          )}
          {showShopBtn && (
            <button
              onClick={() => { stopHolding(); liveSfx.click(); setShopOpen(true); }}
              className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-black text-white transition hover:bg-white/20"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-cyan-300" /> 换盲盒
            </button>
          )}
          {showDecorBtn && (
            <button
              onClick={() => { stopHolding(); liveSfx.click(); setDecorOpen(true); }}
              className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-black text-white transition hover:bg-white/20"
            >
              🖼 装修
            </button>
          )}
          <button
            onClick={() => { stopHolding(); setSettingsOpen(true); }}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-white/55 transition hover:bg-white/15 hover:text-white"
            title="设置"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* 主舞台（全屏居中，无右栏黑框） */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-between px-4 py-2.5">

        {/* 左上/左侧半透明飘弹幕（pointer-events-none 绝不挡鼠标） */}
        <div className="pointer-events-none absolute bottom-28 left-4 top-4 hidden w-[215px] flex-col justify-end space-y-1.5 overflow-hidden md:flex" style={{ maskImage: 'linear-gradient(to bottom, transparent 0%, black 18%, black 100%)' }}>
          {danmaku.slice(-8).map((d) => (
            <div key={d.id} className={`rounded-xl px-2.5 py-1 text-xs leading-snug backdrop-blur-[2px] ${d.highlight ? 'bg-amber-400/15 text-amber-100' : 'bg-black/25 text-white/80'}`}>
              <span className="mr-1 font-black" style={{ color: d.color }}>{d.user}：</span>
              {d.text}
            </div>
          ))}
        </div>

        {/* 左下小信息：当前在拆哪盘（简洁一行） */}
        <div className="pointer-events-none absolute bottom-5 left-4 hidden items-center gap-2 rounded-xl bg-black/25 px-3 py-1.5 text-[11px] font-bold text-white/60 xl:flex">
          <img src={boxArtUrl(state.seriesId)} alt="" className="h-6 w-6 object-contain" />
          正在拆：{currentSeries.name} · 礼物加成 +{Math.round((giftMult - 1) * 100)}%
        </div>

        {/* 顶部：唯一的当前任务卡 */}
        <div className="relative z-20 flex w-full max-w-[620px] flex-col items-center">
          {showShelf && (
            <div className="mb-2.5 w-full rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-1.5">
              <div className="flex h-14 items-end justify-around">
                {Array.from({ length: 8 }).map((_, i) => {
                  const item = showcaseTop[i];
                  return item ? (
                    <button key={i} onClick={() => { stopHolding(); setInspectId(item.id); }} className="relative flex h-full w-11 items-end justify-center transition hover:-translate-y-1">
                      <img src={itemImageUrl(item.id)} alt="" className="max-h-full object-contain drop-shadow" style={item.star >= 5 ? { filter: 'drop-shadow(0 0 6px #fbbf24)' } : undefined} />
                      <span className="absolute bottom-0 text-[8px] tracking-tighter text-amber-300">{'★'.repeat(item.star)}</span>
                    </button>
                  ) : <div key={i} className="mb-1 h-9 w-9 rounded-full border border-dashed border-white/10" />;
                })}
              </div>
            </div>
          )}

          <div
            data-quest-card="true"
            className="w-full rounded-3xl border-2 border-amber-300/40 bg-gradient-to-r from-[#261b3d]/95 via-[#1d1733]/95 to-[#251a35]/95 px-4 py-3 shadow-[0_10px_40px_rgba(0,0,0,0.45),0_0_25px_rgba(251,191,36,0.08)] backdrop-blur-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-amber-400/20 px-2 py-0.5 text-[11px] font-black text-amber-300">{qInfo.isMain ? `任务 ${state.questIndex + 1}/${MAIN_QUESTS.length}` : '自由悬赏'}</span>
                  <span className="text-xs font-bold text-white/50">{qInfo.title}</span>
                </div>
                <div className="mt-1 text-sm font-black text-white sm:text-base">{qInfo.goalText}</div>
                <div className="mt-2 flex items-center gap-2.5">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-black/50">
                    <div className="h-full rounded-full bg-gradient-to-r from-amber-300 via-pink-400 to-fuchsia-400 transition-all duration-200" style={{ width: `${Math.min(100, (qInfo.current / Math.max(1, qInfo.target)) * 100)}%` }} />
                  </div>
                  <span className="tabular text-xs font-black text-amber-200">{qInfo.current}/{qInfo.target}</span>
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-2">
                <span className="rounded-xl bg-emerald-400/15 px-2.5 py-1 text-[11px] font-black text-emerald-200">🎁 {qInfo.rewardText}</span>
                {qInfo.hasWishBtn && typeof qInfo.wishBtnColor === 'number' && (
                  <button
                    ref={wishBtnRef}
                    onClick={() => {
                      liveSfx.click();
                      sRef.current.wishColor = qInfo.wishBtnColor!;
                      liveSfx.bell(2, false);
                      pushFloat(`已许愿「${COLORS[qInfo.wishBtnColor!].name}」`, COLORS[qInfo.wishBtnColor!].hex);
                      commit();
                    }}
                    className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${state.wishColor === qInfo.wishBtnColor ? 'bg-emerald-400 text-black' : 'bg-white text-black shadow-lg hover:scale-105'} ${state.questIndex === 2 ? 'animate-pulse ring-2 ring-amber-300' : ''}`}
                  >
                    <span className="h-3 w-3 rounded-full" style={{ background: COLORS[qInfo.wishBtnColor].hex }} />
                    {state.wishColor === qInfo.wishBtnColor ? '✓ 已许愿' : `许愿${COLORS[qInfo.wishBtnColor].short}色`}
                  </button>
                )}
                {qInfo.hasMemeBtn && (
                  <button
                    ref={memeBtnRef}
                    onClick={() => { liveSfx.click(); sRef.current.settings.memeParty = true; pushFloat('阴间专场已开！', '#e879f9'); commit(); }}
                    className={`rounded-xl px-3.5 py-2 text-xs font-black transition ${state.settings.memeParty ? 'bg-fuchsia-500 text-white' : 'bg-fuchsia-400 text-black animate-pulse'}`}
                  >
                    {state.settings.memeParty ? '✓ 阴间专场已开' : '一键开阴间专场'}
                  </button>
                )}
              </div>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] font-bold text-white/40">
              <span>当前许愿色：{COLORS[state.wishColor].name} · 拆中许愿色送 1 袋</span>
              <button onClick={() => { stopHolding(); setCareerOpen(true); }} className="flex items-center gap-1 text-cyan-200/70 hover:text-cyan-100">
                <Map className="h-3 w-3" /> 任务路线
              </button>
            </div>
          </div>
        </div>

        {/* 中央九宫格战区 */}
        <div className="relative flex w-full flex-1 items-center justify-center py-2">
          {/* 左边盲袋堆小指示（轻量） */}
          <div className="absolute left-4 top-1/2 -translate-y-1/2 sm:left-16 md:left-24 lg:left-14 xl:left-24">
            <div className="relative flex h-20 w-16 items-center justify-center">
              <div className="absolute inset-0 rotate-[-8deg] rounded-xl border border-white/25 shadow-lg" style={{ background: currentSeries.bagStyle }} />
              <div className="absolute inset-0 rotate-[6deg] rounded-xl border border-white/30 shadow-lg" style={{ background: currentSeries.bagStyle }} />
              <img src={boxArtUrl(state.seriesId)} alt="" className="relative z-10 h-16 w-14 object-contain drop-shadow" />
              {state.queue === 0 && <span className="absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-black/55 text-[11px] font-bold">补袋中</span>}
            </div>
            <div className="mt-2 rounded-xl bg-black/40 px-2 py-1 text-center text-xs font-black text-amber-200">袋 ×{state.queue}</div>
          </div>

          <div className={`relative ${frenzyActive ? 'drop-shadow-[0_0_35px_rgba(251,191,36,0.5)]' : ''}`}>
            <div
              className={`relative aspect-square w-[min(46vh,420px)] rounded-[2rem] border-2 p-3 shadow-[0_24px_70px_rgba(0,0,0,0.65)] backdrop-blur-md transition-colors sm:p-3.5 ${
                frenzyActive ? 'border-amber-300 bg-gradient-to-br from-amber-400/15 via-white/10 to-pink-400/15' : 'border-white/20 bg-gradient-to-br from-white/[0.12] to-white/[0.04]'
              }`}
            >
              <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[2rem]">
                <div className="absolute -left-1/3 -top-1/3 h-[180%] w-[40%] rotate-45 bg-gradient-to-b from-white/[0.08] to-transparent" />
              </div>

              <div className="grid h-full w-full grid-cols-3 grid-rows-3 gap-2.5">
                {state.board.map((cell, i) => {
                  const cDef = cell ? COLORS[cell.drop.color] : null;
                  const isWish = cell && cell.drop.color === state.wishColor;
                  const rar = cell ? cell.drop.rarity : null;
                  return (
                    <div
                      key={i}
                      onClick={() => cell && setInspectId(cell.drop.id)}
                      className={`relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 transition-colors ${
                        rar === 'SE' ? 'border-amber-300 bg-amber-400/15 shadow-[0_0_22px_rgba(251,191,36,0.5)]' : isWish ? 'border-amber-300/80 bg-amber-400/10' : 'border-white/10 bg-black/25 hover:border-white/25'
                      }`}
                      style={cell && !isWish && rar !== 'SE' ? { borderColor: `${cDef!.hex}55`, background: `radial-gradient(circle at 50% 42%, ${cDef!.hex}22 0%, rgba(0,0,0,0.25) 85%)` } : undefined}
                    >
                      <span className="absolute left-1.5 top-1 text-[9px] font-bold text-white/20">{i + 1}</span>
                      {cell ? (
                        <motion.div
                          key={cell.uid}
                          initial={{ scale: 0.2, y: -40, opacity: 0, rotate: -20 }}
                          animate={{ scale: 1, y: 0, opacity: 1, rotate: 0 }}
                          transition={{ type: 'spring', stiffness: 480, damping: 23 }}
                          className="relative flex h-full w-full flex-col items-center justify-center"
                        >
                          {(rar === 'SE' || rar === 'SP') && (
                            <div className="pointer-events-none absolute inset-0"><HiddenAura variant={rar === 'SE' ? 'se' : 'sp'} /></div>
                          )}
                          <img src={itemImageUrl(cell.drop.id)} alt={cell.drop.name} draggable={false} className={`relative z-10 h-[74%] w-[86%] object-contain ${rar === 'SE' ? 'drop-shadow-[0_0_14px_rgba(253,224,71,0.85)]' : 'drop-shadow-[0_6px_8px_rgba(0,0,0,0.45)]'}`} />
                          <div className="absolute bottom-1 flex items-center gap-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[9px] font-black" style={{ color: cDef!.hex }}>
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: cDef!.hex }} /> {cDef!.short}
                          </div>
                          {cell.drop.kept && <span className="absolute left-1 top-1 z-20 rounded bg-emerald-400 px-1 text-[8px] font-black text-black">NEW</span>}
                          {(rar === 'SR' || rar === 'SP' || rar === 'SE' || cell.drop.isMeme) && (
                            <span className={`absolute right-1 top-1 z-20 rounded px-1 text-[8px] font-black ${rar === 'SE' ? 'bg-amber-300 text-black' : rar === 'SP' ? 'bg-pink-400 text-black' : cell.drop.isMeme ? 'bg-fuchsia-500 text-white' : 'bg-purple-500 text-white'}`}>
                              {rar === 'SR' ? 'SR' : rar === 'SP' ? 'SP' : rar === 'SE' ? 'SE' : '怪'}
                            </span>
                          )}
                        </motion.div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {/* 对碰闪电与爆炸残影 + 飘字 */}
              <div className="pointer-events-none absolute inset-0 z-30">
                <AnimatePresence>
                  {pairFxList.map((fx) => {
                    const p0 = fx.idxs[0] ?? 0, p1 = fx.idxs[1] ?? 1;
                    const x1 = (p0 % 3) * 33.333 + 16.666, y1 = Math.floor(p0 / 3) * 33.333 + 16.666;
                    const x2 = (p1 % 3) * 33.333 + 16.666, y2 = Math.floor(p1 / 3) * 33.333 + 16.666;
                    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
                    return (
                      <React.Fragment key={fx.id}>
                        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible">
                          <motion.line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fde047" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="5 3" initial={{ opacity: 1 }} animate={{ opacity: [1, 1, 0] }} transition={{ duration: 0.28 }} />
                          <motion.circle cx={mx} cy={my} r="3" fill="#fff7cc" initial={{ scale: 0.4 }} animate={{ scale: 2.6, opacity: 0 }} transition={{ duration: 0.3 }} />
                        </svg>
                        {fx.ghosts.map((g) => (
                          <motion.div
                            key={g.item.uid}
                            initial={{ opacity: 1, scale: 1 }}
                            animate={{ opacity: 0, scale: 0.3, y: -40 }}
                            transition={{ duration: 0.3 }}
                            className="absolute flex items-center justify-center p-1"
                            style={{ left: `${(g.cellIndex % 3) * 33.333}%`, top: `${Math.floor(g.cellIndex / 3) * 33.333}%`, width: '33.333%', height: '33.333%' }}
                          >
                            <img src={itemImageUrl(g.item.drop.id)} alt="" className="max-h-full max-w-full object-contain drop-shadow-[0_0_12px_#fde047]" />
                          </motion.div>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </AnimatePresence>
                <AnimatePresence>
                  {floats.map((f) => (
                    <motion.div
                      key={f.id}
                      initial={{ opacity: 0, y: 8, scale: 0.6 }}
                      animate={{ opacity: [0, 1, 1, 0], y: -42, scale: f.scale ?? 1 }}
                      transition={{ duration: 0.85 }}
                      className="absolute -translate-x-1/2 whitespace-nowrap text-sm font-black drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] sm:text-base"
                      style={{ left: `${f.x}%`, top: `${f.y}%`, color: f.color }}
                    >
                      {f.text}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* 按铃小巧放右侧 */}
          <motion.button
            key={bellTick}
            initial={bellTick > 0 ? { scale: 1 } : false}
            animate={bellTick > 0 ? { rotate: [0, -16, 14, -8, 0], scale: [1, 1.18, 1.08, 1] } : {}}
            transition={{ duration: 0.34 }}
            onClick={() => { liveSfx.bell(state.streak, true); setBellTick((t) => t + 1); pushFloat('叮铃～', '#fde047'); }}
            className="absolute right-4 top-1/2 -translate-y-1/2 sm:right-16 md:right-24 lg:right-12 xl:right-24"
            title="按铃助兴"
          >
            <svg viewBox="0 0 120 110" className="h-16 w-16 drop-shadow-[0_8px_16px_rgba(251,191,36,0.35)] sm:h-20 sm:w-20">
              <defs><radialGradient id="bellGold2" cx="38%" cy="28%" r="75%"><stop offset="0%" stopColor="#fffbeb" /><stop offset="35%" stopColor="#fde047" /><stop offset="80%" stopColor="#d97706" /><stop offset="100%" stopColor="#92400e" /></radialGradient></defs>
              <ellipse cx="60" cy="96" rx="46" ry="10" fill="#451a03" />
              <ellipse cx="60" cy="92" rx="44" ry="9" fill="url(#bellGold2)" />
              <path d="M22 88 C22 48, 38 30, 60 30 C82 30, 98 48, 98 88 Z" fill="url(#bellGold2)" stroke="#b45309" strokeWidth="2" />
              <circle cx="60" cy="22" r="10" fill="url(#bellGold2)" stroke="#b45309" strokeWidth="2" />
            </svg>
          </motion.button>

          {/* 横幅 */}
          <div className="pointer-events-none absolute left-1/2 top-0 z-40 w-full max-w-md -translate-x-1/2 px-2">
            <AnimatePresence>
              {banner && (
                <motion.div key={banner.id} initial={{ y: -16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className={`rounded-2xl border px-4 py-2 text-center text-sm font-black shadow-xl backdrop-blur-md ${banner.tone === 'epic' ? 'border-amber-300 bg-gradient-to-r from-amber-500 to-pink-500 text-white' : banner.tone === 'good' ? 'border-emerald-300/50 bg-emerald-500/90 text-white' : 'border-white/20 bg-[#251d40]/95 text-white'}`}>
                  {banner.title}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="pointer-events-none absolute bottom-1 left-1/2 z-40 w-full max-w-lg -translate-x-1/2 px-2">
            <AnimatePresence>
              {goalBanner && (
                <motion.div key={goalBanner.id} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="rounded-2xl border-2 border-amber-300/80 bg-gradient-to-r from-[#4a2c05]/95 to-[#4d1550]/95 px-4 py-2.5 text-center shadow-[0_0_35px_rgba(251,191,36,0.35)]">
                  <div className="text-sm font-black text-amber-200">{goalBanner.title}</div>
                  {goalBanner.sub && <div className="text-xs text-white/80">{goalBanner.sub}</div>}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* 底部：只有一个核心拆袋大按钮！ */}
        <div className="z-20 flex w-full max-w-[560px] flex-col items-center">
          {(state.spTickets > 0 || state.seTickets > 0) && (
            <div className="mb-2 rounded-full border border-amber-300/50 bg-amber-400/15 px-3 py-1 text-xs font-black text-amber-200">
              🎟 必中券：{state.seTickets > 0 ? `大隐藏×${state.seTickets} ` : ''}{state.spTickets > 0 ? `小隐藏×${state.spTickets}` : ''}（下一袋必中！）
            </div>
          )}
          <button
            ref={ripBtnRef}
            onPointerDown={(e) => {
              e.preventDefault();
              holdingMouseRef.current = true;
              manualRipClick();
            }}
            onClick={(e) => { if (e.detail === 0) manualRipClick(); }}
            onPointerUp={() => { holdingMouseRef.current = false; }}
            onPointerLeave={() => { holdingMouseRef.current = false; }}
            onPointerCancel={() => { holdingMouseRef.current = false; }}
            className={`w-full rounded-[1.6rem] px-6 py-4 text-center shadow-2xl transition select-none active:scale-[0.99] ${
              frenzyActive ? 'bg-gradient-to-r from-amber-400 via-pink-500 to-amber-400 text-black shadow-amber-500/40' : 'bg-gradient-to-r from-pink-500 via-fuchsia-500 to-amber-400 text-white shadow-fuchsia-500/35 hover:brightness-110'
            } ${activeHighlight === 'rip' ? 'ring-4 ring-amber-300 ring-offset-4 ring-offset-[#0b0918]' : ''}`}
          >
            <div className="text-2xl font-black tracking-wide sm:text-3xl">
              {frenzyActive ? '⚡ 无影手狂拆中！' : state.queue > 0 ? '✂️ 拆盲袋！' : '✂️ 补袋开拆！'}
            </div>
            <div className="mt-0.5 text-xs font-bold opacity-90">
              {state.queue > 0 ? `桌上有 ${state.queue} 袋 · 狂点这里或【按住】不松手` : `桌上空了自动补 10 袋（¥${formatGold(currentSeries.packPrice * 10)}）· 也可按住空格`}
            </div>
          </button>
          <div className="mt-2 flex w-full items-center gap-3 px-2 text-[11px] font-bold text-white/50">
            <span>⚡ 手速爆发</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
              <div className={`h-full rounded-full ${frenzyActive ? 'bg-amber-300' : 'bg-gradient-to-r from-cyan-400 to-fuchsia-400'}`} style={{ width: `${frenzyActive ? 100 : frenzyGauge}%` }} />
            </div>
            <button
              onClick={() => {
                stopHolding();
                const s = sRef.current;
                if (s.queue === 0 && !ensureBagsForRip(s, 10)) claimReliefBags(s);
                let n = 0, se: DropItem | null = null, sp = 0, seN = 0, qDone = 0, trophy = false;
                const ms: string[] = [];
                while (s.queue > 0 && n < 2000) {
                  n++;
                  const ev = ripOneBag(s);
                  if (ev.item?.drop.rarity === 'SE') { se = ev.item.drop; seN++; }
                  else if (ev.item?.drop.rarity === 'SP') { sp++; if (!se) se = ev.item.drop; }
                  if (ev.questCompletedTitle) qDone++;
                  if (ev.milestones) ms.push(...ev.milestones);
                  if (ev.trophyUnlocked) trophy = true;
                }
                liveSfx.upgrade();
                if (se && !s.settings.noInterrupt) openRevealSafe({ drop: se, count: seN > 0 ? seN : sp });
                showBanner(`⚡ 一键拆完 ${n} 袋（对碰出更多加送袋）`, 'good');
                if (qDone > 0 && ms.length > 0) showGoalBanner(ms[ms.length - 1]);
                if (trophy) window.setTimeout(() => setTrophyOpen(true), 1500);
                commit();
              }}
              className="text-cyan-200/80 hover:text-cyan-100"
            >
              懒人手点累？点我【一键全拆】
            </button>
          </div>
        </div>
      </main>

      {/* 新手压暗挖洞 + 跳动手指引导层 */}
      {useDarkSpotlight && spotlightTargetRef && (
        <SpotlightOverlay targetRef={spotlightTargetRef} text={questBubbleText || '跟着发光处点就行！'} onSkip={() => { sRef.current.questIndex = 3; sRef.current.questProgress = 0; sRef.current.forceColorSeq = []; if (!sRef.current.unlockedSeries.includes('sweet')) sRef.current.unlockedSeries.push('sweet'); commit(); }} />
      )}

      {/* 全屏火箭层 */}
      <div className="pointer-events-none fixed inset-0 z-[100] overflow-hidden">
        {rockets.map((r) => (
          <motion.div key={r.id} initial={{ x: 0, y: '105vh', opacity: 1 }} animate={{ x: 110, y: '-15vh', opacity: [1, 1, 0] }} transition={{ duration: 1.5, ease: 'easeIn' }} className="absolute text-4xl drop-shadow-[0_0_15px_rgba(251,191,36,0.8)]" style={{ left: `${r.left}%` }}>{r.icon}</motion.div>
        ))}
      </div>

      {/* 弹窗层 */}
      <AnimatePresence>
        {dexOpen && <DexModal key="dex" state={state} initialMode={dexOpen} suspended={inspectId !== null} onClose={() => setDexOpen(null)} onInspect={(id) => setInspectId(id)} />}
        {shopOpen && (
          <ShopModal
            key="shop"
            state={state}
            onPick={(sid: SeriesId) => { sRef.current.seriesId = sid; sRef.current.queue = 0; sRef.current.board = Array(9).fill(null); commit(); }}
            onToggleMeme={() => { sRef.current.settings.memeParty = !sRef.current.settings.memeParty; commit(); }}
            onClose={() => setShopOpen(false)}
          />
        )}
        {decorOpen && <ShowcaseModal key="decor" state={state} onClose={() => setDecorOpen(false)} onInspect={(id) => setInspectId(id)} onBuyDecor={handleBuyDecor} />}
        {careerOpen && <CareerModal key="career" state={state} onClose={() => setCareerOpen(false)} />}
        {reveal && <RevealOverlay key="reveal" payload={reveal} suspended={inspectId !== null} onClose={() => { liveSfx.click(); setReveal(null); }} onInspect={(id) => setInspectId(id)} />}
        {inspectId && <InspectModal key={`ins-${inspectId}`} itemId={inspectId} state={state} onClose={() => setInspectId(null)} />}

        {/* 设置弹窗 */}
        {(settingsOpen || helpOpen) && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) { setSettingsOpen(false); setHelpOpen(false); } }}>
            <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#1b1533] p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-black text-white">{helpOpen ? '玩法说明' : '设置'}</h3>
                <button onClick={() => { setSettingsOpen(false); setHelpOpen(false); }} className="text-xl font-black text-white/60 hover:text-white">×</button>
              </div>
              {helpOpen && (
                <div className="mt-3 space-y-2 text-xs leading-relaxed text-white/80">
                  <p>🎯 <b>玩法超简单：</b>跟着最上面的「当前任务」做就行！每次只让你干一件事。</p>
                  <p>✂️ <b>对碰规则：</b>同色 2 只碰掉送 1 袋；拆中许愿色也送 1 袋；连续中 3 次爆赏金！</p>
                  <p>💰 <b>钱和图鉴：</b>第 1 只自动点亮图鉴收藏，重复的自动卖钱并给专属碎片升星。</p>
                </div>
              )}
              <div className="mt-4 space-y-2.5">
                <button onClick={() => { sRef.current.settings.soundOn = !sRef.current.settings.soundOn; liveSfx.setMuted(!sRef.current.settings.soundOn); commit(); }} className="flex w-full items-center justify-between rounded-xl bg-white/10 px-4 py-3 text-xs font-black text-white">
                  <span>音效</span><span>{state.settings.soundOn ? '🔊 开' : '🔇 关'}</span>
                </button>
                <button onClick={() => { sRef.current.settings.noInterrupt = !sRef.current.settings.noInterrupt; commit(); }} className="flex w-full items-center justify-between rounded-xl bg-white/10 px-4 py-3 text-xs font-black text-white">
                  <span>隐藏款全屏演出（关掉可免打断狂拆）</span><span>{state.settings.noInterrupt ? '关' : '开'}</span>
                </button>
                <button onClick={() => { sRef.current.settings.autoRefill = !sRef.current.settings.autoRefill; commit(); }} className="flex w-full items-center justify-between rounded-xl bg-white/10 px-4 py-3 text-xs font-black text-white">
                  <span>按住时没袋自动补 10 袋</span><span>{state.settings.autoRefill ? '开' : '关'}</span>
                </button>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
                <button onClick={() => setConfirmReset(true)} className="flex items-center gap-1 text-xs font-bold text-rose-300/80 hover:text-rose-200"><RotateCcw className="h-3 w-3" /> 重开新档</button>
                <button onClick={() => { setSettingsOpen(false); setHelpOpen(false); }} className="rounded-xl bg-amber-300 px-5 py-2 text-xs font-black text-black">好啦</button>
              </div>
            </div>
          </div>
        )}

        {/* 金杯通关 */}
        {trophyOpen && (
          <div className="fixed inset-0 z-[145] flex items-center justify-center bg-[radial-gradient(ellipse_at_center,#7c4a03_0%,#2b1905_55%,#0e0802_90%)] p-4" data-trophy="true">
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><div className="se-rays-disc se-spin-slow h-[900px] w-[900px] rounded-[50%] opacity-70" /></div>
            <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative z-10 flex max-w-lg flex-col items-center rounded-3xl border-4 border-amber-300 bg-black/45 p-8 text-center shadow-2xl">
              <div className="text-7xl se-float-bob">🏆</div>
              <h2 className="mt-4 text-3xl font-black text-amber-300">年度金麦主播诞生！</h2>
              <p className="mt-2 text-sm font-bold text-amber-100/85">12 关任务全通关！后面进入自由悬赏模式，慢慢集齐全图鉴和满星吧！</p>
              <button onClick={() => setTrophyOpen(false)} className="mt-6 rounded-2xl bg-gradient-to-r from-amber-300 to-yellow-400 px-8 py-3 text-base font-black text-[#3b2306]">收下金杯 · 自由狂开</button>
            </motion.div>
          </div>
        )}

        {confirmReset && (
          <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/75 p-4">
            <div className="w-80 rounded-3xl border border-white/15 bg-[#1b1533] p-6 text-center">
              <h3 className="text-base font-black">确定重开新档吗？</h3>
              <p className="mt-2 text-xs text-white/60">金币、图鉴、进度都会清空。</p>
              <div className="mt-5 flex justify-center gap-3">
                <button onClick={() => { setConfirmReset(false); setSettingsOpen(false); }} className="rounded-xl bg-white/10 px-4 py-2 text-xs font-black">取消</button>
                <button onClick={() => {
                  localStorage.removeItem(SAVE_KEY);
                  sRef.current = createInitialState();
                  setReveal(null); setInspectId(null); setDexOpen(null); setShopOpen(false); setDecorOpen(false); setTrophyOpen(false);
                  commit(); setConfirmReset(false); setSettingsOpen(false);
                }} className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-black">重开</button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

import { DECOR_MAP } from './game/decor';
function DECOR_MAP_LOOKUP(id: string) { return DECOR_MAP[id]; }

/** 挖洞高亮引导层：四周压暗、中间留洞让真按钮可点、手指上下跳动 */
const SpotlightOverlay: React.FC<{ targetRef: React.RefObject<HTMLElement | null>; text: string; onSkip: () => void }> = ({ targetRef, text, onSkip }) => {
  const [rect, setRect] = useState<RectBox | null>(null);
  useEffect(() => {
    const update = () => {
      const el = targetRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setRect({ x: r.left, y: r.top, w: r.width, h: r.height });
    };
    update();
    const t = window.setInterval(update, 150);
    window.addEventListener('resize', update);
    return () => { window.clearInterval(t); window.removeEventListener('resize', update); };
  }, [targetRef]);

  if (!rect) return null;
  const pad = 10;
  const x = rect.x - pad, y = rect.y - pad, w = rect.w + pad * 2, h = rect.h + pad * 2;
  const vw = window.innerWidth, vh = window.innerHeight;
  const placeAbove = y > vh * 0.45;

  return (
    <>
      <div className="fixed left-0 top-0 z-[95] bg-black/65" style={{ width: vw, height: Math.max(0, y) }} />
      <div className="fixed left-0 z-[95] bg-black/65" style={{ top: y + h, width: vw, height: Math.max(0, vh - (y + h)) }} />
      <div className="fixed z-[95] bg-black/65" style={{ left: 0, top: y, width: Math.max(0, x), height: h }} />
      <div className="fixed z-[95] bg-black/65" style={{ left: x + w, top: y, width: Math.max(0, vw - (x + w)), height: h }} />

      <motion.div
        animate={{ boxShadow: ['0 0 0px rgba(251,191,36,0.3)', '0 0 32px rgba(251,191,36,0.85)', '0 0 0px rgba(251,191,36,0.3)'] }}
        transition={{ repeat: Infinity, duration: 1.4 }}
        className="pointer-events-none fixed z-[96] rounded-[1.8rem] border-2 border-amber-300"
        style={{ left: x, top: y, width: w, height: h }}
      />

      <div className="pointer-events-none fixed z-[97]" style={{ left: Math.max(12, Math.min(vw - 312, x + w / 2 - 150)), top: placeAbove ? Math.max(12, y - 122) : Math.min(vh - 112, y + h + 26), width: 300 }}>
        <div className="pointer-events-auto rounded-2xl border-2 border-amber-300 bg-[#fff7db] px-4 py-2.5 text-center text-sm font-black leading-snug text-[#2d1c06] shadow-2xl">
          {text}
          <div className="mt-1">
            <button onClick={onSkip} className="text-[11px] font-bold text-amber-700 underline hover:text-amber-900">不想看引导？点我跳过 →</button>
          </div>
        </div>
      </div>
      <motion.div
        animate={{ y: placeAbove ? [0, -8, 0] : [-6, 4, -6] }}
        transition={{ repeat: Infinity, duration: 0.8 }}
        className={`pointer-events-none fixed z-[97] text-3xl drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)] ${placeAbove ? '-rotate-180' : ''}`}
        style={{ left: x + w / 2 - 15, top: placeAbove ? y - 36 : y + h + 2 }}
      >
        👆
      </motion.div>
    </>
  );
};
