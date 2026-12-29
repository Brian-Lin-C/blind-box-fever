import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Lock } from 'lucide-react';
import { TOY_MAP } from '../../game/data';
import { SERIES_META, RARITY_INFO_LIVE, QUALITY_LIVE, MEME_LIST, MEME_MAP, MEME_GROUP_INFO } from '../data';
import { incThumbUrl } from '../../inc/data';
import type { ToyRecord } from '../types';
import { HiddenAura } from '../../components/HiddenAura';
import { liveSfx } from '../sfx';

type DexState = { toys: Record<string, ToyRecord> };

// 模块级预计算：避免每次渲染反复 filter/sort TOY_MAP
const SERIES_IDS_MAP: Record<string, string[]> = {};
const SERIES_IDS_LIST: string[][] = SERIES_META.map((s) => {
  const ids = (Object.values(TOY_MAP) as (typeof TOY_MAP)[string][])
    .filter((t) => t.series === s.id)
    .sort((a, b) => Number(a.indexNo) - Number(b.indexNo))
    .map((t) => t.id);
  SERIES_IDS_MAP[s.id] = ids;
  return ids;
});
const ALL_MEME_IDS = MEME_LIST.map((m) => m.id);
const MEME_IDS_BY_GROUP: Record<number, string[]> = {};
MEME_GROUP_INFO.forEach((g) => {
  MEME_IDS_BY_GROUP[g.group] = MEME_LIST.filter((m) => m.group === g.group).map((m) => m.id);
});

export const DexModal: React.FC<{
  state: DexState;
  initialMode?: 'normal' | 'meme';
  suspended?: boolean;
  onClose: () => void;
  onInspect: (id: string, ids?: string[]) => void;
}> = ({ state, initialMode = 'normal', suspended = false, onClose, onInspect }) => {
  const [tab, setTab] = useState<string>(initialMode === 'meme' ? 'meme' : 'forest');
  const [memeFilter, setMemeFilter] = useState<number>(-1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (suspended) return;
      if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, suspended]);

  const normalIds = SERIES_IDS_MAP[tab] || [];
  const memeIds = tab === 'meme' ? (memeFilter < 0 ? ALL_MEME_IDS : (MEME_IDS_BY_GROUP[memeFilter] || [])) : [];
  const visibleIds = tab !== 'meme' ? normalIds : memeIds;

  // 用 ref 保持稳定引用，配合 React.memo 防止后台被动数值刷新带着整页卡片重渲染
  const onInspectRef = useRef(onInspect);
  onInspectRef.current = onInspect;
  const visibleIdsRef = useRef<string[]>(visibleIds);
  visibleIdsRef.current = visibleIds;
  const handleInspect = useCallback((id: string) => {
    onInspectRef.current(id, visibleIdsRef.current);
  }, []);

  // state.toys 在引擎内原地修改，直接按值统计即可（最多 114 项，开销极小）
  let ownedNormalCount = 0;
  let ownedMemeCount = 0;
  for (const id in state.toys) {
    const r = state.toys[id];
    if (r && r.copies > 0) {
      if (TOY_MAP[id]) ownedNormalCount += 1;
      else ownedMemeCount += 1;
    }
  }

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      data-dex="true"
      className={`fixed inset-0 z-[110] flex items-center justify-center bg-[#3b2a1e]/45 p-2 sm:p-4 backdrop-blur-[2px] ${suspended ? 'dex-suspended' : ''}`}
      onClick={(e) => { if (e.target === e.currentTarget && !suspended) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.94, y: 18 }} animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        className="flex h-[88dvh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border-[3px] border-[#3b2a1e] bg-[#fcf8f0] text-[#3b2a1e] shadow-[7px_7px_0_#3b2a1e]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-2 border-[#3b2a1e] bg-[#fff4cc] px-6 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-black">公仔图鉴</h2>
            <span className="sticker-tag rounded-lg bg-white px-2.5 py-0.5 text-xs font-black">精致 {ownedNormalCount}/90</span>
            <span className="sticker-tag rounded-lg bg-[#f8d7f3] px-2.5 py-0.5 text-xs font-black">阴间名场面 {ownedMemeCount}/24</span>
            <span className="hidden text-xs font-bold text-[#7d6b58] sm:inline">点亮开到过的款式 · 记录累计开到次数 · 点卡片看大图（← → 连翻）</span>
          </div>
          <button onClick={onClose} className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl" title="关闭">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-nowrap lg:flex-wrap items-center gap-2 overflow-x-auto border-b-2 border-[#3b2a1e] bg-[#f6ead6] px-3 sm:px-5 py-2.5">
          {SERIES_META.map((s, i) => {
            const ids = SERIES_IDS_LIST[i];
            let got = 0;
            for (let k = 0; k < ids.length; k += 1) {
              if ((state.toys[ids[k]]?.copies ?? 0) > 0) got += 1;
            }
            const active = tab === s.id;
            return (
              <button key={s.id} onClick={() => { liveSfx.click(); setTab(s.id); }} className={`shrink-0 rounded-xl px-2.5 py-1.5 text-xs font-black ${active ? 'sticker-btn-coral' : 'sticker-btn'}`}>
                {s.short} {got}/{ids.length}
              </button>
            );
          })}
          <button onClick={() => { liveSfx.click(); setTab('meme'); }} className={`ml-auto shrink-0 rounded-xl px-3 py-1.5 text-xs font-black ${tab === 'meme' ? 'sticker-btn-coral' : 'sticker-btn-cream'}`}>
            🎭 阴间图鉴 {ownedMemeCount}/24
          </button>
        </div>

        {tab === 'meme' && (
          <div className="flex flex-wrap items-center gap-2 border-b-2 border-[#3b2a1e] bg-[#fbf0fa] px-5 py-2.5">
            <span className="text-xs font-bold text-[#7d6b58]">画风分组：</span>
            <button onClick={() => setMemeFilter(-1)} className={`rounded-lg px-2.5 py-1 text-xs font-black ${memeFilter === -1 ? 'sticker-btn-coral' : 'sticker-btn'}`}>全部 {ALL_MEME_IDS.length}</button>
            {MEME_GROUP_INFO.map((g) => (
              <button key={g.group} onClick={() => setMemeFilter(g.group)} className={`rounded-lg px-2.5 py-1 text-xs font-black ${memeFilter === g.group ? 'sticker-btn-mint' : 'sticker-btn'}`}>
                {g.name}
              </button>
            ))}
          </div>
        )}

        <div className="dex-grid-wrap flex-1 overflow-y-auto p-2.5 sm:p-5">
          {tab !== 'meme' ? (
            <div data-dex-grid={tab} className="grid grid-cols-3 gap-2 sm:gap-3.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
              {normalIds.map((id) => {
                const rec = state.toys[id];
                return <DexCard key={id} id={id} copies={rec?.copies ?? 0} bestQ={rec?.bestQ ?? 2} onInspect={handleInspect} />;
              })}
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div key={memeFilter} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} data-dex-grid="meme" className="grid grid-cols-3 gap-2 sm:gap-3.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                {memeIds.map((id) => {
                  const rec = state.toys[id];
                  return <DexCard key={id} id={id} copies={rec?.copies ?? 0} bestQ={rec?.bestQ ?? 2} onInspect={handleInspect} />;
                })}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
};

type DexCardProps = { id: string; copies: number; bestQ: number; onInspect: (id: string) => void };

const DexCard: React.FC<DexCardProps> = React.memo(({ id, copies, bestQ, onInspect }) => {
  const toy = TOY_MAP[id];
  const meme = MEME_MAP[id];
  const owned = copies > 0;
  const qIdx = bestQ ?? 2;
  const isSE = toy?.rarity === 'SE';
  const isSP = toy?.rarity === 'SP';
  const rInfo = toy ? RARITY_INFO_LIVE[toy.rarity] : null;
  const mGroup = meme ? MEME_GROUP_INFO[meme.group] : null;

  return (
    <motion.button
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => { liveSfx.click(); onInspect(id); }}
      data-dex-card={id}
      className={`relative flex flex-col overflow-hidden rounded-2xl border-2 border-[#3b2a1e] bg-[#fffcf6] text-left shadow-[3px_3px_0_#3b2a1e] transition ${owned ? 'bg-[#fffaf0]' : ''}`}
    >
      <div className="relative mx-2 mt-2 flex h-24 items-center justify-center rounded-xl bg-[#f6efe3] sm:h-28">
        {owned && (isSE || isSP) && <div className="pointer-events-none absolute inset-0 opacity-80"><HiddenAura variant={isSE ? 'se' : 'sp'} /></div>}
        <img src={incThumbUrl(id)} decoding="async" alt={toy?.name || meme?.name} loading="lazy" draggable={false} className={`relative z-10 max-h-full max-w-full object-contain drop-shadow-sm transition group-hover:scale-105 ${owned ? '' : 'opacity-40 grayscale'}`} />
        {!owned && (
          <span data-dex-badge="lock" title="未解锁" className="absolute left-1.5 top-1.5 z-20 flex items-center justify-center rounded-md border border-[#3b2a1e] bg-white/95 px-1 py-1 font-black leading-none text-[#7d6b58] shadow-[1px_1px_0_#3b2a1e] sm:px-1.5 sm:py-0.5 sm:text-[10px]">
            <Lock className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
            <span className="ml-0.5 hidden sm:inline">未解锁</span>
          </span>
        )}
        <span data-dex-badge="rarity" className="absolute right-1.5 top-1.5 z-20 rounded-md border border-[#3b2a1e] bg-white px-1.5 py-0.5 text-[10px] font-black leading-none shadow-[1px_1px_0_#3b2a1e]" style={{ color: rInfo ? '#3b2a1e' : mGroup?.color }}>
          {toy ? rInfo?.short : mGroup?.short}
        </span>
        {owned && !meme && (
          <span data-dex-badge="quality" className="absolute left-1.5 top-1.5 z-20 rounded-md border border-[#3b2a1e] px-1.5 py-0.5 text-[10px] font-black leading-none shadow-[1px_1px_0_#3b2a1e]" style={{ color: QUALITY_LIVE[qIdx].color, background: QUALITY_LIVE[qIdx].bg }}>
            {QUALITY_LIVE[qIdx].label}
          </span>
        )}
      </div>

      <div className="px-2.5 pt-1.5">
        <div className="truncate text-xs font-black">{toy?.name || meme?.name}</div>
        <div className="mt-0.5 text-[10px] font-bold text-[#8c7a63]">
          <span>{toy ? `#${toy.indexNo}` : mGroup?.name}</span>
        </div>
      </div>

      <div className="mt-auto px-2.5 pb-2.5 pt-1.5">
        {owned ? (
          <div className="rounded-lg border border-[#3b2a1e] bg-[#bfead7] px-1.5 py-1 text-center text-[11px] font-black text-[#3b2a1e]">
            已开到 ×{copies}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#b9a68c] bg-[#f2ebdf] px-1.5 py-1 text-center text-[11px] font-bold text-[#9a8871]">
            还没开到过
          </div>
        )}
      </div>
    </motion.button>
  );
});
DexCard.displayName = 'DexCard';
