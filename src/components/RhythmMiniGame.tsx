import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface HitResult {
  ok: boolean;
  gain: number;
  grade: 'perfect' | 'good' | 'miss' | 'cooldown' | 'full';
  combo: number;
}


interface Props {
  energy: number;
  maxE: number;
  preview: { perfect: number; good: number; miss: number };
  onPlay: (pos: number, combo: number) => HitResult;
  onClose: () => void;
}

/** 🎤 喊麦整活回能：不打断主直播的小节奏小游戏（内部自驱指针，绝不拉高主组件渲染频率） */
export function RhythmMiniGame({ energy, maxE, preview, onPlay, onClose }: Props) {
  const posRef = useRef(0);
  const [pos, setPos] = useState(0);
  const [combo, setCombo] = useState(0);
  const [result, setResult] = useState<{ id: number; text: string; color: string } | null>(null);
  const [flash, setFlash] = useState<'perfect' | 'good' | 'miss' | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    let lastPaint = 0;
    const period = 1500; // 1.5 秒一个来回，节奏从容看得清
    const loop = (t: number) => {
      const phase = ((t - start) % period) / period;
      const p = phase < 0.5 ? phase * 2 : 2 - phase * 2;
      posRef.current = p;
      if (t - lastPaint >= 24) { // 约 40fps 足够丝滑，减少组件渲染开销
        lastPaint = t;
        setPos(p);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const isFull = energy >= maxE - 0.01;
  const basePerfect = Math.round(preview.good * 1.7 * 10) / 10;
  const nextPerfect = Math.round((basePerfect + Math.min(2, combo * 0.3)) * 10) / 10;

  const handlePlay = () => {
    const res = onPlay(posRef.current, combo);
    setCombo(res.combo || 0);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    if (res.grade === 'cooldown') {
      setResult({ id: Date.now() + Math.random(), text: '⏱ 歇一口气，跟着节奏再来～', color: '#8c7a63' });
      return;
    }
    if (res.grade === 'full') {
      setResult({ id: Date.now() + Math.random(), text: '⚡ 活力已经满桶啦！', color: '#1d8a5b' });
      return;
    }
    setFlash(res.grade);
    flashTimerRef.current = window.setTimeout(() => setFlash(null), 380);
    const gainTxt = `+${Math.round(res.gain * 10) / 10}⚡`;
    if (res.grade === 'perfect') {
      setResult({ id: Date.now() + Math.random(), text: `🎉 Perfect！气氛拉满 ${gainTxt}${res.combo >= 2 ? `（连击×${res.combo}）` : ''}`, color: '#b45309' });
    } else if (res.grade === 'good') {
      setResult({ id: Date.now() + Math.random(), text: `👍 Good！稳稳回电 ${gainTxt}`, color: '#166b46' });
    } else {
      setResult({ id: Date.now() + Math.random(), text: `🎵 节奏偏了一点，也有回血 ${gainTxt}`, color: '#6b5b4b' });
    }
  };

  return (
    <motion.div
      data-rhythm-panel="true"
      initial={{ opacity: 0, y: -8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.98 }}
      transition={{ duration: 0.18 }}
      className="sticker-panel relative rounded-2xl bg-[#fffdf8] px-3 py-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-black text-[#3b2a1e]">
          <span className="rounded-md border border-[#3b2a1e] bg-[#ffd84d] px-1.5 py-0.5 text-[10px]">🎤 喊麦整活</span>
          <span className="text-[10px] font-bold text-[#7d6b58]">指针进甜区点按钮，手动回活力不打断直播</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {combo > 0 && <span className="rounded bg-[#ffe4a8] px-1.5 py-0.5 text-[10px] font-black text-[#92400e]">🔥连击×{combo}</span>}
          <button
            onClick={onClose}
            title="收起整活面板"
            className="flex h-6 w-6 items-center justify-center rounded-lg border-2 border-[#3b2a1e] bg-white text-xs font-black text-[#3b2a1e]"
          >×</button>
        </div>
      </div>

      {/* 节奏轨道：薄荷绿 Good 区 + 鹅黄 Perfect 甜区 */}
      <div
        data-rhythm-track="true"
        className={`relative mt-2 h-7 overflow-hidden rounded-full border-2 border-[#3b2a1e] bg-[#f3eadb] transition-shadow ${flash === 'perfect' ? 'ring-4 ring-[#ffd84d]' : flash === 'good' ? 'ring-4 ring-[#6ee7b7]' : ''}`}
      >
        <div className="absolute inset-y-0 bg-[#bfead7]" style={{ left: '28%', width: '44%' }} />
        <div className="absolute inset-y-0 bg-[#ffd84d]" style={{ left: '42%', width: '16%' }} />
        <span className="pointer-events-none absolute left-[12%] top-1/2 -translate-y-1/2 text-[9px] font-black text-[#9c8b78]">偏区</span>
        <span className="pointer-events-none absolute left-[50%] top-1/2 -translate-x-1/2 -translate-y-1/2 text-[9px] font-black text-[#7c4a03]">PERFECT</span>
        <span className="pointer-events-none absolute right-[11%] top-1/2 -translate-y-1/2 text-[9px] font-black text-[#2b6b4f]">GOOD</span>
        {/* 指针 */}
        <div
          data-rhythm-cursor="true"
          className="pointer-events-none absolute inset-y-0 w-[5px] rounded-full bg-[#3b2a1e]"
          style={{ left: `${pos * 100}%`, transform: 'translateX(-50%)' }}
        />
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1 text-[10px] font-black leading-tight text-[#5b4329]">
          <AnimatePresence mode="wait">
            <motion.div
              key={result?.id || 'hint'}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              style={{ color: result?.color || '#6b5b4b' }}
            >
              {result ? result.text : `Perfect +${nextPerfect}⚡ · Good +${preview.good}⚡ · 偏了也有 +${preview.miss}⚡`}
            </motion.div>
          </AnimatePresence>
        </div>
        <button
          data-rhythm-play="true"
          onPointerDown={(e) => { if (e.button !== 0) return; e.preventDefault(); handlePlay(); }}
          disabled={isFull}
          className={`shrink-0 rounded-xl px-4 py-1.5 text-xs font-black ${isFull ? 'sticker-btn' : 'sticker-btn-coral'}`}
        >
          {isFull ? '⚡ 活力满桶' : '🎤 喊麦！'}
        </button>
      </div>
    </motion.div>
  );
}
