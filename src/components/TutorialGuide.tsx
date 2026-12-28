import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, type MotionStyle } from 'framer-motion';

export interface GuideRect { x: number; y: number; width: number; height: number }

export interface GuideStepView {
  title: string;
  body: string;
  targetSelector?: string | null;
  extraSelectors?: string[];
  placement?: 'top' | 'bottom' | 'center' | 'right';
  showNextButton?: boolean;
  nextLabel?: string;
}

const pad = 8;

function mergeRects(rects: GuideRect[]): GuideRect | null {
  if (rects.length === 0) return null;
  const left = Math.min(...rects.map((r) => r.x));
  const top = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.width));
  const bottom = Math.max(...rects.map((r) => r.y + r.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export const TutorialGuide: React.FC<{
  view: GuideStepView;
  stepIndex: number;
  totalSteps: number;
  onNext?: () => void;
  onSkip: () => void;
}> = ({ view, stepIndex, totalSteps, onNext, onSkip }) => {
  const [hole, setHole] = useState<GuideRect | null>(null);
  const [vw, setVw] = useState(typeof window !== 'undefined' ? window.innerWidth : 1440);
  const [vh, setVh] = useState(typeof window !== 'undefined' ? window.innerHeight : 805);

  useEffect(() => {
    const measure = () => {
      setVw(window.innerWidth);
      setVh(window.innerHeight);
      if (!view.targetSelector) { setHole(null); return; }
      const rects: GuideRect[] = [];
      const selectors = [view.targetSelector, ...(view.extraSelectors || [])];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) rects.push({ x: r.x, y: r.y, width: r.width, height: r.height });
        }
      }
      const m = mergeRects(rects);
      setHole(m ? { x: m.x - pad, y: m.y - pad, width: m.width + pad * 2, height: m.height + pad * 2 } : null);
    };
    measure();
    const t = window.setInterval(measure, 120);
    window.addEventListener('resize', measure);
    return () => { window.clearInterval(t); window.removeEventListener('resize', measure); };
  }, [view.targetSelector, view.extraSelectors]);

  useEffect(() => {
    if (!view.targetSelector || view.placement === 'center') return;
    const timer = window.setTimeout(() => {
      const el = document.querySelector(view.targetSelector || '');
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.top < 70 || r.bottom > window.innerHeight - 40) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [view.targetSelector, view.placement]);

  const bubbleW = Math.min(360, vw - 32);
  let bubbleStyle: MotionStyle = {};
  let fingerStyle: MotionStyle | null = null;

  if (!hole || view.placement === 'center') {
    bubbleStyle = { left: (vw - bubbleW) / 2, top: Math.max(90, (vh - 230) / 2) };
  } else {
    // 计算气泡放置位置，避免遮挡目标挖洞且保持在视口内
    const bubbleH = view.showNextButton ? 235 : 205;
    const aboveSpace = hole.y;
    const belowSpace = vh - (hole.y + hole.height);
    let bx = hole.x + hole.width / 2 - bubbleW / 2;
    bx = Math.max(16, Math.min(vw - bubbleW - 16, bx));
    let by: number;
    if (view.placement === 'top') by = Math.max(12, hole.y - bubbleH - 14);
    else if (view.placement === 'bottom') by = Math.min(vh - bubbleH - 12, hole.y + hole.height + 14);
    else if (view.placement === 'right') {
      bx = Math.min(vw - bubbleW - 16, hole.x + hole.width + 16);
      by = Math.max(16, Math.min(vh - bubbleH - 16, hole.y + hole.height / 2 - bubbleH / 2));
    }
    else if (aboveSpace >= bubbleH + 20) by = hole.y - bubbleH - 14;
    else if (belowSpace >= bubbleH + 20) by = hole.y + hole.height + 14;
    else {
      // 目标在屏幕左侧时气泡放右侧
      bx = Math.min(vw - bubbleW - 16, hole.x + hole.width + 18);
      by = Math.max(16, Math.min(vh - bubbleH - 16, hole.y + hole.height / 2 - bubbleH / 2));
    }
    // 如果水平仍重叠目标且垂直也重叠，微调避免盖住目标
    bubbleStyle = { left: bx, top: by };

    // 手指放在目标挖洞上方偏右位置跳动
    fingerStyle = {
      left: Math.min(vw - 50, hole.x + Math.min(hole.width * 0.6, hole.width - 24)),
      top: Math.max(8, hole.y - 28),
    };
  }

  return createPortal(
    <div data-tutorial="true" className="pointer-events-none fixed inset-0 z-[200]">
      {/* 聚光灯挖洞蒙层（不拦截鼠标，玩家直接操作真实按钮） */}
      <svg className="absolute inset-0 h-full w-full">
        <defs>
          <mask id="tut-hole-mask">
            <rect width="100%" height="100%" fill="white" />
            {hole && view.placement !== 'center' && (
              <rect x={hole.x} y={hole.y} width={hole.width} height={hole.height} rx="18" fill="black" />
            )}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(45, 30, 18, 0.48)" mask="url(#tut-hole-mask)" />
      </svg>

      {/* 金色虚线高亮框（呼吸跳动） */}
      {hole && view.placement !== 'center' && (
        <motion.div
          animate={{ scale: [1, 1.03, 1] }}
          transition={{ repeat: Infinity, duration: 1.4 }}
          style={{ left: hole.x, top: hole.y, width: hole.width, height: hole.height }}
          className="pointer-events-none absolute rounded-[18px] border-[3px] border-[#ffd84d] shadow-[0_0_0_4px_rgba(255,216,77,0.25)]"
        />
      )}

      {/* 卡通手指（SVG 绘制，不受 emoji 字体影响） */}
      {fingerStyle && hole && view.placement !== 'center' && (
        <motion.div
          style={fingerStyle}
          animate={{ y: [0, 10, 0], scale: [1, 0.92, 1] }}
          transition={{ repeat: Infinity, duration: 1.1, ease: 'easeInOut' }}
          className="pointer-events-none absolute z-10 h-12 w-12 drop-shadow-[0_4px_6px_rgba(0,0,0,0.35)]"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <path d="M17 21 V9 a3.5 3.5 0 0 1 7 0 v9 l3 -1 a3 3 0 0 1 4 3 v2 l3 -1 a3 3 0 0 1 3 3 v5 c0 8 -5 13 -12 13 h-3 c-5 0 -9 -3 -11 -8 l-3 -7 a3 3 0 0 1 5 -2 l3 3" fill="#fff8ee" stroke="#3b2a1e" strokeWidth="2.8" strokeLinejoin="round" />
            <circle cx="20.5" cy="7.5" r="4" fill="#ffd84d" opacity="0.55" />
          </svg>
        </motion.div>
      )}

      {/* 奶油贴纸引导气泡（只有按钮区域可点） */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${stepIndex}-${view.title}`}
          initial={{ scale: 0.94, opacity: 0, y: 8 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.96, opacity: 0 }}
          transition={{ duration: 0.18 }}
          style={{ ...bubbleStyle, width: bubbleW }}
          className="sticker-panel pointer-events-auto absolute z-20 rounded-3xl bg-[#fcf8f0] p-4 text-[#3b2a1e] shadow-[6px_6px_0_#3b2a1e]"
        >
          <div className="flex items-center justify-between text-[11px] font-black text-[#e8503a]">
            <span>{stepIndex >= totalSteps ? '🎉 新手引导完成' : `新手引导 · 第 ${stepIndex + 1} / ${totalSteps} 步`}</span>
            <span className="text-[#8c7a63]">{view.title}</span>
          </div>
          <p className="mt-2 text-[13px] font-black leading-relaxed text-[#3b2a1e]">{view.body}</p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <button onClick={onSkip} className="rounded-lg px-2 py-1 text-xs font-bold text-[#8c7a63] hover:bg-[#efe4cf]">
              跳过引导
            </button>
            {view.showNextButton ? (
              <button onClick={onNext} className="sticker-btn-coral rounded-xl px-5 py-2 text-xs font-black">
                {view.nextLabel || '知道啦 →'}
              </button>
            ) : (
              <span className="rounded-lg bg-[#fff4cc] px-2 py-1 text-[10px] font-bold text-[#7d6b58]">👆 点高亮区域操作即可</span>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>,
    document.body,
  );
};
