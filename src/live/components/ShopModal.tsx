import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, Check } from 'lucide-react';
import { TOY_MAP } from '../../game/data';
import { SERIES_META, boxArtUrl, isSeriesUnlocked, seriesCollectionProgress, formatGold, itemImageUrl } from '../data';
import type { LiveGameState } from '../types';
import type { SeriesId } from '../../game/types';
import { liveSfx } from '../sfx';

export const ShopModal: React.FC<{
  state: LiveGameState;
  onPick: (sid: SeriesId) => void;
  onToggleMeme: () => void;
  onClose: () => void;
}> = ({ state, onPick, onToggleMeme, onClose }) => {
  const [picked, setPicked] = useState<SeriesId>(state.seriesId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.94, y: 14 }} animate={{ scale: 1, y: 0 }}
        className="max-h-[88vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-white/15 bg-[#17122d] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-black text-white">🛍 换一盘盲袋</h2>
            <p className="mt-0.5 text-xs text-white/55">先选货盘，回直播间再点「拆盲袋」才开拆，不会替你自动拆！</p>
          </div>
          <button onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-rose-500/80">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {SERIES_META.map((s) => {
            const unlocked = isSeriesUnlocked(state, s.id);
            const sel = picked === s.id;
            const prog = seriesCollectionProgress(state, s.id);
            const samples = (Object.values(TOY_MAP) as (typeof TOY_MAP)[string][]).filter((t) => t.series === s.id).slice(0, 3);
            return (
              <button
                key={s.id}
                disabled={!unlocked}
                onClick={() => { liveSfx.click(); setPicked(s.id); }}
                className={`relative flex flex-col rounded-2xl border-2 p-3.5 text-left transition ${sel && unlocked ? 'border-amber-300 bg-amber-400/10 shadow-lg shadow-amber-500/15' : unlocked ? 'border-white/10 bg-white/[0.04] hover:border-white/30' : 'border-white/5 bg-black/25 opacity-60'}`}
              >
                <div className="flex items-center gap-3">
                  <img src={boxArtUrl(s.id)} alt="" className="h-14 w-14 object-contain drop-shadow" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black text-white">{s.name}</span>
                      <span className="text-sm font-black text-amber-300">¥{s.packPrice}/袋</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-white/50">{s.tagline}</div>
                  </div>
                </div>
                <div className="mt-3 flex h-14 items-center justify-around rounded-xl bg-black/20 px-2">
                  {samples.map((t) => (
                    <img key={t.id} src={itemImageUrl(t.id)} alt="" className="h-12 object-contain drop-shadow" loading="lazy" />
                  ))}
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[11px] font-bold">
                  {unlocked ? (
                    <>
                      <span className="text-cyan-200/80">常规 {prog.baseOwned}/12</span>
                      <span className="text-pink-200/80">小隐藏 {prog.spOwned}/2</span>
                      {sel && <span className="flex items-center gap-0.5 text-amber-300"><Check className="h-3 w-3" /> 已选</span>}
                    </>
                  ) : (
                    <span className="text-amber-200/70">🔒 {s.id === 'sweet' ? '过第 3 关' : s.id === 'magma' ? '过第 5 关' : s.id === 'astral' ? '过第 7 关' : '过第 9 关'}主线解锁</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* 阴间专场开关收纳于此 */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-fuchsia-400/25 bg-fuchsia-500/10 px-4 py-3">
          <div>
            <div className="text-xs font-black text-fuchsia-200">🎭 阴间整活专场 {state.settings.memeParty ? '（已开启 · 离谱款 30%）' : '（默认关 · 正常掉落 5% 惊喜）'}</div>
            <div className="mt-0.5 text-[11px] text-white/55">开启后盲袋里更容易拆出丑萌、热梗、邪神、宾利车模等画风突变的玩意儿</div>
          </div>
          <button
            onClick={() => { liveSfx.click(); onToggleMeme(); }}
            className={`rounded-xl px-4 py-2 text-xs font-black transition ${state.settings.memeParty ? 'bg-fuchsia-500 text-white' : 'bg-white/15 text-white hover:bg-white/25'}`}
          >
            {state.settings.memeParty ? '关闭阴间专场' : '开启阴间专场'}
          </button>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            onClick={() => { liveSfx.click(); onPick(picked); onClose(); }}
            className="rounded-2xl bg-gradient-to-r from-amber-300 to-pink-400 px-8 py-3 text-sm font-black text-black shadow-lg hover:brightness-110"
          >
            就用这盘 · 回直播间开拆
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
};
