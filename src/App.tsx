import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Volume2, VolumeX, Sparkles, Flame, Zap, BookOpen, Gift, Crown, HelpCircle, RotateCcw, Dices } from 'lucide-react';
import { TOY_MAP, SERIES_MAP, formatNum } from './game/data';
import { DECOR_MAP } from './game/decor';
import {
  COLORS, SERIES_META, LIVE_SERIES_MAP, QUALITY_LIVE, RARITY_INFO_LIVE, MEME_GROUP_INFO,
  itemImageUrl, boxArtUrl, isSeriesUnlocked, autoShowcaseIds, formatGold,
  CAREER_STAGES, careerProgress, seriesCollectionProgress,
} from './live/data';
import {
  createInitialState, loadLiveState, saveLiveState, buyBags, ripOneBag, claimReliefBags,
  currentRentAmount, placeBetPackage, getGiftMultiplier, SAVE_KEY, RENT_EVERY_PAID, makeWishOrder,
} from './live/engine';
import { liveSfx } from './live/sfx';
import type { CellItem, DanmakuItem, DropItem, FloatTextItem, GiftBannerItem, LiveGameState, RipEvent } from './live/types';
import { DexModal } from './live/components/DexModal';
import { InspectModal } from './live/components/InspectModal';
import { RevealOverlay, type RevealPayload } from './live/components/RevealOverlay';
import { ShowcaseModal } from './live/components/ShowcaseModal';
import { CareerModal } from './live/components/CareerModal';
import { HiddenAura } from './components/HiddenAura';

const USER_NAMES = ['拆盒小魔女', '今晚不剁手', '非洲酋长本酋', '欧皇附体喵', '暴躁老哥爱开盒', '失眠夜班人', '小饼干不吃饼', '别墅靠海哥', '鲨鱼辣椒', '一拳超人迷', '芋泥啵啵', '上头青年', '戒盲盒第0天', '财神爷独生女', '打工魂觉醒', '樱桃小完犊子'];
const USER_COLORS = ['#fb7185', '#38bdf8', '#a78bfa', '#4ade80', '#fbbf24', '#f472b6', '#2dd4bf', '#fb923c'];
const IDLE_LINES = ['左边第三个我赌它是绿的！', '主播今天手气行不行啊', '许愿黄色！快喊出来', '快碰快碰，要断了！', '这链子千万别断啊！', '吸一口欧气先', '弹幕护体，隐藏快来', '老板大气！继续拆', '我已经看了两小时了根本停不下来', '这盲袋是不是掺了磁铁，老碰一起', '主播按铃声音好解压', '再来一波！我没看够'];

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

  // 纯 UI 视觉状态
  const [dexOpen, setDexOpen] = useState<'normal' | 'meme' | null>(null);
  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const [reveal, setReveal] = useState<RevealPayload | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [careerOpen, setCareerOpen] = useState(false);
  const [trophyOpen, setTrophyOpen] = useState(false);
  const [goalBanner, setGoalBanner] = useState<{ id: number; title: string; sub?: string } | null>(null);
  const [wishFlashTick, setWishFlashTick] = useState(0);

  const [pairFxList, setPairFxList] = useState<PairFx[]>([]);
  const [floats, setFloats] = useState<FloatTextItem[]>([]);
  const [danmaku, setDanmaku] = useState<DanmakuItem[]>(() => [
    { id: -2, user: '系统小助手', color: '#fbbf24', text: '欢迎来到拆盒直播间！同色碰一碰就加送，开冲！', highlight: true },
    { id: -1, user: '前排观众', color: '#38bdf8', text: '主播桌上那 10 袋是白送的吗？快拆！' },
  ]);
  const [giftBanners, setGiftBanners] = useState<GiftBannerItem[]>([]);
  const [rockets, setRockets] = useState<FlyingIcon[]>([]);
  const [bellTick, setBellTick] = useState(0);
  const [viewers, setViewers] = useState(168);
  const [frenzyGauge, setFrenzyGauge] = useState(0);
  const [frenzyActive, setFrenzyActive] = useState(false);
  const [batchSize, setBatchSize] = useState(10);
  const [waveBanner, setWaveBanner] = useState<{ id: number; title: string; sub?: string; tone: 'epic' | 'good' | 'bad' | 'info' } | null>(null);
  const [recentDrops, setRecentDrops] = useState<{ key: string; drop: DropItem; star: number }[]>([]);
  const [donors, setDonors] = useState<{ name: string; val: number }[]>([
    { name: '别墅靠海哥', val: 520 },
    { name: '今晚不剁手', val: 230 },
    { name: '芋泥啵啵', val: 180 },
  ]);

  // Refs 给定时器与键盘事件读最新值
  const revealRef = useRef(reveal);
  revealRef.current = reveal;
  const modalBlockRef = useRef(false);
  modalBlockRef.current = dexOpen !== null || showcaseOpen || inspectId !== null || reveal !== null || confirmReset || helpOpen || careerOpen || trophyOpen;

  const holdingSpaceRef = useRef(false);
  const holdingMouseRef = useRef(false);
  const lastRipTimeRef = useRef(0);
  const lastManualRipRef = useRef(0);
  const frenzyEndRef = useRef(0);
  const frenzyGaugeRef = useRef(0);
  const batchSizeRef = useRef(batchSize);
  batchSizeRef.current = batchSize;
  const danmakuListRef = useRef<HTMLDivElement | null>(null);

  const pushDanmaku = useCallback((text: string, opts?: { user?: string; color?: string; highlight?: boolean }) => {
    const id = uiSeq++;
    const user = opts?.user ?? USER_NAMES[Math.floor(Math.random() * USER_NAMES.length)];
    const color = opts?.color ?? USER_COLORS[Math.floor(Math.random() * USER_COLORS.length)];
    setDanmaku((prev) => [...prev.slice(-48), { id, user, color, text, highlight: opts?.highlight }]);
  }, []);

  const pushFloat = useCallback((text: string, color: string, cellIndex?: number, scale = 1) => {
    const id = uiSeq++;
    let x = 50, y = 40;
    if (typeof cellIndex === 'number' && cellIndex >= 0) {
      x = (cellIndex % 3) * 33.333 + 16.66;
      y = Math.floor(cellIndex / 3) * 33.333 + 16;
    } else {
      x = 38 + Math.random() * 24;
      y = 20 + Math.random() * 18;
    }
    const item: FloatTextItem = { id, text, color, x, y, scale };
    setFloats((prev) => [...prev.slice(-14), item]);
    window.setTimeout(() => setFloats((prev) => prev.filter((f) => f.id !== id)), 950);
  }, []);

  const spawnRockets = useCallback((icons: string[], n = 4) => {
    const arr: FlyingIcon[] = Array.from({ length: n }, () => ({ id: uiSeq++, icon: icons[Math.floor(Math.random() * icons.length)], left: 5 + Math.random() * 85 }));
    setRockets((prev) => [...prev, ...arr]);
    const ids = new Set(arr.map((a) => a.id));
    window.setTimeout(() => setRockets((prev) => prev.filter((r) => !ids.has(r.id))), 1800);
  }, []);

  const pushGift = useCallback((sender: string, giftName: string, icon: string, amountVal = 100) => {
    const id = uiSeq++;
    setGiftBanners((prev) => [...prev.slice(-2), { id, sender, giftName, icon, count: 1 }]);
    window.setTimeout(() => setGiftBanners((prev) => prev.filter((g) => g.id !== id)), 4200);
    setDonors((prev) => {
      const found = prev.find((d) => d.name === sender);
      const next = found ? prev.map((d) => (d.name === sender ? { ...d, val: d.val + amountVal } : d)) : [...prev, { name: sender, val: amountVal }];
      return next.sort((a, b) => b.val - a.val).slice(0, 3);
    });
  }, []);

  const showBanner = useCallback((title: string, tone: 'epic' | 'good' | 'bad' | 'info', sub?: string) => {
    const id = uiSeq++;
    setWaveBanner({ id, title, tone, sub });
    window.setTimeout(() => {
      setWaveBanner((cur) => (cur?.id === id ? null : cur));
    }, tone === 'epic' ? 4200 : 2800);
  }, []);

  const showGoalBanner = useCallback((title: string, sub?: string, delay = 0) => {
    window.setTimeout(() => {
      const id = uiSeq++;
      setGoalBanner({ id, title, sub });
      window.setTimeout(() => setGoalBanner((cur) => (cur?.id === id ? null : cur)), 3200);
    }, delay);
  }, []);

  // 核心处理单袋结果（音效 + 飘字 + 弹幕 + 特殊演出）
  const handleRipEffects = useCallback((s: LiveGameState, ev: RipEvent, opts?: { instantAll?: boolean }) => {
    if (!ev.ok || !ev.item) return;
    const drop = ev.item.drop;
    const P = LIVE_SERIES_MAP[s.seriesId].packPrice;
    const cellIdx = ev.cellIndex ?? 4;

    setRecentDrops((prev) => [{ key: `${ev.item!.uid}-${Date.now()}`, drop, star: s.toys[drop.id]?.star ?? 1 }, ...prev].slice(0, 12));

    // 音效
    if (!opts?.instantAll) {
      liveSfx.rip(s.streak);
      if (ev.pairGhosts.length > 0 || ev.wishHit) liveSfx.bell(s.streak, ev.pairGhosts.length > 0);
      if (ev.evCombo) liveSfx.combo(s.streak);
      if (ev.saleCash > 0 || ev.giftCashTotal > 0) liveSfx.coin();
    }

    // 对碰特效（闪电连线 + 对撞爆炸残影）
    if (ev.pairGhosts.length > 0) {
      const pid = uiSeq++;
      setPairFxList((prev) => [...prev.slice(-2), { id: pid, ghosts: ev.pairGhosts, idxs: ev.pairIdxs }]);
      window.setTimeout(() => setPairFxList((prev) => prev.filter((p) => p.id !== pid)), 340);
      setBellTick((t) => t + 1);
      setViewers((v) => v + 3 + Math.floor(Math.random() * 12));
      pushFloat(ev.wishHit ? '碰+许愿！+2袋' : `对碰！+${ev.bonusBags}袋`, '#fde047', cellIdx, 1.15);
      if (Math.random() < (opts?.instantAll ? 0.04 : 0.3)) {
        const lines = ['叮铃铃！碰上了！', '碰！继续加包！', '老板太欧了！', '又碰一对，舒服了', '加拆！加拆！'];
        pushDanmaku(lines[Math.floor(Math.random() * lines.length)]);
      }
    } else if (ev.wishHit) {
      setBellTick((t) => t + 1);
      pushFloat('许愿中！+1袋', COLORS[ev.item.drop.color].hex, cellIdx, 1.1);
      if (Math.random() < 0.25) pushDanmaku(`中了！许愿色就是牛！`);
    }

    // 金券等特殊加袋
    if (ev.newBagsFromSpecial > 0) {
      pushFloat(`金券免单！白送+${ev.newBagsFromSpecial}袋`, '#fde047', cellIdx, 1.3);
      pushDanmaku('卧槽金券！当场加三包！', { highlight: true, color: '#fde047' });
      pushGift('幸运锦鲤', '嘉年华', '🎡', 500);
    }

    // 连爆 Combo
    if (ev.evCombo) {
      pushFloat(`连爆 Combo！赏金 +¥${formatGold(ev.comboCash)}`, '#f472b6', undefined, 1.35);
      spawnRockets(['✨', '🎉', '💥'], 5);
      if (!opts?.instantAll) pushDanmaku('连爆了！！主播手速无敌！', { highlight: true, color: '#f472b6' });
      setViewers((v) => v + 80 + Math.floor(Math.random() * 120));
    }

    // 高价小黄车飘字（节流）
    if (ev.saleCash > P * 0.35 && Math.random() < 0.6) {
      pushFloat(`+¥${formatGold(Math.round(ev.saleCash))}`, '#6ee7b7', cellIdx, 0.95);
    }

    // 升星
    if (ev.starUps > 0) {
      pushFloat(`⭐升星！Lv.${s.toys[drop.id]?.star ?? 1}`, '#fbbf24', cellIdx, 1.1);
    }

    // 心愿悬赏进度与达成反馈
    if (ev.ticketUsed) {
      pushFloat(ev.ticketUsed === 'se' ? '🎟 必中券生效·大隐藏！' : '🎟 必中券生效·小隐藏！', '#fde047', cellIdx, 1.25);
      pushDanmaku('必中券用上了，稳出隐藏！', { highlight: true, color: '#fde047' });
    }
    if (ev.orderCompleted) {
      liveSfx.bell(s.streak + 2, true);
      liveSfx.combo(6);
      setWishFlashTick((t) => t + 1);
      pushFloat(`心愿达成！红包 +¥${formatGold(ev.orderCompleted.reward)}`, '#fde047', cellIdx, 1.35);
      spawnRockets(['🧧', '🎉', '💖'], 5);
      pushGift('心愿观众', '心愿红包', '🧧', 300);
      pushDanmaku(`心愿完成！谢谢主播帮我圆梦，红包拿好！`, { highlight: true, color: '#fde047' });
      showGoalBanner(`💌 心愿达成！红包 +¥${formatGold(ev.orderCompleted.reward)} · 涨粉 +${ev.orderCompleted.fans}`, `已自动接下一单心愿（累计完成 ${s.ordersDone} 张）`);
    } else if (ev.orderHit) {
      setWishFlashTick((t) => t + 1);
      pushFloat('心愿 +1！', '#67e8f9', cellIdx, 1.05);
      if (s.wishOrder && s.wishOrder.progress === s.wishOrder.need - 1) {
        pushDanmaku('心愿只差最后一只了！快出！', { color: '#67e8f9' });
      }
    }
    if (ev.milestones && ev.milestones.length > 0) {
      liveSfx.upgrade();
      spawnRockets(['🏆', '🎉', '✨', '👑'], 8);
      ev.milestones.forEach((mText, idx) => {
        showGoalBanner(mText, undefined, idx * 650);
        pushDanmaku(mText.replace(/[🎬🎉👑]/g, ''), { highlight: true, color: '#fbbf24' });
      });
    }
    if (ev.trophyUnlocked) {
      window.setTimeout(() => { setTrophyOpen(true); liveSfx.se(); spawnRockets(['🏆', '🎇', '👑', '🎉'], 16); }, 900);
    }

    // 特殊稀有度与阴间款
    if (drop.isMeme) {
      if (!opts?.instantAll) liveSfx.meme();
      const mGroup = drop.memeGroup ?? 0;
      pushFloat(mGroup === 3 ? `离谱乱入·${drop.name}` : `画风突变！${drop.name}`, '#e879f9', cellIdx, 1.2);
      const laughs = ['？？？？？？', '哈哈哈哈哈什么鬼！', '这也能开出来？！', '画风突变了兄弟', '离谱他妈给离谱开门', '丑萌丑萌的好想要', '主播快看这个！笑死'];
      for (let i = 0; i < 3; i++) {
        const u = USER_NAMES[Math.floor(Math.random() * USER_NAMES.length)];
        pushDanmaku(laughs[Math.floor(Math.random() * laughs.length)], { user: u, color: '#e879f9', highlight: i === 0 });
      }
      pushGift('笑不活的观众', '点赞狂潮', '👍', 66);
      if (drop.specialNote && drop.id === 'weird_1') {
        showBanner('💰 天呐！拆出了老板的宾利车模！', 'epic', '全弹幕都酸哭了，观众刷爆火箭庆祝！');
      } else if (drop.specialNote) {
        showBanner(`🎭 ${drop.specialNote}`, 'good');
      }
    } else if (drop.rarity === 'SR') {
      if (!opts?.instantAll && Math.random() < 0.5) liveSfx.sr();
      pushFloat(`SR典藏 · ${QUALITY_LIVE[drop.qIdx].label}`, '#d8b4fe', cellIdx, 1.05);
    }

    // 小隐藏 / 大隐藏：强反馈
    if (drop.rarity === 'SE' || drop.rarity === 'SP') {
      const isSE = drop.rarity === 'SE';
      spawnRockets(isSE ? ['🚀', '🎇', '👑', '✨', '🎡'] : ['🚀', '💖', '✨'], isSE ? 10 : 5);
      pushGift(isSE ? '海岛土豪哥' : '欧气小天使', isSE ? '超级火箭' : '告白气球', isSE ? '🚀' : '🎈', isSE ? 2000 : 520);
      pushGift('别墅靠海哥', isSE ? '嘉年华' : '火箭', isSE ? '🎡' : '🚀', isSE ? 3000 : 500);
      setViewers((v) => v + (isSE ? 3500 : 680));
      const hypeLines = isSE
        ? ['欧皇附体！！！！', '卧槽大隐藏！！！', '吸吸吸吸吸吸吸！', '老板今晚睡不着了', '这什么神仙运气', '火箭刷起来！庆祝！', '直播间过年了！！']
        : ['小隐藏！好看哭了', '吸吸小隐藏欧气', '哇这只好好看', '恭喜老板！小隐藏到手', '粉光一闪就知道不简单'];
      hypeLines.slice(0, 4).forEach((line, i) => {
        window.setTimeout(() => pushDanmaku(line, { highlight: i < 2, color: isSE ? '#fde047' : '#f9a8d4' }), i * 90);
      });

      if (!s.settings.noInterrupt) {
        if (opts?.instantAll) {
          // 一键全拆时只展示最高档那只（SE 优先于 SP）
          const curBest: RevealPayload | null = null;
          setReveal((prev) => {
            if (!prev) return { drop, count: 1 };
            const rank = (d: DropItem) => (d.rarity === 'SE' ? 3 : d.rarity === 'SP' ? 2 : 1);
            if (rank(drop) > rank(prev.drop)) return { drop, count: (prev.count ?? 1) + 1 };
            return { ...prev, count: (prev.count ?? 1) + 1 };
          });
        } else if (!revealRef.current) {
          setReveal({ drop, count: 1 });
        } else {
          setReveal((prev) => {
            if (!prev) return { drop, count: 1 };
            const rank = (d: DropItem) => (d.rarity === 'SE' ? 3 : 2);
            if (rank(drop) > rank(prev.drop)) return { drop, count: (prev.count ?? 1) + 1 };
            return { ...prev, count: (prev.count ?? 1) + 1 };
          });
        }
      } else {
        showBanner(isSE ? `👑 免打扰出货：大隐藏「${drop.name}」！` : `🌸 免打扰出货：小隐藏「${drop.name}」！`, isSE ? 'epic' : 'good');
      }
    }

    // 波次结束横幅
    if (ev.waveSummary) {
      const ws = ev.waveSummary;
      const mult = ws.openedBags / Math.max(1, ws.paidBags);
      let title = `本波 ${ws.paidBags} 袋 → 一口气拆出 ${ws.openedBags} 只！`;
      let tone: 'epic' | 'good' | 'bad' | 'info' = mult >= 2.8 ? 'epic' : mult >= 2.2 ? 'good' : 'info';
      if (mult < 1.6) { title = `本波手气一般… ${ws.paidBags} 袋出了 ${ws.openedBags} 只`; tone = 'bad'; }
      if (mult >= 3.5) title = `🔥 天胡大连锁！${ws.paidBags} 袋滚出 ${ws.openedBags} 只！`;
      const subParts = [`对碰 ${ws.pairs} 次`, `单波纪录 ${s.stats.maxWaveItems} 只`];
      if (ws.betWin) {
        const bw = ws.betWin;
        if (bw.win) {
          title = `🎲 押注血赚！赢下彩金 +¥${formatGold(bw.payout)}！`;
          tone = 'epic';
          subParts.unshift(`豪赌命中（${bw.label}）`);
          spawnRockets(['🎉', '💰', '👑'], 8);
          if (!revealRef.current) liveSfx.se();
        } else {
          title = `🎲 押注翻车… 差一点点，本金 ¥${formatGold(bw.stake)} 没了`;
          tone = 'bad';
          liveSfx.rentBad();
        }
      }
      showBanner(title, tone, subParts.join(' · '));
      if (ws.openedBags >= 55) pushDanmaku(`这 10 几包能滚出 ${ws.openedBags} 只？！离谱！`, { highlight: true });
    }

  }, [pushDanmaku, pushFloat, pushGift, showBanner, showGoalBanner, spawnRockets]);

  const doRipOnce = useCallback((manualClick = false) => {
    const s = sRef.current;
    if (s.queue <= 0) {
      if (s.settings.autoRefill && !s.activeBet) {
        const r = buyBags(s, batchSizeRef.current);
        if (r.ok) {
          handleRentEvents(r.rentEvents);
          commit();
        } else {
          holdingSpaceRef.current = false;
          holdingMouseRef.current = false;
        }
      } else {
        holdingSpaceRef.current = false;
        holdingMouseRef.current = false;
        return false;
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

  const handleRentEvents = useCallback((rentEvents: { rent: number; debtAdded: number }[]) => {
    for (const re of rentEvents) {
      if (re.debtAdded > 0) {
        liveSfx.rentBad();
        showBanner(`⚠️ 公会坑位费 ¥${formatGold(re.rent)}：手头紧记欠款 ¥${formatGold(re.debtAdded)}`, 'bad', '别慌！欠的钱会从小黄车回款里慢慢扣，不会删档');
        pushDanmaku('公会来催坑位费啦哈哈哈哈', { color: '#fb7185' });
      } else {
        showBanner(`已交本期公会坑位费 ¥${formatGold(re.rent)}`, 'info', '越拆越上头，坑位费也会慢慢涨哦');
      }
    }
  }, [pushDanmaku, showBanner]);

  // 主购买按钮（点买只上袋，绝不直接开！）
  const handleBuy = useCallback((count: number) => {
    liveSfx.unlockAudio();
    const s = sRef.current;
    setBatchSize(count);
    const r = buyBags(s, count);
    if (r.ok) {
      liveSfx.buy();
      handleRentEvents(r.rentEvents);
      pushDanmaku(`老板上了 ${r.bought} 个新袋，快拆！`);
      commit();
    } else {
      // 买不起时提供救济袋
      if (s.queue === 0) {
        const give = claimReliefBags(s);
        if (give > 0) {
          showBanner(`平台扶持：送你 ${give} 个体验盲袋，回血继续！`, 'good');
          liveSfx.buy();
          commit();
          return;
        }
      }
      showBanner(r.msg ?? '现金不够啦', 'bad', '可以先点「一键全拆」把手上的货换成钱');
    }
  }, [commit, handleRentEvents, pushDanmaku, showBanner]);

  // 一键全拆
  const handleRipAll = useCallback(() => {
    liveSfx.unlockAudio();
    const s = sRef.current;
    if (s.queue <= 0) {
      const r = buyBags(s, batchSizeRef.current);
      if (!r.ok) { showBanner('桌上没袋子啦，先买点盲袋！', 'info'); return; }
      handleRentEvents(r.rentEvents);
    }
    holdingSpaceRef.current = false;
    holdingMouseRef.current = false;
    let guard = 0;
    let maxSE: DropItem | null = null;
    let seCount = 0, spCount = 0, srCount = 0;
    let lastEv: RipEvent | null = null;
    let ripAllOrderDone = 0;
    const ripAllMilestones: string[] = [];
    let ripAllTrophy = false;
    const s2 = sRef.current;
    while (s2.queue > 0 && guard < 3000) {
      guard++;
      const ev = ripOneBag(s2);
      if (!ev.ok) break;
      lastEv = ev;
      if (ev.orderCompleted) ripAllOrderDone++;
      if (ev.milestones) ripAllMilestones.push(...ev.milestones);
      if (ev.trophyUnlocked) ripAllTrophy = true;
      const d = ev.item?.drop;
      if (d) {
        if (d.rarity === 'SE') { seCount++; maxSE = d; }
        else if (d.rarity === 'SP') { spCount++; if (!maxSE) maxSE = d; }
        else if (d.rarity === 'SR') srCount++;
      }
      // 弹幕与轻量统计仍走精简版（避免一次塞几百个 float DOM）
      if (d && (d.isMeme || d.rarity === 'SP' || d.rarity === 'SE' || d.rarity === 'SR')) {
        setRecentDrops((prev) => [{ key: `${ev.item!.uid}-${guard}`, drop: d, star: s2.toys[d.id]?.star ?? 1 }, ...prev].slice(0, 12));
      }
    }
    // 汇总特效
    setBellTick((t) => t + 3);
    if (seCount > 0 || spCount > 0) {
      spawnRockets(['🚀', '🎉', '✨'], 12);
      pushGift('一键全拆见证人', '火箭齐射', '🚀', 1800);
      pushDanmaku(`一键全拆出了 ${seCount} 个大隐藏、${spCount} 个小隐藏？！`, { highlight: true, color: '#fde047' });
      if (maxSE && !s2.settings.noInterrupt) {
        setReveal({ drop: maxSE, count: seCount > 0 ? seCount : spCount });
      }
    } else {
      liveSfx.upgrade();
      pushDanmaku(`全拆完毕！一口气拆了 ${guard} 袋，痛快！`);
    }
    // 复用波次汇总横幅（从最后一只的 waveSummary 拿统计）
    if (lastEv?.waveSummary) {
      const evSummary = lastEv.waveSummary;
      let title = `⚡ 一键全拆：本波 ${evSummary.paidBags} 袋滚出 ${evSummary.openedBags} 只！`;
      let tone: 'epic' | 'good' | 'bad' | 'info' = evSummary.openedBags / Math.max(1, evSummary.paidBags) >= 2.5 ? 'good' : 'info';
      if (evSummary.betWin) {
        if (evSummary.betWin.win) { title = `🎲 押注血赚！彩金 +¥${formatGold(evSummary.betWin.payout)}！`; tone = 'epic'; }
        else { title = `🎲 押注没中…（${evSummary.betWin.label}）`; tone = 'bad'; }
      }
      showBanner(title, tone, `对碰 ${evSummary.pairs} 次 · SR ${srCount} 只 · 小隐藏 ${spCount} · 大隐藏 ${seCount}`);
    }
    if (ripAllOrderDone > 0) {
      showGoalBanner(`💌 一键全拆顺手完成 ${ripAllOrderDone} 张心愿单！红包与粉丝已入账`, `累计完成 ${s2.ordersDone} 张心愿`, seCount > 0 ? 2800 : 200);
    }
    ripAllMilestones.forEach((mText, idx) => showGoalBanner(mText, undefined, 1200 + idx * 650));
    if (ripAllTrophy) window.setTimeout(() => { setTrophyOpen(true); liveSfx.se(); }, 1600);
    commit();
  }, [commit, handleRentEvents, pushDanmaku, pushGift, showBanner, showGoalBanner, spawnRockets]);

  // 押注按钮
  const handleBet = useCallback((id: 'pairs' | 'hidden' | 'jackpot') => {
    liveSfx.unlockAudio();
    const s = sRef.current;
    const r = placeBetPackage(s, id);
    if (r.ok) {
      liveSfx.buy();
      if (r.rentEvents) handleRentEvents(r.rentEvents);
      showBanner('🎲 豪注已下！20 袋已上桌，快拆看结果！', 'good');
      pushDanmaku('老板下注了！全弹幕见证这波是上天台还是别墅！', { highlight: true });
      commit();
    } else {
      showBanner(r.msg, 'info');
    }
  }, [commit, handleRentEvents, pushDanmaku, showBanner]);

  // 无影手触发逻辑
  const addFrenzyGauge = useCallback((amount: number) => {
    if (Date.now() < frenzyEndRef.current) return;
    frenzyGaugeRef.current = Math.min(100, frenzyGaugeRef.current + amount);
    setFrenzyGauge(frenzyGaugeRef.current);
    if (frenzyGaugeRef.current >= 100) {
      frenzyGaugeRef.current = 0;
      setFrenzyGauge(0);
      frenzyEndRef.current = Date.now() + 5000;
      setFrenzyActive(true);
      liveSfx.combo(6);
      showBanner('⚡ 手速爆表！无影手模式启动 5 秒！', 'epic', '自动超高速连撕，金光护体根本停不下来！');
      pushDanmaku('卧槽主播单身多少年的手速？！残影了！', { highlight: true, color: '#fde047' });
    }
  }, [pushDanmaku, showBanner]);

  // 主定时循环：控制按住空格/鼠标连拆 + 无影手自动连拆
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      const inFrenzy = now < frenzyEndRef.current;
      if (inFrenzy !== frenzyActive) setFrenzyActive(inFrenzy);

      // 手速槽自然衰减
      if (!inFrenzy && frenzyGaugeRef.current > 0) {
        frenzyGaugeRef.current = Math.max(0, frenzyGaugeRef.current - 1.2);
        setFrenzyGauge(frenzyGaugeRef.current);
      }

      if (modalBlockRef.current) return; // 弹窗打开时暂停后台连拆，绝不偷跑

      if (inFrenzy) {
        if (now - lastRipTimeRef.current >= 45) {
          lastRipTimeRef.current = now;
          doRipOnce(false);
        }
        return;
      }

      if (holdingSpaceRef.current || holdingMouseRef.current) {
        if (now - lastRipTimeRef.current >= 88) {
          lastRipTimeRef.current = now;
          doRipOnce(false);
        }
      }
    }, 30);
    return () => window.clearInterval(timer);
  }, [doRipOnce, frenzyActive]);

  // 键盘空格支持（弹窗打开时不抢按键）
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (modalBlockRef.current) return;
      e.preventDefault();
      liveSfx.unlockAudio();
      holdingSpaceRef.current = true;
      if (!e.repeat) {
        const now = performance.now();
        if (now - lastManualRipRef.current > 30) {
          lastManualRipRef.current = now;
          lastRipTimeRef.current = Date.now();
          doRipOnce(true);
          addFrenzyGauge(7);
        }
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') holdingSpaceRef.current = false;
    };
    const blur = () => { holdingSpaceRef.current = false; holdingMouseRef.current = false; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [addFrenzyGauge, doRipOnce]);

  // 弹幕环境流与在线人数自然回落、定时存档
  useEffect(() => {
    const t1 = window.setInterval(() => {
      if (!modalBlockRef.current) {
        pushDanmaku(IDLE_LINES[Math.floor(Math.random() * IDLE_LINES.length)]);
      }
    }, 1250);
    const t2 = window.setInterval(() => {
      setViewers((v) => {
        const base = 150 + Math.floor(sRef.current.lifetimeOpened * 0.9);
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

  useEffect(() => {
    const el = danmakuListRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [danmaku]);

  // 装修购买
  const handleBuyDecor = useCallback((id: string) => {
    const s = sRef.current;
    const d = DECOR_MAP[id];
    if (!d || s.decorOwned.includes(id) || s.cash < d.cost) return;
    s.cash -= d.cost;
    s.decorOwned.push(id);
    pushDanmaku(`主播斥巨资买了「${d.name}」布置直播间！`);
    commit();
  }, [commit, pushDanmaku]);

  const toggleSetting = (key: keyof LiveGameState['settings']) => {
    const s = sRef.current;
    s.settings[key] = !s.settings[key] as never;
    if (key === 'soundOn') liveSfx.setMuted(!s.settings.soundOn);
    liveSfx.click();
    commit();
  };

  const currentSeries = LIVE_SERIES_MAP[state.seriesId];
  const giftMult = getGiftMultiplier(state);
  const showcaseTop = autoShowcaseIds(state);
  const normalDexCount = Object.keys(state.toys).filter((id) => TOY_MAP[id] && state.toys[id].copies > 0).length;
  const memeDexCount = Object.keys(state.toys).filter((id) => !TOY_MAP[id] && state.toys[id].copies > 0).length;

  const wallPosters = state.decorOwned.map((id) => DECOR_MAP[id]).filter((d) => d && d.artKey && d.slot === 'wallArt').slice(0, 3);

  return (
    <div className="relative flex min-h-screen flex-col bg-[#0b0918] text-white selection:bg-pink-500/30 lg:h-screen lg:overflow-hidden">
      {/* 全屏霓虹氛围背景 */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(168,85,247,0.16),transparent_55%),radial-gradient(ellipse_at_10%_90%,rgba(236,72,153,0.12),transparent_50%),radial-gradient(ellipse_at_90%_80%,rgba(34,211,238,0.1),transparent_50%)]" />

      {/* 顶部状态栏 */}
      <header className="relative z-30 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#110d22]/90 px-4 py-2.5 backdrop-blur-xl lg:h-[64px] lg:py-0">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 rounded-lg bg-rose-500 px-2.5 py-1 text-xs font-black tracking-wider text-white shadow-lg shadow-rose-500/40">
            <span className="h-2 w-2 animate-ping rounded-full bg-white" /> LIVE
          </span>
          <div>
            <h1 className="text-lg font-black tracking-wide text-white sm:text-xl">主播别上头！</h1>
            <p className="hidden text-[10px] font-bold text-fuchsia-300/70 sm:block">盲盒对对碰 · 越拆越上头直播间</p>
          </div>
          <div className="ml-2 flex items-center gap-3 rounded-xl bg-white/5 px-3 py-1.5 text-xs font-bold text-cyan-200">
            <span className="flex items-center gap-1"><span className="hidden text-sm sm:inline">👥</span><span className="tabular text-sm font-black text-white">{formatNum(viewers)}</span><span className="hidden sm:inline">人在看</span></span>
            <span className="hidden items-center gap-1 text-pink-200 sm:flex"><span>❤️</span><span className="tabular font-black text-white">{formatNum(state.fans)}</span>粉丝</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex items-center gap-2 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-1.5">
            <span className="text-lg">🪙</span>
            <div>
              <div className="text-[9px] font-bold leading-none text-amber-200/70">直播小金库</div>
              <div className="tabular text-lg font-black leading-tight text-amber-300 sm:text-xl">¥ {formatGold(state.cash)}</div>
            </div>
          </div>
          {state.debt > 0 && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-black text-rose-200">
              欠公会 ¥{formatGold(Math.ceil(state.debt))}（自动还）
            </div>
          )}
          <div className="hidden items-center gap-1.5 rounded-xl bg-white/5 px-3 py-2 text-xs font-bold text-pink-200 xl:flex">
            🎁 礼物加成 <span className="font-black text-white">+{Math.round((giftMult - 1) * 100)}%</span>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => { liveSfx.click(); setDexOpen('normal'); }}
            className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-black text-white transition hover:bg-white/20 hover:shadow-lg hover:shadow-fuchsia-500/20"
          >
            <BookOpen className="h-3.5 w-3.5 text-cyan-300" /> 图鉴 <span className="text-white/50">{normalDexCount}/90</span>
          </button>
          <button
            onClick={() => { liveSfx.click(); setDexOpen('meme'); }}
            className="flex items-center gap-1.5 rounded-xl bg-fuchsia-500/20 px-3 py-2 text-xs font-black text-fuchsia-100 transition hover:bg-fuchsia-500/35"
          >
            🎭 阴间图鉴 <span className="text-fuchsia-200/60">{memeDexCount}/24</span>
          </button>
          <button
            onClick={() => { liveSfx.click(); setShowcaseOpen(true); }}
            className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-black text-white transition hover:bg-white/20"
          >
            <Gift className="h-3.5 w-3.5 text-amber-300" /> 装修展柜
          </button>
          <button
            onClick={() => toggleSetting('soundOn')}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/20"
            title={state.settings.soundOn ? '关闭音效' : '开启音效'}
          >
            {state.settings.soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-white/40" />}
          </button>
          <button
            onClick={() => setHelpOpen((o) => !o)}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/20"
            title="玩法说明"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          <button
            onClick={() => setConfirmReset(true)}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-white/45 transition hover:bg-rose-500/25 hover:text-rose-200"
            title="重开新档"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </nav>
      </header>

      {/* 玩法说明悬浮框 */}
      {helpOpen && (
        <div className="fixed right-4 top-[72px] z-50 w-80 rounded-2xl border border-white/15 bg-[#1b1533] p-4 text-xs leading-relaxed text-white/85 shadow-2xl">
          <div className="mb-2 flex items-center justify-between">
            <b className="text-sm text-white">三句话就会玩</b>
            <button onClick={() => setHelpOpen(false)} className="text-white/50 hover:text-white">✕</button>
          </div>
          <p>1️⃣ <strong className="text-amber-300">你在干嘛？</strong>看正上方的「观众心愿悬赏」和「主播生涯关卡」：心愿缺什么颜色就把许愿色切成什么颜色，狂拆完成心愿拿红包、攒生涯奖金解锁新系列！</p>
          <p className="mt-1.5">2️⃣ <strong className="text-pink-300">怎么拆最爽？</strong>买袋只是上桌，按住<strong>空格</strong>或狂点主按钮狂撕：同色 2 只碰掉送 1 袋、拆中许愿色送 1 袋、连中 3 次爆赏金！公仔全归你（首只点亮图鉴、重复自动卖钱+碎片升星）。</p>
          <p className="mt-1.5">3️⃣ <strong className="text-cyan-300">怎么追大隐藏？</strong>集齐某系列 2 只小隐藏 → 送【大隐藏必中券】；常规 12 款集齐 → 送【小隐藏必中券】！券在下次拆袋自动生效。</p>
        </div>
      )}

      {/* 主体三栏 */}
      <div className="relative z-10 flex flex-1 flex-col gap-3 overflow-hidden p-3 lg:flex-row">
        {/* 左栏：弹幕与礼物榜 */}
        <aside className="order-2 flex h-64 flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/[0.03] lg:order-1 lg:h-full lg:w-[248px] xl:w-[268px]">
          <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5 text-xs font-black text-white/85">
            <span className="flex items-center gap-1.5">💬 实时弹幕</span>
            <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> 热聊中</span>
          </div>
          <div ref={danmakuListRef} className="flex-1 space-y-1.5 overflow-y-auto px-2.5 py-2" style={{ scrollbarWidth: 'none' }}>
            {danmaku.map((d) => (
              <div key={d.id} className={`rounded-xl px-2.5 py-1.5 text-xs leading-snug ${d.highlight ? 'border border-amber-300/35 bg-amber-400/10' : 'bg-white/[0.04]'}`}>
                <span className="mr-1.5 font-black" style={{ color: d.color }}>{d.user}：</span>
                <span className={d.highlight ? 'font-bold text-amber-100' : 'text-white/85'}>{d.text}</span>
              </div>
            ))}
          </div>
          <div className="border-t border-white/10 bg-black/20 px-3 py-2.5">
            <div className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-amber-200/80">🏆 本场土豪礼物榜</div>
            {donors.map((d, i) => (
              <div key={d.name} className="flex items-center justify-between py-0.5 text-xs">
                <span className="flex items-center gap-1.5 font-bold text-white/85">
                  <span className={`w-4 text-center font-black ${i === 0 ? 'text-amber-300' : i === 1 ? 'text-slate-300' : 'text-orange-300'}`}>{i + 1}</span>
                  {d.name}
                </span>
                <span className="tabular font-black text-pink-300">{formatNum(d.val)}</span>
              </div>
            ))}
          </div>
        </aside>

        {/* 中栏：直播主舞台 */}
        <main className="relative order-1 flex min-w-0 flex-1 flex-col items-center overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-[#1a1433]/90 via-[#120e24] to-[#0e0b1d] px-3 py-3 lg:order-2 lg:px-5">
          {/* 背景墙：私藏宝贝展示架 + 装饰海报 */}
          <div className="relative w-full max-w-[660px]">
            <div className="relative flex items-end justify-between gap-2 rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.02] px-3 pb-2 pt-1.5">
              {/* 左墙海报（买了装修才显示） */}
              {wallPosters.length > 0 && (
                <div className="hidden shrink-0 gap-1.5 self-center sm:flex">
                  {wallPosters.slice(0, 2).map((p, i) => (
                    <img key={i} src={`${import.meta.env.BASE_URL}art/deco/${p!.artKey}.webp`} alt="poster" className="h-14 w-11 rounded-md border border-white/20 object-cover shadow-md" />
                  ))}
                </div>
              )}
              <div className="flex flex-1 items-end justify-around gap-1">
                {Array.from({ length: 8 }).map((_, i) => {
                  const item = showcaseTop[i];
                  return (
                    <button
                      key={i}
                      onClick={() => item && setInspectId(item.id)}
                      className={`group relative flex h-16 w-12 flex-col items-center justify-end rounded-lg transition sm:w-14 ${item ? 'cursor-pointer hover:-translate-y-1' : ''}`}
                      title={item ? `${TOY_MAP[item.id]?.name || '宝贝'}（点击查看大图）` : '空展位：拆出好宝贝自动摆上'}
                    >
                      {item ? (
                        <>
                          {(TOY_MAP[item.id]?.rarity === 'SE' || TOY_MAP[item.id]?.rarity === 'SP') && (
                            <div className="pointer-events-none absolute inset-0 opacity-90"><HiddenAura variant={TOY_MAP[item.id]?.rarity === 'SE' ? 'se' : 'sp'} /></div>
                          )}
                          <img
                            src={itemImageUrl(item.id)}
                            alt=""
                            className="relative z-10 h-12 w-12 object-contain drop-shadow-[0_6px_8px_rgba(0,0,0,0.5)] sm:h-13 sm:w-13"
                            style={item.star >= 5 ? { filter: 'drop-shadow(0 0 8px rgba(251,191,36,0.7))' } : undefined}
                          />
                          <span className="relative z-10 -mt-0.5 text-[8px] leading-none tracking-tighter text-amber-300">{'★'.repeat(item.star)}</span>
                        </>
                      ) : (
                        <div className="mb-1 h-11 w-11 rounded-full border border-dashed border-white/15 bg-white/[0.03]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="pointer-events-none absolute -top-1 left-3 -translate-y-1/2 rounded-full bg-[#17122d] px-2 py-0.5 text-[9px] font-black tracking-wider text-amber-200/80 ring-1 ring-white/10">✨ 私藏展示墙 · 自动摆最好的 8 只</div>
            {/* 展示架木板光 */}
            <div className="mx-auto h-1.5 w-[96%] rounded-b-lg bg-gradient-to-r from-fuchsia-500/30 via-amber-300/40 to-cyan-400/30 shadow-[0_4px_16px_rgba(236,72,153,0.2)]" />
          </div>

          {/* 主播生涯主目标条（常驻，告诉玩家正在往哪走） */}
          {(() => {
            const cp = careerProgress(state);
            const def = CAREER_STAGES[state.careerStage];
            const pct = cp.target > 0 ? (cp.current / cp.target) * 100 : 100;
            const rewardPreview = state.careerStage >= CAREER_STAGES.length
              ? '全图鉴 / 满星自由收集'
              : `奖 ¥${formatGold(def.rewardCash)}${def.unlockSeriesName ? ' + 新货盘' : ''}`;
            return (
              <div className="mt-2.5 w-full max-w-[660px] rounded-2xl border border-amber-300/35 bg-gradient-to-r from-amber-500/12 via-fuchsia-500/10 to-cyan-500/10 px-3.5 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-black">
                    <span className="text-amber-300">{def ? '🎬 ' + def.shortTitle : '👑 年度金麦主播'}</span>
                    <span className="font-bold text-white/85">{cp.goalText}</span>
                    <span className="rounded-md bg-black/40 px-1.5 py-0.5 tabular text-amber-200">{cp.current}/{cp.target}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-emerald-300">🎁 {rewardPreview}</span>
                    <button onClick={() => { liveSfx.click(); setCareerOpen(true); }} className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/85 hover:bg-white/20">生涯地图</button>
                  </div>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/40">
                  <div className="h-full rounded-full bg-gradient-to-r from-amber-300 via-fuchsia-400 to-cyan-400 transition-all duration-300" style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
              </div>
            );
          })()}

          {/* 观众心愿悬赏 + 许愿色选择（合并成一条清晰操作条） */}
          {(() => {
            if (!state.wishOrder) return null;
            const wo = state.wishOrder;
            const pct = Math.min(100, (wo.progress / wo.need) * 100);
            const isColor = wo.type === 'color';
            return (
              <motion.div
                key={wishFlashTick}
                animate={wishFlashTick > 0 ? { scale: [1, 1.015, 1], borderColor: ['rgba(251,191,36,0.85)', 'rgba(251,191,36,0.3)'] } : {}}
                transition={{ duration: 0.32 }}
                className="mt-2 flex w-full max-w-[660px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300/40 bg-gradient-to-r from-amber-400/15 via-[#1c1633] to-[#1c1633] px-3 py-2 shadow-[0_0_20px_rgba(251,191,36,0.08)]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-black text-amber-300">💌 观众心愿</span>
                    <span className="font-black text-white">{wo.title}</span>
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[11px] font-black tabular text-amber-200">{wo.progress}/{wo.need}</span>
                    <span className="text-[11px] font-bold text-emerald-300">红包 +¥{formatGold(wo.reward)} · 粉 +{wo.fans}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/45">
                    <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-pink-400 transition-all duration-200" style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="mr-0.5 text-[10px] font-black text-white/60">许愿</span>
                  {COLORS.map((c) => {
                    const active = state.wishColor === c.id;
                    const isWanted = isColor && wo.color === c.id;
                    return (
                      <button
                        key={c.id}
                        onClick={() => { liveSfx.click(); sRef.current.wishColor = c.id; pushFloat(`许愿「${c.name}」`, c.hex, undefined, 1.05); commit(); }}
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-black transition ${active ? 'scale-115 ring-2 ring-amber-300 ring-offset-2 ring-offset-[#1c1633]' : isWanted ? 'ring-2 ring-cyan-300/80' : 'opacity-80 hover:opacity-100'}`}
                        style={{ background: c.hex, color: '#1b1029' }}
                        title={`许愿「${c.name}」：拆出${c.name}加送 1 袋${isWanted ? '（本心愿正缺这个色！）' : ''}`}
                      >
                        {c.short}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            );
          })()}

          {/* 中央对碰战区：盲袋堆 + 九宫格 + 按铃 */}
          <div className="relative mt-2 flex w-full flex-1 items-center justify-center gap-3 sm:gap-5">
            {/* 左：待拆袋堆 */}
            <div className="flex w-[92px] flex-col items-center gap-2 sm:w-[112px]">
              <div className="relative flex h-24 w-20 items-center justify-center sm:h-28 sm:w-24">
                {[0, 1, 2].map((i) => (
                  <motion.div
                    key={`${state.seriesId}-${i}`}
                    animate={{ rotate: (i - 1) * 9, y: -i * 5 }}
                    className="absolute flex h-24 w-16 items-center justify-center rounded-xl border border-white/30 shadow-xl sm:h-28 sm:w-20"
                    style={{ background: currentSeries.bagStyle }}
                  >
                    <img src={boxArtUrl(state.seriesId)} alt="" className="h-20 w-16 object-contain drop-shadow sm:h-24 sm:w-20" />
                  </motion.div>
                ))}
                {state.queue === 0 && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-xl border border-dashed border-white/20 bg-black/40 text-center text-[11px] font-bold text-white/50">袋堆空了</div>
                )}
              </div>
              <div className="rounded-2xl border border-white/15 bg-black/35 px-3 py-1.5 text-center">
                <div className="text-[10px] font-bold text-white/55">桌上待拆</div>
                <div className={`tabular text-2xl font-black ${state.queue > 0 ? 'text-amber-300' : 'text-white/40'}`}>{state.queue}<span className="text-xs font-bold text-white/60"> 袋</span></div>
              </div>
              {state.wavePaid > 0 && (
                <div className="text-center text-[10px] font-bold text-white/45">本波 {state.wavePaid} 袋已出 {state.waveOpened} 只</div>
              )}
            </div>

            {/* 中：九宫格亚克力盘 */}
            <div className="relative">
              {/* 舞台底部霓虹光晕 */}
              <div className={`pointer-events-none absolute -inset-8 rounded-[50%] blur-3xl transition-opacity duration-300 ${frenzyActive ? 'bg-amber-400/25 opacity-100' : evComboGlow(state.streak) ? 'bg-fuchsia-500/20 opacity-100' : 'bg-fuchsia-600/10 opacity-70'}`} />

              <div
                className={`relative aspect-square w-[min(48vh,410px)] rounded-3xl border-2 p-2.5 shadow-[0_20px_60px_rgba(0,0,0,0.6)] backdrop-blur-md sm:p-3 ${
                  frenzyActive ? 'border-amber-300/80 bg-gradient-to-br from-amber-400/15 via-white/10 to-pink-400/15' : 'border-white/20 bg-gradient-to-br from-white/[0.13] to-white/[0.04]'
                }`}
              >
                {/* 玻璃高光斜纹 */}
                <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
                  <div className="absolute -left-1/3 -top-1/3 h-[180%] w-[40%] rotate-45 bg-gradient-to-b from-white/[0.08] to-transparent" />
                </div>

                <div className="grid h-full w-full grid-cols-3 grid-rows-3 gap-2 sm:gap-2.5">
                  {state.board.map((cell, i) => {
                    const cDef = cell ? COLORS[cell.drop.color] : null;
                    const isWish = cell && cell.drop.color === state.wishColor;
                    const rar = cell ? cell.drop.rarity : null;
                    return (
                      <div
                        key={i}
                        onClick={() => cell && setInspectId(cell.drop.id)}
                        className={`relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border transition-colors ${
                          rar === 'SE' ? 'border-amber-300 bg-amber-400/15 shadow-[0_0_22px_rgba(251,191,36,0.55)]' : isWish ? 'border-amber-300/80 bg-amber-400/10 shadow-[inset_0_0_18px_rgba(251,191,36,0.2)]' : 'border-white/10 bg-black/25 hover:border-white/25'
                        }`}
                        style={cell && !isWish ? { borderColor: `${cDef!.hex}55`, background: `radial-gradient(circle at 50% 42%, ${cDef!.hex}22 0%, rgba(0,0,0,0.25) 85%)` } : undefined}
                        title={cell ? `${cell.drop.name}（${cDef!.name}）· 点击看大图` : `空展位 ${i + 1}`}
                      >
                        <span className="absolute left-1.5 top-1 text-[9px] font-bold text-white/20">{i + 1}</span>
                        {cell ? (
                          <AnimatePresence mode="popLayout">
                            <motion.div
                              key={cell.uid}
                              initial={{ scale: 0.2, y: -40, opacity: 0, rotate: -20 }}
                              animate={{ scale: 1, y: 0, opacity: 1, rotate: 0 }}
                              exit={{ scale: 0.4, opacity: 0 }}
                              transition={{ type: 'spring', stiffness: 460, damping: 23 }}
                              className="relative flex h-full w-full flex-col items-center justify-center"
                            >
                              {(rar === 'SE' || rar === 'SP') && (
                                <div className="pointer-events-none absolute inset-0 opacity-95"><HiddenAura variant={rar === 'SE' ? 'se' : 'sp'} /></div>
                              )}
                              <img
                                src={itemImageUrl(cell.drop.id)}
                                alt={cell.drop.name}
                                draggable={false}
                                className={`relative z-10 h-[72%] w-[86%] object-contain ${rar === 'SE' ? 'drop-shadow-[0_0_12px_rgba(253,224,71,0.8)]' : 'drop-shadow-[0_6px_8px_rgba(0,0,0,0.45)]'}`}
                              />
                              {/* 底部颜色条：色盲也能靠字认颜色 */}
                              <div className="absolute bottom-1 flex items-center gap-1 rounded-full bg-black/55 px-1.5 py-0.5 text-[9px] font-black" style={{ color: cDef!.hex }}>
                                <span className="h-1.5 w-1.5 rounded-full" style={{ background: cDef!.hex }} /> {cDef!.short}
                              </div>
                              {cell.drop.kept && (
                                <span className="absolute left-1 top-1 z-20 rounded bg-emerald-400 px-1 text-[8px] font-black text-black">NEW</span>
                              )}
                              {(rar === 'SR' || rar === 'SP' || rar === 'SE' || cell.drop.isMeme) && (
                                <span className={`absolute right-1 top-1 z-20 rounded px-1 text-[8px] font-black ${rar === 'SE' ? 'bg-amber-300 text-black' : rar === 'SP' ? 'bg-pink-400 text-black' : cell.drop.isMeme ? 'bg-fuchsia-500 text-white' : 'bg-purple-500 text-white'}`}>
                                  {rar === 'SR' ? 'SR' : rar === 'SP' ? 'SP' : rar === 'SE' ? 'SE' : '怪'}
                                </span>
                              )}
                            </motion.div>
                          </AnimatePresence>
                        ) : (
                          <span className="text-[11px] font-bold text-white/15">{COLORS[state.wishColor] && i === 4 ? '九宫格' : ''}</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* 闪电对碰线 + 对撞公仔爆炸残影层 */}
                <div className="pointer-events-none absolute inset-0 z-30">
                  <AnimatePresence>
                    {pairFxList.map((fx) => {
                      const p0 = fx.idxs[0] ?? 0;
                      const p1 = fx.idxs[1] ?? 1;
                      const x1 = (p0 % 3) * 33.333 + 16.666, y1 = Math.floor(p0 / 3) * 33.333 + 16.666;
                      const x2 = (p1 % 3) * 33.333 + 16.666, y2 = Math.floor(p1 / 3) * 33.333 + 16.666;
                      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
                      return (
                        <React.Fragment key={fx.id}>
                          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible">
                            <motion.line
                              x1={x1} y1={y1} x2={x2} y2={y2}
                              stroke="#fde047" strokeWidth="1.8" strokeLinecap="round"
                              strokeDasharray="5 3"
                              initial={{ opacity: 1 }}
                              animate={{ opacity: [1, 1, 0] }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.32 }}
                              style={{ filter: 'drop-shadow(0 0 4px #fbbf24)' }}
                            />
                            <motion.circle
                              cx={mx} cy={my} r="3"
                              fill="#fff7cc"
                              initial={{ scale: 0, opacity: 1 }}
                              animate={{ scale: [0.4, 2.6], opacity: [1, 0] }}
                              transition={{ duration: 0.32 }}
                            />
                          </svg>
                          {fx.ghosts.map((g) => (
                            <motion.div
                              key={g.item.uid}
                              initial={{ opacity: 1, scale: 1, y: 0 }}
                              animate={{ opacity: 0, scale: [1, 1.3, 0.3], y: -45, rotate: g.cellIndex === p0 ? -25 : 25 }}
                              transition={{ duration: 0.33, ease: 'easeOut' }}
                              className="absolute flex items-center justify-center p-1"
                              style={{
                                left: `${(g.cellIndex % 3) * 33.333}%`,
                                top: `${Math.floor(g.cellIndex / 3) * 33.333}%`,
                                width: '33.333%',
                                height: '33.333%',
                              }}
                            >
                              <img src={itemImageUrl(g.item.drop.id)} alt="" className="max-h-full max-w-full object-contain drop-shadow-[0_0_12px_rgba(253,224,71,0.9)]" />
                            </motion.div>
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </AnimatePresence>

                  {/* 飘字层 */}
                  <AnimatePresence>
                    {floats.map((f) => (
                      <motion.div
                        key={f.id}
                        initial={{ opacity: 0, y: 8, scale: (f.scale ?? 1) * 0.6 }}
                        animate={{ opacity: [0, 1, 1, 0], y: -44, scale: f.scale ?? 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.92, ease: 'easeOut' }}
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

            {/* 右：直播间黄金按铃 */}
            <div className="flex w-[72px] flex-col items-center gap-2 sm:w-[92px]">
              <motion.button
                key={bellTick}
                initial={bellTick > 0 ? { rotate: 0, scale: 1 } : false}
                animate={bellTick > 0 ? { rotate: [0, -16, 14, -10, 6, 0], scale: [1, 1.2, 1.12, 1.04, 1] } : {}}
                transition={{ duration: 0.38 }}
                onClick={() => { liveSfx.unlockAudio(); liveSfx.bell(sRef.current.streak, true); setBellTick((t) => t + 1); pushFloat('叮铃～', '#fde047', undefined, 1.2); }}
                className="group flex flex-col items-center outline-none active:scale-95"
                title="点我手动按铃助兴（叮当！）"
              >
                <svg viewBox="0 0 120 110" className="h-20 w-20 drop-shadow-[0_10px_18px_rgba(251,191,36,0.35)] sm:h-24 sm:w-24">
                  <defs>
                    <radialGradient id="bellGold" cx="38%" cy="28%" r="75%">
                      <stop offset="0%" stopColor="#fffbeb" />
                      <stop offset="35%" stopColor="#fde047" />
                      <stop offset="80%" stopColor="#d97706" />
                      <stop offset="100%" stopColor="#92400e" />
                    </radialGradient>
                  </defs>
                  <ellipse cx="60" cy="96" rx="46" ry="10" fill="#451a03" />
                  <ellipse cx="60" cy="92" rx="44" ry="9" fill="url(#bellGold)" />
                  <path d="M22 88 C22 48, 38 30, 60 30 C82 30, 98 48, 98 88 Z" fill="url(#bellGold)" stroke="#b45309" strokeWidth="2" />
                  <rect x="53" y="18" width="14" height="14" rx="4" fill="#b45309" />
                  <circle cx="60" cy="16" r="9" fill="url(#bellGold)" stroke="#b45309" strokeWidth="1.5" />
                  <path d="M34 68 C35 50, 43 42, 48 40" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity="0.65" fill="none" />
                </svg>
                <span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-[10px] font-black text-amber-200 group-hover:bg-amber-400/25">按铃助兴</span>
              </motion.button>
              {state.streak > 0 && (
                <div className={`rounded-xl px-2.5 py-1 text-center text-xs font-black ${state.streak >= 3 ? 'bg-fuchsia-500/30 text-fuchsia-200' : 'bg-white/10 text-white/80'}`}>
                  连中 <span className="tabular text-base">{state.streak}</span>
                </div>
              )}
            </div>

            {/* 舞台内礼物横幅（左上悬浮） */}
            <div className="pointer-events-none absolute left-1 top-1 z-40 flex flex-col gap-1.5">
              <AnimatePresence>
                {giftBanners.map((g) => (
                  <motion.div
                    key={g.id}
                    initial={{ x: -140, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: -120, opacity: 0 }}
                    className="flex items-center gap-2 rounded-full border border-pink-300/40 bg-gradient-to-r from-fuchsia-600/85 to-amber-500/80 px-3 py-1 text-xs font-black text-white shadow-lg backdrop-blur-md"
                  >
                    <span className="text-base">{g.icon}</span>
                    <span>感谢「{g.sender}」投喂 {g.giftName}</span>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            {/* 心愿/生涯专属喜报横幅（放在舞台偏下，不与顶部战报冲突） */}
            <div className="pointer-events-none absolute bottom-2 left-1/2 z-40 w-full max-w-md -translate-x-1/2 px-2">
              <AnimatePresence>
                {goalBanner && (
                  <motion.div
                    key={goalBanner.id}
                    initial={{ y: 20, opacity: 0, scale: 0.92 }}
                    animate={{ y: 0, opacity: 1, scale: 1 }}
                    exit={{ y: 12, opacity: 0 }}
                    className="rounded-2xl border-2 border-amber-300/70 bg-gradient-to-r from-[#3b2405]/95 via-[#6b3a08]/95 to-[#3b1545]/95 px-4 py-2 text-center shadow-[0_0_30px_rgba(251,191,36,0.35)] backdrop-blur-xl"
                  >
                    <div className="text-sm font-black text-amber-200">{goalBanner.title}</div>
                    {goalBanner.sub && <div className="mt-0.5 text-[11px] font-bold text-white/80">{goalBanner.sub}</div>}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 舞台内战报横幅（顶部居中，非阻断） */}
            <div className="pointer-events-none absolute left-1/2 top-0 z-40 w-full max-w-md -translate-x-1/2 px-2">
              <AnimatePresence>
                {waveBanner && (
                  <motion.div
                    key={waveBanner.id}
                    initial={{ y: -24, opacity: 0, scale: 0.92 }}
                    animate={{ y: 0, opacity: 1, scale: 1 }}
                    exit={{ y: -18, opacity: 0 }}
                    className={`rounded-2xl border px-4 py-2 text-center shadow-2xl backdrop-blur-xl ${
                      waveBanner.tone === 'epic' ? 'border-amber-300/60 bg-gradient-to-r from-amber-500/90 to-pink-500/90 text-white' : waveBanner.tone === 'good' ? 'border-emerald-300/50 bg-emerald-500/85 text-white' : waveBanner.tone === 'bad' ? 'border-rose-300/40 bg-rose-600/85 text-white' : 'border-white/20 bg-[#211a3d]/95 text-white'
                    }`}
                  >
                    <div className="text-sm font-black">{waveBanner.title}</div>
                    {waveBanner.sub && <div className="mt-0.5 text-[11px] font-bold opacity-85">{waveBanner.sub}</div>}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* 底部主控制台 */}
          <div className="mt-2 w-full max-w-[660px] rounded-3xl border border-white/12 bg-white/[0.05] p-3 shadow-2xl backdrop-blur-xl">
            {(state.spTickets > 0 || state.seTickets > 0) && (
              <div className="mb-2 flex items-center justify-between rounded-xl border border-amber-300/60 bg-gradient-to-r from-amber-400/25 to-pink-400/20 px-3 py-1.5 text-xs font-black text-amber-100">
                <span>🎟 背包有必中券：{state.seTickets > 0 && <span className="mr-2 text-amber-300">大隐藏 ×{state.seTickets}</span>}{state.spTickets > 0 && <span className="text-pink-200">小隐藏 ×{state.spTickets}</span>}</span>
                <span className="text-[11px] text-amber-200">下次拆袋自动必中！</span>
              </div>
            )}
            {/* 买袋行：选择买多少只放桌上，不自动开 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {[10, 30, 100].map((n) => {
                  const cost = n * currentSeries.packPrice;
                  const active = batchSize === n;
                  const afford = state.cash >= cost;
                  return (
                    <button
                      key={n}
                      onClick={() => handleBuy(n)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-black transition active:translate-y-0.5 ${
                        active ? 'border-fuchsia-300/70 bg-fuchsia-500/25 text-white' : 'border-white/10 bg-white/5 text-white/75 hover:bg-white/15'
                      } ${afford ? '' : 'opacity-65'}`}
                    >
                      买 {n} 袋 <span className="ml-1 text-amber-300">¥{formatGold(cost)}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => toggleSetting('autoRefill')}
                  className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${state.settings.autoRefill ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40' : 'bg-white/5 text-white/45'}`}
                  title="开启后：按住空格或开启无影手时，桌上拆空会自动续买当前批量"
                >
                  {state.settings.autoRefill ? '✓ 自动续袋' : '自动续袋'}
                </button>
                <button
                  onClick={() => toggleSetting('noInterrupt')}
                  className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${state.settings.noInterrupt ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/40' : 'bg-white/5 text-white/45'}`}
                  title="开启后隐藏款只在直播间弹横幅，不弹全屏，狂拆完全不断档"
                >
                  {state.settings.noInterrupt ? '⚡ 狂拆免打断' : '隐藏弹全屏'}
                </button>
              </div>
            </div>

            {/* 主拆袋操作行 */}
            <div className="mt-2.5 flex items-stretch gap-2.5">
              <motion.button
                onPointerDown={(e) => {
                  e.preventDefault();
                  liveSfx.unlockAudio();
                  holdingMouseRef.current = true;
                  const now = performance.now();
                  if (now - lastManualRipRef.current > 30) {
                    lastManualRipRef.current = now;
                    lastRipTimeRef.current = Date.now();
                    doRipOnce(true);
                    addFrenzyGauge(8);
                  }
                }}
                onClick={(e) => {
                  if (e.detail === 0) { liveSfx.unlockAudio(); doRipOnce(true); addFrenzyGauge(8); }
                }}
                onPointerUp={() => { holdingMouseRef.current = false; }}
                onPointerLeave={() => { holdingMouseRef.current = false; }}
                onPointerCancel={() => { holdingMouseRef.current = false; }}
                animate={state.lifetimeOpened < 8 && state.queue > 0 ? { scale: [1, 1.025, 1] } : { scale: 1 }}
                transition={{ repeat: Infinity, duration: 1.3 }}
                className={`relative flex-1 overflow-hidden rounded-2xl px-4 py-3.5 text-left shadow-2xl transition select-none ${
                  frenzyActive
                    ? 'bg-gradient-to-r from-amber-400 via-pink-500 to-amber-400 text-black shadow-amber-500/40'
                    : 'bg-gradient-to-r from-pink-500 via-fuchsia-500 to-amber-400 text-white shadow-fuchsia-500/35 hover:brightness-110'
                }`}
              >
                <div className="text-xl font-black tracking-wide sm:text-2xl">
                  {frenzyActive ? '⚡ 无影手爆发中！' : '✂️ 按住狂撕盲袋！'}
                </div>
                <div className="text-xs font-bold opacity-90">狂点这里 · 或按住键盘【空格键】连拆不停手</div>
              </motion.button>

              <button
                onClick={handleRipAll}
                className="flex shrink-0 flex-col items-center justify-center rounded-2xl border border-cyan-300/40 bg-gradient-to-b from-cyan-500/25 to-blue-600/25 px-4 py-2 font-black text-cyan-100 transition hover:from-cyan-500/40 hover:to-blue-600/40 active:translate-y-0.5 sm:px-6"
                title="瞬间拆完桌上所有盲袋（隐藏款合并一次全屏展示）"
              >
                <Zap className="mb-0.5 h-5 w-5 text-cyan-300" />
                <span className="text-sm">一键全拆</span>
              </button>
            </div>

            {/* 手速条 */}
            <div className="mt-2 flex items-center gap-2.5">
              <span className={`shrink-0 text-[10px] font-black ${frenzyActive ? 'text-amber-300' : 'text-cyan-200/80'}`}>
                {frenzyActive ? '🔥 无影手爆发' : '⚡ 手速狂暴值'}
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/40">
                <div
                  className={`h-full rounded-full transition-all duration-75 ${frenzyActive ? 'bg-gradient-to-r from-amber-300 via-pink-400 to-amber-300 animate-pulse' : 'bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-amber-300'}`}
                  style={{ width: `${frenzyActive ? 100 : frenzyGauge}%` }}
                />
              </div>
              <span className="w-10 text-right text-[10px] font-bold text-white/50">{frenzyActive ? 'MAX' : `${Math.round(frenzyGauge)}%`}</span>
            </div>
          </div>
        </main>

        {/* 右栏：货盘、阴间专场、押注、出货记录 */}
        <aside className="order-3 flex w-full flex-col gap-3 overflow-y-auto lg:h-full lg:w-[272px] xl:w-[290px]" style={{ scrollbarWidth: 'none' }}>
          {/* 盲盒货盘 */}
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-3">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-black text-white/90">🛍 今天卖哪盘盲袋？</h3>
              {state.queue > 0 && <span className="text-[10px] font-bold text-amber-200/70">拆完这 {state.queue} 袋可换盘</span>}
            </div>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              {SERIES_META.map((s) => {
                const unlocked = isSeriesUnlocked(state, s.id);
                const selected = state.seriesId === s.id;
                const canSwitch = state.queue === 0 && unlocked;
                return (
                  <button
                    key={s.id}
                    disabled={!unlocked || (!selected && !canSwitch)}
                    onClick={() => {
                      if (!unlocked || state.queue > 0) return;
                      liveSfx.click();
                      sRef.current.seriesId = s.id;
                      commit();
                    }}
                    className={`flex items-center gap-2.5 rounded-2xl border p-2 text-left transition ${
                      selected ? 'border-white/40 bg-white/10 ring-1 ring-fuchsia-400/50' : unlocked ? 'border-white/10 bg-white/[0.04] hover:bg-white/10' : 'border-white/5 bg-black/20 opacity-65'
                    }`}
                  >
                    <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: selected ? s.accent + '33' : 'rgba(255,255,255,0.05)' }}>
                      <img src={boxArtUrl(s.id)} alt="" className="h-10 w-10 object-contain drop-shadow" loading="lazy" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className={`truncate text-xs font-black ${unlocked ? 'text-white' : 'text-white/50'}`}>{s.name}</span>
                        <span className="ml-1 shrink-0 text-xs font-black text-amber-300">¥{s.packPrice}</span>
                      </div>
                      {unlocked ? (
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] font-bold" title="常规12款全齐送小隐藏必中券；小隐藏2只全齐送大隐藏必中券">
                          <span className={seriesCollectionProgress(state, s.id).setBonusClaimed ? 'text-emerald-300' : 'text-cyan-200/80'}>
                            常规 {seriesCollectionProgress(state, s.id).baseOwned}/12{seriesCollectionProgress(state, s.id).setBonusClaimed ? '✓' : ''}
                          </span>
                          <span className={seriesCollectionProgress(state, s.id).spBonusClaimed ? 'text-emerald-300' : 'text-pink-200/80'}>
                            SP {seriesCollectionProgress(state, s.id).spOwned}/2{seriesCollectionProgress(state, s.id).spBonusClaimed ? '✓' : ''}
                          </span>
                          <span className="text-white/35">｜{selected ? '正在播' : '点击切换'}</span>
                        </div>
                      ) : (
                        <div className="mt-0.5 text-[10px] font-bold text-amber-200/65">🔒 达成生涯第 {s.unlockAt + 1} 站解锁</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 阴间专场 + 数据 */}
          <div className="rounded-3xl border border-fuchsia-400/20 bg-gradient-to-br from-fuchsia-500/10 to-violet-500/5 p-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-black text-fuchsia-200">🎭 阴间盲袋专场</div>
                <p className="mt-0.5 text-[10px] leading-snug text-white/55">离谱款概率 5% → <b className="text-fuchsia-200">30%</b>，专治精神正常</p>
              </div>
              <button
                onClick={() => toggleSetting('memeParty')}
                className={`h-7 w-12 shrink-0 rounded-full p-1 transition ${state.settings.memeParty ? 'bg-fuchsia-500' : 'bg-white/15'}`}
              >
                <div className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${state.settings.memeParty ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
            </div>
            <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center text-[10px]">
              <div className="rounded-xl bg-black/25 py-1.5"><div className="text-white/45">大隐藏</div><div className="font-black text-amber-300">{state.stats.seCount}</div></div>
              <div className="rounded-xl bg-black/25 py-1.5"><div className="text-white/45">小隐藏</div><div className="font-black text-pink-300">{state.stats.spCount}</div></div>
              <div className="rounded-xl bg-black/25 py-1.5"><div className="text-white/45">离谱款</div><div className="font-black text-fuchsia-300">{state.stats.memeCount}</div></div>
              <div className="rounded-xl bg-black/25 py-1.5"><div className="text-white/45">单波纪录</div><div className="font-black text-cyan-300">{state.stats.maxWaveItems}</div></div>
            </div>
          </div>

          {/* 押一把 20 袋豪赌 */}
          <div className="rounded-3xl border border-amber-400/20 bg-amber-500/[0.05] p-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-black text-amber-200"><Dices className="h-3.5 w-3.5" /> 押一把！豪赌 20 袋</h3>
              <span className="text-[10px] font-bold text-white/45">{state.queue === 0 ? '现在可押' : `剩 ${state.queue} 袋拆完可押`}</span>
            </div>
            {state.activeBet ? (
              <div className="mt-2 rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2 text-xs font-black text-amber-100">
                已下注：{state.activeBet.label}（赢返 ¥{formatGold(state.activeBet.stake * state.activeBet.mult)}）
              </div>
            ) : (
              <div className="mt-2 space-y-1.5">
                {([
                  { id: 'pairs' as const, tag: '🎯 对子王', cond: '20袋对碰 ≥ 23对', mult: 2.4 },
                  { id: 'hidden' as const, tag: '🌸 隐藏冲刺', cond: '20袋出小隐藏/大隐藏', mult: 1.5 },
                  { id: 'jackpot' as const, tag: '👑 天选大隐藏', cond: '20袋直接出大隐藏', mult: 4.2 },
                ]).map((b) => {
                  const stake = currentSeries.packPrice * 10;
                  const total = currentSeries.packPrice * 30;
                  const can = state.queue === 0 && state.cash >= total;
                  return (
                    <button
                      key={b.id}
                      disabled={!can}
                      onClick={() => handleBet(b.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-1.5 text-left text-xs transition ${
                        can ? 'border-amber-300/25 bg-white/5 hover:border-amber-300/60 hover:bg-amber-400/15' : 'border-white/5 bg-black/20 opacity-45'
                      }`}
                    >
                      <div>
                        <div className="font-black text-white">{b.tag} <span className="ml-1 text-[10px] font-bold text-white/60">{b.cond}</span></div>
                        <div className="text-[10px] font-bold text-white/50">投入 ¥{formatGold(total)}（含20袋+注）→ 赢额外彩金 ¥{formatGold(stake * b.mult)}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 公会坑位费 */}
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-3">
            <div className="flex items-center justify-between text-xs font-bold text-white/80">
              <span>📋 公会坑位费</span>
              <span className="font-black text-amber-200">¥{formatGold(currentRentAmount(state))}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-fuchsia-400" style={{ width: `${(state.rentProgress / RENT_EVERY_PAID) * 100}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] text-white/45">
              <span>买满 40 袋结算一次</span>
              <span>{state.rentProgress}/40 袋 · 看图鉴不扣</span>
            </div>
          </div>

          {/* 最近拆出（点击看大图） */}
          <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-black text-white/80">
              <span>🎁 刚拆出来的宝贝</span>
              <span className="text-[10px] font-normal text-white/40">点图看大图</span>
            </div>
            {recentDrops.length === 0 ? (
              <p className="py-3 text-center text-xs text-white/35">还没开拆，手痒了吧～</p>
            ) : (
              <div className="grid grid-cols-6 gap-1.5">
                {recentDrops.map((r) => {
                  const c = COLORS[r.drop.color];
                  const rar = r.drop.rarity;
                  const border = rar === 'SE' ? '#facc15' : rar === 'SP' ? '#f472b6' : rar === 'SR' ? '#a855f7' : r.drop.isMeme ? '#e879f9' : `${c.hex}55`;
                  return (
                    <button
                      key={r.key}
                      onClick={() => { liveSfx.click(); setInspectId(r.drop.id); }}
                      title={r.drop.name}
                      className="relative aspect-square overflow-hidden rounded-lg bg-black/30 p-0.5 transition hover:scale-110"
                      style={{ border: `1.5px solid ${border}` }}
                    >
                      <img src={itemImageUrl(r.drop.id)} alt="" className="h-full w-full object-contain" loading="lazy" />
                      <span className="absolute bottom-0 right-0 h-1.5 w-1.5 rounded-full" style={{ background: c.hex }} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* 全屏飞火箭/特效层 */}
      <div className="pointer-events-none fixed inset-0 z-[100] overflow-hidden">
        {rockets.map((r) => (
          <motion.div
            key={r.id}
            initial={{ x: 0, y: '105vh', opacity: 1, scale: 1 }}
            animate={{ x: 120, y: '-15vh', opacity: [1, 1, 0], scale: [1.2, 1.8, 1] }}
            transition={{ duration: 1.6, ease: 'easeIn' }}
            className="absolute text-4xl drop-shadow-[0_0_15px_rgba(251,191,36,0.8)]"
            style={{ left: `${r.left}%` }}
          >
            {r.icon}
          </motion.div>
        ))}
      </div>

      {/* 弹窗层 */}
      <AnimatePresence>
        {dexOpen && (
          <DexModal
            key="dex"
            state={state}
            initialMode={dexOpen}
            suspended={inspectId !== null}
            onClose={() => setDexOpen(null)}
            onInspect={(id) => setInspectId(id)}
          />
        )}
        {showcaseOpen && (
          <ShowcaseModal
            key="showcase"
            state={state}
            onClose={() => setShowcaseOpen(false)}
            onInspect={(id) => setInspectId(id)}
            onBuyDecor={handleBuyDecor}
          />
        )}
        {reveal && (
          <RevealOverlay
            key="reveal"
            payload={reveal}
            suspended={inspectId !== null || dexOpen !== null}
            onClose={() => { liveSfx.click(); setReveal(null); }}
            onInspect={(id) => setInspectId(id)}
          />
        )}
        {inspectId && (
          <InspectModal
            key={`inspect-${inspectId}`}
            itemId={inspectId}
            state={state}
            onClose={() => setInspectId(null)}
          />
        )}
        {careerOpen && (
          <CareerModal key="career" state={state} onClose={() => setCareerOpen(false)} />
        )}
        {trophyOpen && (
          <div className="fixed inset-0 z-[145] flex items-center justify-center bg-[radial-gradient(ellipse_at_center,#7c4a03_0%,#2b1905_55%,#0e0802_90%)] p-4" data-trophy="true">
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="se-rays-disc se-spin-slow h-[900px] w-[900px] rounded-[50%] opacity-70" />
            </div>
            <motion.div
              initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 220, damping: 16 }}
              className="relative z-10 flex max-w-lg flex-col items-center rounded-3xl border-4 border-amber-300 bg-black/45 p-8 text-center shadow-[0_0_80px_rgba(251,191,36,0.4)] backdrop-blur-md"
            >
              <div className="text-7xl se-float-bob">🏆</div>
              <h2 className="mt-4 text-3xl font-black text-amber-300 drop-shadow">年度金麦主播诞生！</h2>
              <p className="mt-2 text-sm font-bold text-amber-100/85">你从一个拆袋新人，一路完成心愿、集齐隐藏，终于捧起了金麦大奖杯！</p>
              <div className="mt-4 grid w-full grid-cols-3 gap-2 rounded-2xl bg-white/5 p-3 text-xs">
                <div><div className="text-white/50">图鉴收录</div><div className="mt-1 font-black text-white">{Object.keys(state.toys).length}/114</div></div>
                <div><div className="text-white/50">心愿完成</div><div className="mt-1 font-black text-amber-300">{state.ordersDone}</div></div>
                <div><div className="text-white/50">粉丝数</div><div className="mt-1 font-black text-pink-300">{formatNum(state.fans)}</div></div>
              </div>
              <button
                onClick={() => setTrophyOpen(false)}
                className="mt-6 rounded-2xl bg-gradient-to-r from-amber-300 to-yellow-400 px-8 py-3 text-base font-black text-[#3b2306] shadow-xl hover:brightness-110"
              >
                收下金杯 · 继续自由收集全图鉴
              </button>
            </motion.div>
          </div>
        )}
        {confirmReset && (
          <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-80 rounded-3xl border border-white/15 bg-[#1b1533] p-6 text-center shadow-2xl">
              <h3 className="text-lg font-black text-white">确定重新开一个新档吗？</h3>
              <p className="mt-2 text-xs text-white/60">现有的金币、图鉴、升星和装修进度都会清空重来（无法恢复）。</p>
              <div className="mt-5 flex items-center justify-center gap-3">
                <button onClick={() => setConfirmReset(false)} className="rounded-xl bg-white/10 px-4 py-2 text-xs font-black text-white hover:bg-white/20">再想想</button>
                <button
                  onClick={() => {
                    localStorage.removeItem(SAVE_KEY);
                    sRef.current = createInitialState();
                    liveSfx.setMuted(!sRef.current.settings.soundOn);
                    setReveal(null); setInspectId(null); setDexOpen(null); setShowcaseOpen(false);
                    setRecentDrops([]);
                    commit();
                    setConfirmReset(false);
                  }}
                  className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-black text-white hover:bg-rose-400"
                >
                  重开新档
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function evComboGlow(streak: number): boolean {
  return streak >= 2;
}
