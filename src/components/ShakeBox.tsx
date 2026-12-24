import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { emitFx } from './ParticleLayer';
import { sfx } from '../game/sfx';

interface ShakeBoxProps {
  boxArt: string;
  title: string;
  accent: string;
  locked?: boolean;
  omenGlow?: boolean; // 金光预兆天赋：下一盒是大隐藏
  suspicious?: boolean; // 非官方盒的细微视觉破绽（印色偏暗/拉花略歪）
  subHint?: string;
  onOpen: () => void;
  burstSignal?: number; // 外部按钮/空格触发时同步播放摇盒星闪
}

const StarGlyph: React.FC<{ size: number; color?: string; style?: React.CSSProperties; className?: string }> = ({ size, color = '#fde047', style, className }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 40 40" style={style}>
    <path d="M20 1 Q22.5 17.5 39 20 Q22.5 22.5 20 39 Q17.5 22.5 1 20 Q17.5 17.5 20 1 Z" fill={color} />
    <circle cx="20" cy="20" r="4" fill="#ffffff" />
  </svg>
);

export const ShakeBox: React.FC<ShakeBoxProps> = ({
  boxArt, title, accent, locked = false, omenGlow = false, suspicious = false, subHint, onOpen, burstSignal = 0,
}) => {
  const [burstKey, setBurstKey] = useState(0);
  const [fakeBurst, setFakeBurst] = useState(0);
  const shakeRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({ down: false, lastX: 0, lastDir: 0, flips: 0, moved: 0 });
  const lastHandledSignal = useRef(0);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  // 外部点击主按钮或按空格时，同步摇盒星闪动画
  useEffect(() => {
    if (burstSignal > 0 && burstSignal !== lastHandledSignal.current) {
      lastHandledSignal.current = burstSignal;
      setBurstKey((k) => k + 1);
      const r = shakeRef.current?.getBoundingClientRect();
      if (r) emitFx({ type: 'starBurst', x: r.left + r.width * 0.5, y: r.top + r.height * 0.48, color: accent, count: 26 });
    }
  }, [burstSignal, accent]);

  const triggerFromBox = (isFakeLocal?: boolean) => {
    if (locked) return;
    if (isFakeLocal) {
      setFakeBurst((n) => n + 1);
      sfx.pop();
      const r = shakeRef.current?.getBoundingClientRect();
      if (r) emitFx({ type: 'burst', x: r.left + r.width * 0.5, y: r.top + r.height * 0.4, color: '#84cc16', count: 18 });
    }
    onOpenRef.current();
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (locked) return;
    try { (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId); } catch {}
    dragRef.current = { down: true, lastX: e.clientX, lastDir: 0, flips: 0, moved: 0 };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.down) return;
    const dx = e.clientX - dragRef.current.lastX;
    dragRef.current.moved += Math.abs(dx);
    const dir = dx > 6 ? 1 : dx < -6 ? -1 : 0;
    if (dir !== 0 && dragRef.current.lastDir !== 0 && dir !== dragRef.current.lastDir) {
      dragRef.current.flips += 1;
    }
    if (dir !== 0) dragRef.current.lastDir = dir;
    // 鼠标抓住盒子左右甩 3 下也能直接摇开
    if (dragRef.current.flips >= 3) {
      dragRef.current.down = false;
      triggerFromBox();
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try { (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId); } catch {}
    const wasShake = dragRef.current.flips > 0;
    dragRef.current.down = false;
    if (!wasShake && dragRef.current.moved < 35) triggerFromBox();
  };

  const IDLE_STARS = [
    { left: '6%', top: '12%', size: 22, delay: '0s', color: '#fde047' },
    { left: '84%', top: '16%', size: 18, delay: '0.7s', color: '#ffffff' },
    { left: '12%', top: '62%', size: 17, delay: '1.2s', color: '#fbbf24' },
    { left: '80%', top: '56%', size: 24, delay: '1.7s', color: '#fef08a' },
  ];

  return (
    <div className="relative flex select-none flex-col items-center">
      <div
        ref={shakeRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { dragRef.current.down = false; }}
        style={{ touchAction: 'none' }}
        className={`relative flex h-48 w-56 items-center justify-center sm:h-52 sm:w-60 ${locked ? 'opacity-60 grayscale cursor-not-allowed' : 'cursor-pointer'}`}
        title="点我摇一摇拆盒（也可以按住左右甩动盒子）"
      >
        <div
          className="pointer-events-none absolute bottom-2 h-8 w-40 rounded-full blur-md"
          style={{ background: `radial-gradient(ellipse, ${accent}88 0%, rgba(251,191,36,0.45) 50%, transparent 75%)` }}
        />

        {omenGlow && (
          <div className="pointer-events-none absolute -inset-6 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.85),transparent_65%)] blur-xl animate-pulse" />
        )}

        {IDLE_STARS.map((s, i) => (
          <StarGlyph
            key={i}
            size={s.size}
            className="twinkle-star"
            color={omenGlow ? '#fde047' : s.color}
            style={{ position: 'absolute', left: s.left, top: s.top, zIndex: 20, animationDelay: s.delay, filter: 'drop-shadow(0 0 6px rgba(253,224,71,0.85))' } as React.CSSProperties}
          />
        ))}
        <style>{`.twinkle-star-glyph { animation: twinkleStar 2.1s ease-in-out infinite; }`}</style>

        <AnimatePresence>
          {burstKey > 0 && (
            <motion.div
              key={`ring-${burstKey}`}
              initial={{ scale: 0.35, opacity: 0.95 }}
              animate={{ scale: 2.2, opacity: 0 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              className="pointer-events-none absolute h-36 w-36 rounded-full border-4 border-amber-200 shadow-[0_0_30px_rgba(253,224,71,0.9)]"
            />
          )}
        </AnimatePresence>

        <motion.div
          key={`${burstKey}-${fakeBurst}`}
          animate={
            burstKey === 0 && fakeBurst === 0
              ? { rotate: 0 }
              : fakeBurst > 0
                ? { rotate: [0, -8, 8, -6, 4, 0], scale: [1, 0.92, 1.05, 0.97, 1] }
                : { rotate: [0, -13, 12, -11, 10, -5, 0], scale: [1, 1.06, 1.12, 1.08, 1.03, 1], y: [0, -4, -10, -6, -2, 0] }
          }
          transition={{ duration: fakeBurst > 0 && burstKey === 0 ? 0.3 : 0.34, ease: 'easeInOut' }}
          className={`relative z-10 flex flex-col items-center ${burstKey === 0 && fakeBurst === 0 ? 'box-float' : ''}`}
        >
          <img
            src={boxArt}
            alt={title}
            draggable={false}
            style={{
              filter: suspicious ? 'hue-rotate(20deg) saturate(0.72) brightness(0.9)' : undefined,
            }}
            className="h-40 w-auto object-contain drop-shadow-[0_18px_16px_rgba(92,54,16,0.28)] sm:h-44"
          />
          <div className="mt-2 flex flex-col items-center gap-0.5 rounded-lg border-2 border-[#3b2a1e] bg-[#fffcf8] px-3 py-0.5 text-xs font-black text-[#3b2a1e] shadow-[2px_2px_0_#3b2a1e]">
            <span>点我摇一摇 · {title}</span>
            {subHint && <span className={`text-[10px] font-bold ${suspicious ? 'text-[#e8503a]' : 'text-[#7d6650]'}`}>{subHint}</span>}
          </div>
        </motion.div>
      </div>
    </div>
  );
};
