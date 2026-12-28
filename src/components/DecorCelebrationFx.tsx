import React, { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';

function mulberry32(seed: number) {
  let a = Math.floor(seed * 1000) % 2147483647;
  if (a <= 0) a += 2147483646;
  return () => {
    a = (a * 16807) % 2147483647;
    return (a - 1) / 2147483646;
  };
}

const COLORS = ['#ff8fb3', '#ffd84d', '#6ee7b7', '#7dd3fc', '#c4b5fd', '#ff7a6b', '#fff4cc'];
const SHAPES = ['rect', 'circle', 'star'] as const;

export const DecorCelebrationFx: React.FC<{
  burst: { id: number; name: string; bonusPct: number };
}> = ({ burst }) => {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;

  const pieces = useMemo(() => {
    const rnd = mulberry32(burst.id % 100000);
    return Array.from({ length: 42 }, (_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const angleSpread = rnd(); // 0..1
      const vx = side * (60 + angleSpread * Math.min(560, vw * 0.46));
      const peakY = -(vh * (0.26 + rnd() * 0.24));
      const dropY = vh * (0.52 + rnd() * 0.28);
      const rot = side * (220 + rnd() * 420);
      const color = COLORS[Math.floor(rnd() * COLORS.length)];
      const shape = SHAPES[i % 3];
      const delay = rnd() * 0.08;
      const dur = 1.35 + rnd() * 0.35;
      return { vx, peakY, dropY, rot, color, shape, delay, dur, id: i };
    });
  }, [burst.id, vw, vh]);

  return createPortal(
    <div data-decor-burst="true" className="pointer-events-none fixed inset-0 z-[160] overflow-hidden">
      {/* 柔和镜头闪光（奶白暖光，不刺眼） */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.44, 0] }}
        transition={{ duration: 0.55, times: [0, 0.18, 1], ease: 'easeOut' }}
        className="absolute inset-0 bg-[#fffdf2]"
      />

      {/* 彩带喷射（从屏幕中部向两侧上方喷出再飘落） */}
      <div className="absolute left-1/2 top-[48%]">
        {pieces.map((p) => (
          <motion.div
            key={p.id}
            initial={{ x: 0, y: 0, rotate: 0, scale: 0.3, opacity: 1 }}
            animate={{
              x: [0, p.vx * 0.62, p.vx],
              y: [0, p.peakY, p.dropY],
              rotate: [0, p.rot * 0.45, p.rot],
              scale: [0.4, 1.15, 0.95],
              opacity: [1, 1, 0],
            }}
            transition={{
              duration: p.dur,
              delay: p.delay,
              times: [0, 0.34, 1],
              ease: ['easeOut', 'easeIn'],
            }}
            className="absolute flex items-center justify-center"
            style={{
              width: p.shape === 'rect' ? 10 : p.shape === 'circle' ? 9 : 18,
              height: p.shape === 'rect' ? 15 : p.shape === 'circle' ? 9 : 18,
              marginLeft: -6,
              marginTop: -8,
              background: p.shape === 'star' ? 'transparent' : p.color,
              borderRadius: p.shape === 'circle' ? '50%' : p.shape === 'rect' ? 2.5 : 0,
              border: p.shape === 'star' ? 'none' : '1px solid rgba(59,42,30,0.35)',
              color: p.color,
              fontSize: 18,
              lineHeight: 1,
            }}
          >
            {p.shape === 'star' ? '✦' : ''}
          </motion.div>
        ))}
      </div>

      {/* 底部紧凑胶囊提示（不遮分类页签、不遮商品卡片与购买按钮，自动消失） */}
      <motion.div
        data-decor-burst-badge="true"
        initial={{ opacity: 0, scale: 0.75, y: 16 }}
        animate={{ opacity: [0, 1, 1, 0], scale: [0.8, 1.04, 1, 0.97], y: [16, 0, -2, -8] }}
        transition={{ duration: 1.75, times: [0, 0.1, 0.8, 1], ease: 'easeOut' }}
        style={{ left: 0, right: 0, marginLeft: 'auto', marginRight: 'auto', width: 'fit-content', maxWidth: '92vw', bottom: 16 }}
        className="sticker-tag absolute flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#fff4cc] px-3.5 py-2 text-xs font-black text-[#3b2a1e] shadow-[3px_3px_0_#3b2a1e] sm:px-4 sm:text-sm"
      >
        <span className="text-[#e8503a]">🎉 {burst.name} 已换上</span>
        <span className="rounded-md bg-[#bfead7] px-1.5 py-0.5 text-[10px] font-black text-[#143f2e] sm:text-xs">累计收益 +{burst.bonusPct}%</span>
      </motion.div>
    </div>,
    document.body,
  );
};
