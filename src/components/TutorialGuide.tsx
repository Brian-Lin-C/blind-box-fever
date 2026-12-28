import React, { useEffect, useRef, useState } from 'react';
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
  const [topDockY, setTopDockY] = useState(56);
  const topDockRef = useRef(56);

  const isMobile = vw < 1024;

  useEffect(() => {
    const measure = () => {
      const curVw = window.innerWidth;
      const curVh = window.innerHeight;
      setVw(curVw);
      setVh(curVh);
      const header = document.querySelector('header');
      const hb = header ? header.getBoundingClientRect().bottom : 52;
      const dockY = Math.max(6, Math.min(curVh * 0.25, hb + 4));
      topDockRef.current = dockY;
      setTopDockY(dockY);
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
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [view.targetSelector, stepIndex]);

  // 自动把引导目标滚到「气泡下方安全区」，绝不滚到气泡底下或被底边裁掉
  useEffect(() => {
    if (!view.targetSelector || view.placement === 'center') return;
    const scrollIfNeeded = (smooth: boolean) => {
      const el = document.querySelector(view.targetSelector || '');
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const mobile = window.innerWidth < 1024;
      const safeTop = mobile ? topDockRef.current + 118 : 76;
      const safeBottom = window.innerHeight - 16;
      if (r.top < safeTop || r.bottom > safeBottom) {
        const desiredCenter = (safeTop + safeBottom) / 2;
        const curCenter = r.top + r.height / 2;
        window.scrollBy({ top: curCenter - desiredCenter, behavior: smooth ? 'smooth' : 'auto' });
      }
    };
    const t1 = window.setTimeout(() => scrollIfNeeded(true), 160);
    const t2 = window.setTimeout(() => scrollIfNeeded(false), 650);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [view.targetSelector, view.placement, isMobile, stepIndex]);

  const bubbleW = isMobile ? vw - 20 : Math.min(360, vw - 32);
  const bubbleHEst = isMobile ? 106 : view.showNextButton ? 235 : 205;
  let bubbleStyle: MotionStyle = {};
  let fingerStyle: MotionStyle | null = null;

  if (isMobile) {
    // 手机端所有步骤统一停靠在顶栏正下方的信息带（不遮公仔、不遮底部红按钮）
    bubbleStyle = { left: 10, top: topDockY, width: bubbleW };
    if (hole && view.placement !== 'center') {
      const fy = Math.min(hole.y + hole.height - 14, Math.max(hole.y - 26, topDockY + bubbleHEst + 4));
      fingerStyle = {
        left: Math.max(8, Math.min(vw - 50, hole.x + hole.width - 40)),
        top: Math.max(topDockY + bubbleHEst + 2, Math.min(vh - 52, fy)),
      };
    }
  } else if (!hole || view.placement === 'center') {
    bubbleStyle = { left: (vw - bubbleW) / 2, top: Math.max(90, (vh - 230) / 2) };
  } else {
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
      bx = Math.min(vw - bubbleW - 16, hole.x + hole.width + 18);
      by = Math.max(16, Math.min(vh - bubbleH - 16, hole.y + hole.height / 2 - bubbleH / 2));
    }
    bubbleStyle = { left: bx, top: Math.max(12, Math.min(vh - bubbleH - 12, by)) };
    fingerStyle = {
      left: Math.min(vw - 50, hole.x + Math.min(hole.width * 0.6, hole.width - 24)),
      top: Math.max(8, hole.y - 28),
    };
  }

  return createPortal(
    <div data-tutorial="true" className="pointer-events-none fixed inset-0 z-[200]">
      {/* 聚光灯挖洞蒙层（不拦截鼠标/触屏，玩家直接操作真实按钮与公仔） */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full">
        <defs>
          <mask id="tut-hole-mask">
            <rect width="100%" height="100%" fill="white" />
            {hole && view.placement !== 'center' && (
              <rect x={hole.x} y={hole.y} width={hole.width} height={hole.height} rx="18" fill="black" />
            )}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill={!hole || view.placement === 'center' ? 'rgba(45, 30, 18, 0.34)' : 'rgba(45, 30, 18, 0.48)'} mask="url(#tut-hole-mask)" />
      </svg>

      {/* 金色虚线高亮框 */}
      {hole && view.placement !== 'center' && (
        <motion.div
          animate={{ scale: [1, 1.03, 1] }}
          transition={{ repeat: Infinity, duration: 1.4 }}
          style={{ left: hole.x, top: hole.y, width: hole.width, height: hole.height }}
          className="pointer-events-none absolute rounded-[18px] border-[3px] border-[#ffd84d] shadow-[0_0_0_4px_rgba(255,216,77,0.25)]"
        />
      )}

      {/* 卡通手指 */}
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

      {/* 奶油贴纸引导气泡：整张卡片 pointer-events-none 绝不挡点击，只有内部按钮可点！ */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${stepIndex}-${view.title}`}
          initial={{ scale: 0.96, opacity: 0, y: 6 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.97, opacity: 0 }}
          transition={{ duration: 0.16 }}
          data-tutorial-bubble="true"
          style={{ ...bubbleStyle, width: bubbleW, pointerEvents: 'none' }}
          className="sticker-panel pointer-events-none absolute z-20 rounded-2xl bg-[#fcf8f0] p-2.5 text-[#3b2a1e] shadow-[5px_5px_0_#3b2a1e] sm:rounded-3xl sm:p-4 sm:shadow-[6px_6px_0_#3b2a1e]"
        >
          <div className="flex items-center justify-between text-[10px] font-black text-[#e8503a] sm:text-[11px]">
            <span>{stepIndex >= totalSteps ? '🎉 新手引导完成' : `新手引导 · 第 ${stepIndex + 1} / ${totalSteps} 步`}</span>
            <span className="truncate pl-2 text-[#8c7a63]">{view.title}</span>
          </div>
          <p className="mt-1 text-xs font-black leading-snug text-[#3b2a1e] sm:mt-2 sm:text-[13px] sm:leading-relaxed">{view.body}</p>
          <div className="mt-1.5 flex items-center justify-between gap-2 sm:mt-3">
            <button
              onClick={onSkip}
              style={{ pointerEvents: 'auto' }}
              className="pointer-events-auto cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold text-[#8c7a63] hover:bg-[#efe4cf] sm:text-xs"
            >
              跳过引导
            </button>
            {view.showNextButton ? (
              <button
                onClick={onNext}
                style={{ pointerEvents: 'auto' }}
                className="sticker-btn-coral pointer-events-auto relative z-10 cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-black sm:px-5 sm:py-2"
              >
                {view.nextLabel || '知道啦 →'}
              </button>
            ) : (
              <>
                <span className="text-xs font-black sm:hidden">👆 点高亮处</span>
                <span className="hidden rounded-lg bg-[#fff4cc] px-2 py-1 text-[10px] font-bold text-[#7d6b58] sm:inline">👆 点高亮区域操作即可</span>
              </>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>,
    document.body,
  );
};
