import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Lock } from 'lucide-react';
import { TOY_MAP } from '../../game/data';
import { SERIES_META, RARITY_INFO_LIVE, QUALITY_LIVE, MEME_LIST, MEME_GROUP_INFO, itemImageUrl } from '../data';
import { incThumbUrl } from '../../inc/data';
import type { ToyRecord } from '../types';
import { HiddenAura } from '../../components/HiddenAura';
import { liveSfx } from '../sfx';

type DexState = { toys: Record<string, ToyRecord> };

export const DexModal: React.FC<{
  state: DexState;
  initialMode?: 'normal' | 'meme';
  suspended?: boolean;
  onClose: () => void;
  onInspect: (id: string) => void;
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

  const normalIds = useMemo(() => {
    const s = SERIES_META.find((m) => m.id === tab);
    if (!s) return [];
    return (Object.values(TOY_MAP) as (typeof TOY_MAP)[string][])
      .filter((t) => t.series === tab)
      .sort((a, b) => Number(a.indexNo) - Number(b.indexNo))
      .map((t) => t.id);
  }, [tab]);

  const ownedNormalCount = Object.entries(state.toys).filter(([id, r]) => r.copies > 0 && TOY_MAP[id]).length;
  const ownedMemeCount = Object.entries(state.toys).filter(([id, r]) => r.copies > 0 && !TOY_MAP[id]).length;

  const memeItems = MEME_LIST.filter((m) => memeFilter < 0 || m.group === memeFilter);

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      data-dex="true"
      className="fixed inset-0 z-[110] flex items-center justify-center bg-[#3b2a1e]/45 p-2 sm:p-4 backdrop-blur-[2px]"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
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
            <span className="hidden text-xs font-bold text-[#7d6b58] sm:inline">点亮开到过的款式 · 记录累计开到次数 · 点卡片看大图</span>
          </div>
          <button onClick={onClose} className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl" title="关闭">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-nowrap lg:flex-wrap items-center gap-2 overflow-x-auto border-b-2 border-[#3b2a1e] bg-[#f6ead6] px-3 sm:px-5 py-2.5">
          {SERIES_META.map((s) => {
            const ids = (Object.values(TOY_MAP) as (typeof TOY_MAP)[string][]).filter((t) => t.series === s.id);
            const got = ids.filter((t) => (state.toys[t.id]?.copies ?? 0) > 0).length;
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
            <button onClick={() => setMemeFilter(-1)} className={`rounded-lg px-2.5 py-1 text-xs font-black ${memeFilter === -1 ? 'sticker-btn-coral' : 'sticker-btn'}`}>全部 24</button>
            {MEME_GROUP_INFO.map((g) => (
              <button key={g.group} onClick={() => setMemeFilter(g.group)} className={`rounded-lg px-2.5 py-1 text-xs font-black ${memeFilter === g.group ? 'sticker-btn-mint' : 'sticker-btn'}`}>
                {g.name}
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-2.5 sm:p-5">
          {tab !== 'meme' ? (
            <div className="grid grid-cols-3 gap-2 sm:gap-3.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
              {normalIds.map((id) => <DexCard key={id} id={id} state={state} onInspect={onInspect} />)}
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div key={memeFilter} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-3 gap-2 sm:gap-3.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                {memeItems.map((m) => <DexCard key={m.id} id={m.id} state={state} onInspect={onInspect} />)}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
};

const DexCard: React.FC<{ id: string; state: DexState; onInspect: (id: string) => void }> = ({ id, state, onInspect }) => {
  const toy = TOY_MAP[id];
  const meme = MEME_LIST.find((m) => m.id === id);
  const rec = state.toys[id];
  const owned = (rec?.copies ?? 0) > 0;
  const qIdx = rec?.bestQ ?? 2;
  const isSE = toy?.rarity === 'SE';
  const isSP = toy?.rarity === 'SP';
  const rInfo = toy ? RARITY_INFO_LIVE[toy.rarity] : null;
  const mGroup = meme ? MEME_GROUP_INFO[meme.group] : null;

  return (
    <motion.button
      layout
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => { liveSfx.click(); onInspect(id); }}
      className={`relative flex flex-col overflow-hidden rounded-2xl border-2 border-[#3b2a1e] bg-[#fffcf6] text-left shadow-[3px_3px_0_#3b2a1e] transition ${owned ? 'bg-[#fffaf0]' : ''}`}
    >
      <div className="relative mx-2 mt-2 flex h-24 items-center justify-center rounded-xl bg-[#f6efe3] sm:h-28">
        {owned && (isSE || isSP) && <div className="pointer-events-none absolute inset-0 opacity-80"><HiddenAura variant={isSE ? 'se' : 'sp'} /></div>}
        <img src={incThumbUrl(id)} decoding="async" alt={toy?.name || meme?.name} loading="lazy" draggable={false} className={`relative z-10 max-h-full max-w-full object-contain drop-shadow-sm transition group-hover:scale-105 ${owned ? '' : 'opacity-40 grayscale'}`} />
        {!owned && <span className="sticker-tag absolute left-1 top-1 rounded-md bg-white px-1.5 py-0.5 text-[10px] font-black text-[#7d6b58]"><Lock className="mr-0.5 inline h-2.5 w-2.5" /> 未解锁</span>}
        <span className="absolute right-1 top-1 rounded-md border border-[#3b2a1e] px-1.5 py-0.5 text-[10px] font-black" style={{ color: rInfo ? '#3b2a1e' : mGroup?.color, background: '#ffffff' }}>
          {toy ? rInfo?.short : mGroup?.short}
        </span>
        {owned && !meme && (
          <span className="absolute bottom-1 left-1 rounded border border-[#3b2a1e] px-1.5 py-0.5 text-[10px] font-black" style={{ color: QUALITY_LIVE[qIdx].color, background: QUALITY_LIVE[qIdx].bg }}>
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
            已开到 ×{rec.copies}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#b9a68c] bg-[#f2ebdf] px-1.5 py-1 text-center text-[11px] font-bold text-[#9a8871]">
            还没开到过
          </div>
        )}
      </div>
    </motion.button>
  );
};
