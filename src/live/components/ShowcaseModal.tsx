import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, Check } from 'lucide-react';
import { TOY_MAP } from '../../game/data';
import { DECOR_ITEMS, DECOR_MAP, decoArtUrl } from '../../game/decor';
import { RARITY_INFO_LIVE, QUALITY_LIVE, itemImageUrl, autoShowcaseIds, formatGold } from '../data';
import type { ToyRecord } from '../types';
import { liveSfx } from '../sfx';

export const ShowcaseModal: React.FC<{
  state: { toys: Record<string, ToyRecord>; decorOwned: string[]; cash: number };
  onClose: () => void;
  onInspect: (id: string) => void;
  onBuyDecor: (id: string) => void;
}> = ({ state, onClose, onInspect, onBuyDecor }) => {
  const [tab, setTab] = useState<'items' | 'decor'>('decor');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const ownedList = useMemo(() => {
    const rarRank: Record<string, number> = { SE: 5, SP: 4, SR: 3, R: 2, N: 1, M: 0 };
    return Object.entries(state.toys)
      .filter(([, r]) => r.copies > 0)
      .map(([id, r]) => { const rr: string = TOY_MAP[id] ? TOY_MAP[id].rarity : 'M'; return { id, ...r, rar: rr }; })
      .sort((a, b) => (rarRank[b.rar] ?? 0) - (rarRank[a.rar] ?? 0) || b.star - a.star);
  }, [state.toys]);

  const topShelf = useMemo(() => autoShowcaseIds(state), [state.toys]);
  const totalFame = state.decorOwned.reduce((a, id) => a + (DECOR_MAP[id]?.fame ?? 0), 0);

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-[#3b2a1e]/45 p-4 backdrop-blur-[2px]"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.95, y: 14 }}
        animate={{ scale: 1, y: 0 }}
        className="flex h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border-[3px] border-[#3b2a1e] bg-[#fcf8f0] text-[#3b2a1e] shadow-[7px_7px_0_#3b2a1e]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-2 border-[#3b2a1e] bg-[#fff4cc] px-6 py-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setTab('decor')}
              className={`rounded-xl px-4 py-2 text-sm font-black transition ${tab === 'decor' ? 'sticker-btn-coral' : 'sticker-btn'}`}
            >
              🎬 直播间装修
            </button>
            <button
              onClick={() => setTab('items')}
              className={`rounded-xl px-4 py-2 text-sm font-black transition ${tab === 'items' ? 'sticker-btn-mint' : 'sticker-btn'}`}
            >
              🖼 我的宝贝墙（{ownedList.length}）
            </button>
          </div>
          <button onClick={onClose} className="sticker-btn flex h-9 w-9 items-center justify-center rounded-xl">
            <X className="h-5 w-5" />
          </button>
        </div>

        {tab === 'decor' ? (
          <div className="flex-1 overflow-y-auto p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#3b2a1e] bg-white p-4">
              <div>
                <h3 className="text-base font-black text-[#3b2a1e]">把直播间背景布置得排面一点！</h3>
                <p className="mt-1 text-xs text-[#7d6b58]">装修买断永久有效，累计人气直接提升「观众礼物加成」和背景排面。当前累计人气：<span className="font-black text-amber-300">{totalFame}</span></p>
              </div>
              <span className="sticker-tag rounded-xl bg-[#ffd84d] px-3 py-1.5 text-xs font-black">💰 持有 ¥{formatGold(state.cash)}</span>
            </div>
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4">
              {DECOR_ITEMS.map((d) => {
                const owned = state.decorOwned.includes(d.id);
                const afford = state.cash >= d.cost;
                return (
                  <div key={d.id} className={`flex flex-col rounded-2xl border p-3.5 ${owned ? 'border-2 border-[#2cb67d] bg-[#e9f9f0]' : 'border-2 border-[#3b2a1e] bg-[#fffdf8]'}`}>
                    <div className="flex h-20 items-center justify-center rounded-xl bg-black/25">
                      {d.artKey ? (
                        <img src={decoArtUrl(d.artKey)} alt={d.name} className="max-h-full max-w-full object-contain drop-shadow-lg" loading="lazy" />
                      ) : (
                        <div className={`h-12 w-24 rounded-xl ${d.slot === 'showcase' ? 'bg-gradient-to-r from-indigo-500/50 to-pink-500/50' : d.slot === 'pedestal' ? 'bg-gradient-to-t from-amber-200/50 to-white/20' : 'bg-gradient-to-r from-cyan-400/40 to-fuchsia-500/40'}`} />
                      )}
                    </div>
                    <h4 className="mt-2.5 text-xs font-black text-[#3b2a1e]">{d.name}</h4>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#7d6b58]">{d.desc}</p>
                    <div className="mt-2 flex items-center justify-between text-[11px] font-bold text-[#7d6b58]">
                      <span>人气 +{d.fame}</span>
                    </div>
                    <button
                      disabled={owned || !afford}
                      onClick={() => { liveSfx.upgrade(); onBuyDecor(d.id); }}
                      className={`mt-2.5 flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-black transition ${
                        owned ? 'sticker-btn-mint' : afford ? 'sticker-btn-cream' : 'sticker-btn'
                      }`}
                    >
                      {owned ? <><Check className="h-3.5 w-3.5" /> 已布置</> : `购买 ¥${formatGold(d.cost)}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5">
            <div className="mb-4 rounded-2xl border-2 border-[#3b2a1e] bg-white p-4">
              <p className="text-xs font-bold text-[#7d6b58]">
                ✨ 直播间的「私藏背景墙」会自动陈列你最拿得出手的 <b className="text-white">{topShelf.length}/8</b> 只宝贝（下面高亮的就是墙上摆着的），它们替你吸引土豪观众刷更多礼物！点击任意宝贝可看超清大图。
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3.5 sm:grid-cols-4 md:grid-cols-6">
              {ownedList.map((it) => {
                const onShelf = topShelf.some((t) => t.id === it.id);
                const rInfo = it.rar !== 'M' ? RARITY_INFO_LIVE[it.rar as 'N' | 'R' | 'SR' | 'SP' | 'SE'] : null;
                return (
                  <button
                    key={it.id}
                    onClick={() => onInspect(it.id)}
                    className={`relative flex flex-col items-center rounded-2xl border p-2.5 transition hover:-translate-y-1 ${onShelf ? 'border-2 border-[#3b2a1e] bg-[#fff4cc] shadow-[3px_3px_0_#3b2a1e]' : 'border-2 border-[#3b2a1e]/40 bg-white'}`}
                  >
                    {onShelf && <span className="absolute left-1.5 top-1.5 rounded bg-[#ffd84d] px-1 py-0.5 text-[9px] font-black text-[#3b2a1e]">墙上</span>}
                    <div className="mt-3 flex h-20 items-center justify-center">
                      <img src={itemImageUrl(it.id)} alt={it.id} className="max-h-full max-w-full object-contain" loading="lazy" />
                    </div>
                    <span className="mt-1.5 w-full truncate text-center text-xs font-black text-[#3b2a1e]">{TOY_MAP[it.id]?.name || it.id}</span>
                    <div className="mt-1 text-xs font-black tracking-tighter text-[#d97706]">{'★'.repeat(it.star)}{'☆'.repeat(5 - it.star)}</div>
                    {rInfo && <span className="mt-1 rounded border border-[#3b2a1e] px-1.5 py-0.5 text-[10px] font-bold" style={{ background: '#f3ede2' }}>{rInfo.label}</span>}
                    {!rInfo && <span className="mt-1 rounded bg-[#f8d7f3] px-1.5 py-0.5 text-[10px] font-black text-[#3b2a1e]">阴间名场面</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
};
