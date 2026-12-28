import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, Check, Crown } from 'lucide-react';
import { CAREER_STAGES, careerProgress } from '../data';
import type { LiveGameState } from '../types';

export const CareerModal: React.FC<{ state: LiveGameState; onClose: () => void }> = ({ state, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const prog = careerProgress(state);

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.94, y: 14 }} animate={{ scale: 1, y: 0 }}
        className="w-full max-w-xl overflow-hidden rounded-3xl border border-white/15 bg-[#17122d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-6 py-4">
          <h2 className="text-lg font-black text-white">🎬 主播生涯地图</h2>
          <button onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-rose-500/80">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[72vh] space-y-2.5 overflow-y-auto p-5">
          {CAREER_STAGES.map((def, i) => {
            const done = state.careerStage > i;
            const current = state.careerStage === i;
            const rewards: string[] = [`¥${def.rewardCash.toLocaleString()}`];
            if (def.unlockSeriesName) rewards.push(`解锁「${def.unlockSeriesName}」`);
            if (def.spTickets) rewards.push(`小隐藏必中券×${def.spTickets}`);
            if (def.seTickets) rewards.push(`大隐藏必中券×${def.seTickets}`);
            return (
              <div
                key={def.title}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-4 ${done ? 'border-emerald-400/40 bg-emerald-500/10' : current ? 'border-amber-300/60 bg-amber-400/10 shadow-lg shadow-amber-500/10' : 'border-white/10 bg-white/[0.03] opacity-65'}`}
              >
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-black ${done ? 'bg-emerald-500 text-black' : current ? 'bg-amber-400 text-black' : 'bg-white/10 text-white'}`}>
                    {done ? <Check className="h-4 w-4" /> : i + 1}
                  </span>
                  <div>
                    <div className="text-sm font-black text-white">{def.title}</div>
                    <div className="mt-0.5 text-xs font-bold text-white/70">{def.metric === 'orders' ? `累计完成 ${def.target} 张心愿单` : def.metric === 'dex' ? `图鉴点亮 ${def.target} 款不同公仔` : '拆出任意 1 只大隐藏 SE'}</div>
                    {current && <div className="mt-1 text-xs font-black text-amber-300">当前进度：{prog.current} / {prog.target}</div>}
                  </div>
                </div>
                <div className="shrink-0 text-right text-xs font-bold text-amber-200/90">
                  {rewards.map((r) => <div key={r}>{r}</div>)}
                </div>
              </div>
            );
          })}
          <div className={`flex items-center gap-3 rounded-2xl border p-4 ${state.careerStage >= CAREER_STAGES.length ? 'border-amber-300/60 bg-amber-400/15' : 'border-white/10 bg-white/[0.02] opacity-60'}`}>
            <Crown className="h-8 w-8 text-amber-300" />
            <div>
              <div className="text-sm font-black text-amber-200">年度金麦主播 · 自由收集模式</div>
              <div className="text-xs text-white/65">冲全图鉴（90 精致 + 24 阴间）、升满 5 星，自由狂开！</div>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
};
