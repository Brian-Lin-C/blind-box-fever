import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Minus, Plus, X, Sparkles } from 'lucide-react';
import { HiddenAura } from '../../components/HiddenAura';
import { TOY_MAP, SERIES_MAP } from '../../game/data';
import { QUALITY_LIVE, RARITY_INFO_LIVE, RARITY_SELL_MULT, MEME_MAP, MEME_GROUP_INFO, itemImageUrl, nextStarNeed, formatGold, LIVE_SERIES_MAP } from '../data';
import type { ToyRecord } from '../types';

export const InspectModal: React.FC<{
  itemId: string;
  state: { toys: Record<string, ToyRecord> };
  onClose: () => void;
}> = ({ itemId, state, onClose }) => {
  const [zoom, setZoom] = useState(1);
  const rec = state.toys[itemId];
  const owned = (rec?.copies ?? 0) > 0;
  const star = rec?.star ?? 1;
  const qIdx = rec?.bestQ ?? 2;
  const meme = MEME_MAP[itemId];
  const toy = TOY_MAP[itemId];

  useEffect(() => { setZoom(1); }, [itemId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'Space') {
        e.preventDefault(); e.stopPropagation();
        if (e.code === 'Escape' && !e.repeat) onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const isSE = toy?.rarity === 'SE';
  const isSP = toy?.rarity === 'SP';
  const rInfo = toy ? RARITY_INFO_LIVE[toy.rarity] : null;
  const mGroup = meme ? MEME_GROUP_INFO[meme.group] : null;
  const need = nextStarNeed(itemId, star);
  const shards = rec?.shards ?? 0;

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      data-inspect="true"
      className="fixed inset-0 z-[150] flex items-center justify-center bg-[#3b2a1e]/55 backdrop-blur-[3px]"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onWheel={(e) => setZoom((z) => Math.max(0.6, Math.min(2.4, +(z - e.deltaY * 0.001).toFixed(2))))}
    >
      {/* 奶油贴纸工具栏（上移，只有缩放与 ×） */}
      <div className="fixed left-1/2 top-5 z-[160] flex -translate-x-1/2 items-center gap-2 rounded-2xl border-2 border-[#3b2a1e] bg-[#fffdf8] px-3 py-2 shadow-[4px_4px_0_#3b2a1e]" onClick={(e) => e.stopPropagation()}>
        <button onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))} className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl" title="缩小">
          <Minus className="h-4 w-4" />
        </button>
        <span className="w-14 text-center text-sm font-black tabular">{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.2).toFixed(2)))} className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl" title="放大">
          <Plus className="h-4 w-4" />
        </button>
        <div className="mx-1 h-6 w-px bg-[#3b2a1e]/20" />
        <button onClick={onClose} className="sticker-btn-coral flex h-9 w-9 items-center justify-center rounded-xl" title="关闭">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex w-full max-w-5xl flex-col items-center gap-6 px-6 pt-16 lg:flex-row lg:justify-center">
        <div className="relative flex h-[46vh] w-full max-w-[540px] items-center justify-center sm:h-[60vh]">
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
            className={`relative z-10 max-h-full max-w-full object-contain transition-transform duration-150 ${owned ? '' : 'opacity-90 grayscale'}`}
            style={{ filter: 'drop-shadow(0 18px 16px rgba(59,42,30,0.25))' }}
          />
          {!owned && <span className="sticker-tag absolute bottom-2 rounded-full bg-white px-3 py-1 text-xs font-black text-[#7d6b58]">尚未收录 · 预览款式</span>}
        </div>

        <div className="w-full max-w-sm rounded-3xl border-[3px] border-[#3b2a1e] bg-[#fcf8f0] p-6 text-[#3b2a1e] shadow-[6px_6px_0_#3b2a1e]" onClick={(e) => e.stopPropagation()}>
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

          <h2 className="mt-3 text-3xl font-black">{toy?.name || meme?.name}</h2>

          <div className="mt-5 space-y-2.5">
            <div className="flex items-center justify-between rounded-2xl border-2 border-[#3b2a1e] bg-white px-4 py-2.5">
              <span className="text-xs font-bold text-[#7d6b58]">培养星级</span>
              <div className="flex items-center text-xl">
                {[1, 2, 3, 4, 5].map((i) => <span key={i} style={{ color: i <= star && owned ? '#e08a00' : '#d9cbb5' }}>★</span>)}
              </div>
            </div>
            <div className="flex items-center justify-between rounded-2xl border-2 border-[#3b2a1e] bg-white px-4 py-2.5">
              <span className="text-xs font-bold text-[#7d6b58]">最高品相</span>
              {owned && !meme ? (
                <span className="rounded-lg border border-[#3b2a1e] px-3 py-0.5 text-xs font-black" style={{ color: QUALITY_LIVE[qIdx].color, background: QUALITY_LIVE[qIdx].bg }}>{QUALITY_LIVE[qIdx].full}</span>
              ) : <span className="text-xs font-bold text-[#8c7a63]">{meme ? '特殊名场面' : '待解锁'}</span>}
            </div>
            <div className="rounded-2xl border-2 border-[#3b2a1e] bg-white px-4 py-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-[#7d6b58]">
                <span>专属碎片（自动升星）</span>
                <span className="text-sm font-black text-[#3b2a1e]">{star >= 5 && owned ? '满星 ★5' : `${shards}/${need}`}</span>
              </div>
              {owned && star < 5 && (
                <div className="mt-2 h-2 overflow-hidden rounded-full border border-[#3b2a1e]/30 bg-[#efe4cf]">
                  <div className="h-full bg-[#e8503a]" style={{ width: `${Math.min(100, (shards / Math.max(1, need)) * 100)}%` }} />
                </div>
              )}
            </div>
          </div>

          {meme && (
            <div className="mt-4 rounded-2xl border-2 border-[#3b2a1e] bg-[#fff4cc] p-3.5 text-xs font-bold leading-relaxed">
              💬 「{meme.joke}」
            </div>
          )}

          <div className="mt-4 flex items-center justify-between text-xs font-bold text-[#7d6b58]">
            <span>{owned ? `已拥有实物 ${rec.copies} 只` : '还没拆到过这只'}</span>
            {owned && !meme && toy && <span>参考价值 ¥{formatGold(LIVE_SERIES_MAP[toy.series].packPrice * (RARITY_SELL_MULT[toy.rarity] ?? 0.05) * QUALITY_LIVE[qIdx].mult)}</span>}
          </div>
          <p className="mt-3 flex items-center gap-1 text-[11px] font-bold text-[#8c7a63]"><Sparkles className="h-3 w-3" /> 滚轮缩放欣赏 · Esc 或点空白处关闭</p>
        </div>
      </div>
    </motion.div>,
    document.body,
  );
};
