import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Crown, Sparkles, ZoomIn, ArrowRight } from 'lucide-react';
import { HiddenAura } from '../../components/HiddenAura';
import { TOY_MAP, SERIES_MAP } from '../../game/data';
import { QUALITY_LIVE, itemImageUrl } from '../data';
import type { DropItem } from '../types';
import { liveSfx } from '../sfx';

export interface RevealPayload {
  drop: DropItem;
  count?: number; // 一键全拆时累计同批出了几只（最多展示最高档）
}

export const RevealOverlay: React.FC<{
  payload: RevealPayload;
  suspended?: boolean;
  onClose: () => void;
  onInspect: (id: string) => void;
}> = ({ payload, suspended = false, onClose, onInspect }) => {
  const { drop } = payload;
  const isSE = drop.rarity === 'SE';
  const isSP = drop.rarity === 'SP';
  const toy = drop.id ? TOY_MAP[drop.id] : undefined;
  const openedAtRef = useRef(Date.now());
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (isSE) liveSfx.se();
    else liveSfx.sp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.code !== 'Escape' && e.code !== 'Enter') return;
      if (suspended) return;
      e.preventDefault();
      e.stopPropagation();
      // 保护期仅 320ms，之后支持按住空格连发直接跳过（狂开不被卡死）
      if (Date.now() - openedAtRef.current < 320) return;
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [suspended]);

  const confetti = useMemo(() => {
    const n = isSE ? 80 : 42;
    const palette = isSE ? ['#fde047', '#f59e0b', '#ffffff', '#fb7185', '#a7f3d0'] : ['#f9a8d4', '#c084fc', '#ffffff', '#fda4af'];
    return Array.from({ length: n }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      color: palette[i % palette.length],
      delay: Math.random() * 0.6,
      dur: 2.2 + Math.random() * 1.8,
      size: 6 + Math.random() * 8,
      rot: Math.random() * 360,
    }));
  }, [isSE]);

  const q = QUALITY_LIVE[drop.qIdx] || QUALITY_LIVE[2];

  const bgClass = isSE
    ? 'bg-[radial-gradient(ellipse_at_50%_38%,#8a5205_0%,#3f2607_42%,#150d04_85%)]'
    : 'bg-[radial-gradient(ellipse_at_50%_38%,#9d2263_0%,#4c0b33_46%,#190517_90%)]';

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      data-reveal="true"
      className={`fixed inset-0 z-[120] flex flex-col items-center justify-between overflow-hidden px-4 py-6 ${bgClass}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && Date.now() - openedAtRef.current > 300) onClose();
      }}
    >
      {/* 背景椭圆放射光与呼吸光晕：完整椭圆，不削上下 */}
      <div className="pointer-events-none absolute left-1/2 top-[46%] h-[560px] w-[1100px] -translate-x-1/2 -translate-y-1/2">
        <div className={`h-full w-full rounded-[50%] ${isSE ? 'se-rays-disc' : ''} se-spin-slow opacity-80`} />
      </div>
      <div
        className={`pointer-events-none absolute left-1/2 top-[46%] h-[420px] w-[680px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] blur-3xl se-halo-breathe ${isSE ? 'bg-amber-400/20' : 'bg-pink-500/20'}`}
      />

      {/* 彩带纸屑 */}
      {confetti.map((c) => (
        <motion.div
          key={c.id}
          initial={{ y: -40, opacity: 0, rotate: c.rot }}
          animate={{ y: '110vh', opacity: [0, 1, 1, 0], rotate: c.rot + 420 }}
          transition={{ duration: c.dur, delay: c.delay, ease: 'linear' }}
          className="pointer-events-none absolute top-0 rounded-sm"
          style={{ left: `${c.left}%`, width: c.size, height: c.size * 0.55, background: c.color }}
        />
      ))}

      {/* 顶部栏 */}
      <div className="relative z-10 flex w-full max-w-5xl items-center justify-between">
        <span className={`rounded-xl border px-3 py-1.5 text-xs font-black ${isSE ? 'border-amber-300/60 bg-amber-400/20 text-amber-200' : 'border-pink-300/50 bg-pink-400/15 text-pink-200'}`}>
          {isSE ? '👑 大隐藏 SECRET · 最高规格出货' : '🌸 小隐藏 SP · 幸运隐藏出货'}
        </span>
        <span className="text-xs font-bold text-white/55">点空白处或按空格立即继续</span>
      </div>

      {/* 中央主舞台 */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <motion.div
          initial={{ scale: 0.5, y: -16, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 280, damping: 16 }}
          className={`flex items-center gap-2.5 rounded-3xl border-4 px-7 py-2.5 text-3xl font-black tracking-wider shadow-2xl sm:text-4xl ${
            isSE
              ? 'border-[#3b2306] bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-200 text-[#3b2306] shadow-[0_0_60px_rgba(253,224,71,0.5)]'
              : 'border-[#831843] bg-gradient-to-r from-pink-200 via-rose-100 to-purple-200 text-[#831843] shadow-[0_0_40px_rgba(244,114,182,0.4)]'
          }`}
        >
          {isSE ? <Crown className="h-8 w-8 text-amber-700" /> : <Sparkles className="h-8 w-8 text-pink-600" />}
          {isSE ? (drop.qIdx >= 4 ? '欧皇附体 · 极品大隐藏！' : '欧皇附体！！') : '小隐藏降临 · 星梦成真！'}
          {(payload.count ?? 1) > 1 && (
            <span className="ml-1 rounded-full bg-black/15 px-3 py-0.5 text-xl">×{payload.count}</span>
          )}
        </motion.div>

        {/* 光环容器：不额外 scale 放大，保证大椭圆、双环与星环完整显示不裁切 */}
        <div className="relative my-2 flex h-[290px] w-[330px] items-center justify-center overflow-visible sm:h-[340px] sm:w-[390px]">
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible">
            <svg viewBox="0 0 500 500" className="absolute h-[136%] w-[136%] max-w-none overflow-visible">
              <defs>
                <radialGradient id="seBloom" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={isSE ? '#fde047' : '#f472b6'} stopOpacity={isSE ? '0.48' : '0.34'} />
                  <stop offset="55%" stopColor={isSE ? '#f59e0b' : '#a855f7'} stopOpacity={isSE ? '0.18' : '0.1'} />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0" />
                </radialGradient>
              </defs>
              <circle cx="250" cy="250" r="235" fill="url(#seBloom)" />
              {isSE ? (
                <>
                  <g className="se-spin-slow" style={{ transformOrigin: '250px 250px' }}>
                    <circle cx="250" cy="250" r="218" fill="none" stroke="#fde047" strokeWidth="3.5" strokeDasharray="22 10 4 10" opacity="0.95" />
                    <circle cx="250" cy="250" r="198" fill="none" stroke="#fbbf24" strokeWidth="2" opacity="0.75" />
                    {Array.from({ length: 24 }).map((_, i) => {
                      const a = (i * 15 * Math.PI) / 180;
                      return <circle key={i} cx={250 + Math.cos(a) * 218} cy={250 + Math.sin(a) * 218} r={i % 2 === 0 ? 4.5 : 2.5} fill="#fef08a" />;
                    })}
                  </g>
                  <g className="se-spin-rev" style={{ transformOrigin: '250px 250px' }}>
                    <circle cx="250" cy="250" r="178" fill="none" stroke="#fef08a" strokeWidth="2.5" strokeDasharray="8 12" opacity="0.9" />
                    <circle cx="250" cy="250" r="232" fill="none" stroke="#f59e0b" strokeWidth="1.5" opacity="0.5" />
                  </g>
                </>
              ) : (
                <>
                  <g className="se-spin-slow" style={{ transformOrigin: '250px 250px' }}>
                    <circle cx="250" cy="250" r="192" fill="none" stroke="#f9a8d4" strokeWidth="3" strokeDasharray="14 10" opacity="0.85" />
                    {Array.from({ length: 12 }).map((_, i) => {
                      const a = (i * 30 * Math.PI) / 180;
                      return <circle key={i} cx={250 + Math.cos(a) * 192} cy={250 + Math.sin(a) * 192} r="3.5" fill="#fbcfe8" opacity="0.9" />;
                    })}
                  </g>
                  <circle cx="250" cy="250" r="164" fill="none" stroke="#c084fc" strokeWidth="1.8" opacity="0.55" />
                </>
              )}
            </svg>
            <div className="relative h-full w-full opacity-90">
              <HiddenAura variant={isSE ? 'se' : 'sp'} />
            </div>
          </div>
          <motion.img
            initial={{ scale: 0.25, opacity: 0, y: 40, rotate: -10 }}
            animate={{ scale: 1, opacity: 1, y: 0, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 240, damping: 15, delay: 0.08 }}
            src={itemImageUrl(drop.id)}
            alt={drop.name}
            draggable={false}
            className={`relative z-10 max-h-[270px] max-w-[270px] object-contain sm:max-h-[320px] sm:max-w-[320px] se-float-bob ${isSP ? 'scale-90' : ''}`}
            style={{
              filter: isSE
                ? 'saturate(1.15) drop-shadow(0 0 34px rgba(253,224,71,0.85)) drop-shadow(0 24px 20px rgba(0,0,0,0.65))'
                : 'drop-shadow(0 0 26px rgba(244,114,182,0.7)) drop-shadow(0 20px 18px rgba(0,0,0,0.6))',
            }}
          />
        </div>

        <div className="rounded-full bg-black/35 px-4 py-1 text-xs font-black tracking-widest text-amber-100">
          {toy ? `${SERIES_MAP[toy.series].name} · 编号 #${toy.indexNo} · ${isSE ? '大隐藏' : '小隐藏'}` : ''}
        </div>
        <h2 className="mt-1.5 text-3xl font-black text-white drop-shadow-lg sm:text-4xl">{drop.name}</h2>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
          <span className="rounded-xl px-3.5 py-1.5 text-xs font-black" style={{ color: q.color, background: q.bg }}>
            品相：{q.full}
          </span>
          {isSE && (
            <span className="rounded-xl border border-amber-300/50 bg-amber-400/15 px-3.5 py-1.5 text-xs font-black text-amber-100">
              最高档隐藏光环 · 火箭嘉年华刷屏！
            </span>
          )}
          {isSP && (
            <span className="rounded-xl border border-pink-300/40 bg-pink-400/10 px-3.5 py-1.5 text-xs font-black text-pink-100">
              弹幕正在疯狂吸欧气！
            </span>
          )}
        </div>
      </div>

      {/* 底部按钮 */}
      <div className="relative z-10 flex flex-col items-center gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={(e) => { e.stopPropagation(); onInspect(drop.id); }}
            className="flex items-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-black text-white backdrop-blur-md transition hover:bg-white/20"
          >
            <ZoomIn className="h-4 w-4" /> 超清大图
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onClose(); }}
            className={`flex items-center gap-2 rounded-2xl px-8 py-3.5 text-lg font-black shadow-xl transition active:translate-y-0.5 ${
              isSE ? 'bg-gradient-to-r from-amber-300 to-yellow-400 text-[#3b2306] shadow-amber-500/30' : 'bg-gradient-to-r from-pink-300 to-fuchsia-300 text-[#4a0525] shadow-pink-500/30'
            }`}
          >
            收下欧气 · 继续狂拆 <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </motion.div>,
    document.body,
  );
};
