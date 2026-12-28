import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Minus, Plus, X, Sparkles } from 'lucide-react';
import { HiddenAura } from '../../components/HiddenAura';
import { TOY_MAP, SERIES_MAP } from '../../game/data';
import { COLORS, QUALITY_LIVE, RARITY_INFO_LIVE, RARITY_SELL_MULT, MEME_MAP, MEME_GROUP_INFO, itemImageUrl, nextStarNeed, formatGold, LIVE_SERIES_MAP } from '../data';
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

  useEffect(() => {
    setZoom(1);
  }, [itemId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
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
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      data-inspect="true"
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/85 backdrop-blur-md"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onWheel={(e) => setZoom((z) => Math.max(0.6, Math.min(2.4, +(z - e.deltaY * 0.001).toFixed(2))))}
    >
      {/* 工具栏上移：固定在屏幕靠上方（不挡底部信息，也没有多余按钮） */}
      <div
        className="fixed left-1/2 top-5 z-[160] flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-white/15 bg-[#17132b]/90 px-3 py-2 shadow-2xl backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/20"
          title="缩小"
        >
          <Minus className="h-4 w-4" />
        </button>
        <span className="w-14 text-center text-sm font-black tabular text-white/90">{Math.round(zoom * 100)}%</span>
        <button
          onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.2).toFixed(2)))}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/20"
          title="放大"
        >
          <Plus className="h-4 w-4" />
        </button>
        <div className="mx-1 h-6 w-px bg-white/15" />
        <button
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/90 text-white transition hover:bg-rose-400"
          title="关闭 (Esc)"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex w-full max-w-5xl flex-col items-center gap-6 px-6 pt-16 lg:flex-row lg:justify-center">
        {/* 立绘主展示区 */}
        <div className="relative flex h-[46vh] w-full max-w-[540px] items-center justify-center sm:h-[60vh]">
          {toy && (isSE || isSP) && (
            <div className="pointer-events-none absolute inset-0">
              <HiddenAura variant={isSE ? 'se' : 'sp'} />
            </div>
          )}
          {meme && (
            <div
              className="pointer-events-none absolute h-4/5 w-4/5 rounded-[50%] blur-2xl"
              style={{ background: `radial-gradient(circle, ${mGroup?.color}44 0%, transparent 70%)` }}
            />
          )}
          <motion.img
            key={itemId}
            initial={{ scale: 0.7, opacity: 0, y: 20 }}
            animate={{ scale: zoom, opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
            src={itemImageUrl(itemId)}
            alt={toy?.name || meme?.name || itemId}
            draggable={false}
            className={`relative z-10 max-h-full max-w-full object-contain transition-transform duration-150 ${owned ? '' : 'opacity-85 grayscale'}`}
            style={{
              filter: isSE
                ? 'drop-shadow(0 0 32px rgba(253,224,71,0.6)) drop-shadow(0 22px 24px rgba(0,0,0,0.6))'
                : isSP
                  ? 'drop-shadow(0 0 26px rgba(244,114,182,0.55)) drop-shadow(0 22px 24px rgba(0,0,0,0.6))'
                  : 'drop-shadow(0 20px 22px rgba(0,0,0,0.55))',
            }}
          />
          {!owned && (
            <span className="absolute bottom-2 rounded-full border border-white/15 bg-black/60 px-3 py-1 text-xs font-bold text-white/80">
              尚未收录 · 预览款式
            </span>
          )}
        </div>

        {/* 信息面板 */}
        <div
          className="w-full max-w-sm rounded-3xl border border-white/12 bg-white/[0.06] p-6 shadow-2xl backdrop-blur-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-wrap items-center gap-2">
            {toy && rInfo && (
              <span className="rounded-lg px-2.5 py-1 text-xs font-black" style={{ color: rInfo.color, background: rInfo.bg, border: `1px solid ${rInfo.border}` }}>
                {rInfo.label} {rInfo.short}
              </span>
            )}
            {toy && (
              <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-white/85">
                {SERIES_MAP[toy.series].name} · 编号 #{toy.indexNo}
              </span>
            )}
            {meme && mGroup && (
              <>
                <span className="rounded-lg px-2.5 py-1 text-xs font-black" style={{ color: mGroup.color, background: mGroup.bg }}>
                  🎭 阴间名场面 · {mGroup.name}
                </span>
                <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-white/80">{meme.tag}</span>
              </>
            )}
          </div>

          <h2 className="mt-3 text-3xl font-black tracking-wide text-white">{toy?.name || meme?.name}</h2>

          {/* 星级与品质分开显示 */}
          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between rounded-2xl bg-black/25 px-4 py-3">
              <span className="text-xs font-bold text-white/60">培养星级</span>
              <div className="flex items-center gap-1 text-xl tracking-tight">
                {[1, 2, 3, 4, 5].map((i) => (
                  <span key={i} className={i <= star && owned ? (star === 5 ? 'text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]' : 'text-amber-300') : 'text-white/15'}>
                    ★
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-black/25 px-4 py-3">
              <span className="text-xs font-bold text-white/60">最高品相</span>
              {owned && !meme ? (
                <span className="rounded-lg px-3 py-1 text-xs font-black" style={{ color: QUALITY_LIVE[qIdx].color, background: QUALITY_LIVE[qIdx].bg }}>
                  {QUALITY_LIVE[qIdx].full}
                </span>
              ) : (
                <span className="text-xs font-bold text-white/50">{meme ? '特殊名场面' : '待解锁'}</span>
              )}
            </div>
            <div className="rounded-2xl bg-black/25 px-4 py-3">
              <div className="flex items-center justify-between text-xs font-bold text-white/60">
                <span>专属碎片（自动升星）</span>
                <span className="text-sm font-black text-amber-200">
                  {star >= 5 && owned ? '满星 ★5' : `${shards}/${need}`}
                </span>
              </div>
              {owned && star < 5 && (
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-pink-400" style={{ width: `${Math.min(100, (shards / Math.max(1, need)) * 100)}%` }} />
                </div>
              )}
            </div>
          </div>

          {meme && (
            <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs leading-relaxed text-pink-100/90">
              💬 直播间吐槽：「{meme.joke}」
            </div>
          )}

          <div className="mt-4 flex items-center justify-between text-xs font-bold text-white/60">
            <span>{owned ? `已拥有实物 ${rec.copies} 只` : '还没有拆到过这只'}</span>
            {owned && !meme && toy && <span>单只回收参考 ¥{formatGold(LIVE_SERIES_MAP[toy.series].packPrice * (RARITY_SELL_MULT[toy.rarity] ?? 0.05) * QUALITY_LIVE[qIdx].mult)}</span>}
          </div>
          <p className="mt-3 flex items-center gap-1 text-[11px] text-white/40">
            <Sparkles className="h-3 w-3" /> 滚轮或上方按钮缩放欣赏 · 按 Esc 或点空白处关闭
          </p>
        </div>
      </div>
    </motion.div>,
    document.body,
  );
};
