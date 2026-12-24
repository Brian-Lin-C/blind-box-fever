import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';

interface RibbonBoxProps {
  boxArt: string;
  title: string;
  subTitle?: string;
  accent: string;
  locked?: boolean;
  onOpen: () => void;
  boxRef?: React.RefObject<HTMLDivElement>;
}

export const RibbonBox: React.FC<RibbonBoxProps> = ({ boxArt, title, subTitle, accent, locked = false, onOpen, boxRef }) => {
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [popKey, setPopKey] = useState(0);
  const startRef = useRef({ x: 0, y: 0, moved: 0 });

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (locked) return;
    e.preventDefault();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    startRef.current = { x: e.clientX, y: e.clientY, moved: 0 };
    setDragging(true);
    setPull(0);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dx = e.clientX - startRef.current.x;
    const dy = startRef.current.y - e.clientY; // 往上拉为正
    startRef.current.moved = Math.max(startRef.current.moved, Math.hypot(dx, -dy));
    const dist = Math.max(dy, dx * 0.8);
    setPull(Math.max(0, Math.min(120, dist)));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
    setDragging(false);
    if (startRef.current.moved < 10 || pull >= 48) {
      // 轻点或拉断丝带都触发拆盒
      triggerPop();
      onOpen();
    }
    setPull(0);
  };

  const triggerPop = () => setPopKey((k) => k + 1);

  const strain = pull / 100;

  return (
    <div ref={boxRef} className="relative flex flex-col items-center select-none">
      <motion.div
        key={`${popKey}`}
        initial={popKey === 0 ? false : { scale: 1.16, rotate: -4, y: -14 }}
        animate={{ scale: 1, rotate: 0, y: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 18 }}
        className={`relative ${locked ? 'opacity-55 grayscale' : ''}`}
      >
        {/* 聚光底光 */}
        <div
          className="pointer-events-none absolute -inset-14 rounded-full blur-3xl transition-opacity duration-150"
          style={{ background: `radial-gradient(circle, ${accent}66 0%, transparent 70%)`, opacity: 0.55 + strain * 0.6 }}
        />

        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            setDragging(false);
            setPull(0);
          }}
          style={{ touchAction: 'none' }}
          className={`relative ${locked ? 'cursor-not-allowed' : dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        >
          {/* 顶部丝带手柄（拖拽视觉反馈） */}
          <div
            className="pointer-events-none absolute -top-12 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center"
            style={{
              transform: `translate(-50%, ${-pull * 0.72}px) scaleY(${1 + pull / 140})`,
              transition: dragging ? 'none' : 'transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            {/* 蝴蝶结 */}
            <svg width="86" height="58" viewBox="0 0 86 58" className="overflow-visible drop-shadow-lg">
              <path d="M43 24 C20 2, 2 14, 14 34 C24 46, 38 36, 43 28 Z" fill={accent} stroke="#7c4a12" strokeWidth="2.5" />
              <path d="M43 24 C66 2, 84 14, 72 34 C62 46, 48 36, 43 28 Z" fill={accent} stroke="#7c4a12" strokeWidth="2.5" />
              <rect x="36" y="19" width="14" height="14" rx="4" fill="#fde047" stroke="#7c4a12" strokeWidth="2" />
              <path d="M41 32 L30 56 L40 52 Z" fill={accent} stroke="#7c4a12" strokeWidth="2" />
              <path d="M45 32 L56 56 L46 52 Z" fill={accent} stroke="#7c4a12" strokeWidth="2" />
            </svg>
            <div className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/80 px-2.5 py-0.5 text-[10px] font-black text-amber-200 shadow ring-1 ring-amber-300/40">
              {pull > 20 ? `拉力 ${Math.min(100, Math.round((pull / 48) * 100))}%` : '往上拉丝带拆盒'}
            </div>
          </div>

          {/* 盲盒本体 */}
          <div
            className={locked ? '' : pullingClass(dragging, pull)}
            style={{
              transform: `translateY(${-pull * 0.22}px) rotate(${pull * 0.06}deg)`,
              transition: dragging ? 'none' : 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            <img
              src={boxArt}
              alt={title}
              draggable={false}
              className="relative z-10 h-48 w-auto drop-shadow-[0_26px_30px_rgba(60,35,10,0.38)] sm:h-56"
            />
            <div className="pointer-events-none mt-1 flex justify-center">
              <div className="rounded-lg px-3 py-1 text-center text-amber-100 shadow-md" style={{ background: "rgba(43, 27, 13, 0.94)", border: "1px solid rgba(251,191,36,0.35)" }}>
                <div className="font-display text-xs font-black">{title} · 盲盒</div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

function pullingClass(dragging: boolean, pull: number): string {
  return dragging || pull > 0 ? '' : 'pack-float';
}
