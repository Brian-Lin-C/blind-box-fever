import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { ToyCard } from './ToyCard';
import { SERIES_MAP, boxImgUrl, bootlegImgUrl, BOOTLEG_MAP, formatNum, QUALITY_LIST, QUALITY_INFO } from '../game/data';
import { openBulk, bulkCost } from '../game/engine';
import { emitFx } from './ParticleLayer';
import { sfx } from '../game/sfx';
import type { Channel, DrawResult, GameState, SeriesId } from '../game/types';

interface CeremonyModalProps {
  sid: SeriesId;
  mode: 'five' | 'case12';
  channel: Channel;
  initialResults: DrawResult[];
  initialState: GameState;
  onStateChange: (s: GameState) => void;
  onClose: () => void;
}

export const CeremonyModal: React.FC<CeremonyModalProps> = ({
  sid,
  mode,
  channel,
  initialResults,
  initialState,
  onStateChange,
  onClose,
}) => {
  const count = mode === 'five' ? 5 : 12;
  const [batch, setBatch] = useState(initialResults);
  const [state, setState] = useState(initialState);
  const [revealed, setRevealed] = useState<boolean[]>(() => initialResults.map(() => false));
  const [seBanner, setSeBanner] = useState<string | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const revealIndex = (idx: number) => {
    setRevealed((prev) => {
      if (prev[idx]) return prev;
      const next = [...prev];
      next[idx] = true;
      return next;
    });
    const r = batch[idx];
    if (!r) return;
    if (r.toy?.rarity === 'SE') {
      sfx.seFanfare();
      emitFx({ type: 'confetti', count: 140 });
      setSeBanner(`大隐藏降临！${r.toy.name}`);
      setTimeout(() => setSeBanner(null), 2400);
    } else if (r.isFake) {
      sfx.pop();
    } else if (r.quality === 'Q5' || r.quality === 'Q4') {
      sfx.srChime();
    } else {
      sfx.rip(idx);
    }
  };

  const revealNext = () => {
    const idx = revealed.findIndex((x) => !x);
    if (idx === -1) { onClose(); return; }
    revealIndex(idx);
  };

  const revealAll = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    let step = 0;
    revealed.forEach((r, idx) => {
      if (!r) {
        timers.current.push(window.setTimeout(() => revealIndex(idx), step * 80));
        step++;
      }
    });
  };

  const buyAgain = () => {
    try {
      const out = openBulk(state, sid, mode, channel);
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
      setBatch(out.results);
      setState(out.state);
      onStateChange(out.state);
      setRevealed(out.results.map(() => false));
    } catch {}
  };

  const allRevealed = revealed.every(Boolean);
  const shown = batch.filter((_, i) => revealed[i]);
  const cashSum = shown.reduce((a, r) => a + r.cashDelta, 0);
  const newCount = shown.filter((r) => r.isNew).length;
  const freeAvail = state.freeBoxes[sid];
  const againCost = freeAvail >= count ? 0 : bulkCost(state, sid, mode, channel);
  const ser = SERIES_MAP[sid];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[85] flex flex-col items-center justify-between bg-[#18120d]/90 px-4 pb-5 pt-4 backdrop-blur-md"
    >
      <div className="flex w-full max-w-6xl items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-[#fffcf6]">{ser.name} · {mode === 'case12' ? '端盒 12 连' : '五连开'}</h2>
          <p className="text-xs text-amber-100/65">逐张开出，品质有好坏 · 固定按钮连点更顺手</p>
        </div>
        <button onClick={onClose} className="sticker-btn rounded-xl px-3.5 py-2 text-xs font-black">提前收下</button>
      </div>

      <div className="relative my-3 flex w-full max-w-6xl flex-1 items-center justify-center overflow-y-auto py-2">
        <div className={`grid w-full gap-3 px-2 ${count === 12 ? 'grid-cols-3 sm:grid-cols-6 max-w-5xl' : 'grid-cols-2 sm:grid-cols-5 max-w-4xl'}`}>
          {batch.map((r, idx) => {
            const boot = r.isFake ? BOOTLEG_MAP[r.bootlegId ?? 'boot_1'] : undefined;
            const qi = r.qualityIndex ?? -1;
            const qLabel = qi >= 0 ? `${QUALITY_LIST[qi]}` : '';
            void qLabel;
            return (
              <div key={idx} className="w-full">
                {revealed[idx] ? (
                  <motion.div initial={{ scale: 0.85, y: 10 }} animate={{ scale: 1, y: 0 }}>
                    {boot ? (
                      <ToyCard
                        imageOverride={bootlegImgUrl(boot.id)}
                        titleOverride={boot.name}
                        codeOverride="FAKE"
                        badgeOverride={{ label: '盗版', bg: '#bef264', color: '#111' }}
                        isNew={false}
                        valueText={`${r.cashDelta >= 0 ? '+' : ''}${formatNum(r.cashDelta)}金`}
                        footerText={r.isViralFake ? '网红丑邪神！' : '奸商坑钱'}
                      />
                    ) : r.toy ? (
                      <ToyCard
                        toy={r.toy}
                        qualityIndex={qi >= 0 ? qi : 2}
                        isNew={r.isNew}
                        valueText={`${r.cashDelta >= 0 ? '+' : ''}${formatNum(r.cashDelta)}金`}
                        footerText={r.isNew ? '新图鉴点亮' : r.cashDelta < 0 ? '残次倒贴钱' : '返金入账'}
                      />
                    ) : null}
                  </motion.div>
                ) : (
                  <ToyCard faceDown boxArt={boxImgUrl(sid)} onClick={() => revealIndex(idx)} />
                )}
              </div>
            );
          })}
        </div>

        <AnimatePresence>
          {seBanner && (
            <motion.div initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="pointer-events-none fixed top-16 left-1/2 z-[95] -translate-x-1/2 rounded-2xl border-2 border-[#3b2a1e] bg-[#ffd84d] px-7 py-2.5 text-center text-[#3b2a1e] shadow-xl">
              <div className="flex items-center gap-2 text-2xl font-black"><Sparkles className="h-6 w-6" /> 大隐藏！！</div>
              <div className="text-xs font-black">{seBanner.replace('大隐藏降临！', '')}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex flex-col items-center gap-2">
        <div className="rounded-xl border-2 border-[#3b2a1e] bg-[#fffcf6] px-5 py-1.5 text-xs font-bold text-[#3b2a1e] shadow-[3px_3px_0_#3b2a1e]">
          现金结算 <b className={cashSum >= 0 ? 'text-emerald-700' : 'text-[#e8503a]'}>{cashSum >= 0 ? '+' : ''}{formatNum(cashSum)}金</b>
          <span className="mx-3 text-[#8a735d]">|</span>新图鉴 <b>+{newCount}</b>
        </div>
        <div className="mt-1 flex items-center gap-3">
          <button onClick={revealNext} className="sticker-btn-coral w-64 rounded-xl py-3 text-base font-black">
            {allRevealed ? '收下回桌面' : `翻开下一个（${revealed.filter(Boolean).length}/${count}）`}
          </button>
          {!allRevealed ? (
            <button onClick={revealAll} className="sticker-btn w-32 rounded-xl py-3 text-xs font-black">全部翻开</button>
          ) : (
            <button onClick={buyAgain} disabled={state.gold < againCost} className="sticker-btn-mint w-32 rounded-xl py-3 text-xs font-black">
              再来一组
            </button>
          )}
        </div>
      </div>
      <span className="hidden">{QUALITY_INFO.Q1.label}</span>
    </motion.div>
  );
};
