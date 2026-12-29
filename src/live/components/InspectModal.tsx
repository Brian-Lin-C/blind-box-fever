import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, type PanInfo } from 'framer-motion';
import { Minus, Plus, X, Sparkles, ChevronLeft, ChevronRight } from 'lucide-react';
import { HiddenAura } from '../../components/HiddenAura';
import { TOY_MAP, SERIES_MAP } from '../../game/data';
import { QUALITY_LIVE, RARITY_INFO_LIVE, RARITY_SELL_MULT, MEME_MAP, MEME_GROUP_INFO, itemImageUrl, formatGold, LIVE_SERIES_MAP } from '../data';
import type { ToyRecord } from '../types';

export const InspectModal: React.FC<{
  itemId: string;
  state: { toys: Record<string, ToyRecord> };
  ids?: string[];
  onSelect?: (id: string) => void;
  onClose: () => void;
}> = ({ itemId, state, ids, onSelect, onClose }) => {
  const [zoom, setZoom] = useState(1);
  const rec = state.toys[itemId];
  const owned = (rec?.copies ?? 0) > 0;
  const qIdx = rec?.bestQ ?? 2;
  const meme = MEME_MAP[itemId];
  const toy = TOY_MAP[itemId];

  const idx = ids && ids.length > 1 ? ids.indexOf(itemId) : -1;
  const prevId = idx >= 0 ? ids![(idx - 1 + ids!.length) % ids!.length] : null;
  const nextId = idx >= 0 ? ids![(idx + 1) % ids!.length] : null;
  const canSwipe = Boolean(prevId && nextId && onSelect && zoom <= 1.02);
  const swipeStartRef = useRef<{ x: number; t: number } | null>(null);

  const handleSwipeEnd = (_: unknown, info: PanInfo) => {
    if (!canSwipe || !onSelect) return;
    const start = swipeStartRef.current;
    const dx = info.offset.x;
    // 用 pointerdown → pointerup 的真实位移和精确耗时计算平均速度，不受 rAF 采样稀疏影响
    const elapsedSec = start ? Math.max(0.016, (performance.now() - start.t) / 1000) : 0;
    const totalDx = start ? info.point.x - start.x : dx;
    const avgVx = elapsedSec > 0 ? totalDx / elapsedSec : 0;
    // 位移 ≥48px，或短促快滑（位移 ≥22px 且平均速度 ≥300px/s，慢拖一般 <80px/s 不会误触）即切换，否则回弹归位
    if (dx <= -48 || (totalDx <= -22 && avgVx <= -300)) {
      if (nextId) onSelect(nextId);
    } else if (dx >= 48 || (totalDx >= 22 && avgVx >= 300)) {
      if (prevId) onSelect(prevId);
    }
  };

  useEffect(() => { setZoom(1); }, [itemId]);

  // 空闲预取相邻大图原图，左右连翻不用等加载
  useEffect(() => {
    const preload = (pid: string | null) => {
      if (!pid) return;
      const im = new Image();
      im.decoding = 'async';
      im.src = itemImageUrl(pid);
    };
    preload(prevId);
    preload(nextId);
  }, [prevId, nextId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' && prevId && onSelect) {
        e.preventDefault(); e.stopPropagation();
        onSelect(prevId);
        return;
      }
      if (e.code === 'ArrowRight' && nextId && onSelect) {
        e.preventDefault(); e.stopPropagation();
        onSelect(nextId);
        return;
      }
      if (e.code === 'Escape' || e.code === 'Space') {
        e.preventDefault(); e.stopPropagation();
        if (e.code === 'Escape' && !e.repeat) onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, prevId, nextId, onSelect]);

  const isSE = toy?.rarity === 'SE';
  const isSP = toy?.rarity === 'SP';
  const rInfo = toy ? RARITY_INFO_LIVE[toy.rarity] : null;
  const mGroup = meme ? MEME_GROUP_INFO[meme.group] : null;

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      data-inspect="true"
      className="fixed inset-0 z-[150] flex items-center justify-center overflow-y-auto bg-[#3b2a1e]/55 p-3 backdrop-blur-[3px]"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onWheel={(e) => setZoom((z) => Math.max(0.6, Math.min(2.4, +(z - e.deltaY * 0.001).toFixed(2))))}
    >
      {/* 奶油贴纸工具栏（上移，只有缩放与 ×） */}
      <div className="fixed left-1/2 top-3 sm:top-5 z-[160] flex -translate-x-1/2 items-center gap-2 rounded-2xl border-2 border-[#3b2a1e] bg-[#fffdf8] px-3 py-2 shadow-[4px_4px_0_#3b2a1e]" onClick={(e) => e.stopPropagation()}>
        <button onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))} className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl" title="缩小">
          <Minus className="h-4 w-4" />
        </button>
        <span className="w-14 text-center text-sm font-black tabular">{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.2).toFixed(2)))} className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl" title="放大">
          <Plus className="h-4 w-4" />
        </button>
        {idx >= 0 && ids && (
          <span data-inspect-counter className="ml-1 rounded-lg bg-[#fff4cc] px-2 py-1 text-xs font-black tabular text-[#3b2a1e]">{idx + 1}/{ids.length}</span>
        )}
        <div className="mx-1 h-6 w-px bg-[#3b2a1e]/20" />
        <button onClick={onClose} className="sticker-btn-coral flex h-9 w-9 items-center justify-center rounded-xl" title="关闭">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex w-full max-w-5xl flex-col items-center gap-3 sm:gap-6 px-2 sm:px-6 pt-14 lg:flex-row lg:justify-center">
        <div className="relative flex h-[34dvh] sm:h-[46vh] lg:h-[60vh] w-full max-w-[540px] items-center justify-center sm:h-[60vh]">
          {prevId && onSelect && (
            <button
              onClick={(e) => { e.stopPropagation(); onSelect(prevId); }}
              title="上一只（←）"
              data-inspect-prev="true"
              className="sticker-btn absolute left-1 sm:-left-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}
          {nextId && onSelect && (
            <button
              onClick={(e) => { e.stopPropagation(); onSelect(nextId); }}
              title="下一只（→）"
              data-inspect-next="true"
              className="sticker-btn absolute right-1 sm:-right-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          )}
          <div className="pointer-events-none absolute inset-4 rounded-[50%] bg-[radial-gradient(ellipse_at_center,#fffdf8_0%,rgba(255,253,248,0.5)_55%,transparent_78%)]" />
          {toy && (isSE || isSP) && <div className="pointer-events-none absolute inset-0"><HiddenAura variant={isSE ? 'se' : 'sp'} /></div>}
          {meme && <div className="pointer-events-none absolute h-3/4 w-3/4 rounded-[50%] bg-white/40 blur-2xl" />}
          <motion.img
            key={itemId}
            initial={{ scale: 0.7, opacity: 0, y: 20 }}
            animate={{ scale: zoom, opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
            src={itemImageUrl(itemId)}
            alt={toy?.name || meme?.name || itemId}
            draggable={false}
            drag={canSwipe ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.55}
            dragTransition={{ bounceStiffness: 420, bounceDamping: 30 }}
            onPointerDown={(e) => { swipeStartRef.current = { x: e.clientX, t: performance.now() }; }}
            onDragEnd={handleSwipeEnd}
            data-inspect-swipe="true"
            className={`relative z-10 max-h-full max-w-full object-contain select-none ${canSwipe ? 'cursor-grab active:cursor-grabbing' : ''} ${owned ? '' : 'opacity-90 grayscale'}`}
            style={{ filter: 'drop-shadow(0 18px 16px rgba(59,42,30,0.25))', touchAction: canSwipe ? 'pan-y' : undefined }}
          />
          {!owned && <span className="sticker-tag absolute bottom-2 rounded-full bg-white px-3 py-1 text-xs font-black text-[#7d6b58]">尚未收录 · 预览款式</span>}
        </div>

        <div className="w-full max-w-sm rounded-3xl border-[3px] border-[#3b2a1e] bg-[#fcf8f0] p-4 sm:p-6 text-[#3b2a1e] shadow-[6px_6px_0_#3b2a1e]" onClick={(e) => e.stopPropagation()}>
          <div className="flex flex-wrap items-center gap-2">
            {toy && rInfo && <span className="sticker-tag rounded-lg px-2.5 py-1 text-xs font-black" style={{ background: toy.rarity === 'SE' ? '#fde047' : toy.rarity === 'SP' ? '#f8c8e0' : toy.rarity === 'SR' ? '#e6d4ff' : toy.rarity === 'R' ? '#c7ebff' : '#efe7da' }}>{rInfo.label} {rInfo.short}</span>}
            {toy && <span className="sticker-tag rounded-lg bg-white px-2.5 py-1 text-xs font-black">{SERIES_MAP[toy.series].name} · #{toy.indexNo}</span>}
            {meme && mGroup && (
              <>
                <span className="sticker-tag rounded-lg bg-[#f8d7f3] px-2.5 py-1 text-xs font-black">🎭 {mGroup.name}</span>
                <span className="sticker-tag rounded-lg bg-white px-2.5 py-1 text-xs font-bold">{meme.tag}</span>
              </>
            )}
          </div>

          <h2 data-inspect-name={toy?.name || meme?.name || itemId} className="mt-3 text-3xl font-black">{toy?.name || meme?.name}</h2>

          <div className="mt-5 space-y-2.5">
            <div className="flex items-center justify-between rounded-2xl border-2 border-[#3b2a1e] bg-white px-4 py-2.5">
              <span className="text-xs font-bold text-[#7d6b58]">图鉴状态</span>
              <span className="text-xs font-black">{owned ? '✅ 已解锁收录' : '🔒 尚未解锁'}</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl border-2 border-[#3b2a1e] bg-white px-4 py-2.5">
              <span className="text-xs font-bold text-[#7d6b58]">最高品相</span>
              {owned && !meme ? (
                <span className="rounded-lg border border-[#3b2a1e] px-3 py-0.5 text-xs font-black" style={{ color: QUALITY_LIVE[qIdx].color, background: QUALITY_LIVE[qIdx].bg }}>{QUALITY_LIVE[qIdx].full}</span>
              ) : <span className="text-xs font-bold text-[#8c7a63]">{meme ? '特殊名场面' : '待解锁'}</span>}
            </div>
            <div className="flex items-center justify-between rounded-2xl border-2 border-[#3b2a1e] bg-[#bfead7] px-4 py-2.5">
              <span className="text-xs font-black text-[#3b2a1e]">累计开到次数</span>
              <span className="text-lg font-black tabular text-[#3b2a1e]">{owned ? `${rec.copies} 次` : '0 次'}</span>
            </div>
          </div>

          {meme && (
            <div className="mt-4 rounded-2xl border-2 border-[#3b2a1e] bg-[#fff4cc] p-3.5 text-xs font-bold leading-relaxed">
              💬 「{meme.joke}」
            </div>
          )}

          <div className="mt-4 flex items-center justify-between text-xs font-bold text-[#7d6b58]">
            <span>{owned ? '开到过就会点亮图鉴' : '拆到这只即可点亮图鉴'}</span>
            {owned && !meme && toy && <span>参考价值 ¥{formatGold(LIVE_SERIES_MAP[toy.series].packPrice * (RARITY_SELL_MULT[toy.rarity] ?? 0.05) * QUALITY_LIVE[qIdx].mult)}</span>}
          </div>
          <p className="mt-3 flex items-center gap-1 text-[11px] font-bold text-[#8c7a63]"><Sparkles className="h-3 w-3" /> {prevId ? '左右滑图/箭头连翻 · ' : ''}缩放欣赏 · Esc 关闭</p>
        </div>
      </div>
    </motion.div>,
    document.body,
  );
};
