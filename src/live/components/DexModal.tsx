import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Lock } from 'lucide-react';
import { TOY_MAP, SERIES_MAP } from '../../game/data';
import { SERIES_META, RARITY_INFO_LIVE, QUALITY_LIVE, MEME_LIST, MEME_GROUP_INFO, itemImageUrl, nextStarNeed } from '../data';
import type { ToyRecord } from '../types';
import { HiddenAura } from '../../components/HiddenAura';
import { liveSfx } from '../sfx';

export const DexModal: React.FC<{
  state: { toys: Record<string, ToyRecord> };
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
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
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

  const ownedNormalCount = useMemo(() => Object.entries(state.toys).filter(([id, r]) => r.copies > 0 && TOY_MAP[id]).length, [state.toys]);
  const ownedMemeCount = useMemo(() => Object.entries(state.toys).filter(([id, r]) => r.copies > 0 && !TOY_MAP[id]).length, [state.toys]);

  const memeItems = useMemo(() => {
    return MEME_LIST.filter((m) => memeFilter < 0 || m.group === memeFilter);
  }, [memeFilter]);

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      data-dex="true"
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.94, y: 18 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        className="flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#151126] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-6 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-black text-white">公仔图鉴</h2>
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white/80">精致系列 {ownedNormalCount}/90</span>
            <span className="rounded-full bg-fuchsia-500/20 px-3 py-1 text-xs font-bold text-fuchsia-200">阴间名场面 {ownedMemeCount}/24</span>
            <span className="hidden text-xs text-white/45 sm:inline">顶部星星为培养星级，点击任意卡片可超清大图鉴赏</span>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-rose-500/80"
            title="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 系列页签 */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-black/20 px-5 py-3">
          {SERIES_META.map((s) => {
            const ids = (Object.values(TOY_MAP) as (typeof TOY_MAP)[string][]).filter((t) => t.series === s.id);
            const got = ids.filter((t) => (state.toys[t.id]?.copies ?? 0) > 0).length;
            const active = tab === s.id;
            return (
              <button
                key={s.id}
                onClick={() => { liveSfx.click(); setTab(s.id); }}
                className={`rounded-xl px-3.5 py-2 text-xs font-black transition ${active ? 'bg-white text-[#151126] shadow-lg' : 'bg-white/5 text-white/75 hover:bg-white/15'}`}
                style={active ? { boxShadow: `0 0 18px ${s.accent}55` } : undefined}
              >
                {s.short} <span className="ml-1 opacity-75">{got}/{ids.length}</span>
              </button>
            );
          })}
          <button
            onClick={() => { liveSfx.click(); setTab('meme'); }}
            className={`ml-auto rounded-xl px-4 py-2 text-xs font-black transition ${
              tab === 'meme' ? 'bg-gradient-to-r from-pink-500 to-violet-500 text-white shadow-lg shadow-pink-500/30' : 'bg-fuchsia-500/15 text-fuchsia-200 hover:bg-fuchsia-500/25'
            }`}
          >
            🎭 阴间图鉴 {ownedMemeCount}/24
          </button>
        </div>

        {/* 阴间子筛选 */}
        {tab === 'meme' && (
          <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-fuchsia-950/20 px-5 py-2.5">
            <span className="text-xs font-bold text-white/55">离谱画风分四组：</span>
            <button
              onClick={() => setMemeFilter(-1)}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ${memeFilter === -1 ? 'bg-white text-black' : 'bg-white/10 text-white/80'}`}
            >
              全部 24
            </button>
            {MEME_GROUP_INFO.map((g) => (
              <button
                key={g.group}
                onClick={() => setMemeFilter(g.group)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${memeFilter === g.group ? 'bg-white text-black' : ''}`}
                style={memeFilter === g.group ? undefined : { background: g.bg, color: g.color }}
              >
                {g.name}
              </button>
            ))}
          </div>
        )}

        {/* 卡片网格 */}
        <div className="flex-1 overflow-y-auto p-5" style={{ scrollbarColor: '#4b3f72 transparent' }}>
          {tab === 'normal' || tab !== 'meme' ? (
            <div className="grid grid-cols-3 gap-3.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
              {normalIds.map((id) => (
                <DexCard key={id} id={id} state={state} onInspect={onInspect} />
              ))}
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={memeFilter}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-3 gap-3.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6"
              >
                {memeItems.map((m) => (
                  <DexCard key={m.id} id={m.id} state={state} onInspect={onInspect} />
                ))}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
};

const DexCard: React.FC<{ id: string; state: { toys: Record<string, ToyRecord> }; onInspect: (id: string) => void }> = ({ id, state, onInspect }) => {
  const toy = TOY_MAP[id];
  const meme = MEME_LIST.find((m) => m.id === id);
  const rec = state.toys[id];
  const owned = (rec?.copies ?? 0) > 0;
  const star = rec?.star ?? 1;
  const qIdx = rec?.bestQ ?? 2;
  const shards = rec?.shards ?? 0;
  const need = nextStarNeed(id, star);
  const isSE = toy?.rarity === 'SE';
  const isSP = toy?.rarity === 'SP';
  const rInfo = toy ? RARITY_INFO_LIVE[toy.rarity] : null;
  const mGroup = meme ? MEME_GROUP_INFO[meme.group] : null;

  return (
    <motion.button
      layout
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.97 }}
      onClick={() => { liveSfx.click(); onInspect(id); }}
      className={`group relative flex flex-col overflow-hidden rounded-2xl border-2 text-left transition ${
        isSE && owned ? 'border-amber-400/80 bg-gradient-to-b from-amber-500/15 to-[#1b1630]' : isSP && owned ? 'border-pink-400/70 bg-gradient-to-b from-pink-500/15 to-[#1b1630]' : 'border-white/10 bg-white/[0.04] hover:border-white/30'
      }`}
      style={
        owned && star >= 5
          ? { boxShadow: '0 0 22px rgba(251,191,36,0.35), inset 0 0 14px rgba(251,191,36,0.12)' }
          : isSE && owned
            ? { boxShadow: '0 0 18px rgba(234,179,8,0.22)' }
            : undefined
      }
    >
      {/* 第一行：一排 5 颗星（星级与品质严格分开，星级置顶） */}
      <div className={`relative z-10 flex items-center justify-between px-2.5 pt-2 ${owned && star === 5 ? 'bg-amber-400/10' : ''}`}>
        <div className="flex items-center text-sm leading-none tracking-tighter">
          {[1, 2, 3, 4, 5].map((i) => (
            <span
              key={i}
              className={
                owned && i <= star
                  ? star === 5
                    ? 'text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]'
                    : 'text-amber-300'
                  : 'text-white/15'
              }
            >
              ★
            </span>
          ))}
        </div>
        {owned && star >= 5 && <span className="text-[10px] font-black text-amber-300">MAX</span>}
      </div>

      {/* 立绘区 */}
      <div className="relative mx-2 mt-1 flex h-24 items-center justify-center rounded-xl bg-gradient-to-b from-white/[0.07] to-transparent sm:h-28">
        {owned && (isSE || isSP) && (
          <div className="pointer-events-none absolute inset-0 opacity-80">
            <HiddenAura variant={isSE ? 'se' : 'sp'} />
          </div>
        )}
        <img
          src={itemImageUrl(id)}
          alt={toy?.name || meme?.name}
          loading="lazy"
          draggable={false}
          className={`relative z-10 max-h-full max-w-full object-contain drop-shadow-[0_8px_10px_rgba(0,0,0,0.45)] transition group-hover:scale-105 ${owned ? '' : 'opacity-35 grayscale'}`}
        />
        {!owned && (
          <span className="absolute bottom-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white/65">
            <Lock className="mr-0.5 inline h-2.5 w-2.5" /> 未收录
          </span>
        )}
        {/* 稀有度或阴间分组小标（右上角） */}
        <span
          className="absolute right-1 top-1 rounded-md px-1.5 py-0.5 text-[10px] font-black"
          style={
            rInfo
              ? { color: rInfo.color, background: rInfo.bg, border: `1px solid ${rInfo.border}66` }
              : { color: mGroup?.color, background: mGroup?.bg }
          }
        >
          {toy ? rInfo?.short : mGroup?.short}
        </span>
        {/* 品质胶囊（左下角，与顶部星级分离） */}
        {owned && !meme && (
          <span
            className="absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[10px] font-black"
            style={{ color: QUALITY_LIVE[qIdx].color, background: QUALITY_LIVE[qIdx].bg }}
          >
            {QUALITY_LIVE[qIdx].label}
          </span>
        )}
      </div>

      {/* 名称与编号 */}
      <div className="px-2.5 pt-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className={`truncate text-xs font-black ${owned ? 'text-white' : 'text-white/50'}`}>{toy?.name || meme?.name}</span>
        </div>
        <div className="mt-0.5 flex items-center justify-between text-[10px] text-white/40">
          <span>{toy ? `#${toy.indexNo}` : mGroup?.name}</span>
          {owned && <span>拥有 {rec.copies}</span>}
        </div>
      </div>

      {/* 专属碎片 xxx/xxx 数值进度 */}
      <div className="mt-auto px-2.5 pb-2.5 pt-2">
        <div className="flex items-center justify-between text-[10px] font-bold">
          <span className="text-white/45">碎片</span>
          <span className={star >= 5 && owned ? 'font-black text-amber-300' : 'font-black text-amber-100/90'}>
            {star >= 5 && owned ? `满星 ★5` : `${shards}/${need}`}
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className={`h-full rounded-full ${star >= 5 && owned ? 'bg-amber-400' : 'bg-gradient-to-r from-amber-400/80 to-pink-400/80'}`}
            style={{ width: `${star >= 5 && owned ? 100 : Math.min(100, (shards / Math.max(1, need)) * 100)}%` }}
          />
        </div>
      </div>
    </motion.button>
  );
};
