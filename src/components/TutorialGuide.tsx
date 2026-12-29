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
  const [bubbleH, setBubbleH] = useState(80);
  const topDockRef = useRef(56);
  const bubbleHRef = useRef(80);
  const bubbleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const measure = () => {
      const curVw = window.innerWidth;
      const curVh = window.innerHeight;
      setVw(curVw);
      setVh(curVh);
      const header = document.querySelector('header');
      const hb = header ? header.getBoundingClientRect().bottom : 52;
      const dockY = Math.max(6, Math.min(curVh * 0.22, hb + 5));
      topDockRef.current = dockY;
      setTopDockY(dockY);
      if (bubbleRef.current) {
        const bh = bubbleRef.current.offsetHeight || 80;
        if (Math.abs(bh - bubbleHRef.current) > 1) {
          bubbleHRef.current = bh;
          setBubbleH(bh);
        }
      }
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

  // 实操步骤自动滚动时，把目标放在「气泡下方安全区」，保证目标完整露出不被遮挡（兼容 window 与内层滚动容器）
  useEffect(() => {
    if (!view.targetSelector || view.placement === 'center') return;
    const scrollIfNeeded = (smooth: boolean) => {
      const sel = view.targetSelector || '';
      const el = document.querySelector(sel);
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (window.innerWidth >= 1280) return; // 宽屏桌面不滚动（整体固定一屏）
      const safeTop = topDockRef.current + bubbleHRef.current + 10;
      const safeBottom = window.innerHeight - 16;
      if (r.top >= safeTop && r.bottom <= safeBottom) return; // 已完全处于安全区，不再打扰玩家手动位置
      const desiredCenter = (safeTop + safeBottom) / 2;
      const delta = (r.top + r.height / 2) - desiredCenter;
      // 找最近的实际可滚动祖先容器（若没有则回退 window）
      let scroller: HTMLElement | null = el.parentElement;
      while (scroller && scroller !== document.body) {
        const oy = getComputedStyle(scroller).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && scroller.scrollHeight > scroller.clientHeight + 4) break;
        scroller = scroller.parentElement;
      }
      if (scroller && scroller !== document.body) {
        scroller.scrollBy({ top: delta, behavior: smooth ? 'smooth' : 'auto' });
      } else {
        window.scrollBy({ top: delta, behavior: smooth ? 'smooth' : 'auto' });
      }
    };
    const t1 = window.setTimeout(() => scrollIfNeeded(true), 90);
    const t2 = window.setTimeout(() => scrollIfNeeded(false), 420); // 0.42s 内立即停稳，避免按钮滑走导致玩家点空
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [view.targetSelector, view.placement, stepIndex]);

  // 所有步骤的气泡统一两行紧凑版，居中停靠在顶栏正下方的「订单小票信息带」（小票无按钮、纯展示）
  // 这样直播垫公仔、展示架、盲袋、按铃和底部主按钮 100% 不被遮挡（视觉上和点击上都不挡）
  const bubbleW = vw < 1280 ? Math.min(vw - 20, 680) : Math.min(560, vw - 32);
  const bubbleLeft = Math.round((vw - bubbleW) / 2);
  const bubbleBottom = topDockY + bubbleH;

  const bubbleStyle: MotionStyle = { left: bubbleLeft, top: topDockY, width: bubbleW };
  let fingerStyle: MotionStyle | null = null;
  if (hole && view.placement !== 'center') {
    // 手指放在目标区域的右下方：指尖点在右下角内侧约 (右-14px, 底-8px)，手掌主体延伸到按钮右下方外侧
    // 不遮按钮标题文字、不遮公仔脸部，也和高高挂在上方的人气/提示气泡彻底错开
    const tipX = hole.x + hole.width - pad - 14;
    const tipY = hole.y + hole.height - pad - 8;
    let fl = tipX - 20.5;
    let ft = tipY - 6;
    fl = Math.max(6, Math.min(vw - 54, fl));
    ft = Math.max(bubbleBottom + 4, Math.min(vh - 54, ft));
    fingerStyle = { left: Math.round(fl), top: Math.round(ft) };
  }

  return createPortal(
    <div data-tutorial="true" className="pointer-events-none fixed inset-0 z-[200]">
      {/* 聚光灯挖洞蒙层（不拦截鼠标/触屏） */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full">
        <defs>
          <mask id="tut-hole-mask">
            <rect width="100%" height="100%" fill="white" />
            {hole && view.placement !== 'center' && (
              <rect x={hole.x} y={hole.y} width={hole.width} height={hole.height} rx="18" fill="black" />
            )}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill={!hole || view.placement === 'center' ? 'rgba(45, 30, 18, 0.32)' : 'rgba(45, 30, 18, 0.46)'} mask="url(#tut-hole-mask)" />
      </svg>

      {/* 金色高亮框 */}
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
          animate={{ y: [0, 6, 0], scale: [1, 0.94, 1] }}
          transition={{ repeat: Infinity, duration: 1.1, ease: 'easeInOut' }}
          className="pointer-events-none absolute z-10 h-12 w-12 drop-shadow-[0_4px_6px_rgba(0,0,0,0.35)]"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <path d="M17 21 V9 a3.5 3.5 0 0 1 7 0 v9 l3 -1 a3 3 0 0 1 4 3 v2 l3 -1 a3 3 0 0 1 3 3 v5 c0 8 -5 13 -12 13 h-3 c-5 0 -9 -3 -11 -8 l-3 -7 a3 3 0 0 1 5 -2 l3 3" fill="#fff8ee" stroke="#3b2a1e" strokeWidth="2.8" strokeLinejoin="round" />
            <circle cx="20.5" cy="7.5" r="4" fill="#ffd84d" opacity="0.55" />
          </svg>
        </motion.div>
      )}

      {/* 两行紧凑气泡：卡片本体穿透点击，仅按钮可点 */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${stepIndex}-${view.title}`}
          ref={bubbleRef}
          initial={{ scale: 0.96, opacity: 0, y: 6 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.97, opacity: 0 }}
          transition={{ duration: 0.16 }}
          data-tutorial-bubble="true"
          style={{ ...bubbleStyle, pointerEvents: 'none' }}
          className="sticker-panel pointer-events-none absolute z-20 rounded-2xl bg-[#fcf8f0] px-3 py-2 text-[#3b2a1e] shadow-[5px_5px_0_#3b2a1e]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[10px] font-black text-[#e8503a] sm:text-[11px]">
              {stepIndex >= totalSteps ? '🎉 引导完成' : `引导 ${stepIndex + 1}/${totalSteps}`} · <span className="text-[#7d6b58]">{view.title}</span>
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                onClick={onSkip}
                style={{ pointerEvents: 'auto' }}
                className="pointer-events-auto cursor-pointer rounded-lg px-1.5 py-0.5 text-[11px] font-bold text-[#8c7a63] hover:bg-[#efe4cf]"
              >
                跳过
              </button>
              {view.showNextButton ? (
                <button
                  onClick={onNext}
                  style={{ pointerEvents: 'auto' }}
                  className="sticker-btn-coral pointer-events-auto rounded-lg px-3 py-1 text-xs font-black"
                >
                  {view.nextLabel || '知道啦 →'}
                </button>
              ) : (
                <span className="pointer-events-none rounded bg-[#fff4cc] px-1.5 py-0.5 text-[10px] font-black text-[#7d6b58]">👆 操作高亮处</span>
              )}
            </div>
          </div>
          <p className="mt-1 text-xs font-black leading-snug text-[#3b2a1e]">{view.body}</p>
        </motion.div>
      </AnimatePresence>
    </div>,
    document.body,
  );
};
